import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Calls, PostOutcome } from '../shared/api';
import type { Item, Letter } from '../shared/types';
import { CommentReview } from './CommentReview';
import { DecisionColumn } from './DecisionColumn';
import { ItemList } from './ItemList';
import { byUrgency, count, evidenceFor, isAffected, isNeverLinked, isShown, isUnsure, needsReview, notAffectedText, reliesOn } from './items';
import { Brand } from './marks';
import { ResultColumn, affectedBy } from './ResultColumn';
import { Stage, type Change, type Filter } from './Stage';
import type { Answer, useAnalysis } from './useAnalysis';
import { PROBLEMS } from './words';

const narrowScreen = matchMedia('(max-width: 1179px)');
const watchNarrow = (changed: () => void) => {
  narrowScreen.addEventListener('change', changed);
  return () => narrowScreen.removeEventListener('change', changed);
};

/** Answering or opening an item moves buttons under the pointer, so the second half of a double press must not count. */
const DOUBLE_PRESS = 500;

export type TicketOutcome = NonNullable<Extract<Awaited<ReturnType<Calls['post']>>, { ok: true }>['data']['followUp']>;

const FILTERS = [
  { id: 'affected', word: 'Affected', passes: isAffected },
  { id: 'review', word: 'Needs review', passes: needsReview },
  { id: 'never', word: 'Never linked', passes: isNeverLinked },
  { id: 'unsure', word: 'AI not sure', passes: isUnsure },
] as const;

