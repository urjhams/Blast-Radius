import { expect, test } from 'vitest';
import { SAMPLE_ITEMS, SAMPLE_RESULT } from '../shared/sample';
import type { Item } from '../shared/types';
import type { Verdict } from './judge';
import { keys } from './keys';
import { batchesOf, joinResult, judgeBatch, type Run } from './result';

const item = (id: string, source: Item['source']): Item => ({ ...SAMPLE_ITEMS[0]!, id, source, state: 'waiting', impact: 'review', evidence: [], reason: '' });
const verdict = (impact: Verdict['impact'], ...quotes: string[]): Verdict => ({
  impact,
  confidence: 'high',
  evidence: quotes.map((quote, i) => ({ sentence: i ? 'B' : 'A', quote })),
  reason: 'Why.',
});
const TEXT = 'Page on-call when the table is full.';

test('no quote, no claim', () => {
  const items = [item('1', 'linked'), item('2', 'linked'), item('3', 'found'), item('4', 'found'), item('5', 'linked'), item('6', 'found'), item('7', 'linked'), item('8', 'found')];
  const verdicts = new Map(
    [
      verdict('affected', 'when the table is full', 'invented words here'),
      verdict('affected', 'invented words here'),
      verdict('affected', 'invented words here'),
      verdict('review', 'when the table is full'),
      verdict('not_affected'),
      verdict('not_affected', 'when the table is full'),
    ].entries(),
  );
  const batch = judgeBatch(items, items.map(() => TEXT), verdicts, []);
  expect(batch.items.map(({ id, state, impact, evidence }) => [id, state, impact, evidence.length])).toEqual([
    ['1', 'checked', 'affected', 1],
    ['2', 'checked', 'review', 0],
    ['4', 'checked', 'review', 1],
    ['7', 'failed', 'review', 0],
    ['8', 'waiting', 'review', 0],
  ]);
  expect(batch.items[1]).toMatchObject({ confidence: 'low', reason: 'We could not match a quote, so check this one yourself.' });
  expect(batch.dropped).toEqual(['3', '5', '6']);
  expect(batch.notAffected).toBe(1);
});

test('joins batches, and an unanswered batch is marked only when finished', () => {
  const items = Array.from({ length: 10 }, (_, i) => item(String(i), i === 9 ? 'found' : 'linked'));
  const run: Run = { id: 'r', decision: SAMPLE_RESULT.decision, sentences: SAMPLE_RESULT.sentences, items, found: 84 };
  expect(batchesOf(items).map((batch) => batch.length)).toEqual([8, 2]);
  const first = { items: [{ ...items[0]!, state: 'checked' as const }], dropped: [], notAffected: 7, topics: [{ id: 'A' as const, topic: 'New name' }] };

  const result = joinResult(run, [first, undefined], { '9': 'linked', '8': 'linked' }, true);
  expect(result.items.map(({ id, state, answer }) => [id, state, answer])).toEqual([['0', 'checked', null], ['8', 'failed', null], ['9', 'waiting', 'linked']]);
  expect(result).toMatchObject({ notAffected: 7, found: 84, checked: 10, savedAnswer: false });
  expect(result.sentences.map(({ topic }) => topic)).toEqual(['New name', 'Consumer polling', 'Event retention', 'Payload format']);
  expect(joinResult(run, [], {}, false).items.every(({ state }) => state === 'waiting')).toBe(true);
});

test('storage keys are valid and separate accounts', () => {
  const account = '712020:5fb4febc-facf';
  const all = [keys.result(account, '1'), keys.current(account, '1'), keys.texts('1-a', 0), keys.batch('1-a', 0), keys.answer('1', 'jira:2'), keys.usage('2026-12-19'), keys.sample, keys.confluenceAppId, keys.calls('1-a', 0), keys.sampleLock];
  expect(new Set(all).size).toBe(all.length);
  // The pattern from the Forge storage limits.
  for (const key of all) expect(key).toMatch(/^(?!\s+$)[a-zA-Z0-9:._\s\-#]+$/);
  expect(keys.answer('1', 'jira:2').startsWith(keys.answers('1'))).toBe(true);
  expect(keys.answer('12', 'jira:2').startsWith(keys.answers('1'))).toBe(false);
});
