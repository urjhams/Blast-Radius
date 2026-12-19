import { describe, expect, test } from 'vitest';
import { SAMPLE_ITEMS } from '../../src/shared/sample';
import { sampleResult } from '../../src/ui/fakeCalls';
import { byUrgency, isNeverLinked } from '../../src/ui/items';
import {
  BALL_RADIUS,
  CIRCLE,
  CORE,
  FRAME,
  LABEL,
  PANEL,
  SLOT,
  STAGE,
  ZOOM,
  gapFor,
  glowRadius,
  hotRadius,
  linesNeeded,
  panelRows,
  crossed,
  obstaclesFor,
  placesFor,
  threadPath,
  zoomLeftRows,
  zoomRightRows,
  type RightRow,
} from '../../src/ui/layout';

interface Box {
  name: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}
const box = (name: string, left: number, top: number, width: number, height: number): Box => ({
  name,
  left,
  top,
  right: left + width,
  bottom: top + height,
});
const around = (name: string, at: { x: number; y: number }, radius: number) =>
  box(name, at.x - radius, at.y - radius, 2 * radius, 2 * radius);

function problems(boxes: Box[]) {
  const found = boxes
    .filter((b) => b.left < 0 || b.top < 0 || b.right > STAGE.width || b.bottom > STAGE.height)
    .map((b) => `${b.name} leaves the stage`);
  boxes.forEach((a, i) =>
    boxes.slice(i + 1).forEach((b) => {
      const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (width > 0.01 && height > 0.01) found.push(`${a.name} over ${b.name}`);
    }),
  );
  return found;
}

const LONG = 'A name so long that it always needs more than a single line in here';
const titles = (count: number, seed: number) => Array.from({ length: count }, (_, i) => ((i * 7 + seed) % 3 === 0 ? LONG : 'Short name'));

describe.each([1, 2, 3, 4, 5, 6])('first screen with %i sentences', (count) => {
  const places = placesFor(count);

  test('the line to the panel never runs through another circle', () => {
    places.forEach((at, i) => {
      const inTheWay = obstaclesFor(places, places.map((place) => glowRadius(20, place)), i);
      // The soft glow may be touched when six of them leave no room. The circles themselves may not.
      const circles = inTheWay.filter((o) => o.weight === 40 && o.x !== at.x);
      for (let nth = 0; nth < 7; nth += 1)
        for (const y of [214, 300, 400, 500, 600]) {
          const gap = gapFor(at, nth);
          const { curves } = threadPath({ x: gap.x + 8, y: gap.y }, { x: FRAME.x, y }, inTheWay);
          expect(crossed(curves, circles), `${i} ${nth} ${y}`).toBeLessThan(40); // less than one pixel deep
        }
    });
  });

  test('has a place for every sentence', () => expect(places).toHaveLength(count));

  test.each([0, 1, 3, 8, 20, 60])('nothing overlaps or leaves the stage with %i linked items each', (linked) => {
    const labels = places.flatMap((at, i) => {
      const top = at.y + glowRadius(linked, at) + LABEL.gap;
      return [
        around(`ball ${i}`, at, BALL_RADIUS),
        box(`topic ${i}`, at.x - LABEL.width / 2, top, LABEL.width, 2 * LABEL.topicLine),
        box(`note ${i}`, at.x - 50, top + 2 * LABEL.topicLine, 100, LABEL.noteHeight),
      ];
    });
    // The core is round, so the square inside it stands for it here.
    const rest = [
      box('panel', PANEL.x, PANEL.y, PANEL.width, STAGE.height - PANEL.y),
      box('caption', 74, 680, 360, 90),
      around('core', CORE, CORE.radius * 0.71),
    ];
    expect(problems([...labels, ...rest])).toEqual([]);
  });

  test('glows stay inside the circle and apart from each other', () => {
    places.forEach((a, i) => {
      const glow = glowRadius(60, a);
      expect(Math.hypot(a.x - CIRCLE.x, a.y - CIRCLE.y) + glow).toBeLessThanOrEqual(CIRCLE.radius);
      expect(Math.hypot(a.x - CORE.x, a.y - CORE.y)).toBeGreaterThan(glow + CORE.radius);
      expect(hotRadius(60, glow)).toBeLessThan(glow);
      places.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(glow + glowRadius(60, b)));
    });
  });

  test('14 gaps of one sentence touch neither each other nor any ball', () => {
    places.forEach((at) => {
      const gaps = Array.from({ length: 14 }, (_, i) => gapFor(at, i));
      gaps.forEach((gap, i) => {
        places.forEach((ball) => expect(Math.hypot(gap.x - ball.x, gap.y - ball.y)).toBeGreaterThan(BALL_RADIUS + 11));
        gaps.slice(i + 1).forEach((other) => expect(Math.hypot(gap.x - other.x, gap.y - other.y)).toBeGreaterThan(22));
      });
    });
  });
});

