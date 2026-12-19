// Development only: the screen against sample data, with no Forge. What to show comes from the address:
//   ?state=saved | first | limit | savedlimit | partial | dropped | nojira | noaccess | notext | empty | postfail | postlost | deadrun | undofails | unsure
//   ?state=home | homeready | homeunfinished
//   ?items=60 or 120   ?sentences=1 to 6   ?theme=dark or light   ?wait=0 (no delays)   ?open=2000 (a slow resolver)
import type { Calls, ErrorCode, Reply } from '../shared/api';
import { SAMPLE_ITEMS, SAMPLE_RESULT, SAMPLE_SENTENCES } from '../shared/sample';
import { LETTERS, type Item, type PageView, type Result, type Sentence } from '../shared/types';
import type { Host } from './calls';

const MORE_SENTENCES: Sentence[] = [
  { id: 'E', topic: 'one writer', text: 'Only the event service writes to the store.' },
  { id: 'F', topic: 'ten second lag', text: 'We page someone when consumers fall ten seconds behind.' },
];
const WORK = ['Replay events for', 'Document events for', 'Test the consumer of', 'Archive events for', 'Review access to'];
const AREAS = ['refunds', 'payouts', 'invoices', 'disputes', 'fees', 'credits', 'tax', 'loans'];

/** The sample decision, with more items or another number of sentences. */
export function sampleResult(itemCount = 40, sentenceCount = 4): Result {
  const sentences = [...SAMPLE_SENTENCES, ...MORE_SENTENCES].slice(0, sentenceCount);
  const extra = Array.from({ length: itemCount - SAMPLE_ITEMS.length }, (_, i): Item => {
    const from = SAMPLE_ITEMS[(i * 7) % SAMPLE_ITEMS.length]!;
    return {
      ...from,
      id: `jira:${20000 + i}`,
      kind: 'jira',
      key: `TASK-${100 + i}`,
      title: `${WORK[i % WORK.length]} ${AREAS[i % AREAS.length]}`,
      status: 'To do',
      source: i < 9 ? 'found' : 'linked',
      url: `https://example.atlassian.net/browse/TASK-${100 + i}`,
    };
  });
  const items = [...SAMPLE_ITEMS, ...extra].map((item, i) => ({
    ...item,
    evidence: item.evidence
      .map((e, n) => {
        const letter = LETTERS.indexOf(e.sentence);
        const spread = sentenceCount > 4 && n === 0 && i % 3 === 0 ? 4 + (i % (sentenceCount - 4)) : letter;
        return { ...e, sentence: LETTERS[spread % sentenceCount]! };
      })
      .filter((e, n, all) => all.findIndex((other) => other.sentence === e.sentence) === n),
  }));
  return { ...SAMPLE_RESULT, sentences, items, found: items.length, checked: items.length };
}

