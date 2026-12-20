import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import type { Decision, Item, Letter, Result } from '../shared/types';
import { WHEEL, angleOf, arcLabel, markScale, nameFor, pitchAt, runsOf, spansFor, startsFor } from './branchWheel';
import { FILTER_WORDS, count, isAffected, isNeverLinked, isShown, needsReview, passes, reliesOn, type Filter } from './items';
import { MarkerShape } from './marks';

export type Change = Letter | 'all' | null;

interface Props {
  result: Result;
  checking: boolean;
  picked: Letter | null;
  changing: Change;
  /** Goes up with every "Play again", so the preview starts over. */
  play: number;
  /** Everything outside the filter steps back, and the numbers count only what passes it. */
  filter: Filter;
  /** The item the result column explains. */
  current: Item | undefined;
  /** The opening plays once, not each time someone comes back from the list. */
  arriving: boolean;
  /** The sentences still fly to the left column, so the items wait for them. */
  landing: boolean;
  onPick: (letter: Letter | null) => void;
  onOpen: (item: Item) => void;
  onDetail: (item: Item) => void;
  onMore: (filter: Filter) => void;
}

const TRACKS = [
  { word: 'Affected', radius: WHEEL.tracks.affected, fits: isAffected },
  { word: 'Needs review', radius: WHEEL.tracks.review, fits: needsReview },
  { word: 'Never linked', radius: WHEEL.tracks.never, fits: isNeverLinked },
];
/** From the hub outwards: linked and affected, linked and to review, never linked. */
const rank = (item: Item) => (isNeverLinked(item) ? 2 : isAffected(item) ? 0 : 1);
const turn = (degrees: number) => ({ transform: `rotate(${degrees}deg)` });
const point = (degrees: number, radius: number) => {
  const a = (degrees * Math.PI) / 180;
  return `${(radius * Math.cos(a)).toFixed(1)} ${(radius * Math.sin(a)).toFixed(1)}`;
};
/** A round line end shows even without length, so nothing is ever drawn with a length of zero. */
const arc = (from: number, span: number): CSSProperties => ({ ...turn(from), strokeDasharray: `${Math.max(0.01, span)} 360` });
const press = (go: () => void) => ({
  role: 'button',
  tabIndex: 0,
  onClick: go,
  onKeyDown: (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    go();
  },
});

