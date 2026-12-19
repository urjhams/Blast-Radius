import { useState } from 'react';
import type { Item, Letter, Result } from '../shared/types';
import { byUrgency, count, evidenceFor, isAffected, isNeverLinked, isShown, passes, reliesOn, whereFrom, type Filter } from './items';
import {
  BALL_RADIUS,
  CORE,
  FRAME,
  LABEL,
  SLOT,
  STAGE,
  ZOOM,
  asideHeight,
  cameraIn,
  cameraOut,
  glowRadius,
  hotRadius,
  panelRows,
  placesFor,
  threadPath,
  throughCamera,
  zoomLeftRows,
  zoomRightRows,
  type RightRow,
} from './layout';
import { Marker, ringSplit } from './marks';
import { NeverLinked, cssVars, gapOf } from './NeverLinked';
import { NotRelated } from './NotRelated';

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
  /** Never linked and still to answer, in a fixed order. */
  toAnswer: Item[];
  open: Item | undefined;
  /** What the result column shows when that is not the open item. */
  detail: Item | null;
  /** True after a press on an item, which moves faster than the camera. */
  switching: boolean;
  justLinked: string | null;
  /** The opening plays once, not each time someone comes back from the list. */
  arriving: boolean;
  onPick: (letter: Letter | null) => void;
  onOpen: (item: Item) => void;
  onDetail: (item: Item) => void;
  onMore: (filter: Filter) => void;
  /** Items marked as not related. They leave the map and wait at the foot of the panel. */
  notRelated: Item[];
  onUndo: (item: Item) => void;
  onNotRelated: () => void;
}

