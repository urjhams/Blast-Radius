import { expect, test } from 'vitest';
import { LETTERS } from '../../src/shared/types';
import { sampleResult } from '../../src/ui/fakeCalls';
import { WHEEL, angleOf, arcLabel, markScale, nameFor, pitchAt, runsOf, spansFor, startsFor, wrapTitle } from '../../src/ui/branchWheel';

const LONG = 'Antidisestablishmentarianism and a title that just never seems to end at all';

test('every amount of items and sentences fills the circle once, in order, with nothing on top of each other', () => {
  for (const items of [40, 60, 120])
    for (let sentences = 1; sentences <= 6; sentences += 1) {
      const result = sampleResult(items, sentences);
      const lists = LETTERS.slice(0, sentences).map((l) => result.items.filter((item) => item.evidence.some((e) => e.sentence === l)));
      for (let picked = -1; picked < sentences; picked += 1) {
        const spans = spansFor(lists.map((list) => list.length), picked);
        const starts = startsFor(spans);
        expect(spans.reduce((a, b) => a + b, 0) + WHEEL.gap * (sentences - 1) + WHEEL.topGap).toBeCloseTo(360);
        spans.forEach((span) => expect(span).toBeGreaterThanOrEqual(18));
        const angles = lists.flatMap((list, i) => list.map((_, n) => angleOf(starts[i]!, spans[i]!, list.length, n)));
        angles.slice(1).forEach((angle, i) => expect(angle).toBeGreaterThan(angles[i]!));
        lists.forEach((list, i) => {
          if (picked >= 0 && i !== picked) return;
          const step = spans[i]! / list.length;
          for (const { title } of [...list, { title: LONG }]) {
            const name = nameFor(title, step, i === picked);
            // Two lines may come 2 px closer than their line height. Letters still do not touch.
            if (name) expect((name.lines.length + (name.meta ? 1 : 0)) * name.step).toBeLessThanOrEqual(pitchAt(step) + 2);
          }
          // 60 is the cap of the app. Up to there every name is on the wheel.
          if (items <= 60) expect(nameFor('Short', step, i === picked)).not.toBeNull();
        });
      }
    }
});

test('a check that has found nothing yet, and a sentence without items', () => {
  expect(spansFor([0, 0, 0, 0], -1)).toEqual([77.5, 77.5, 77.5, 77.5]);
  const spans = spansFor([12, 0, 3, 0], -1);
  expect(spans.every((span) => span >= 54 - 1e-9)).toBe(true);
  expect(spans.reduce((a, b) => a + b, 0)).toBeCloseTo(310);
});

test('names break at words, and a long one is cut where people can see it', () => {
  expect(wrapTitle('Add a refunds partition to the events table', 25, 2)).toEqual(['Add a refunds partition', 'to the events table']);
  expect(wrapTitle(LONG, 25, 2).every((line) => line.length <= 25)).toBe(true);
  expect(wrapTitle(LONG, 25, 1)[0]!.endsWith('…')).toBe(true);
});

test('a topic that does not fit leaves only its letter', () => {
  expect(arcLabel('D', 'Payload format', 54, false)).toBe('D  Payload format');
  expect(arcLabel('D', 'Payload format', 24, false)).toBe('D');
  expect(arcLabel('A', 'Event table storage', 200, true)).toBe('A');
});

test('dots and their rings keep apart up to the cap of 60 items', () => {
  for (const step of [3.5, 4, 5, 8, 20]) expect(20 * markScale(step)).toBeLessThanOrEqual(WHEEL.band * ((step * Math.PI) / 180));
});

test('neighbours in a track join', () => {
  expect(runsOf([0, 1, 2, 5, 7, 8])).toEqual([[0, 2], [5, 5], [7, 8]]);
  expect(runsOf([])).toEqual([]);
});
