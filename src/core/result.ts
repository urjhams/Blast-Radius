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
  scanned?: number | null;
  ruledOut?: Item[];
}
export interface Batch {
  items: Item[];
  /** Ids of items that do not count: judged not affected, or a candidate without a quote. */
  dropped: string[];
  /** How many of the dropped ones were linked by people. */
  notAffected: number;
  topics: Pick<Sentence, 'id' | 'topic'>[];
}
export type Answers = Record<string, Item['answer']>;

export const batchesOf = <T>(list: T[]): T[][] =>
  Array.from({ length: Math.ceil(list.length / BATCH_SIZE) }, (_, n) => list.slice(n * BATCH_SIZE, (n + 1) * BATCH_SIZE));

/** By people in Jira or Confluence, or by someone who pressed Link it here. */
const isLinked = ({ source, answer }: Item): boolean => source === 'linked' || answer === 'linked';

/** An unchecked candidate keeps waiting: without a quote we may not claim that it relies on the decision. */
const notChecked = (item: Item): Item => (isLinked(item) ? { ...item, state: 'failed' } : item);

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
    const { confidence, reason } = verdict;
    // A guess is for a person to decide, so it never counts as affected.
    const impact = verdict.impact === 'affected' && confidence === 'low' ? 'review' : verdict.impact;
    if (impact === 'not_affected' || (!evidence.length && !isLinked(item))) {
      batch.dropped.push(item.id);
      if (isLinked(item)) batch.notAffected++;
    } else if (!evidence.length) {
      const help = 'We could not match a quote, so check this one yourself.';
      batch.items.push({ ...item, state: 'checked', impact: 'review', confidence: 'low', evidence, reason: help });
    } else {
      batch.items.push({ ...item, state: 'checked', impact, confidence, evidence, reason });
    }
  });
  return batch;
}

/** What was checked or dropped before stays. Only the rest comes from the newer answer. */
export function mergeBatches(items: Item[], stored: Batch, newer: Batch): Batch {
  const checked = new Map(stored.items.filter(({ state }) => state === 'checked').map((item) => [item.id, item]));
  const dropped = new Set([...stored.dropped, ...newer.dropped.filter((id) => !checked.has(id))]);
  const latest = new Map([...newer.items.map((item) => [item.id, item] as const), ...checked]);
  return {
    items: items.flatMap(({ id }) => (dropped.has(id) ? [] : (latest.get(id) ?? []))),
    dropped: [...dropped],
    notAffected: items.filter((item) => isLinked(item) && dropped.has(item.id)).length,
    topics: stored.topics.length ? stored.topics : newer.topics,
  };
}

/** Only items AI found can be answered. */
export const withAnswers = (items: Item[], answers: Answers): Item[] =>
  items.map((item) => ({ ...item, answer: item.source === 'found' ? (answers[item.id] ?? null) : null }));

/** batches[n] is undefined while that batch has no answer. */
export function joinResult(run: Run, batches: (Batch | undefined)[], answers: Answers, finished: boolean): Result {
  const items = batchesOf(run.items).flatMap((batch, n) => batches[n]?.items ?? (finished ? batch.map(notChecked) : batch));
  const topics = batches[0]?.topics ?? [];
  const dropped = new Set(batches.flatMap((batch) => batch?.dropped ?? []));
  const notAffectedKeys = run.items.filter((item) => isLinked(item) && dropped.has(item.id)).map(({ key }) => key);
  return {
    decision: run.decision,
    sentences: run.sentences.map((sentence) => ({ ...sentence, ...topics.find((topic) => topic.id === sentence.id) })),
    items: withAnswers(items, answers),
    notAffected: batches.reduce((sum, batch) => sum + (batch?.notAffected ?? 0), 0),
    notAffectedKeys,
    found: run.found,
    checked: run.items.length,
    scanned: run.scanned,
    ruledOut: (run.ruledOut ?? []).filter(({ id }) => answers[id] === 'not_related'),
    savedAnswer: false,
    generatedAt: new Date().toISOString(),
  };
}
