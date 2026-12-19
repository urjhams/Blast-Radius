import { route } from '@forge/api';
import { TEXT_LIMIT } from '../core/judge';
import { keys } from '../core/keys';
import { pageLinks } from '../core/links';
import { ITEM_LIMIT, type Answers } from '../core/result';
import { candidatesJql, keywords, mentionsPageJql, pagesByTitleCql, remoteLinkJql } from '../core/search';
import { adfToText, storageToText } from '../core/text';
import { SAMPLE_RESULT } from '../shared/sample';
import type { Decision, Item } from '../shared/types';
import { ignore, isRefused, needsConsent, Problem, statusOf, within, type Visit } from './shared';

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
async function learnConfluenceAppId({ products }: Visit, ticketIds: string[], site: string): Promise<string | null> {
  const links = await Promise.all(
    ticketIds.slice(0, 5).map((id) => products.jira(route`/rest/api/3/issue/${id}/remotelink`).catch(ignore)),
  );
  for (const link of links.flat()) {
    const appId = link?.globalId?.match(/^appId=([\w-]+)&pageId=\d+$/)?.[1];
    if (appId && link.application?.type === 'com.atlassian.confluence' && link.object?.url?.startsWith(site + '/')) {
      await products.store.set(keys.confluenceAppId, appId);
      return appId;
    }
  }
  return null;
}

async function linkedTicketIds(visit: Visit, page: Page, keysInBody: string[]): Promise<string[]> {
  const { pageId } = page.decision;
  const confluenceLink = (appId: string) => 'appId=' + appId + '&pageId=' + pageId;
  const known = await visit.products.store.get<string>(keys.confluenceAppId);
  const [inBody, mentions, remote] = await Promise.all([
    readTickets(visit, keysInBody).then((tickets) => tickets.map(({ id }) => String(id))),
    searchTicketIds(visit, mentionsPageJql(pageId)),
    searchByRemoteLink(visit, [ownLinkId(pageId), ...(known ? [confluenceLink(known)] : [])]),
  ]);
  const ids = [...inBody, ...remote, ...mentions];
  const learned = known ? null : await learnConfluenceAppId(visit, ids, page.site);
  return learned ? [...ids, ...(await searchByRemoteLink(visit, [confluenceLink(learned)]))] : ids;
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

/** What may rely on the decision: what people linked first, then what nobody linked. Text is loaded only for the items we keep. */
export async function findItems(visit: Visit, page: Page, sentences: string[], answers: Answers): Promise<{ entries: Entry[]; found: number }> {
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
    // Jira's search can lag behind a link that was just added.
    ...candidates.filter((id) => answers[id] === 'linked'),
  ]);
  const unlinked = candidates.filter((id) => !linked.has(id) && answers[id] !== 'not_related');
  const all = [...linked, ...unlinked];
  const kept = all.slice(0, ITEM_LIMIT);

  const keptIds = (kind: Item['kind']) => kept.filter((id) => id.startsWith(kind + ':')).map((id) => id.slice(5));
  const [tickets, pages] = await Promise.all([readTickets(visit, keptIds('jira')), readPages(visit, keptIds('page'))]);
  const { isSample } = page.decision;
  const owners = await (isSample ? samplePageOwners : graphPageOwners)(visit, pages.map(({ id }) => String(id)));
  const loaded = new Map(
    [
      ...tickets.map((issue) => ticketEntry(issue, page.site, linked.has('jira:' + issue.id) ? 'linked' : 'found', isSample)),
      ...pages.map((found) => pageEntry(found, page.site, owners[found.id])),
    ].map((entry) => [entry.item.id, entry]),
  );
  const entries = kept.flatMap((id) => loaded.get(id) ?? []);
  // What this person cannot open does not count.
  return { entries, found: all.length - (kept.length - entries.length) };
}
