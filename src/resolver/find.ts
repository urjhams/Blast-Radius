import { route } from '@forge/api';
import { TEXT_LIMIT } from '../core/judge';
import { keys } from '../core/keys';
import { pageLinks } from '../core/links';
import { ITEM_LIMIT, type Answers } from '../core/result';
import { candidatesJql, keywords, mentionsPageJql, pagesByTitleCql, remoteLinkJql } from '../core/search';
import { adfToText, storageToText } from '../core/text';
import { SAMPLE_RESULT } from '../shared/sample';
import type { Decision, Item } from '../shared/types';
import { isRefused, needsConsent, Problem, statusOf, type Visit } from './shared';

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

async function searchJira({ products }: Visit, jql: string, maxResults = 100): Promise<any[]> {
  const body = { jql, maxResults, fields: FIELDS, properties: [OWNER_PROPERTY] };
  return (await products.jira(route`/rest/api/3/search/jql`, { method: 'POST', body })).issues ?? [];
}

/** Missing tickets and tickets this person may not see are left out. */
export async function readTickets({ products }: Visit, idsOrKeys: string[]): Promise<any[]> {
  if (!idsOrKeys.length) return [];
  const body = { issueIdsOrKeys: idsOrKeys.slice(0, 100), fields: FIELDS, properties: [OWNER_PROPERTY] };
  return (await products.jira(route`/rest/api/3/issue/bulkfetch`, { method: 'POST', body })).issues ?? [];
}

async function searchByRemoteLink(visit: Visit, globalIds: string[]): Promise<any[]> {
  try {
    return await searchJira(visit, remoteLinkJql(globalIds, 'issuesWithRemoteLinksByGlobalId'));
  } catch (error) {
    if (statusOf(error) !== 400) throw error;
    // Jira is renaming "issue" to "work item" in its query language.
    return searchJira(visit, remoteLinkJql(globalIds, 'workItemsWithRemoteLinksByGlobalId'));
  }
}

/**
 * Jira names a link to a Confluence page "appId=<id>&pageId=<id>". No API tells the app id,
 * so it is read once from a ticket that has such a link to this site, then remembered.
 */
