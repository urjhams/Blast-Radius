import { route } from '@forge/api';
import { keys } from '../core/keys';
import { textToAdf } from '../core/text';
import { SAMPLE_ITEMS, SAMPLE_LABEL, SAMPLE_RESULT, SAMPLE_SENTENCES } from '../shared/sample';
import type { Item, Letter, Result } from '../shared/types';
import { ownLinkId, OWNER_PROPERTY, readPages, readTickets } from './find';
import { eachOf, isRefused, Problem, statusOf, timeIsUp, type Visit } from './shared';

/**
 * What the app created, saved after every step. When a call runs out of time, the next
 * createSample or removeSample call goes on from here.
 */
interface Sample {
  account: string;
  projectId: string;
  spaceId: string;
  /** By position in SAMPLE_ITEMS. */
  tickets: Record<number, { id: string; key: string }>;
  pages: Record<number, { id: string; url: string; ready: boolean }>;
  page?: { id: string; url: string; version: number; ready: boolean };
  /** Positions of the tickets that are linked to the page. */
  linked: number[];
  done: boolean;
}

const positions = SAMPLE_ITEMS.map((_, i) => i);
const ticketPositions = positions.filter((i) => SAMPLE_ITEMS[i]!.kind === 'jira');
const pagePositions = positions.filter((i) => SAMPLE_ITEMS[i]!.kind === 'page');

// Gives the search for tickets nobody linked the same words a real ticket would have.
const CONTEXT: Partial<Record<Letter, string>> = {
  A: 'Our events live in Postgres today.',
  B: 'Consumers are woken up with LISTEN/NOTIFY.',
  C: 'We keep 13 months of events.',
  D: 'Event payloads are JSONB.',
};
const lines = ({ evidence }: Item): string[] => [
  CONTEXT[evidence[0]!.sentence]!,
  ...evidence.map(({ quote }) => quote),
  'Sample data, made by Blast Radius.',
];

const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const paragraph = (text: string): string => '<p>' + escapeHtml(text) + '</p>';
const sampleTitle = (title: string): string => title + ' (sample)';

const read = ({ products }: Visit) => products.store.get<Sample>(keys.sample);
const save = ({ products }: Visit, sample: Sample) => products.store.set(keys.sample, sample);

function stopWhenTimeIsUp(visit: Visit) {
  if (timeIsUp(visit)) throw new Problem('unknown', 'The sample is not finished yet. Press Create sample decision again to go on.');
}

async function createTickets(visit: Visit, sample: Sample) {
  const { products } = visit;
  const missing = ticketPositions.filter((i) => !sample.tickets[i]);
  if (!missing.length) return;
  const refused = new Problem('bad_input', 'Jira did not accept the sample tickets in this project. Pick another project.');
  const { issueTypes } = await products.jira(route`/rest/api/3/issue/createmeta/${sample.projectId}/issuetypes`);
  const usable = issueTypes.filter((type: any) => !type.subtask);
  const type = usable.find((candidate: any) => candidate.name === 'Task') ?? usable[0];
  if (!type) throw refused;

  const issueUpdates = missing.map((i) => {
    const item = SAMPLE_ITEMS[i]!;
    return {
      fields: {
        project: { id: sample.projectId },
        issuetype: { id: type.id },
        summary: item.title,
        labels: [SAMPLE_LABEL],
        description: textToAdf(lines(item).join('\n')),
      },
      properties: [{ key: OWNER_PROPERTY, value: { name: item.owner } }],
    };
  });
  let created;
  try {
    created = await products.jira(route`/rest/api/3/issue/bulk`, { method: 'POST', body: { issueUpdates } });
  } catch (error) {
    throw statusOf(error) === 400 ? refused : error;
  }
  const failed = new Set((created.errors ?? []).map((error: any) => error.failedElementNumber));
  missing.filter((_, n) => !failed.has(n)).forEach((i, n) => {
    const { id, key } = created.issues[n];
    sample.tickets[i] = { id, key };
  });
  await save(visit, sample);
  if (failed.size) throw refused;
}