export function DecisionScreen({ analysis }: { analysis: ReturnType<typeof useAnalysis> }) {
  const { step, problem, decision, result } = analysis;
  const checking = step === 'checking';
  const narrow = useSyncExternalStore(watchNarrow, () => narrowScreen.matches);

  const [chosenView, setChosenView] = useState<'map' | 'list' | null>(null);
  const [filter, setFilter] = useState<Filter>(null);
  const [picked, setPicked] = useState<Letter | null>(null);
  const [changing, setChanging] = useState<Change>(null);
  const [play, setPlay] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [note, setNote] = useState<{ text: string; undo?: Item } | null>(null);
  const [justLinked, setJustLinked] = useState<string | null>(null);
  const [arriving, setArriving] = useState(true);
  // Kept here, so leaving the review while it posts loses nothing.
  const [posted, setPosted] = useState<Record<string, PostOutcome>>({});
  const [tickets, setTickets] = useState<Record<string, TicketOutcome>>({});
  const [posting, setPosting] = useState(false);
  const movedAt = useRef(-DOUBLE_PRESS);
  const isDoublePress = () => {
    if (performance.now() - movedAt.current < DOUBLE_PRESS) return true;
    movedAt.current = performance.now();
    return false;
  };

  const shown = result?.items.filter(isShown) ?? [];
  const inScope = picked ? shown.filter((item) => reliesOn(item, picked)) : shown;
  const nothingOnMap = step === 'done' && shown.length > 0 && shown.every((item) => item.evidence.length === 0);
  const view = chosenView ?? (narrow || nothingOnMap ? 'list' : 'map');
  const detail = result?.items.find((item) => item.id === detailId) ?? null;

  // Moves the focus once the next screen is drawn.
  const focusNext = useRef<(() => HTMLElement | null | undefined) | null>(null);
  const cameFrom = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    focusNext.current?.()?.focus({ preventScroll: true });
    focusNext.current = null;
  });
  const focusOn = (id: string) => {
    focusNext.current = () => document.getElementById(id);
  };
  const within = (selector: string) => document.activeElement?.closest(selector) != null;

  /** A message without an Undo button is old news after the next step. */
  const dropNote = () => setNote((old) => (old?.undo ? old : null));

  function show(next: 'map' | 'list', nextFilter: Filter = null) {
    dropNote();
    setChosenView(next);
    setFilter(nextFilter);
    setReviewing(false);
    setArriving(false);
  }

  function showList(nextFilter: Filter) {
    show('list', nextFilter);
    focusOn('list-title');
  }

  function pick(letter: Letter | null) {
    if (!letter && picked && within('.stage')) focusOn(`ball-${picked}`);
    dropNote();
    setPicked(letter);
    setChanging(null);
    setDetailId(null);
    setReviewing(false);
  }

  function change(next: Change) {
    dropNote();
    if (next === 'all') setPicked(null);
    setChanging(next);
    setPlay(play + 1);
    setDetailId(null);
    setReviewing(false);
    if (!next && picked) focusNext.current = () => document.querySelector<HTMLElement>('.sentence-actions button');
  }

  function showDetail(item: Item | null) {
    if (item) {
      cameFrom.current = document.activeElement as HTMLElement;
      focusOn('detail-back');
    } else focusNext.current = () => (cameFrom.current?.isConnected ? cameFrom.current : null);
    setDetailId(item?.id ?? null);
  }

  async function answer(item: Item, next: Answer, thenOpen: string | null = null) {
    if (next === 'undo') {
      setOpenId(item.id);
      focusNext.current = () =>
        document.getElementById('link-it') ?? document.querySelector<HTMLElement>('[data-link-it]') ?? document.getElementById('list-title');
      setNote({ text: item.state === 'checked' ? `${item.key} is back.` : `${item.key} will be in the next check.` });
    } else {
      if (isDoublePress()) return;
      const inList = [...document.querySelectorAll('[data-link-it]')];
      const at = inList.findIndex((button) => button.closest('li')?.contains(document.activeElement));
      focusNext.current = () => {
        const left = document.querySelectorAll<HTMLElement>('[data-link-it]');
        return view === 'list'
          ? (left[Math.min(Math.max(at, 0), left.length - 1)] ?? document.getElementById('list-title'))
          : (document.getElementById('link-it') ?? document.getElementById('never-linked-title'));
      };
      setOpenId(thenOpen);
      setDetailId(null);
      setJustLinked(next === 'link' ? item.id : null);
      setNote({
        text: `${item.key} is ${next === 'link' ? 'linked' : 'not related'}.`,
        undo: { ...item, answer: next === 'link' ? 'linked' : 'not_related' },
      });
    }
    if (await analysis.answer(item, next)) return;
    setNote({ text: `${item.key} could not be saved, so nothing changed in Jira. Try again.`, undo: next === 'undo' ? item : undefined });
  }

  function closeReview() {
    if (posting) return;
    setReviewing(false);
    focusOn('draft');
  }

  useEffect(() => {
    const goBack = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (reviewing) closeReview();
      else if (detail) showDetail(null);
      else if (picked) pick(null);
      else if (changing) change(null);
    };
    addEventListener('keydown', goBack);
    return () => removeEventListener('keydown', goBack);
  });

  if (!decision) {
    return (
      <div className="screen">
        <header>
          <Brand />
        </header>
        {problem ? <Notice code={problem.code} onTryAgain={analysis.open} /> : <p className="second">Opening the page</p>}
      </div>
    );
  }

  const letter = changing === 'all' ? null : changing;
  /** A comment is about one sentence, so the same item can still get one about another sentence. */
  const about = (item: Item) => evidenceFor(item, letter)?.sentence ?? null;
  const postedKey = (item: Item) => `${item.id} ${about(item)}`;
  const postedFor = (item: Item): PostOutcome | undefined => {
    const before = result?.comments?.find((comment) => comment.itemId === item.id && comment.sentence === about(item));
    return posted[postedKey(item)] ?? (before && { itemId: item.id, ok: true, url: before.url });
  };

  const stage = !result ? (
    step === 'stopped' && problem ? (
      <Notice key="stage" code={problem.code} onTryAgain={analysis.open} />
    ) : (
      <section key="stage" className="stage" aria-label="Map">
        <div className="disc" />
        <div className="rim" />
        <p className="reading">Reading the page</p>
      </section>
    )
  ) : shown.length === 0 && !checking ? (
    <section key="stage" className="notice" aria-label="Map">
      <h2>Nothing relies on this decision.</h2>
      <p>We looked at {count(result.checked, 'item')} in Jira and Confluence.</p>
      {result.notAffected > 0 && <p>{notAffectedText(result)}</p>}
    </section>
  ) : reviewing ? (
    <CommentReview
      key={`review ${changing}`}
      decision={decision}
      sentences={result.sentences}
      letter={letter}
      items={byUrgency(affectedBy(result, changing))}
      posted={Object.fromEntries(shown.flatMap((item) => (postedFor(item) ? [[item.id, postedFor(item)!]] : [])))}
      ticketOutcome={tickets[String(changing)] ?? null}
      posting={posting}
      onPosting={setPosting}
      onPosted={({ outcomes, followUp }) => {
        if (followUp) setTickets((old) => ({ ...old, [String(changing)]: followUp }));
        setPosted((old) => ({ ...old, ...Object.fromEntries(outcomes.map((outcome) => [postedKey(result.items.find(({ id }) => id === outcome.itemId)!), outcome])) }));
        document.getElementById('review-title')?.focus();
      }}
      onClose={closeReview}
    />
  ) : view === 'list' ? (
    <ItemList
      key="list"
      result={result}
      checking={checking}
      picked={picked}
      filter={filter}
      onAllItems={() => showList(null)}
      onDetail={showDetail}
      onAnswer={answer}
    />
  ) : (
    <div key="stage" className="stage-scroll">
      <Stage
        result={result}
        checking={checking}
        picked={picked}
        changing={changing}
        play={play}
        openId={openId}
        justLinked={justLinked}
        arriving={arriving}
        onPick={pick}
        onOpen={(item) => {
          if (isDoublePress()) return;
          setOpenId(item.id);
          focusOn('link-it');
        }}
        onDetail={showDetail}
        onAnswer={answer}
        onMore={showList}
      />
    </div>
  );

  const outcome = result && (shown.length > 0 || checking) && (
    <ResultColumn
      key="result"
      decision={decision}
      result={result}
      checking={checking}
      checked={analysis.checked}
      total={analysis.total}
      problem={problem}
      picked={picked}
      changing={changing}
      detail={detail}
      note={note}
      reviewing={reviewing}
      isPosted={(item) => postedFor(item)?.ok === true}
      onAnswer={answer}
      onDetail={showDetail}
      onDraft={() => {
        setReviewing(true);
        focusOn('review-title');
      }}
      onAffectedList={() => showList('affected')}
      onTryAgain={analysis.tryAgain}
    />
  );

  return (
    <div className="screen">
      <header>
        <Brand />
        {result && (
          <div className="filters" role="group" aria-label="Show in the list">
            {FILTERS.filter(({ id, passes }) => id !== 'unsure' || shown.some(passes)).map(({ id, word, passes }) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === 'list' && filter === id}
                onClick={() => (view === 'list' && filter === id ? showList(null) : showList(id))}
              >
                <svg className="sign" viewBox="-8 -8 16 16" aria-hidden="true">
                  {id === 'review' || id === 'unsure' ? <rect className={id} x="-5" y="-5" width="10" height="10" /> : <circle className={id} r={id === 'never' ? 6.5 : 6} />}
                </svg>
                {word} <strong>{inScope.filter(passes).length}</strong>
              </button>
            ))}
          </div>
        )}
        <div className="views">
          {result && (
            <div role="group" aria-label="View">
              <button type="button" aria-pressed={view === 'map' && !reviewing} onClick={() => show('map')}>
                Map
              </button>
              <button type="button" aria-pressed={view === 'list' && !reviewing} onClick={() => show('list')}>
                List
              </button>
            </div>
          )}
        </div>
      </header>
      <main>
        <DecisionColumn
          key="decision"
          decision={decision}
          result={result}
          checking={checking}
          picked={picked}
          changing={changing}
          onPick={pick}
          onChange={change}
          onCheckAgain={() => {
            pick(null);
            setNote(null);
            setOpenId(null);
            void analysis.start(decision);
          }}
        />
        {/* Stacked columns put the result above the long list, in reading order too. */}
        {narrow ? [outcome, stage] : [stage, outcome]}
      </main>
    </div>
  );
}

function Notice({ code, onTryAgain }: { code: keyof typeof PROBLEMS; onTryAgain: () => void }) {
  return (
    <section className="notice" role="alert">
      <h2>{PROBLEMS[code].title}</h2>
      <p>{PROBLEMS[code].next}</p>
      {code === 'no_decision_text' && (
        <figure>
          <strong>Decision</strong>
          <p>We store all events in one Postgres table. Consumers poll for new events.</p>
          <figcaption>An example of the heading and the text under it</figcaption>
        </figure>
      )}
      <button type="button" className="button" onClick={onTryAgain}>
        Try again
      </button>
    </section>
  );
}