export function Stage(props: Props) {
  const { result, checking, picked, changing, play, filter, toAnswer, open, justLinked } = props;
  const { decision, sentences } = result;
  const items = result.items.filter(isShown);
  const found = result.items.filter((item) => item.source === 'found' && item.state === 'checked');
  const places = placesFor(sentences.length);
  const placeOf = (letter: Letter) => places[sentences.findIndex((s) => s.id === letter)]!;
  const camera = picked && placeOf(picked);

  // The close-up stays mounted on the way out, so it can travel back into its ball.
  const [closeUp, setCloseUp] = useState(picked);
  if (picked && picked !== closeUp) setCloseUp(picked);

  const openAt = open ? toAnswer.indexOf(open) : -1;
  const words = toAnswer.map((item) => ({ title: item.title, quote: evidenceFor(item, picked)?.quote ?? '' }));
  const foundHere = picked ? found.filter((item) => reliesOn(item, picked)) : found;
  const [asideOpen, setAsideOpen] = useState(false);
  const aside = asideHeight(props.notRelated.length, asideOpen);
  const panel = panelRows(words, openAt, aside);
  const asideTop = toAnswer.length > 0 ? panel.bottom : 250;
  const right = picked ? zoomRightRows(words, openAt, foundHere.length) : panel;
  const openY = (right.rows.find((row) => row.index === openAt)?.y ?? SLOT.top) + SLOT.markerDrop;
  const linked = items.filter((item) => !isNeverLinked(item));
  const counted = items.filter((item) => passes(item, filter));
  const unplaced = items.filter((item) => item.evidence.length === 0);
  const gap = open && gapOf(open, found, sentences, places);

  return (
    <section
      className={['stage', picked && 'zoomed', props.arriving && 'arriving', props.switching && 'switching', filter && `only-${filter}`].filter(Boolean).join(' ')}
      aria-label={picked ? `Map, sentence ${picked}` : 'Map'}
    >
      <div className="halves" />
      <div className="disc" />
      <div className="rim" />
      {checking && !picked && <div className="pulse" style={{ left: CORE.x, top: CORE.y }} />}

      <div className="overview" style={camera ? { transform: cameraIn(camera) } : undefined} aria-hidden={picked !== null}>
        <svg width={STAGE.width} height={STAGE.height} aria-hidden="true">
          {places.map((at, i) => (
            <line key={i} className="joint" x1={CORE.x} y1={CORE.y} x2={at.x} y2={at.y} />
          ))}
          {places.map((at, i) => {
            const own = linked.filter((item) => reliesOn(item, sentences[i]!.id));
            const glow = glowRadius(own.length, at);
            const hot = hotRadius(own.filter(isAffected).length, glow);
            return (
              <g key={i}>
                {own.length > 0 && <circle className="clearing" cx={at.x} cy={at.y} r={glow} />}
                <g className="soft">
                  {Array.from({ length: 9 }, (_, n) => (
                    <circle key={n} className="glow" cx={at.x} cy={at.y} r={(glow * (n + 1)) / 9} />
                  ))}
                </g>
                <g className="warm">
                  {Array.from({ length: 7 }, (_, n) => (
                    <circle key={n} className="glow hot" cx={at.x} cy={at.y} r={(hot * (n + 1)) / 7} />
                  ))}
                </g>
              </g>
            );
          })}
          {changing === 'all' &&
            places.map((at, i) => (
              <line key={`${play} ${i}`} className="lit" style={delay(i)} x1={CORE.x} y1={CORE.y} x2={at.x} y2={at.y} />
            ))}
          {open && gap && !picked && (
            <g className="thread" key={open.id}>
              <circle className="gap" cx={gap.x} cy={gap.y} r="7" />
              <path
                d={threadPath({ x: gap.x + 8, y: gap.y }, { x: FRAME.x, y: openY })}
              />
            </g>
          )}
        </svg>
        {sentences.map((s, i) => {
          const own = items.filter((item) => reliesOn(item, s.id));
          const at = places[i]!;
          const glow = glowRadius(own.filter((item) => !isNeverLinked(item)).length, at);
          return (
            <div key={s.id} className="topic" style={{ left: at.x - LABEL.width / 2, top: at.y + glow + LABEL.gap }}>
              <strong>
                <i>{s.topic}</i>
              </strong>
              <span>
                {filter
                  ? `${own.filter((item) => passes(item, filter)).length} ${NOTE_WORDS[filter]}`
                  : own.length === 0
                    ? checking ? 'Checking' : 'No items'
                    : `${own.filter(isAffected).length} of ${own.length} affected`}
              </span>
            </div>
          );
        })}
        {found.map((item) => {
          const at = item.answer === 'linked' && gapOf(item, found, sentences, places);
          if (!at) return null;
          const from = cssVars({ '--from-x': `${SLOT.markerX - at.x}px`, '--from-y': `${openY - at.y}px` });
          return (
            <button
              key={item.id}
              type="button"
              title={item.title}
              aria-label={`${item.title}, linked. See it or unlink it`}
              className={['in-glow', item.id === justLinked && 'fly', item === props.detail && 'chosen', !passes(item, filter) && 'dim'].filter(Boolean).join(' ')}
              style={{ left: at.x, top: at.y, ...from }}
              onClick={() => props.onDetail(item)}
            >
              <Marker item={item} />
            </button>
          );
        })}
      </div>

      {closeUp && sentences.some((s) => s.id === closeUp) && (
        <CloseUp
          key={closeUp}
          letter={closeUp}
          away={cameraOut(placeOf(closeUp))}
          leaving={!picked}
          result={result}
          linked={byUrgency(linked.filter((item) => reliesOn(item, closeUp)))}
          filter={filter}
          toAnswer={toAnswer}
          openAt={openAt}
          right={picked ? right.rows : []}
          lit={changing !== null}
          play={play}
          onDetail={props.onDetail}
          onMore={() => props.onMore(null)}
        />
      )}

      {sentences.map((s, i) => {
        const own = items.filter((item) => reliesOn(item, s.id) && passes(item, filter));
        const at = places[i]!;
        const isPicked = s.id === picked;
        const to = isPicked ? ZOOM : camera ? throughCamera(at, camera) : at;
        // Drawn at its largest size and scaled down, because Safari blurs what is scaled up.
        const scale = isPicked ? 1 : ((camera ? ZOOM.scale : 1) * BALL_RADIUS) / ZOOM.ballRadius;
        return (
          <button
            key={s.id}
            id={`ball-${s.id}`}
            type="button"
            className={['ball', camera && !isPicked && 'gone', (changing === 'all' || changing === s.id) && 'changing'].filter(Boolean).join(' ')}
            style={{ transform: `translate(${to.x}px, ${to.y}px) scale(${scale})`, background: ring(own, filter) }}
            aria-label={`Sentence ${s.id}, ${filter ? `${own.length} ${NOTE_WORDS[filter]}` : `${count(own.length, 'item')}, ${own.filter(isAffected).length} affected`}. Zoom ${isPicked ? 'out' : 'in'}`}
            onClick={() => props.onPick(isPicked ? null : s.id)}
          >
            <span className="ball-face">
              <span>{s.id}</span>
              <strong>{own.length}</strong>
            </span>
          </button>
        );
      })}

      <button
        type="button"
        className={changing === 'all' ? 'core changing' : 'core'}
        disabled={!picked}
        style={{
          transform: picked ? `translate(${ZOOM.x}px, ${ZOOM.coreY}px) scale(${ZOOM.coreRadius / CORE.radius})` : `translate(${CORE.x}px, ${CORE.y}px)`,
          background: ring(counted, filter),
        }}
        aria-label={picked ? `${count(counted.length, 'item')}, see all. Zoom out` : filter ? `${counted.length} ${NOTE_WORDS[filter]}` : `${count(counted.length, 'item')} in total`}
        onClick={() => props.onPick(null)}
      >
        <span className="ball-face">
          <strong>{counted.length}</strong>
          <span>{picked ? 'see all' : counted.length === 1 ? 'item' : 'items'}</span>
        </span>
      </button>

      <div className="caption" aria-hidden={picked !== null}>
        <strong>Already linked, {linked.length}</strong>
        <p>Pick a sentence to open it</p>
        {unplaced.length > 0 && !checking && (
          <button type="button" className="more" onClick={() => props.onMore(null)}>
            {unplaced.length} without a sentence, in the list
          </button>
        )}
      </div>

      <NeverLinked
        decision={decision}
        sentences={sentences}
        places={places}
        items={toAnswer}
        open={open}
        found={foundHere}
        rows={right.rows}
        hidden={right.hidden}
        moreY={right.moreY}
        panelBottom={asideTop + aside}
        picked={picked}
        filter={filter}
        checking={checking}
        onOpen={props.onOpen}
        onMore={() => props.onMore('never')}
      />
      {!picked && (
        <NotRelated
          decision={decision}
          items={props.notRelated}
          top={asideTop}
          openY={openY - SLOT.markerDrop}
          open={asideOpen}
          onToggle={() => setAsideOpen(!asideOpen)}
          onUndo={props.onUndo}
          onMore={props.onNotRelated}
        />
      )}

      {changing && (
        <div key={play} className="wave" style={picked ? { left: ZOOM.x, top: ZOOM.y } : { left: CORE.x, top: CORE.y }} />
      )}
    </section>
  );
}

