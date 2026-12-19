// Where everything stands on the 832 x 820 stage. Pure numbers, so tests can prove nothing overlaps.

export interface Point {
  x: number;
  y: number;
}
export interface Place extends Point {
  /** The glow may not grow past this, so it leaves room for the label and the neighbours. */
  maxGlow: number;
}
export interface Row {
  y: number;
  height: number;
  /** How many lines the title may take. */
  lines: number;
}

export const STAGE = { width: 832, height: 820 };
export const CIRCLE = { x: 254, y: 410, radius: 250 };
export const CORE = { x: 240, y: 412, radius: 34 };
export const BALL_RADIUS = 27;
export const LABEL = { width: 138, gap: 2, topicLine: 18, noteHeight: 18 };

/** The picked sentence stands here, and the camera magnifies the map by `scale` on the way in. */
export const ZOOM = { x: 450, y: 410, ballRadius: 56, scale: 2.3, coreY: 262, coreRadius: 32 };

/** Never linked items stand in two columns: the marker's centre, `markerDrop` below the top of the row, and the text. */
export const SLOT = { markerX: 564, textX: 584, textWidth: 230, top: 208, markerDrop: 12 };
/** The frame around the open item. */
export const FRAME = { x: 547, width: 276, above: 7, below: 6 };
export const PANEL = { x: 540, y: 120, width: 290 };

const place = (x: number, y: number, maxGlow: number): Place => ({ x, y, maxGlow });

/** Fixed places per number of sentences, so people learn where things are. */
const PLACES: Place[][] = [
  [place(384, 384, 80)],
  [place(356, 296, 80), place(126, 440, 74)],
  [place(346, 280, 78), place(318, 508, 66), place(112, 392, 70)],
  [place(332, 272, 76), place(362, 486, 68), place(206, 528, 58), place(118, 368, 58)],
  [place(254, 226, 56), place(394, 330, 56), place(344, 498, 54), place(180, 512, 54), place(108, 346, 56)],
  [place(254, 218, 50), place(398, 326, 50), place(366, 482, 48), place(238, 530, 46), place(116, 470, 46), place(108, 314, 50)],
];
export const placesFor = (sentenceCount: number) => PLACES[sentenceCount - 1] ?? [];

/** Grows with the number of linked items. A feeling, not a measure: the number is always printed. */
export const glowRadius = (linked: number, at: Place) =>
  linked === 0 ? BALL_RADIUS : Math.min(at.maxGlow, 30 + 12.5 * Math.sqrt(linked));
export const hotRadius = (affected: number, glow: number) =>
  affected === 0 ? 0 : Math.min(glow - 4, 22 + 11.5 * Math.sqrt(affected));

const INNER_ANGLES = [255, 295, 215, 335, 175, 15, 135];
const OUTER_ANGLES = [267, 243, 291, 219, 315, 195, 339, 171];

/** The gap in a sentence's glow that waits for its nth never linked item. */
export function gapFor(at: Point, index: number): Point {
  const inner = INNER_ANGLES[index];
  const angle = ((inner ?? OUTER_ANGLES[(index - INNER_ANGLES.length) % OUTER_ANGLES.length]!) * Math.PI) / 180;
  const distance = inner === undefined ? 66 : 41;
  return { x: at.x + distance * Math.cos(angle), y: at.y + distance * Math.sin(angle) };
}

/** A cautious guess. CSS cuts the title at this many lines, so a wrong guess can never cause an overlap. */
export function linesNeeded(text: string, charactersPerLine: number, most = 2) {
  let lines = 1;
  let used = 0;
  for (const word of text.split(/\s+/)) {
    if (used > 0 && used + 1 + word.length > charactersPerLine) {
      lines += 1;
      used = 0;
    }
    used += (used > 0 ? 1 : 0) + word.length;
  }
  return Math.min(most, lines);
}

const MORE_HEIGHT = 44;

