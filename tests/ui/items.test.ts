import { expect, test } from 'vitest';
import { SAMPLE_RESULT } from '../../src/shared/sample';
import { LETTERS, type Item } from '../../src/shared/types';
import { createFakeCalls, sampleResult } from '../../src/ui/fakeCalls';
import { byUrgency, commentText, evidenceFor, isNeverLinked, isShown, ownersText, stateWord } from '../../src/ui/items';

const { decision, sentences, items } = SAMPLE_RESULT;
const item = (key: string) => items.find((one) => one.key === key)!;

test('never linked comes first, then affected, then needs review', () => {
  const sorted = byUrgency(items);
  expect(sorted.slice(0, 5).map((one) => one.key)).toEqual(['OPS-19', 'LED-22', 'PAY-66', 'OPS-33', 'DATA-9']);
  expect(sorted.slice(5).map((one) => one.impact)).toEqual([...Array(24).fill('affected'), ...Array(11).fill('review')]);
});

test('ruled out items are gone, and a found item waits until it is checked', () => {
  const found = item('OPS-19');
  expect(isShown({ ...found, answer: 'not_related' })).toBe(false);
  expect(isShown({ ...found, state: 'waiting' })).toBe(false);
  expect(isShown({ ...item('PAY-41'), state: 'failed' })).toBe(true);
  expect(isNeverLinked({ ...found, answer: 'linked' })).toBe(false);
  expect(stateWord({ ...item('PAY-41'), state: 'failed' })).toBe('Not checked yet');
});

test('an item shows the quote that belongs to the sentence', () => {
  expect(evidenceFor(item('LED-22'), 'C')?.quote).toBe('The rebuild needs a full year of history to start from.');
  expect(evidenceFor(item('LED-22'), null)?.sentence).toBe('B');
});

test('a comment holds the title, the sentence, the quote and the reason', () => {
  const text = commentText(decision, sentences, 'B', item('LED-22'));
  for (const part of [decision.title, sentences[1]!.text, 'Balances show up late because we only look for new work every few seconds.', item('LED-22').reason, decision.url])
    expect(text).toContain(part);
  expect(text.length).toBeLessThan(500);
});

test('owners are named up to four, then counted', () => {
  const owned = (...owners: (string | null)[]) => owners.map((owner): Item => ({ ...item('PAY-41'), owner }));
  expect(ownersText(owned('Mai Tran', 'Mai Tran'), true)).toBe('Mai Tran owns them.');
  expect(ownersText(owned('Mai Tran', 'Priya Nair', null), true)).toBe('Mai Tran and Priya Nair own them.');
  expect(ownersText(owned('A', 'B', 'C', 'D', 'E'), true)).toBe('5 people own them.');
  expect(ownersText(owned(null), true)).toBe('');
});

test('the made up results keep to the contract for every size', () => {
  for (const size of [40, 60, 120])
    for (const count of [1, 2, 3, 4, 5, 6]) {
      const result = sampleResult(size, count);
      expect(result.items).toHaveLength(size);
      expect(new Set(result.items.map((one) => one.id)).size).toBe(size);
      expect(result.sentences.map((s) => s.id)).toEqual(LETTERS.slice(0, count));
      const used = new Set(result.items.flatMap((one) => one.evidence.map((e) => e.sentence)));
      expect([...used].sort()).toEqual(LETTERS.slice(0, count));
    }
});

test('a refused comment can be posted on the second try', async () => {
  const calls = createFakeCalls(new URLSearchParams('state=postfail&wait=0'));
  const comments = ['LED-22', 'PAY-66'].map((key) => ({ itemId: item(key).id, text: 'Hello' }));
  const first = await calls.post({ pageId: 'sample', comments });
  expect(first.ok && first.data.outcomes.map((one) => one.ok)).toEqual([true, false]);
  const second = await calls.post({ pageId: 'sample', comments: comments.slice(1) });
  expect(second.ok && second.data.outcomes.map((one) => one.ok)).toEqual([true]);
});
