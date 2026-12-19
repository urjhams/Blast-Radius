import { expect, test } from 'vitest';
import { SAMPLE_RESULT } from './sample';

test('the sample matches the numbers used in the design and the demo', () => {
  const { items, sentences } = SAMPLE_RESULT;
  const on = (letter: string) => items.filter((i) => i.evidence.some((e) => e.sentence === letter)).length;
  expect(items).toHaveLength(40);
  expect(items.filter((i) => i.impact === 'affected')).toHaveLength(17);
  expect(items.filter((i) => i.source === 'found')).toHaveLength(5);
  expect(sentences.map((s) => on(s.id))).toEqual([17, 12, 8, 7]);
  expect(new Set(items.map((i) => i.id)).size).toBe(40);
  expect(items.every((i) => i.evidence.length > 0 && i.evidence.every((e) => e.quote.length >= 12) && i.reason)).toBe(true);
});