async function createPage({ products }: Visit, sample: Sample, title: string, storage: string) {
  const body = { spaceId: sample.spaceId, status: 'current', title: sampleTitle(title), body: { representation: 'storage', value: storage } };
  try {
    const page = await products.confluence(route`/wiki/api/v2/pages`, { method: 'POST', body });
    return { id: String(page.id), url: page._links.base + page._links.webui, version: page.version.number as number, ready: false };
  } catch (error) {
    if (statusOf(error) !== 400) throw error;
    throw new Problem('bad_input', 'Confluence did not accept the page "' + sampleTitle(title) + '". If it already exists in this space, delete it or pick another space.');
  }
}

const addLabels = ({ products }: Visit, pageId: string, names: string[]) =>
  products.confluence(route`/wiki/rest/api/content/${pageId}/label`, {
    method: 'POST',
    body: names.map((name) => ({ prefix: 'global', name })),
  });

async function createPages(visit: Visit, sample: Sample) {
  try {
    await eachOf(visit, pagePositions.filter((i) => !sample.pages[i]?.ready), async (i) => {
      const item = SAMPLE_ITEMS[i]!;
      const page = (sample.pages[i] ??= await createPage(visit, sample, item.title, lines(item).map(paragraph).join('')));
      await addLabels(visit, page.id, [SAMPLE_LABEL]);
      const property = { key: OWNER_PROPERTY, value: { name: item.owner } };
      await visit.products
        .confluence(route`/wiki/api/v2/pages/${page.id}/properties`, { method: 'POST', body: property })
        .catch((error) => {
          // 409: an earlier call already set it.
          if (statusOf(error) !== 409) throw error;
        });
      page.ready = true;
    });
  } finally {
    await save(visit, sample);
  }
}

async function createDecisionPage(visit: Visit, sample: Sample) {
  if (!sample.page) {
    const links = pagePositions.map((i) => {
      const href = escapeHtml(sample.pages[i]!.url);
      return '<li><p><a href="' + href + '">' + escapeHtml(SAMPLE_ITEMS[i]!.title) + '</a></p></li>';
    });
    const storage =
      '<h2>Context</h2>' + paragraph('Sample data, made by Blast Radius. Every name and ticket is invented.') +
      '<h2>Decision</h2>' + paragraph(SAMPLE_SENTENCES.map(({ text }) => text).join(' ')) +
      '<h2>Related pages</h2><ul>' + links.join('') + '</ul>';
    sample.page = await createPage(visit, sample, 'ADR-012: ' + SAMPLE_RESULT.decision.title, storage);
    await save(visit, sample);
  }
  if (!sample.page.ready) {
    await addLabels(visit, sample.page.id, [SAMPLE_LABEL, 'decision']);
    sample.page.ready = true;
  }
}

export async function linkTicket({ products }: Visit, ticketId: string, page: { pageId: string; title: string; url: string }) {
  const body = {
    globalId: ownLinkId(page.pageId),
    application: { name: 'Confluence' },
    relationship: 'relies on',
    object: { url: page.url, title: page.title },
  };
  await products.jira(route`/rest/api/3/issue/${ticketId}/remotelink`, { method: 'POST', body });
}

async function linkTickets(visit: Visit, sample: Sample) {
  const { id, url } = sample.page!;
  const missing = ticketPositions.filter((i) => SAMPLE_ITEMS[i]!.source === 'linked' && !sample.linked.includes(i));
  try {
    await eachOf(visit, missing, async (i) => {
      await linkTicket(visit, sample.tickets[i]!.id, { pageId: id, url, title: 'ADR-012: ' + SAMPLE_RESULT.decision.title });
      sample.linked.push(i);
    });
  } finally {
    await save(visit, sample);
  }
}

export const sampleLink = async (visit: Visit) => {
  const sample = await read(visit);
  return sample?.done ? { url: sample.page!.url, items: SAMPLE_ITEMS.length } : null;
};