/** The branch wheel: the count in the middle, the sentences around it, and on each sentence every item that relies on it. */
export function Stage({ result, checking, picked, changing, play, filter, current, arriving, landing, onPick, onOpen, onDetail, onMore }: Props) {
  const { sentences } = result;
  const items = result.items.filter(isShown);
  const unplaced = picked ? [] : items.filter((item) => item.evidence.length === 0 && passes(item, filter));
  const counted = items.filter((item) => passes(item, filter) && (!picked || reliesOn(item, picked)));
  const checked = counted.filter((item) => item.state === 'checked');

  const lists = sentences.map(({ id }) => items.filter((item) => reliesOn(item, id)).sort((a, b) => rank(a) - rank(b)));
  const spans = spansFor(lists.map((list) => list.length), sentences.findIndex(({ id }) => id === picked));
  const starts = startsFor(spans);
  const branches = sentences.map((sentence, i) => {
    const list = lists[i]!;
    const at = (n: number) => angleOf(starts[i]!, spans[i]!, list.length, n);
    return { ...sentence, list, at, from: starts[i]!, span: spans[i]!, step: spans[i]! / Math.max(1, list.length), folded: picked !== null && picked !== sentence.id };
  });

  const order = new Map(branches.flatMap(({ id, list }) => list.map((item) => id + item.id)).map((key, n) => [key, n]));
  /** Rare, because the app checks at most 60 items: folded sentences then keep their dots and drop their twigs and tracks, so the turn stays smooth. */
  const crowded = order.size > 70;

  const isLit = (item: Item, letter: Letter) => isAffected(item) && (changing === 'all' || changing === letter);
  const lit = branches.flatMap(({ id, list }) => list.filter((item) => isLit(item, id)).map((item) => id + item.id));
  const places = current ? branches.flatMap(({ list, at }) => (list.includes(current) ? [at(list.indexOf(current))] : [])) : [];
  const word = (n: number) => (filter ? `${n} ${FILTER_WORDS[filter]}` : count(n, 'item'));

  return (
    <section className={arriving ? 'stage arriving' : 'stage'} aria-label={picked ? `Map, sentence ${picked}` : 'Map'}>
      <svg className="wheel" width="832" height="820" viewBox={`${-WHEEL.x} ${-WHEEL.y} 832 820`} role="group" aria-label="Branch wheel. The list has the same items and actions.">
        <defs>
          {/* Words on the upper half run over the arc, words on the lower half under it, so none stands on its head. */}
          <path id="wheel-up" d="M-107.45 0A107.45 107.45 0 0 1 107.45 0" />
          <path id="wheel-down" d="M-116.55 0A116.55 116.55 0 0 0 116.55 0" />
        </defs>

        <g className="track" aria-hidden="true">
          {TRACKS.map(({ word, radius }) => (
            <g key={word}>
              <path className="rail" d={`M${point(-89.4, radius)}A${radius} ${radius} 0 1 1 ${point(-103, radius)}`} />
              <text x="-4" y={-radius + 4} textAnchor="end">
                {word}
              </text>
            </g>
          ))}
          {branches.flatMap(({ id, list, at, folded }) =>
            folded && crowded ? [] : TRACKS.flatMap(({ word, radius, fits }) =>
              runsOf(list.flatMap((item, n) => (fits(item) ? [n] : []))).map(([from, to], n) => (
                <circle key={id + word + n} className={folded ? 'run mv far' : 'run mv'} r={radius} pathLength="360" style={arc(at(from), at(to) - at(from))} />
              )),
            ),
          )}
        </g>

        {checking && !picked && <circle className="pulse" r="235" />}

        <g aria-hidden="true">
          {current && places.length > 1 && (
            <path
              key={current.id + places.join()}
              className="twice"
              d={places.slice(1).map((to, n) => `M${point(places[n]!, WHEEL.twigTo)}Q0 0 ${point(to, WHEEL.twigTo)}`).join('')}
            />
          )}
          {branches.map(({ id, list, at, from, span, folded }) => {
            const linked = list.filter((item) => !isNeverLinked(item)).length;
            return (
              <g key={id} className={['tree mv', folded && 'far', list.length === 0 && 'empty'].filter(Boolean).join(' ')}>
                <circle className="branch mv" r={WHEEL.branch} pathLength="360" style={arc(at(0), at(list.length - 1) - at(0))} />
                <line className="branch mv" x1={WHEEL.trunkFrom} x2={WHEEL.branch} style={turn(from + span / 2)} />
                <circle className={linked ? 'band mv' : 'band mv empty'} r={WHEEL.band} pathLength="360" style={arc(at(0), at(linked - 1) - at(0))} />
              </g>
            );
          })}
        </g>

        {branches.map(({ id, topic, list, from, span, folded }) => {
          const middle = from + span / 2;
          const low = Math.sin((middle * Math.PI) / 180) > 0.02;
          const label = arcLabel(id, topic, span, folded);
          const line = arc(from + WHEEL.cap, span - 2 * WHEEL.cap);
          return (
            <g
              key={id}
              id={`ball-${id}`}
              className={['ball', picked === id && 'picked', (changing === 'all' || changing === id) && 'changing'].filter(Boolean).join(' ')}
              aria-label={`Sentence ${id}, ${topic}, ${word(list.filter((item) => passes(item, filter)).length)}. ${picked === id ? 'See all' : 'Open it'}`}
              {...press(() => onPick(picked === id ? null : id))}
            >
              <circle className="focus mv" r={WHEEL.sentence} pathLength="360" style={line} />
              <circle className="arc mv" r={WHEEL.sentence} pathLength="360" style={line} />
              <Fresh on={label + low}>
                <g className="mv" style={turn(low ? middle - 90 : middle + 90)}>
                  <text textAnchor="middle">
                    <textPath href={low ? '#wheel-down' : '#wheel-up'} startOffset="50%">
                      {label}
                    </textPath>
                  </text>
                </g>
              </Fresh>
            </g>
          );
        })}

        <g
          className="core"
          aria-label={picked ? `${word(counted.length)}, see all` : `${word(counted.length)} in total`}
          {...(picked ? press(() => onPick(null)) : { role: 'img' })}
        >
          <circle className="focus" r={WHEEL.hub} />
          <circle className={checked.length ? 'hub' : 'hub unchecked'} r={WHEEL.hub} />
          <circle className="share mv" r={WHEEL.hub} pathLength="100" strokeDasharray={`${checked.length ? (checked.filter(isAffected).length / checked.length) * 100 : 0} 100`} transform="rotate(-90)" />
          <text className="number" y="6" textAnchor="middle">
            {counted.length}
          </text>
          <text y="22" textAnchor="middle">
            {picked ? 'see all' : counted.length === 1 ? 'item' : 'items'}
          </text>
        </g>

        {/* Not in the Tab order: up to 70 stops before the next column is a trap, and the list has the same items. */}
        <g aria-hidden="true">
          {branches.flatMap(({ id, list, at, from, step, folded }) =>
            result.items
              // What someone just marked as not related stays, unseen, so it can fade where it stood.
              .filter((item) => reliesOn(item, id) && (isShown(item) || item.answer === 'not_related'))
              .map((item) => {
                const key = id + item.id;
                const n = list.indexOf(item);
                return (
                  <Spot
                    key={key}
                    item={item}
                    decision={result.decision}
                    angle={n < 0 ? from + list.filter((other) => rank(other) <= rank({ ...item, answer: null })).length * step : at(n)}
                    step={step}
                    picked={picked === id}
                    look={n < 0 ? 'gone' : folded ? 'far' : !passes(item, filter) ? 'dim' : ''}
                    on={current?.id === item.id}
                    bare={folded && crowded}
                    wait={(landing ? 700 : 150) + Math.round((order.get(key) ?? 0) * Math.min(14, 640 / order.size))}
                    lit={isLit(item, id) ? 200 + Math.round(lit.indexOf(key) * Math.min(45, 776 / lit.length)) : null}
                    play={play}
                    onPress={() => (isNeverLinked(item) ? onOpen(item) : onDetail(item))}
                  />
                );
              }),
          )}
        </g>
      </svg>
      {unplaced.length > 0 && !checking && (
        <button type="button" className="more unplaced" onClick={() => onMore(null)}>
          {unplaced.length} without a sentence, in the list
        </button>
      )}
    </section>
  );
}