export function createFakeCalls(params: URLSearchParams): Calls {
  const state = params.get('state') ?? 'saved';
  const full = sampleResult(Number(params.get('items') ?? 40), Number(params.get('sentences') ?? 4));
  // One that nobody linked and one that someone did.
  if (state === 'unsure') for (const i of [1, 5, 14]) full.items[i] = { ...full.items[i]!, impact: 'review', confidence: 'low' };
  const wait = (ms: number) => new Promise((done) => setTimeout(done, params.get('wait') === '0' ? 0 : ms));
  const ok = <T>(data: T): Reply<T> => ({ ok: true, data });
  const fail = (code: ErrorCode): Reply<never> => ({ ok: false, code, message: 'A made up failure.' });

  const answers = new Map<string, Item['answer']>();
  const checked = new Map<string, Item>();
  const refusedOnce = new Set<string>();
  const batches = Math.ceil(full.items.length / 8);
  let sample: { url: string; items: number } | null =
    state === 'homeready' ? { url: full.decision.url, items: full.items.length } : null;
  let sampleUnfinished = state === 'homeunfinished';
  let starts = 0;
  /** The linked items AI finds not affected in ?state=dropped. */
  const notAffected = state === 'dropped' ? full.items.filter((item) => item.source === 'linked').slice(0, 2) : [];

  const waiting = (item: Item): Item => ({ ...item, state: 'waiting', impact: 'review', evidence: [], reason: '' });
  const firstWords = (s: Sentence) => ({ ...s, topic: s.text.split(' ').slice(0, 3).join(' ') });
  const current = (): Result => ({
    ...full,
    notAffected: notAffected.length,
    notAffectedKeys: notAffected.map((item) => item.key),
    savedAnswer: checked.size === 0,
    generatedAt: checked.size === 0 ? full.generatedAt : new Date().toISOString(),
    items: full.items
      .filter((item) => !notAffected.includes(item))
      .filter((item) => checked.size === 0 || checked.has(item.id) || item.source === 'linked')
      .map((item) => (checked.size === 0 || checked.has(item.id) ? item : { ...waiting(item), state: 'failed' as const }))
      .map((item) => ({ ...item, answer: answers.get(item.id) ?? null })),
  });

  return {
    async open() {
      await wait(Number(params.get('open') ?? 250));
      if (state === 'noaccess') return fail('no_access');
      if (state.startsWith('home')) return ok({ place: 'home', jiraConnected: true, decision: null, saved: null });
      const saved = ['saved', 'savedlimit', 'postfail', 'postlost', 'unsure'].includes(state) ? current() : null;
      return ok({ place: 'page', jiraConnected: state !== 'nojira', decision: full.decision, sentences: state === 'notext' ? [] : full.sentences.map(firstWords), saved });
    },
    async start() {
      await wait(700);
      if (state === 'notext') return fail('no_decision_text');
      starts++;
      checked.clear();
      const sentences = full.sentences.map(firstWords);
      if (state === 'empty') return ok({ runId: 'run', batches: 0, result: { ...full, sentences, items: [], checked: 23, found: 23 } });
      return ok({ runId: 'run', batches, result: { ...full, savedAnswer: false, sentences, items: full.items.map(waiting) } });
    },
    async check({ batch }) {
      await wait(900 + (batch % 4) * 350);
      if (state.endsWith('limit')) return fail('ai_limit');
      if (state === 'deadrun' && starts === 1) return fail('bad_input');
      if (state === 'partial' && batch === 2) return fail('ai_failed');
      const inBatch = full.items.slice(batch * 8, batch * 8 + 8);
      const items = inBatch.filter((item) => !notAffected.includes(item));
      items.forEach((item) => checked.set(item.id, item));
      return ok({ items, dropped: inBatch.filter((item) => notAffected.includes(item)).map(({ id }) => id), topics: batch === 0 ? full.sentences.map(({ id, topic }) => ({ id, topic })) : undefined });
    },
    async finish() {
      await wait(200);
      return ok(state === 'empty' ? { ...full, items: [], checked: 23, found: 23, savedAnswer: false } : { ...current(), savedAnswer: false, scanned: state === 'partial' ? null : 100 });
    },
    async answer({ itemId, answer }) {
      await wait(350);
      const item = full.items.find(({ id }) => id === itemId);
      if (!item) return fail('bad_input');
      if (state === 'undofails' && answer === 'undo') return fail('unknown');
      answers.set(itemId, answer === 'undo' ? null : answer === 'link' ? 'linked' : 'not_related');
      return ok({ ...item, answer: answers.get(itemId) ?? null });
    },
    async post({ comments, followUp }) {
      await wait(900);
      if (state === 'postlost') return fail('unknown');
      const outcomes = comments.map(({ itemId }, i) => {
        if (state === 'postfail' && i % 2 === 1 && !refusedOnce.has(itemId)) {
          refusedOnce.add(itemId);
          return { itemId, ok: false, message: 'You cannot comment on this ticket. Ask a project admin for access.' };
        }
        return { itemId, ok: true, url: `${full.items.find(({ id }) => id === itemId)?.url}?focusedCommentId=1` };
      });
      return ok({ outcomes, followUp: followUp && { ok: true, key: 'PAY-90', url: 'https://example.atlassian.net/browse/PAY-90' } });
    },
    async home() {
      await wait(250);
      return ok({
        decisions: sample ? [full.decision] : [],
        projects: [{ id: '1', name: 'Payments' }, { id: '2', name: 'Platform' }],
        spaces: [{ id: '1', name: 'Engineering' }, { id: '2', name: 'Architecture' }],
        sample,
        sampleUnfinished,
      });
    },
    async createSample() {
      await wait(1200);
      // The first call runs out of time, as on a slow site.
      if (state === 'home' && !sampleUnfinished) {
        sampleUnfinished = true;
        return ok({ url: '', items: 33, unfinished: true });
      }
      sample = { url: full.decision.url, items: full.items.length };
      sampleUnfinished = false;
      return ok(sample);
    },
    async removeSample() {
      await wait(800);
      const removed = sample?.items ?? (sampleUnfinished ? 12 : 0);
      sample = null;
      sampleUnfinished = false;
      return ok({ removed });
    },
  };
}

const pageOf = ({ decision, sentences }: Result): PageView => ({
  id: decision.pageId,
  sentences,
  title: 'ADR-012: Postgres for the event store (sample)',
  blocks: [
    { kind: 'heading' as const, text: 'Context' },
    { kind: 'text' as const, text: 'Press Blast Radius in the small row under the title to see what relies on this decision.' },
    { kind: 'text' as const, text: 'Sample data, made by Blast Radius. Every name and ticket is invented.' },
    { kind: 'heading' as const, text: 'Decision' },
    { kind: 'text' as const, text: sentences.map(({ text }) => text).join(' ') },
    { kind: 'heading' as const, text: 'Related pages' },
    ...['Restore the event store', 'How services read events', 'Payments architecture', 'Writing a consumer', 'Data retention'].map((text) => ({ kind: 'point' as const, text })),
  ],
});

const params = new URLSearchParams(globalThis.location?.search);
export const fakeHost: Host = {
  calls: createFakeCalls(params),
  async readPage() {
    await new Promise((done) => setTimeout(done, params.get('wait') === '0' ? 0 : 150));
    return /^(home|noaccess|notext)/.test(params.get('state') ?? '') ? null : pageOf(sampleResult(40, Number(params.get('sentences') ?? 4)));
  },
  openLink: (url) => void window.open(url, '_blank', 'noopener'),
  followTheme: () => {
    document.documentElement.dataset.colorMode = params.get('theme') ?? 'dark';
  },
  close: () => {
    document.documentElement.dataset.closed = 'yes';
  },
};
