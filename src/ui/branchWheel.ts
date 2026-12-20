// Where everything stands on the branch wheel. Pure numbers, so tests can prove nothing overlaps.
// Angles are degrees, 0 points right, and they grow clockwise. Radii are px from the centre of the wheel.

export const WHEEL = {
  /** On the 832 x 820 stage. */
  x: 416,
  y: 410,
  hub: 58,
  /** The sentence: middle of the arc and its thickness. */
  sentence: 112,
  sentenceWidth: 27,
  trunkFrom: 126,
  branch: 144,
  twigTo: 172,
  /** The band that holds the dots of linked items. */
  band: 182,
  bandWidth: 18,
  /** Names start here and may not pass the first track. */
  name: 201,
  nameEnd: 361,
  tracks: { affected: 368, review: 382, never: 396 },
  trackWidth: 11,
  /** The gap at the top holds the names of the tracks. */
  start: -86,
  topGap: 26,
  gap: 8,
  /** Half of the round cap of a sentence arc, in degrees. */
  cap: 7,
};

const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** Space between two neighbours where their names start, the tightest place. */
export const pitchAt = (step: number) => WHEEL.name * rad(step);

/** How much of the circle each sentence gets. The picked one opens, the others fold up in their places. */
export function spansFor(counts: number[], picked: number): number[] {
  const n = counts.length;
  const room = 360 - WHEEL.topGap - WHEEL.gap * (n - 1);
  if (picked >= 0) {
    const folded = n > 4 ? 18 : 24;
    return counts.map((_, i) => (i === picked ? room - folded * (n - 1) : folded));
  }
  const least = Math.min(54, (room / n) * 0.8);
  // A sentence below the least gets the least, and the others share what is left. That can push another one below.
  const fixed = counts.map(() => false);
  for (;;) {
    const total = counts.reduce((sum, count, i) => sum + (fixed[i] ? 0 : count), 0);
    const left = room - least * fixed.filter(Boolean).length;
    if (total === 0) return counts.map((_, i) => (fixed[i] ? least : left / fixed.filter((f) => !f).length));
    const low = counts.findIndex((count, i) => !fixed[i] && (count / total) * left < least);
    if (low < 0) return counts.map((count, i) => (fixed[i] ? least : (count / total) * left));
    fixed[low] = true;
  }
}

export function startsFor(spans: number[]): number[] {
  let at = WHEEL.start;
  return spans.map((span) => {
    const from = at;
    at += span + WHEEL.gap;
    return from;
  });
}

/** The middle of the nth of count places in a sentence. */
export const angleOf = (from: number, span: number, count: number, n: number) => from + ((n + 0.5) * span) / Math.max(count, 1);

export interface Name {
  lines: string[];
  size: number;
  step: number;
  /** The key and the owner, only where there is room for one more line. */
  meta: boolean;
}

/** Names get shorter as places get tighter, and leave when they could not be read. The dot always stays. */
export function nameFor(title: string, step: number, picked: boolean): Name | null {
  const pitch = pitchAt(step);
  if (picked && pitch >= 30) {
    const lines = wrapTitle(title, 22, pitch >= 44 ? 2 : 1);
    return { lines, size: 15, step: 15, meta: true };
  }
  if (pitch >= 22) return { lines: wrapTitle(title, 25, 2), size: 12.5, step: 12, meta: false };
  if (pitch >= 12.5) return { lines: wrapTitle(title, 25, 1), size: 12.5, step: 12, meta: false };
  return null;
}

/** Dots shrink where places are tight, so neighbours never melt together. 1 is a dot of radius 6 with a ring of radius 10. */
export const markScale = (step: number) => Math.max(0.2, Math.min(0.9, (WHEEL.band * rad(step)) / 21));

export function wrapTitle(title: string, perLine: number, most: number): string[] {
  const lines = [''];
  for (const word of title.split(/\s+/)) {
    const last = lines[lines.length - 1]!;
    if (last && last.length + 1 + word.length > perLine) lines.push(word);
    else lines[lines.length - 1] = last ? last + ' ' + word : word;
  }
  const cut = lines.length > most ? [...lines.slice(0, most - 1), lines.slice(most - 1).join(' ')] : lines;
  return cut.map((line) => (line.length > perLine ? line.slice(0, perLine - 1).trimEnd() + '…' : line));
}

/** The topic stands on its arc when it fits. Otherwise the letter does, and the column on the left has the sentence. */
export function arcLabel(letter: string, topic: string, span: number, folded: boolean): string {
  const full = letter + '  ' + topic;
  return !folded && full.length * 5.9 <= WHEEL.sentence * rad(span) + 4 ? full : letter;
}

/** Neighbours in one track join into one bar. Takes the positions that belong to the track, in order. */
export function runsOf(positions: number[]): [number, number][] {
  const runs: [number, number][] = [];
  for (const p of positions) {
    const last = runs[runs.length - 1];
    if (last && last[1] === p - 1) last[1] = p;
    else runs.push([p, p]);
  }
  return runs;
}
