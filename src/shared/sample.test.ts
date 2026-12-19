import { expect, test } from 'vitest';
import { keywords } from '../core/search';
import { SAMPLE_ITEMS, SAMPLE_RESULT, SAMPLE_SENTENCES, SAMPLE_TEXTS } from './sample';

test('the recorded answer keeps the numbers used in the demo', () => {
  const { items, sentences } = SAMPLE_RESULT;
  const on = (letter: string) => items.filter((i) => i.evidence.some((e) => e.sentence === letter)).length;
  expect(items).toHaveLength(40);
  expect(items.filter((i) => i.impact === 'affected')).toHaveLength(28);
  expect(items.filter((i) => i.source === 'found')).toHaveLength(5);
  expect(sentences.map((s) => on(s.id))).toEqual([19, 12, 9, 6]);
  expect(new Set(items.map((i) => i.id)).size).toBe(40);
  expect(items.every((i) => i.evidence.length > 0 && i.evidence.every((e) => e.quote.length >= 12) && i.reason)).toBe(true);
});

test('nothing but its meaning gives away an item nobody linked', () => {
  const words = keywords(SAMPLE_SENTENCES.map(({ text }) => text));
  const found = SAMPLE_ITEMS.flatMap((item, i) => (item.source === 'found' ? [[item.title, ...SAMPLE_TEXTS[i]!.lines].join(' ').toLowerCase()] : []));
  expect(found).toHaveLength(5);
  for (const text of found) expect(words.filter((word) => text.includes(word.toLowerCase()))).toEqual([]);
});