async function learnConfluenceAppId({ products }: Visit, tickets: any[], site: string): Promise<string | null> {
  const links = await Promise.all(
    tickets.slice(0, 5).map((issue) => products.jira(route`/rest/api/3/issue/${issue.id}/remotelink`).catch(() => [])),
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

async function linkedTickets(visit: Visit, page: Page, keysInBody: string[]): Promise<any[]> {
  const { pageId } = page.decision;
  const confluenceLink = (appId: string) => 'appId=' + appId + '&pageId=' + pageId;
  const known = await visit.products.store.get<string>(keys.confluenceAppId);
  const [inBody, mentions, remote] = await Promise.all([
    readTickets(visit, keysInBody),
    searchJira(visit, mentionsPageJql(pageId)),
    searchByRemoteLink(visit, [ownLinkId(pageId), ...(known ? [confluenceLink(known)] : [])]),
  ]);
  const tickets = [...inBody, ...remote, ...mentions];
  const learned = known ? null : await learnConfluenceAppId(visit, tickets, page.site);
  return learned ? [...tickets, ...(await searchByRemoteLink(visit, [confluenceLink(learned)]))] : tickets;
}

const pageAri = (visit: Visit, pageId: string): string => 'ari:cloud:confluence:' + visit.cloudId + ':page/' + pageId;

async function graphLinkedPageIds(visit: Visit, pageId: string): Promise<string[]> {
  const query = `query blastradius_linkedPages($id: ID!, $after: String) {
  confluencePageLinkedConfluencePages(id: $id, first: 25, after: $after) {
    edges { node { ... on ConfluencePage { pageId } } }
    pageInfo { hasNextPage endCursor }
  }
}`;
  const ids: string[] = [];
  let after: string | undefined;
  try {
    do {
      const data = await visit.products.graph('blastradius_linkedPages', query, { id: pageAri(visit, pageId), ...(after ? { after } : {}) });
      const { edges, pageInfo } = data.confluencePageLinkedConfluencePages;
      ids.push(...edges.map((edge: any) => edge.node?.pageId).filter(Boolean).map(String));
      after = pageInfo.hasNextPage ? pageInfo.endCursor : undefined;
    } while (after && ids.length < ITEM_LIMIT);
  } catch {
    // The links in the page body still count.
  }
  return ids;
}

async function graphPageOwners(visit: Visit, pageIds: string[]): Promise<Record<string, string>> {
  const owners: Record<string, string> = {};
  const query = `query blastradius_pageOwner($id: ID!) {
  confluencePageOwners(id: $id, first: 1) { edges { node { ... on AtlassianUser { name } } } }
}`;
  await eachQuietly(pageIds, async (pageId) => {
    const data = await visit.products.graph('blastradius_pageOwner', query, { id: pageAri(visit, pageId) });
    const name = data.confluencePageOwners.edges[0]?.node?.name;
    if (name) owners[pageId] = name;
  });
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
const eachQuietly = (ids: string[], work: (id: string) => Promise<void>) => Promise.all(ids.map((id) => work(id).catch(() => undefined)));

const shortName = (title: string): string => (title.length <= 18 ? title : title.slice(0, 18).replace(/\s+\S*$/, '') + '…');

export async function readPages({ products }: Visit, ids: string[]): Promise<any[]> {
  if (!ids.length) return [];
  const wanted = ids.slice(0, 100);
  const path = route`/wiki/api/v2/pages?id=${wanted.join(',')}&status=current&body-format=storage&limit=${wanted.length}`;
  return (await products.confluence(path)).results;
}

async function linkedPages(visit: Visit, page: Page, links: ReturnType<typeof pageLinks>): Promise<Entry[]> {
  const { pageId, isSample } = page.decision;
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
  const ids = new Set([...links.pageIds, ...byTitle.map((found: any) => String(found.id)), ...fromGraph]);
  ids.delete(pageId);
  const pages = await readPages(visit, [...ids]);
  const found = pages.map((linked) => String(linked.id));
  const owners = await (isSample ? samplePageOwners(visit, found) : graphPageOwners(visit, found));
  return pages.map((linked) => ({
    item: newItem({
      id: 'page:' + linked.id,
      kind: 'page',
      key: shortName(linked.title),
      title: linked.title,
      url: page.site + '/wiki' + linked._links.webui,
      owner: owners[linked.id] ?? null,
      status: null,
      source: 'linked',
    }),
    text: (linked.title + '\n' + storageToText(linked.body?.storage?.value ?? '')).slice(0, TEXT_LIMIT),
  }));
}

/** Everything that may rely on the decision: what people linked first, then what nobody linked. */
export async function findItems(visit: Visit, page: Page, sentences: string[], answers: Answers): Promise<Entry[]> {
  const links = pageLinks(page.storage, page.site);
  const words = keywords(sentences);
  const [tickets, pages, candidates] = await Promise.all([
    linkedTickets(visit, page, links.tickets),
    linkedPages(visit, page, links),
    words.length ? searchJira(visit, candidatesJql(words), ITEM_LIMIT) : [],
  ]);
  const { isSample } = page.decision;
  const entries = [
    ...tickets.map((issue) => ticketEntry(issue, page.site, 'linked', isSample)),
    ...pages,
    ...candidates.map((issue) => {
      // Jira's search can lag behind a link that was just added.
      const source = answers['jira:' + issue.id] === 'linked' ? 'linked' : 'found';
      return ticketEntry(issue, page.site, source, isSample);
    }),
  ];
  const unique = new Map<string, Entry>();
  for (const entry of entries) {
    const unwanted = entry.item.source === 'found' && answers[entry.item.id] === 'not_related';
    if (!unique.has(entry.item.id) && !unwanted) unique.set(entry.item.id, entry);
  }
  const isFound = ({ item }: Entry) => Number(item.source === 'found');
  return [...unique.values()].sort((a, b) => isFound(a) - isFound(b));
}
