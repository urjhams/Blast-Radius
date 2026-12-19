import type { CSSProperties } from 'react';
import type { Decision, Item, Letter, Sentence } from '../shared/types';
import { evidenceFor, isUnsure, passes, whereFrom, type Filter } from './items';
import { FRAME, PANEL, SLOT, gapFor, type Place, type Point, type RightRow } from './layout';
import { Marker } from './marks';

interface Props {
  decision: Decision;
  sentences: Sentence[];
  places: Place[];
  /** Still to answer, in a fixed order. */
  items: Item[];
  open: Item | undefined;
  /** Everything AI found here, answered or not. */
  found: Item[];
  rows: RightRow[];
  hidden: number;
  moreY: number;
  panelBottom: number;
  picked: Letter | null;
  filter: Filter;
  checking: boolean;
  onOpen: (item: Item) => void;
  onMore: () => void;
}

/**
 * The right side of the map: a panel on the first screen, the right half when zoomed in.
 * The open item only adds its quote here. The reason and the buttons are in the result column, so they stay in one place.
 */
export function NeverLinked(props: Props) {
  const { decision, sentences, places, items, open, found, rows, hidden, picked, checking } = props;
  const heading =
    items.length > 0
      ? `Never linked, ${items.length}`
      : checking
        ? 'Looking for more'
        : found.length > 0
          ? 'Nothing left to link'
          : 'Every item found is linked';
  const frame = rows.find((row) => items[row.index] === open);

  /** Where a marker flies in from: the gap in the glow of its sentence. */
  const arrival = (item: Item, markerY: number): CSSProperties => {
    const from = picked ? null : gapOf(item, found, sentences, places);
    return from ? cssVars({ '--from-x': `${from.x - SLOT.markerX}px`, '--from-y': `${from.y - markerY}px` }) : {};
  };

  return (
    <section className="never-linked" aria-labelledby="never-linked-title">
      <div className="panel-frame" style={{ height: (items.length > 0 ? props.panelBottom : 250) - PANEL.y }} />
      <h2
        id="never-linked-title"
        tabIndex={-1}
        className={items.length > 0 ? 'never' : undefined}
        style={{ transform: `translateY(${picked ? 14 : PANEL.y + 16}px)` }}
      >
        {heading}
      </h2>
      {!picked && items.length > 0 && <p className="panel-help">Found by AI. Pick one to see why.</p>}
      {items.length === 0 && (
        <p className="panel-empty" style={{ top: picked ? 44 : 166 }}>
          {checking
            ? 'Items nobody linked show up here with their quote.'
            : found.length > 0
              ? 'Every item is answered. See what a change would cost.'
              : 'Every item we found was already linked.'}
        </p>
      )}
      {frame && (
        <div
          className="open-frame"
          style={{ transform: `translateY(${frame.y - FRAME.above}px)`, height: frame.height + FRAME.above + FRAME.below }}
        />
      )}
      <ul>
        {rows.map((row) => {
          const item = items[row.index]!;
          const isOpen = item === open;
          const quote = evidenceFor(item, picked)?.quote;
          return (
            <li
              key={item.id}
              className={[isOpen && 'open', !passes(item, props.filter) && 'dim'].filter(Boolean).join(' ')}
              style={{ transform: `translateY(${row.y}px)`, ...cssVars({ '--lines': row.lines, '--quote-lines': row.quoteLines }) }}
            >
              <button
                type="button"
                title={item.title}
                aria-pressed={isOpen}
                style={{ height: row.press }}
                // The rows move when one opens, so the second half of a double press would hit another one.
                onClick={(event) => event.detail < 2 && props.onOpen(item)}
              >
                <span className="arrive" style={arrival(item, row.y + SLOT.markerDrop)}>
                  <Marker item={item} />
                </span>
                <span className="name">
                  <span className="title">{item.title}</span>
                  <span className={picked && quote && !isOpen ? 'quote' : 'where'}>
                    {picked && quote && !isOpen ? `“${quote}”` : whereFrom(item, decision) + (isUnsure(item) ? ', AI not sure' : '')}
                  </span>
                </span>
              </button>
              {quote && (
                <p className="quote" aria-hidden={!isOpen}>
                  “{quote}”
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <button type="button" className="more never" style={{ transform: `translate(${SLOT.textX}px, ${props.moreY}px)` }} onClick={props.onMore}>
          {hidden} more in the list
        </button>
      )}
    </section>
  );
}

/** Each found item owns one gap next to its main sentence, whatever happens to the others. */
export function gapOf(item: Item, found: Item[], sentences: Sentence[], places: Place[]): Point | null {
  const letter = item.evidence[0]?.sentence;
  const at = places[sentences.findIndex((s) => s.id === letter)];
  const index = found.filter((other) => other.evidence[0]?.sentence === letter).findIndex((other) => other.id === item.id);
  return at && index >= 0 ? gapFor(at, index) : null;
}

export const cssVars = (vars: Record<`--${string}`, string | number>) => vars as CSSProperties;
