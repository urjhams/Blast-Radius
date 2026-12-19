import { route } from '@forge/api';
import { TEXT_LIMIT } from '../core/judge';
import { keys } from '../core/keys';
import { pageLinks } from '../core/links';
import { ITEM_LIMIT, type Answers } from '../core/result';
import { buildScoutPrompt, readPicks, SCOUT_LIMIT } from '../core/scout';
import { candidatesJql, keywords, mentionsPageJql, pagesByTitleCql, recentJql, remoteLinkJql } from '../core/search';
import { adfToText, storageToText } from '../core/text';
import { SAMPLE_RESULT } from '../shared/sample';
import { LETTERS, type Decision, type Item } from '../shared/types';
import { ignore, isRefused, needsConsent, Problem, statusOf, timeIsUp, within, type Visit } from './shared';

/** The invented owner of a sample item. */
export const OWNER_PROPERTY = 'blast-radius-sample-owner';

/** The app's own name for its link to a page, so Undo can only remove what the app added. */
export const ownLinkId = (pageId: string): string => 'blast-radius-page-' + pageId;

export interface Page {
  decision: Decision;
  storage: string;
  /** https://example.atlassian.net */
  site: string;
  spaceKey: string | null;
}
export interface Entry {
  item: Item;
  text: string;
}

const day = (date: string): string =>
  new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const updatedOn = (date: string | undefined): string => (date ? 'Updated ' + day(date) : '');