const words = (count: number, seed: number) =>
  titles(count, seed).map((title, i) => ({ title, quote: ['Short quote of one line.', LONG, LONG.repeat(3)][(i + seed) % 3]! }));
/** Every row as drawn: the open one with its frame around it, which may not touch a neighbour. */
const rightBoxes = (rows: RightRow[], openAt: number, hidden: number, moreY: number) => [
  ...rows.map((row) =>
    row.index === openAt
      ? box('open item', FRAME.x, row.y - FRAME.above, FRAME.width, row.height + FRAME.above + FRAME.below)
      : box(`row ${row.index}`, 552, row.y, 262, row.height),
  ),
  ...(hidden ? [box('more', SLOT.textX, moreY, 200, 44)] : []),
];
function checkRows({ rows, hidden, moreY }: { rows: RightRow[]; hidden: number; moreY: number }, count: number, openAt: number) {
  expect(rows.length + hidden).toBe(count);
  expect(rows.map((row) => row.index)).toEqual(rows.map((row) => row.index).sort((a, b) => a - b));
  if (openAt >= 0) expect(rows.some((row) => row.index === openAt)).toBe(true);
  rows.forEach((row) => expect(row.press).toBeGreaterThanOrEqual(44));
  return rightBoxes(rows, openAt, hidden, moreY);
}

test('panel: whichever item is open, nothing overlaps, the order stays, and every one is shown or counted', () => {
  for (const count of [0, 1, 2, 3, 5, 6, 7, 14, 60])
    for (let openAt = -1; openAt < count; openAt += 1)
      for (let seed = 0; seed < 3; seed += 1) {
        const panel = panelRows(words(count, seed), openAt);
        const inside = [box('heading', 560, PANEL.y + 16, 256, 48), ...checkRows(panel, count, openAt)];
        expect(problems(inside)).toEqual([]);
        expect(panel.rows.length).toBeLessThanOrEqual(6);
        expect(panel.bottom).toBeLessThanOrEqual(STAGE.height);
        inside.forEach((b) => expect(b.bottom).toBeLessThanOrEqual(panel.bottom));
      }
});

test('panel: 60 items with 14 never linked show 6 and "8 more in the list"', () => {
  const neverLinked = byUrgency(sampleResult(60).items.filter(isNeverLinked));
  expect(neverLinked).toHaveLength(14);
  expect(panelRows(neverLinked.map((item) => ({ title: item.title, quote: item.evidence[0]!.quote })), 0).hidden).toBe(8);
});

test('zoomed in, right: the same, and the top stays while people answer', () => {
  for (const found of [1, 3, 8, 9, 14, 40, 60]) {
    const tops = new Set<number>();
    for (let count = 1; count <= found; count += 1)
      for (let openAt = -1; openAt < count; openAt += 1) {
        const zoomed = zoomRightRows(words(count, found % 3), openAt, found);
        if (openAt === 0) tops.add(zoomed.rows[0]!.y);
        expect(problems([box('heading', 560, 14, 256, 26), ...checkRows(zoomed, count, openAt)])).toEqual([]);
        expect(zoomed.rows.length).toBeLessThanOrEqual(11);
      }
    expect(tops.size).toBe(1);
  }
});

test('zoomed in, left: up to 60 rows never overlap, stay left of the ball, and 12 show as 11 and a count', () => {
  for (let count = 0; count <= 60; count += 1)
    for (let seed = 0; seed < 3; seed += 1) {
      const { rows, hidden, moreY } = zoomLeftRows(titles(count, seed));
      const boxes = rows.map((row, i) => box(`row ${i}`, 0, row.y, row.x + 12, row.height));
      const more = hidden ? [box('more', 120, moreY, 200, 44)] : [];
      const ball = around('ball', ZOOM, ZOOM.ballRadius);
      expect(problems([box('heading', 24, 14, 296, 26), ball, ...boxes, ...more])).toEqual([]);
      expect(rows.length + hidden).toBe(count);
      expect(rows.length).toBe(count >= 12 ? 11 : count);
      rows.forEach((row) => expect(row.height).toBeGreaterThanOrEqual(44));
    }
});

test('titles break at words and never take more than two lines', () => {
  expect(linesNeeded('Alert on events table bloat', 28)).toBe(1);
  expect(linesNeeded('Raise the connection limit for listeners', 28)).toBe(2);
  expect(SAMPLE_ITEMS.every((item) => linesNeeded(item.title, 28) <= 2)).toBe(true);
  expect(linesNeeded(LONG.repeat(5), 28)).toBe(2);
});
