import type { CSSProperties } from 'react';
import type { Decision, Item, Letter, Sentence } from '../shared/types';
import { evidenceFor, isUnsure, whereFrom } from './items';
import { PANEL, SLOT, gapFor, openInPlace, panelRows, zoomRightRows, type Place, type Point } from './layout';
import { Marker } from './marks';
import type { Answer } from './useAnalysis';

interface Props {
  decision: Decision;
  sentences: Sentence[];
  places: Place[];
  /** Still to answer, in a fixed order. */
  items: Item[];
  open: Item | undefined;
  /** Everything AI found here, answered or not. */
  found: Item[];
  picked: Letter | null;
  checking: boolean;
  previewing: boolean;
  onOpen: (item: Item) => void;
  onDetail: (item: Item) => void;
  onAnswer: (item: Item, answer: Answer) => void;
  onMore: () => void;
}

/** The right side of the map: a panel on the first screen, the right half when zoomed in. */
export function NeverLinked(props: Props) {
  const { decision, sentences, places, items, found, picked, checking, previewing } = props;
  const { open } = props;
  const closed = items.filter((item) => item !== open);
  const zoomed = zoomRightRows(closed.length, found.length);
  const panel = panelRows(closed.map((item) => item.title));
  const { hidden, moreY } = picked ? zoomed : panel;
  const { slotTop, rows } = openInPlace(picked ? zoomed : panel, picked ? zoomed.slotTop : SLOT.top, open ? items.indexOf(open) : 0);
  const evidence = open && evidenceFor(open, picked);
  const heading = open
    ? `Never linked, ${items.length}`
    : checking
      ? 'Looking for more'
      : found.length > 0
        ? 'Nothing left to link'
        : 'Nothing was forgotten';

  /** Where a marker flies in from: the gap in the glow of its sentence. */
  const arrival = (item: Item, markerY: number): CSSProperties => {
    const from = picked ? null : gapOf(item, found, sentences, places);
    return from ? cssVars({ '--from-x': `${from.x - SLOT.markerX}px`, '--from-y': `${from.y - markerY}px` }) : {};
  };

  return (
    <section className="never-linked" aria-labelledby="never-linked-title">
      <div className="panel-frame" style={{ height: (open ? panel.bottom : 250) - PANEL.y }} />
      <h2
        id="never-linked-title"
        tabIndex={-1}
        className={open ? 'never' : undefined}
        style={{ transform: `translateY(${picked ? 14 : PANEL.y + 16}px)` }}
      >
        {heading}
      </h2>
      {!picked && open && <p className="panel-help">Found by AI. Link it or rule it out.</p>}
      {!open && (
        <p className="panel-empty" style={{ top: picked ? 44 : 166 }}>
          {checking
            ? 'Items nobody linked show up here with their quote.'
            : found.length > 0
              ? 'Every item is answered. See what a change would cost.'
              : 'Every item we found was already linked.'}
        </p>
      )}
      {open && (
        <div className={previewing ? 'open-item previewing' : 'open-item'} style={{ transform: `translateY(${slotTop}px)` }}>
          <span className="arrive" style={arrival(open, slotTop + SLOT.markerDrop)}>
            <Marker item={open} />
          </span>
          <div className="name open-text" key={open.id}>
            <button type="button" title={open.title} onClick={() => props.onDetail(open)}>
              <span className="title">{open.title}</span>
              <span className="where">{whereFrom(open, decision)}</span>
            </button>
            {evidence && <p className="quote">“{evidence.quote}”</p>}
            {evidence && (
              <p className="where">
                {isUnsure(open)
                  ? `AI is not sure. May rely on ${evidence.sentence}.`
                  : `Relies on ${evidence.sentence}, ${sentences.find((s) => s.id === evidence.sentence)?.topic}`}
              </p>
            )}
          </div>
          <div className="answers" role="group" aria-label={open.title}>
            <button type="button" id="link-it" className="button primary" onClick={() => props.onAnswer(open, 'link')}>
              Link it
            </button>
            <button type="button" className="button" onClick={() => props.onAnswer(open, 'not_related')}>
              Not related
            </button>
          </div>
        </div>
      )}
      <ul>
        {rows.map((row, i) => {
          const item = closed[i]!;
          const quote = evidenceFor(item, picked)?.quote;
          return (
            <li key={item.id} style={{ transform: `translateY(${row.y}px)`, height: row.height, ...cssVars({ '--lines': row.lines }) }}>
              <button type="button" title={item.title} onClick={() => props.onOpen(item)}>
                <span className="arrive" style={arrival(item, row.y + SLOT.markerDrop)}>
                  <Marker item={item} />
                </span>
                <span className="name">
                  <span className="title">{item.title}</span>
                  <span className={picked ? 'quote' : 'where'}>{picked && quote ? `“${quote}”` : whereFrom(item, decision) + (isUnsure(item) ? ', not sure' : '')}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <button type="button" className="more never" style={{ transform: `translate(${SLOT.textX}px, ${moreY}px)` }} onClick={props.onMore}>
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