const NOTE_WORDS = { affected: 'affected', review: 'to review', never: 'never linked', unsure: 'not sure' };
const ring = (items: Item[], filter: Filter) => (filter === 'never' && items.length > 0 ? 'var(--ai)' : ringSplit(items));
const delay = (order: number) => ({ animationDelay: `${200 + order * 45}ms` });

interface CloseUpProps {
  letter: Letter;
  away: string;
  leaving: boolean;
  result: Result;
  linked: Item[];
  filter: Filter;
  toAnswer: Item[];
  openAt: number;
  right: RightRow[];
  lit: boolean;
  play: number;
  onDetail: (item: Item) => void;
  onMore: () => void;
}

/** What one sentence looks like from close by: linked items on the left, lines to both sides. */
function CloseUp({ letter, away, leaving, result, linked: all, filter, toAnswer, openAt, right, lit, play, onDetail, onMore }: CloseUpProps) {
  // Nobody has to look for a match behind "more in the list" while others take the places.
  const linked = all.length > 11 ? [...all].sort((a, b) => Number(passes(b, filter)) - Number(passes(a, filter))) : all;
  const { rows, hidden, moreY } = zoomLeftRows(linked.map((item) => item.title));
  const left = ZOOM.x - ZOOM.ballRadius;
  const start = ZOOM.x + ZOOM.ballRadius;
  const lines = [
    ...right.map((row) => {
      const y = row.y + SLOT.markerDrop;
      const end = row.index === openAt ? FRAME.x : SLOT.markerX - 13;
      return { item: toAnswer[row.index]!, d: `M${start} ${ZOOM.y}C${start + 34} ${ZOOM.y} ${start + 8} ${y} ${end} ${y}`, dashed: true };
    }),
    ...rows.map((row, i) => {
      const y = row.y + row.height / 2;
      return { item: linked[i]!, d: `M${left} ${ZOOM.y}C${left - 46} ${ZOOM.y} ${left - 4} ${y} ${row.x + 10} ${y}`, dashed: false };
    }),
  ];
  const litOrder = lit ? lines.filter(({ item }) => isAffected(item)).map(({ item }) => item.id) : [];

  return (
    <div className={leaving ? 'close-up leaving' : 'close-up'} style={cssVars({ '--away': away })}>
      <svg width={STAGE.width} height={STAGE.height} aria-hidden="true">
        <line className="divider" x1={ZOOM.x} y1="0" x2={ZOOM.x} y2={STAGE.height} />
        <line className="stem" x1={ZOOM.x} y1={ZOOM.coreY} x2={ZOOM.x} y2={ZOOM.y} />
        {lines.map(({ item, d, dashed }) => (
          <path key={item.id} d={d} className={[isAffected(item) ? 'line affected' : 'line', dashed && 'dashed', !passes(item, filter) && 'dim'].filter(Boolean).join(' ')} />
        ))}
        {lines
          .filter(({ item }) => litOrder.includes(item.id))
          .map(({ item, d }) => (
            <path key={`${play} ${item.id}`} d={d} className="lit" style={delay(litOrder.indexOf(item.id))} />
          ))}
      </svg>
      <h2 className="linked-title">Already linked, {linked.length}</h2>
      {linked.length === 0 && <p className="linked-empty">Nobody linked anything to this sentence.</p>}
      <ul>
        {rows.map((row, i) => {
          const item = linked[i]!;
          const others = item.evidence.filter((e) => e.sentence !== letter).map((e) => e.sentence);
          const order = litOrder.indexOf(item.id);
          return (
            <li key={item.id} className={passes(item, filter) ? undefined : 'dim'} style={{ top: row.y, height: row.height, width: row.x + 12, ...cssVars({ '--lines': row.lines }) }}>
              <button type="button" title={item.title} onClick={() => onDetail(item)}>
                <span className="name">
                  <span className="title">{item.title}</span>
                  <span className="where">
                    {whereFrom(item, result.decision)}
                    {others.length > 0 && `, also in ${others.join(' and ')}`}
                  </span>
                </span>
                <span key={play} className={order >= 0 ? 'pop' : undefined} style={delay(order)}>
                  <Marker item={item} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <button type="button" className="more" style={{ right: STAGE.width - 320, top: moreY }} onClick={onMore}>
          {hidden} more in the list
        </button>
      )}
    </div>
  );
}
