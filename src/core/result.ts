import type { Decision, Evidence, Item, Result, Sentence } from '../shared/types';
import { findQuote } from './judge';
import type { Verdict } from './judge';

export const ITEM_LIMIT = 60;
const BATCH_SIZE = 8;

/** One analysis while it is being checked. */
export interface Run {
  id: string;
  decision: Decision;
  sentences: Sentence[];
  items: Item[];
  found: number;
}
export interface Batch {
  items: Item[];
  dropped: string[];
  notAffected: number;
  topics: Pick<Sentence, 'id' | 'topic'>[];
}
export type Answers = Record<string, Item['answer']>;

export const batchesOf = <T>(list: T[]): T[][] =>
  Array.from({ length: Math.ceil(list.length / BATCH_SIZE) }, (_, n) => list.slice(n * BATCH_SIZE, (n + 1) * BATCH_SIZE));

/** An unchecked candidate keeps waiting: without a quote we may not claim that it relies on the decision. */
const notChecked = (item: Item): Item => (item.source === 'linked' ? { ...item, state: 'failed' } : item);

export function judgeBatch(items: Item[], texts: string[], verdicts: Map<number, Verdict>, topics: Batch['topics']): Batch {
  const batch: Batch = { items: [], dropped: [], notAffected: 0, topics };
  items.forEach((item, i) => {
    const verdict = verdicts.get(i);
    if (!verdict) {
      batch.items.push(notChecked(item));
      return;
    }
    const evidence: Evidence[] = [];
    for (const { sentence, quote } of verdict.evidence) {
      const verbatim = findQuote(quote, texts[i]!);
      if (verbatim && evidence.length < 3 && !evidence.some((e) => e.sentence === sentence)) evidence.push({ sentence, quote: verbatim });
    }
    const { impact, confidence, reason } = verdict;
    if (impact === 'not_affected' || (!evidence.length && item.source === 'found')) {
      batch.dropped.push(item.id);
      if (item.source === 'linked') batch.notAffected++;
    } else if (!evidence.length) {
      const help = 'We could not match a quote, so check this one yourself.';
      batch.items.push({ ...item, state: 'checked', impact: 'review', confidence: 'low', evidence, reason: help });
    } else {
      batch.items.push({ ...item, state: 'checked', impact, confidence, evidence, reason });
    }
  });
  return batch;
}

/** Only items AI found can be answered. */
export const withAnswers = (items: Item[], answers: Answers): Item[] =>
  items.map((item) => ({ ...item, answer: item.source === 'found' ? (answers[item.id] ?? null) : null }));

/** batches[n] is undefined while that batch has no answer. */
export function joinResult(run: Run, batches: (Batch | undefined)[], answers: Answers, finished: boolean): Result {
  const items = batchesOf(run.items).flatMap((batch, n) => batches[n]?.items ?? (finished ? batch.map(notChecked) : batch));
  const topics = batches[0]?.topics ?? [];
  return {
    decision: run.decision,
    sentences: run.sentences.map((sentence) => ({ ...sentence, ...topics.find((topic) => topic.id === sentence.id) })),
    items: withAnswers(items, answers),
    notAffected: batches.reduce((sum, batch) => sum + (batch?.notAffected ?? 0), 0),
    found: run.found,
    checked: run.items.length,
    savedAnswer: false,
    generatedAt: new Date().toISOString(),
  };
}