export async function createSample(visit: Visit, projectId: string, spaceId: string) {
  const existing = await sampleLink(visit);
  if (existing) return existing;
  const started = await read(visit);
  if (started && started.account !== visit.account) {
    throw new Problem('bad_input', 'Someone else on this site is creating the sample. Open this page again in a minute.');
  }
  const sample: Sample = started ?? { account: visit.account, projectId, spaceId, tickets: {}, pages: {}, linked: [], done: false };
  for (const step of [createTickets, createPages, createDecisionPage, linkTickets]) {
    await step(visit, sample);
    stopWhenTimeIsUp(visit);
  }
  sample.done = true;
  await save(visit, sample);
  return { url: sample.page!.url, items: SAMPLE_ITEMS.length };
}

export async function removeSample(visit: Visit): Promise<{ removed: number }> {
  const sample = await read(visit);
  if (!sample) return { removed: 0 };
  if (sample.account !== visit.account) {
    throw new Problem('no_access', 'Only the person who created the sample can remove it.');
  }
  let removed = 0;
  let refused = false;
  const remove = async (request: Promise<unknown>, forget: () => void) => {
    try {
      await request;
      removed++;
    } catch (error) {
      // 404: someone already deleted it.
      if (statusOf(error) !== 404) {
        refused = true;
        return;
      }
    }
    forget();
  };
  const { products } = visit;
  const deletePage = (id: string) => products.confluence(route`/wiki/api/v2/pages/${id}`, { method: 'DELETE' });
  await eachOf(visit, Object.entries(sample.pages), ([i, { id }]) => remove(deletePage(id), () => delete sample.pages[Number(i)]));
  await eachOf(visit, Object.entries(sample.tickets), ([i, { id }]) =>
    remove(products.jira(route`/rest/api/3/issue/${id}`, { method: 'DELETE' }), () => delete sample.tickets[Number(i)]),
  );
  // The decision page goes last, because it is what the home page shows.
  const isEmpty = !Object.keys(sample.pages).length && !Object.keys(sample.tickets).length;
  if (isEmpty && sample.page) await remove(deletePage(sample.page.id), () => delete sample.page);
  if (isEmpty && !sample.page) {
    await products.store.delete(keys.sample);
    return { removed };
  }
  await save(visit, sample);
  throw refused
    ? new Problem('no_access', 'Some sample items could not be deleted. Ask a project or space admin for permission to delete, then try again.')
    : new Problem('unknown', 'Some sample items are left. Press Remove sample again to go on.');
}

/** The recorded AI answer with the real tickets and pages, as far as this person can see them. Null when the page is not the sample. */
export async function savedSampleAnswer(visit: Visit, pageId: string): Promise<Result | null> {
  const sample = await read(visit);
  if (!sample?.done || sample.page?.id !== pageId) return null;
  const { origin } = new URL(sample.page.url);
  const [tickets, pages] = await Promise.all([
    readTickets(visit, Object.values(sample.tickets).map(({ id }) => id)).catch((error) => {
      if (isRefused(error)) return [];
      throw error;
    }),
    readPages(visit, Object.values(sample.pages).map(({ id }) => id)),
  ]);
  const items = SAMPLE_ITEMS.flatMap((item, i): Item[] => {
    if (item.kind === 'page') {
      const page = sample.pages[i];
      return page && pages.some(({ id }) => String(id) === page.id) ? [{ ...item, id: 'page:' + page.id, url: page.url }] : [];
    }
    const ticket = tickets.find(({ id }) => id === sample.tickets[i]?.id);
    if (!ticket) return [];
    const { id, key, fields } = ticket;
    return [{ ...item, id: 'jira:' + id, key, url: origin + '/browse/' + key, status: fields.status?.name ?? null }];
  });
  const decision = { ...SAMPLE_RESULT.decision, pageId, url: sample.page.url, version: sample.page.version };
  return { ...SAMPLE_RESULT, decision, items, found: items.length, checked: items.length };
}
