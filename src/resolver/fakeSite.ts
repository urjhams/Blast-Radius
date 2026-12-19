// A small Jira, Confluence, Teamwork Graph, model and storage in memory, for tests only.
import { adfToText } from '../core/text';
import type { Products } from './products';
import { RequestFailed } from './shared';

export const SITE = 'https://a.atlassian.net';

interface Ticket {
  id: string;
  key: string;
  project: string;
  labels: string[];
  fields: { summary: string; description: unknown; status: { name: string }; assignee: { displayName: string } | null };
  properties: Record<string, unknown>;
  links: { globalId: string; application?: { type?: string }; object: { url: string; title?: string } }[];
  comments: string[];
}
interface FakePage {
  id: string;
  title: string;
  storage: string;
  version: number;
  labels: string[];
  properties: { key: string; value: unknown }[];
  comments: string[];
}

export function fakeSite() {
  const tickets: Ticket[] = [];
  const pages: FakePage[] = [];
  const stored = new Map<string, unknown>();
  let nextId = 10_000;

  const site = {
    tickets,
    pages,
    stored,
    /** Every change to Jira and Confluence, such as "POST /rest/api/3/issue/1/comment". */
    changes: [] as string[],
    searches: [] as string[],
    prompts: [] as any[],
    jiraInstalled: true,
    graphFails: false,
    linkedInGraph: [] as string[],
    /** Return a status to refuse a request. */
    refuse: (_request: string): number | undefined => undefined,
    /** The numbers of the recent tickets AI wants to read in full. Throw to fail. */
    scout: (_content: { tickets: { ticket: number; text: string }[] }): unknown => [],
    /** The arguments of the model's tool call. Throw to fail. */
    model: (_content: { sentences: { letter: string; text: string }[]; items: { item: number; text: string }[] }): unknown => ({}),

    addTicket(key: string, summary: string, text: string, owner: string | null = null) {
      const description = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] };
      const fields = { summary, description, status: { name: 'To Do' }, assignee: owner ? { displayName: owner } : null };
      const ticket: Ticket = { id: String(nextId++), key, project: '10', labels: [], fields, properties: {}, links: [], comments: [] };
      tickets.push(ticket);
      return ticket;
    },
    addPage(title: string, storage: string) {
      const page: FakePage = { id: String(nextId++), title, storage, version: 1, labels: [], properties: [], comments: [] };
      pages.push(page);
      return page;
    },
  };

  const one = <T>(found: T | undefined): T => {
    if (!found) throw new RequestFailed(404);
    return found;
  };
  const links = (page: FakePage) => ({ webui: '/spaces/ENG/pages/' + page.id + '/x', base: SITE + '/wiki' });
  const showPage = (page: FakePage) => ({
    id: page.id,
    title: page.title,
    version: { number: page.version, createdAt: '2026-03-12T10:00:00.000Z' },
    body: { storage: { value: page.storage } },
    _links: links(page),
  });

  function search(jql: string): Ticket[] {
    site.searches.push(jql);
    const globalIds = jql.match(/RemoteLinksByGlobalId\((.*)\) ORDER/)?.[1];
    if (globalIds) return tickets.filter(({ links: all }) => all.some(({ globalId }) => globalIds.includes('"' + globalId + '"')));
    const [, project, label] = jql.match(/^project = (\d+) AND labels = "(.*)"$/) ?? [];
    if (label) return tickets.filter((ticket) => ticket.project === project && ticket.labels.includes(label));
    if (/^(project in|updated)/.test(jql)) return tickets.filter(({ key }) => !jql.startsWith('project') || jql.includes('"' + key.replace(/-\d+$/, '') + '"'));
    const phrases = [...jql.matchAll(/text ~ "\\"(.*?)\\""/g)].map((match) => match[1]!.toLowerCase());
    return tickets.filter(({ fields }) => {
      const text = (fields.summary + ' ' + adfToText(fields.description)).toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, ' ');
      return phrases.some((words) => text.includes(words));
    });
  }

  function jira(method: string, url: URL, body: any): unknown {
    const path = url.pathname.replace('/rest/api/3/', '');
    const ticket = () => one(tickets.find(({ id, key }) => [id, key].includes(path.split('/')[1]!)));
    if (path === 'project/search') return { values: [{ id: '10', name: 'Payments' }, { id: '13', name: 'Create only' }] };
    if (path === 'permissions/project') return { projects: [{ id: 10, key: 'PAY' }] };
    if (path === 'search/jql') return { issues: search(body.jql).slice(0, body.maxResults).map((found) => (String(body.fields) === 'id' ? { id: found.id } : found)) };
    if (path === 'issue/bulkfetch') return { issues: tickets.filter(({ id, key }) => body.issueIdsOrKeys.some((wanted: string) => [id, key].includes(wanted))) };
    if (/^issue\/createmeta\/\w+\/issuetypes$/.test(path)) return { issueTypes: [{ id: '1', name: 'Subtask', subtask: true }, { id: '2', name: 'Task', subtask: false }] };
    if (path === 'issue' || path === 'issue/bulk') {
      const created = (body.issueUpdates ?? [body]).map(({ fields, properties = [] }: any) => {
        const added = site.addTicket('KAN-' + (tickets.length + 1), fields.summary, '');
        added.fields.description = fields.description;
        added.project = fields.project.id ?? added.project;
        added.labels = fields.labels ?? [];
        added.properties = Object.fromEntries(properties.map(({ key, value }: any) => [key, value]));
        return { id: added.id, key: added.key };
      });
      return path === 'issue' ? created[0] : { issues: created, errors: [] };
    }
    if (path.endsWith('/comment')) return { id: String(ticket().comments.push(adfToText(body.body))) };
    if (path.endsWith('/remotelink')) {
      const { links: all } = ticket();
      if (method === 'GET') return all;
      const at = all.findIndex(({ globalId }) => globalId === (body?.globalId ?? url.searchParams.get('globalId')));
      if (method === 'POST') return void (at < 0 ? all.push(body) : all.splice(at, 1, body));
      one(all[at]);
      return void all.splice(at, 1);
    }
    if (method === 'DELETE') return void tickets.splice(tickets.indexOf(ticket()), 1);
    throw new Error('The fake Jira does not know ' + method + ' ' + path);
  }

  function confluence(method: string, url: URL, body: any): unknown {
    const path = url.pathname;
    const page = () => one(pages.find(({ id }) => path.split('/').includes(id)));
    if (path === '/wiki/api/v2/spaces') return { results: [{ id: '20', name: 'Engineering' }] };
    if (path === '/wiki/rest/api/content/search') {
      const cql = url.searchParams.get('cql')!;
      site.searches.push(cql);
      const results = pages.filter(({ title, labels }) => cql.includes('title = "' + title + '"') || (cql.includes('label = "decision"') && labels.includes('decision')));
      return { results: results.map((found) => ({ ...showPage(found), version: { number: found.version, when: '2026-03-12T10:00:00.000Z' } })), _links: { base: SITE + '/wiki' } };
    }
    if (path === '/wiki/api/v2/pages' && method === 'GET') {
      const ids = url.searchParams.get('id')!.split(',');
      return { results: pages.filter(({ id }) => ids.includes(id)).map(showPage) };
    }
    if (path === '/wiki/api/v2/pages') {
      if (pages.some(({ title }) => title === body.title)) throw new RequestFailed(400);
      return showPage(site.addPage(body.title, body.body.value));
    }
    if (path === '/wiki/api/v2/footer-comments') {
      const target = one(pages.find(({ id }) => id === body.pageId));
      return { id: String(target.comments.push(adfToText(JSON.parse(body.body.value)))) };
    }
    if (path.endsWith('/label')) return void page().labels.push(...body.map(({ name }: any) => name));
    if (path.endsWith('/properties') && method === 'GET') return { results: page().properties.filter(({ key }) => key === url.searchParams.get('key')) };
    if (path.endsWith('/properties')) return void page().properties.push(body);
    if (method === 'DELETE') return void pages.splice(pages.indexOf(page()), 1);
    return showPage(page());
  }

  const answerWith =
    (product: typeof jira): Products['jira'] =>
    async (path, change) => {
      const method = change?.method ?? 'GET';
      const url = new URL(path.value, SITE);
      const status = site.refuse(method + ' ' + path.value);
      if (status) throw new RequestFailed(status);
      const reads = method === 'GET' || /\/(search\/jql|bulkfetch|permissions\/project)$/.test(url.pathname);
      if (!reads) site.changes.push(method + ' ' + url.pathname);
      return structuredClone(product(method, url, change?.body));
    };

  const products: Products = {
    jiraInstalled: () => site.jiraInstalled,
    jira: answerWith(jira),
    confluence: answerWith(confluence),
    graph: async (operationName, query) => {
      if (site.graphFails || !/^blastradius_\w+$/.test(operationName) || !query.includes('query ' + operationName)) throw new Error('graph');
      if (operationName === 'blastradius_pageOwner') return { confluencePageOwners: { edges: [{ node: { name: 'Sara Lindqvist' } }] } };
      const edges = site.linkedInGraph.map((pageId) => ({ node: { pageId } }));
      return { confluencePageLinkedConfluencePages: { edges, pageInfo: { hasNextPage: false, endCursor: null } } };
    },
    chat: async (prompt) => {
      const content = JSON.parse(prompt.messages[1]!.content);
      const { name } = prompt.tool_choice.function;
      if (!content.tickets) site.prompts.push(prompt);
      const input = content.tickets ? { tickets: site.scout(content) } : site.model(content);
      return { choices: [{ finish_reason: 'tool_use', message: { role: 'assistant', tool_calls: [{ function: { name, arguments: input } }] } }] };
    },
    store: {
      get: async <T>(key: string) => structuredClone(stored.get(key)) as T | undefined,
      set: async (key, value) => void stored.set(key, structuredClone(value)),
      claim: async (key, value) => !stored.has(key) && !!stored.set(key, value),
      delete: async (key) => void stored.delete(key),
      list: async <T>(prefix: string) => [...stored].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ key, value: value as T })),
    },
  };
  return { site, products };
}