export async function readPage({ products }: Visit, pageId: string): Promise<Page> {
  let page;
  let sample;
  try {
    [page, sample] = await Promise.all([
      products.confluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`),
      products.store.get<{ page?: { id: string } }>(keys.sample),
    ]);
  } catch (error) {
    if (isRefused(error)) throw new Problem('no_access', 'You cannot open this page in Confluence. Ask its owner for access.');
    throw error;
  }
  const isSample = sample?.page?.id === pageId;
  const { title, meta } = isSample ? SAMPLE_RESULT.decision : { title: page.title, meta: updatedOn(page.version.createdAt) };
  return {
    decision: { pageId, title, url: page._links.base + page._links.webui, meta, version: page.version.number, isSample },
    storage: page.body?.storage?.value ?? '',
    site: new URL(page._links.base).origin,
    spaceKey: page._links.webui.match(/\/spaces\/([^/]+)\//)?.[1] ?? null,
  };
}

/** Whether this person can use Jira through the app. */
export async function jiraConnected({ products }: Visit): Promise<boolean> {
  if (!products.jiraInstalled()) return false;
  try {
    await products.jira(route`/rest/api/3/project/search?maxResults=1`);
    return true;
  } catch (error) {
    if (needsConsent(error)) throw error;
    return !isRefused(error);
  }
}

const newItem = (item: Pick<Item, 'id' | 'kind' | 'key' | 'title' | 'url' | 'owner' | 'status' | 'source'>): Item => ({
  ...item,
  state: 'waiting',
  impact: 'review',
  confidence: 'low',
  evidence: [],
  reason: '',
  answer: null,
});

const FIELDS = ['summary', 'description', 'status', 'assignee'];

const ticketEntry = (issue: any, site: string, source: Item['source'], isSample: boolean): Entry => ({
  item: newItem({
    id: 'jira:' + issue.id,
    kind: 'jira',
    key: issue.key,
    title: issue.fields.summary,
    url: site + '/browse/' + issue.key,
    owner: (isSample && issue.properties?.[OWNER_PROPERTY]?.name) || (issue.fields.assignee?.displayName ?? null),
    status: issue.fields.status?.name ?? null,
    source,
  }),
  text: (issue.fields.summary + '\n' + adfToText(issue.fields.description)).slice(0, TEXT_LIMIT),
});

/** Ids only, so a long answer stays small. */
export async function searchTicketIds({ products }: Visit, jql: string): Promise<string[]> {
  const body = { jql, maxResults: 300, fields: ['id'] };
  const { issues = [] } = await products.jira(route`/rest/api/3/search/jql`, { method: 'POST', body });
  return issues.map((issue: any) => String(issue.id));
}

/** Missing tickets and tickets this person may not see are left out. */
export async function readTickets({ products }: Visit, idsOrKeys: string[]): Promise<any[]> {
  if (!idsOrKeys.length) return [];
  const body = { issueIdsOrKeys: idsOrKeys.slice(0, 100), fields: FIELDS, properties: [OWNER_PROPERTY] };
  return (await products.jira(route`/rest/api/3/issue/bulkfetch`, { method: 'POST', body })).issues ?? [];
}

async function searchByRemoteLink(visit: Visit, globalIds: string[]): Promise<string[]> {
  try {
    return await searchTicketIds(visit, remoteLinkJql(globalIds, 'issuesWithRemoteLinksByGlobalId'));
  } catch (error) {
    if (statusOf(error) !== 400) throw error;
    // Jira is renaming "issue" to "work item" in its query language.
    return searchTicketIds(visit, remoteLinkJql(globalIds, 'workItemsWithRemoteLinksByGlobalId'));
  }
}

/**
 * Jira names a link to a Confluence page "appId=<id>&pageId=<id>". No API tells the app id,
 * so it is read once from a ticket that has such a link to this site, then remembered.
 */
async function learnConfluenceAppId({ products }: Visit, links: any[], site: string): Promise<string | null> {
  for (const link of links) {
    const appId = link?.globalId?.match(/^appId=([\w-]+)&pageId=\d+$/)?.[1];
    if (appId && link.application?.type === 'com.atlassian.confluence' && link.object?.url?.startsWith(site + '/')) {
      await products.store.set(keys.confluenceAppId, appId);
      return appId;
    }
  }
  return null;
}

const readLinks = async ({ products }: Visit, ticketId: string): Promise<any[]> => (await products.jira(route`/rest/api/3/issue/${ticketId}/remotelink`)) ?? [];

const confluenceLink = (appId: string, pageId: string) => 'appId=' + appId + '&pageId=' + pageId;

/** Whether a link or a description holds the address of the page. */
const namesPage = (value: unknown, pageId: string): boolean => new RegExp('(/pages/|pageId=)' + pageId + '(?!\\d)').test(JSON.stringify(value ?? ''));

/**
 * Jira finds a link only by its exact name, and its text search misses addresses.
 * So each ticket that looks like nobody linked it is asked for its links before we say so.
 */
async function askForLinks(visit: Visit, page: Page, tickets: any[]): Promise<{ linkedIds: string[]; more: string[] }> {
  const { pageId } = page.decision;
  const linkedIds = tickets.filter(({ fields }) => namesPage(fields.description, pageId)).map(({ id }) => String(id));
  const links: any[] = [];
  const readAll = eachQuietly(tickets.map(({ id }) => String(id)), async (id) => {
    const found = await readLinks(visit, id);
    links.push(...found);
    if (found.some((link) => namesPage(link, pageId))) linkedIds.push(id);
  });
  await within(Math.min(GRAPH_TIME, 21_000 - (Date.now() - visit.startedAt)), readAll).catch(ignore);
  if (await visit.products.store.get(keys.confluenceAppId)) return { linkedIds, more: [] };
  const learned = await learnConfluenceAppId(visit, links, page.site);
  return { linkedIds, more: learned && !timeIsUp(visit) ? await searchByRemoteLink(visit, [confluenceLink(learned, pageId)]) : [] };
}

async function linkedTicketIds(visit: Visit, page: Page, keysInBody: string[]): Promise<string[]> {
  const { pageId } = page.decision;
  const known = await visit.products.store.get<string>(keys.confluenceAppId);
  const [inBody, mentions, remote] = await Promise.all([
    readTickets(visit, keysInBody).then((tickets) => tickets.map(({ id }) => String(id))),
    searchTicketIds(visit, mentionsPageJql(pageId)),
    searchByRemoteLink(visit, [ownLinkId(pageId), ...(known ? [confluenceLink(known, pageId)] : [])]),
  ]);
  const ids = [...inBody, ...remote, ...mentions];
  if (known) return ids;
  const links = await Promise.all(ids.slice(0, 5).map((id) => readLinks(visit, id).catch(ignore)));
  const learned = await learnConfluenceAppId(visit, links.flat(), page.site);
  return learned ? [...ids, ...(await searchByRemoteLink(visit, [confluenceLink(learned, pageId)]))] : ids;
}

/** The graph is a bonus: a slow answer must not stop the check. */
const GRAPH_TIME = 5_000;

const pageAri = (visit: Visit, pageId: string): string => 'ari:cloud:confluence:' + visit.cloudId + ':page/' + pageId;

async function graphLinkedPageIds(visit: Visit, pageId: string): Promise<string[]> {
  const query = `query blastradius_linkedPages($id: ID!, $after: String) {
  confluencePageLinkedConfluencePages(id: $id, first: 25, after: $after) {
    edges { node { ... on ConfluencePage { pageId } } }
    pageInfo { hasNextPage endCursor }
  }
}`;
  const ids: string[] = [];
  const readAll = async () => {
    let after: string | undefined;
    do {
      const data = await visit.products.graph('blastradius_linkedPages', query, { id: pageAri(visit, pageId), ...(after ? { after } : {}) });
      const { edges, pageInfo } = data.confluencePageLinkedConfluencePages;
      ids.push(...edges.map((edge: any) => edge.node?.pageId).filter(Boolean).map(String));
      after = pageInfo.hasNextPage ? pageInfo.endCursor : undefined;
    } while (after && ids.length < ITEM_LIMIT);
  };
  // Without the graph, the links in the page body still count.
  await within(GRAPH_TIME, readAll()).catch(ignore);
  return ids;
}

async function graphPageOwners(visit: Visit, pageIds: string[]): Promise<Record<string, string>> {
  const owners: Record<string, string> = {};
  const query = `query blastradius_pageOwner($id: ID!) {
  confluencePageOwners(id: $id, first: 1) { edges { node { ... on AtlassianUser { name } } } }
}`;
  const readAll = eachQuietly(pageIds, async (pageId) => {
    const data = await visit.products.graph('blastradius_pageOwner', query, { id: pageAri(visit, pageId) });
    const name = data.confluencePageOwners.edges[0]?.node?.name;
    if (name) owners[pageId] = name;
  });
  await within(GRAPH_TIME, readAll).catch(ignore);
  return owners;
}

async function samplePageOwners({ products }: Visit, pageIds: string[]): Promise<Record<string, string>> {
  const owners: Record<string, string> = {};
  await eachQuietly(pageIds, async (pageId) => {
    const found = await products.confluence(route`/wiki/api/v2/pages/${pageId}/properties?key=${OWNER_PROPERTY}`);
    const name = found.results[0]?.value?.name;
    if (name) owners[pageId] = name;
  });
  return owners;
}

/** An unknown owner is shown as no owner, so one failure does not stop the rest. */
const eachQuietly = (ids: string[], work: (id: string) => Promise<void>) => Promise.all(ids.map((id) => work(id).catch(ignore)));

const shortName = (title: string): string => (title.length <= 18 ? title : title.slice(0, 18).replace(/\s+\S*$/, '') + '…');

export async function readPages({ products }: Visit, ids: string[]): Promise<any[]> {
  if (!ids.length) return [];
  const wanted = ids.slice(0, 100);
  const path = route`/wiki/api/v2/pages?id=${wanted.join(',')}&status=current&body-format=storage&limit=${wanted.length}`;
  return (await products.confluence(path)).results;
}

async function linkedPageIds(visit: Visit, page: Page, links: ReturnType<typeof pageLinks>): Promise<string[]> {
  const { pageId } = page.decision;
  const titles = links.pageTitles.slice(0, 25).flatMap(({ title, space }) => {
    const key = space ?? page.spaceKey;
    return key ? [{ title, space: key }] : [];
  });
  const [fromGraph, byTitle] = await Promise.all([
    graphLinkedPageIds(visit, pageId),
    titles.length
      ? visit.products.confluence(route`/wiki/rest/api/content/search?cql=${pagesByTitleCql(titles)}&limit=50`).then((found) => found.results)
      : [],
  ]);
  return [...links.pageIds, ...byTitle.map((found: any) => String(found.id)), ...fromGraph].filter((id) => id !== pageId);
}

const pageEntry = (linked: any, site: string, owner: string | undefined): Entry => ({
  item: newItem({
    id: 'page:' + linked.id,
    kind: 'page',
    key: shortName(linked.title),
    title: linked.title,
    url: site + '/wiki' + linked._links.webui,
    owner: owner ?? null,
    status: null,
    source: 'linked',
  }),
  text: (linked.title + '\n' + storageToText(linked.body?.storage?.value ?? '')).slice(0, TEXT_LIMIT),
});

/** The rest of the 25 seconds is for saving the run. */
const SCOUT_END = 18_000;

/** Lets AI look at recent tickets that have neither a link nor a keyword, because people describe the same thing in other words. */
async function scout(visit: Visit, pageId: string, sentences: string[], projects: string[], known: Set<string>): Promise<{ picked: any[]; scanned: number | null }> {
  const look = async () => {
    const ids = (await searchTicketIds(visit, recentJql(projects))).filter((id) => !known.has('jira:' + id));
    const tickets = await readTickets(visit, ids.slice(0, SCOUT_LIMIT));
    if (!tickets.length) return { picked: [], scanned: 0 };
    const texts = tickets.map((issue) => ticketEntry(issue, '', 'found', false).text);
    const picks = readPicks(await visit.products.chat(buildScoutPrompt(sentences.map((text, i) => ({ id: LETTERS[i]!, text })), texts)), tickets.length);
    if (!picks) throw new Error('No usable answer');
    return { picked: tickets.filter(({ fields }, i) => picks.includes(i) || namesPage(fields.description, pageId)), scanned: tickets.length };
  };
  try {
    return await within(SCOUT_END - (Date.now() - visit.startedAt), look());
  } catch (error) {
    ignore(error);
    // Never the message: it can hold text from a ticket.
    console.error('Looking through recent tickets failed', statusOf(error));
    return { picked: [], scanned: null };
  }
}

/** What may rely on the decision: what people linked first, then what nobody linked. Text is loaded only for the items we keep. */
export async function findItems(visit: Visit, page: Page, sentences: string[], answers: Answers): Promise<{ entries: Entry[]; ruledOut: Item[]; found: number; scanned?: number | null }> {
  const links = pageLinks(page.storage, page.site);
  const words = keywords(sentences);
  const [ticketIds, pageIds, candidateIds] = await Promise.all([
    linkedTicketIds(visit, page, links.tickets),
    linkedPageIds(visit, page, links),
    words.length ? searchTicketIds(visit, candidatesJql(words)) : [],
  ]);
  const candidates = candidateIds.map((id) => 'jira:' + id);
  const linked = new Set([
    ...ticketIds.map((id) => 'jira:' + id),
    ...pageIds.map((id) => 'page:' + id),
  ]);
  const answeredAs = (answer: Item['answer']) => Object.keys(answers).filter((id) => answers[id] === answer);
  // Jira's search can lag behind a link that was just added.
  const unlinked = [...new Set([...answeredAs('linked'), ...candidates])].filter((id) => !linked.has(id) && answers[id] !== 'not_related');
  const all = [...linked, ...unlinked];
  const kept = all.slice(0, ITEM_LIMIT);

  const keptIds = (kind: Item['kind']) => kept.filter((id) => id.startsWith(kind + ':')).map((id) => id.slice(5));
  const [tickets, pages, out] = await Promise.all([
    readTickets(visit, keptIds('jira')),
    readPages(visit, keptIds('page')),
    readTickets(visit, answeredAs('not_related').map((id) => id.slice(5))),
  ]);
  const { isSample } = page.decision;
  const projects = tickets.filter(({ id }) => linked.has('jira:' + id)).map(({ key }) => key.replace(/-\d+$/, ''));
  const known = new Set([...all, ...Object.keys(answers)]);
  const [owners, { picked, scanned }] = await Promise.all([
    (isSample ? samplePageOwners : graphPageOwners)(visit, pages.map(({ id }) => String(id))),
    // Without room for more items, looking for them would only cost money.
    linked.size < ITEM_LIMIT ? scout(visit, page.decision.pageId, sentences, [...new Set<string>(projects)].slice(0, 20), known) : { picked: [], scanned: undefined },
  ]);
  const asked = await askForLinks(visit, page, [...tickets.filter(({ id }) => !linked.has('jira:' + id)), ...picked]);
  const read = new Set([...tickets, ...picked].map(({ id }) => String(id)));
  const more = await readTickets(visit, asked.more.filter((id) => !read.has(id) && !linked.has('jira:' + id)));
  for (const id of [...asked.linkedIds, ...asked.more]) linked.add('jira:' + id);
  const loaded = new Map(
    [
      ...[...tickets, ...picked, ...more].map((issue) => ticketEntry(issue, page.site, linked.has('jira:' + issue.id) ? 'linked' : 'found', isSample)),
      ...pages.map((found) => pageEntry(found, page.site, owners[found.id])),
    ].map((entry) => [entry.item.id, entry]),
  );
  // A ticket linked from here stays one of AI's finds, so it can still be unlinked here.
  for (const id of answeredAs('linked')) {
    const entry = loaded.get(id);
    if (entry) entry.item = { ...entry.item, source: 'found', answer: 'linked' };
  }
  const load = (ids: string[]) => ids.flatMap((id) => loaded.get(id) ?? []);
  const ofTickets = (list: any[]) => list.map(({ id }) => 'jira:' + id);
  // AI chose its picks by their meaning, so they go before the ones that only share a word.
  const order = [...kept.filter((id) => linked.has(id)), ...ofTickets(more), ...ofTickets(picked), ...kept.filter((id) => !linked.has(id))];
  const entries = load(order.sort((a, b) => Number(linked.has(b)) - Number(linked.has(a)))).slice(0, ITEM_LIMIT);
  // What this person cannot open does not count.
  const ruledOut = out.map((issue): Item => ({ ...ticketEntry(issue, page.site, 'found', isSample).item, answer: 'not_related' }));
  return { entries, ruledOut, found: all.length + picked.length + more.length - (kept.length - load(kept).length), scanned };
}