export interface Words {
  title: string;
  quote: string;
}
export interface RightRow extends Row {
  /** Which item stands here. Its place in the order never changes. */
  index: number;
  /** The part that can be pressed. Below it, the open item shows its quote. */
  press: number;
  quoteLines: number;
}

function sizeOf({ title, quote }: Words) {
  const lines = linesNeeded(title, 28);
  const press = 23 * lines + 18 + 5;
  const quoteLines = quote ? linesNeeded(quote, 33, 3) : 0;
  return { lines, press, quoteLines, open: press + 20 * quoteLines };
}

/** The open item always shows, whatever its place, and so do the first `most` others. */
const shownRows = (items: Words[], openAt: number, most: number) =>
  items.map((_, i) => i).filter((i) => i === openAt || (openAt >= 0 && i > openAt ? i - 1 : i) < most);

/** The panel shows at most six items, fewer when long names would push it off the stage. `openAt` is -1 when none is open. */
export function panelRows(items: Words[], openAt: number) {
  const closed = items.length - (openAt < 0 ? 0 : 1);
  for (let most = Math.min(openAt < 0 ? 6 : 5, closed); ; most -= 1) {
    let y = SLOT.top;
    const rows = shownRows(items, openAt, most).map((index): RightRow => {
      const { open, ...size } = sizeOf(items[index]!);
      const row = { index, y, height: index === openAt ? open : size.press, ...size };
      y += row.height + 14;
      return row;
    });
    const hidden = closed - most;
    const bottom = y + (hidden > 0 ? MORE_HEIGHT - 4 : 0);
    if (bottom <= STAGE.height - 6 || most === 0) return { rows, hidden, moreY: y - 6, bottom };
  }
}

/** Never linked items of one sentence. `foundInTotal` counts answered ones too, so the top stays while someone works through them. */
export function zoomRightRows(items: Words[], openAt: number, foundInTotal: number) {
  const closed = items.length - (openAt < 0 ? 0 : 1);
  const most = closed >= 11 ? 10 : closed;
  const hidden = closed - most;
  const room = 10;
  let y = foundInTotal <= 8 ? 202 : 84;
  const taken = openAt < 0 ? 0 : sizeOf(items[openAt]!).open + 2 * room;
  const pitch = Math.min(100, (STAGE.height - 20 - y - taken - (hidden > 0 ? MORE_HEIGHT : 0)) / Math.max(most, 1));
  const roomy = pitch >= 92;
  const rows = shownRows(items, openAt, most).map((index): RightRow => {
    const { open, ...size } = sizeOf(items[index]!);
    if (index === openAt) {
      const row = { index, y: y + room, height: open, ...size };
      y += open + 2 * room;
      return row;
    }
    const height = roomy ? 84 : 44;
    const row = { index, y, height, press: height, lines: roomy ? 2 : 1, quoteLines: size.quoteLines };
    y += roomy ? pitch : Math.min(60, pitch);
    return row;
  });
  return { rows, hidden, moreY: y };
}

/** Linked items of one sentence. `x` is the marker, on a slight arc around the ball. */
export function zoomLeftRows(titles: string[]) {
  const shown = titles.length >= 12 ? 11 : titles.length;
  const hidden = titles.length - shown;
  const places = shown + (hidden > 0 ? 1 : 0);
  const tall = places <= 9 && titles.some((title) => linesNeeded(title, 36) > 1);
  const pitch = tall ? 76 : 58;
  const top = ZOOM.y - (places * pitch) / 2;
  const arc = (y: number) => 334 - 16 * ((y - ZOOM.y) / 340) ** 2;
  const rows = Array.from({ length: shown }, (_, i) => {
    const y = top + i * pitch;
    const height = pitch - 8;
    return { y, height, lines: tall ? 2 : 1, x: arc(y + height / 2) };
  });
  return { rows, hidden, moreY: top + shown * pitch };
}