interface SpotProps {
  item: Item;
  decision: Decision;
  angle: number;
  step: number;
  picked: boolean;
  look: string;
  on: boolean;
  bare: boolean;
  wait: number;
  /** When its twig lights up, if a change would affect it. */
  lit: number | null;
  play: number;
  onPress: () => void;
}

/** One item, drawn as if it pointed right, then turned to its place: twig, dot, track dots, name. */
function Spot({ item, angle, step, picked, look, on, bare, wait: waitNow, lit, play, onPress }: SpotProps) {
  // Places change while answers come in, and a new delay would play the arrival again.
  const [wait] = useState(waitNow);
  const name = look === 'far' || look === 'gone' ? null : nameFor(item.title, step, picked);
  const left = Math.cos((angle * Math.PI) / 180) < -0.001;
  const x = left ? -WHEEL.name : WHEEL.name;
  const lines = name ? name.lines.length + (name.meta ? 1 : 0) : 0;
  const y = (n: number) => 4 + (n - (lines - 1) / 2) * (name?.step ?? 0);
  const anchor = left ? 'end' : 'start';
  const words = [left, name?.size, ...(name?.lines ?? [])].join();
  const height = Math.min(44, pitchAt(step));
  return (
    <g className={['item mv', look, on && 'on', isNeverLinked(item) && 'never', picked && 'big'].filter(Boolean).join(' ')} style={turn(angle)} onClick={onPress}>
      <title>{item.title}</title>
      <g className="comes" style={{ animationDelay: `${wait}ms` }}>
        <rect className="reach" x={WHEEL.twigTo} y={-height / 2} width={WHEEL.nameEnd - WHEEL.twigTo} height={height} />
        {!bare && <line className="branch" x1={WHEEL.branch} x2={WHEEL.twigTo} />}
        {lit !== null && <line key={play} className="lit" x1={WHEEL.branch} x2={WHEEL.twigTo} style={{ animationDelay: `${lit}ms` }} />}
        <g transform={`translate(${WHEEL.band} 0) scale(${markScale(step).toFixed(3)})`}>
          {/* Squares turn back, so they stay level. */}
          <g className="marker mv" style={needsReview(item) ? turn(-angle) : undefined}>
            <MarkerShape item={item} />
          </g>
          {on && <circle className="halo" r="14" />}
        </g>
        {TRACKS.map(({ word, radius, fits }) => !bare && fits(item) && <circle key={word} className={radius === WHEEL.tracks.never ? 'track spot never' : 'track spot'} cx={radius} r="3.4" />)}
        <Fresh on={words}>
          {name && (
            <g transform={left ? 'rotate(180)' : undefined} textAnchor={anchor}>
              {name.lines.map((line, n) => (
                <text key={n} className="title" x={x} y={y(n)} style={{ fontSize: name.size }}>
                  {line}
                </text>
              ))}
              {name.meta && (
                <text className="where" x={x} y={y(name.lines.length)}>
                  {cut([item.key, item.owner ?? 'no owner'].join(', '))}
                </text>
              )}
            </g>
          )}
        </Fresh>
      </g>
    </g>
  );
}

/** Words that changed fade in at their new size. The first ones are part of the opening. */
function Fresh({ on, children }: { on: string; children: ReactNode }) {
  const [first, setFirst] = useState<string | null>(on);
  if (first !== null && first !== on) setFirst(null);
  return (
    <g key={on} className={first === null ? 'fresh' : undefined}>
      {children}
    </g>
  );
}

const cut = (text: string) => (text.length > 28 ? text.slice(0, 27).trimEnd() + '…' : text);