/** One camera move: the map grows around the picked ball until that ball reaches the zoom point. */
export const cameraIn = (at: Point) =>
  `translate(${ZOOM.x - at.x * ZOOM.scale}px, ${ZOOM.y - at.y * ZOOM.scale}px) scale(${ZOOM.scale})`;
/** The same move seen from the zoomed side: where the close-up comes from and goes back to. */
export const cameraOut = (at: Point) =>
  `translate(${at.x - ZOOM.x / ZOOM.scale}px, ${at.y - ZOOM.y / ZOOM.scale}px) scale(${1 / ZOOM.scale})`;
export const throughCamera = (point: Point, at: Point): Point => ({
  x: ZOOM.x + (point.x - at.x) * ZOOM.scale,
  y: ZOOM.y + (point.y - at.y) * ZOOM.scale,
});

interface Obstacle extends Point {
  radius: number;
  /** Running through a circle misleads, its soft glow less so, and touching a label is only untidy. */
  weight: number;
}

/** What the line of one sentence has to go around: the other circles, the one in the middle, and every label. */
export const obstaclesFor = (places: Place[], glows: number[], own: number): Obstacle[] => [
  { ...CORE, weight: 40 },
  ...places.map((at) => ({ x: at.x, y: at.y, radius: BALL_RADIUS, weight: 40 })),
  ...places.flatMap((at, i) => (i === own ? [] : [{ x: at.x, y: at.y, radius: glows[i]!, weight: 4 }])),
  // A label of three lines, as three circles side by side.
  ...places.flatMap((at, i) => [-42, 0, 42].map((dx) => ({ x: at.x + dx, y: at.y + glows[i]! + LABEL.gap + 27, radius: 27, weight: 1 }))),
];

type Cubic = [Point, Point, Point, Point];
const pointOn = ([a, b, c, d]: Cubic, t: number): Point => {
  const u = 1 - t;
  const mix = (k: 'x' | 'y') => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k];
  return { x: mix('x'), y: mix('y') };
};

/** How far the line runs through what is in its way. */
export const crossed = (curves: Cubic[], others: Obstacle[]) => {
  let sum = 0;
  for (const curve of curves)
    for (let n = 0; n <= 40; n += 1) {
      const at = pointOn(curve, n / 40);
      for (const o of others) sum += o.weight * Math.max(0, o.radius - Math.hypot(at.x - o.x, at.y - o.y));
    }
  return sum;
};

/** The line from a gap to the panel. It goes around the other circles, because running through one looks like relying on it. */
export function threadPath(from: Point, to: Point, obstacles: Obstacle[]) {
  const middle = (from.x + to.x) / 2;
  const straight: Cubic[] = [[from, { x: middle + 40, y: from.y }, { x: middle + 20, y: to.y }, to]];
  const around = obstacles
    .filter((o) => o.x > from.x && o.x < to.x)
    .flatMap((o) => [7, 22, 40].flatMap((room) => [-1, 1].map((side): Point => ({ x: o.x, y: o.y + side * (o.radius + room) }))))
    .flatMap((via) => {
      const before = (via.x - from.x) / 2;
      const after = (to.x - via.x) / 2;
      // Leaves the gap sideways, or straight up or down when something stands right next to it.
      return [{ x: from.x + before, y: from.y }, { x: from.x, y: via.y }].map((first): Cubic[] => [
        [from, first, { x: via.x - before, y: via.y }, via],
        [via, { x: via.x + after, y: via.y }, { x: to.x - after, y: to.y }, to],
      ]);
    });
  const best = [straight, ...around].map((curves) => ({ curves, cost: crossed(curves, obstacles) })).reduce((a, b) => (b.cost < a.cost - 1 ? b : a));
  const round = (p: Point) => `${Math.round(p.x)} ${Math.round(p.y)}`;
  return { d: `M${round(from)}` + best.curves.map(([, b, c, d]) => `C${round(b)} ${round(c)} ${round(d)}`).join(''), curves: best.curves };
}
