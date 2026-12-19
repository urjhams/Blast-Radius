import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Calls, PostOutcome } from '../shared/api';
import type { Item, Letter } from '../shared/types';
import { close } from './calls';
import { Choices } from './Choices';
import { CommentReview } from './CommentReview';
import { DecisionColumn } from './DecisionColumn';
import { ItemList } from './ItemList';
import { byUrgency, count, evidenceFor, isNeverLinked, isShown, notAffectedText, passes, reliesOn, type Filter } from './items';
import { Sheet, useIntro } from './Intro';
import { Loading } from './Loading';
import { Bar, Brand } from './marks';
import { ResultColumn, affectedBy } from './ResultColumn';
import { Stage, type Change } from './Stage';
import type { Answer, useAnalysis } from './useAnalysis';
import { PROBLEMS } from './words';

const lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
const narrowScreen = matchMedia('(max-width: 1179px)');
const watchNarrow = (changed: () => void) => {
  narrowScreen.addEventListener('change', changed);
  return () => narrowScreen.removeEventListener('change', changed);
};

/** After an answer the next item is under the same buttons, so the second half of a double press must not count. */
const DOUBLE_PRESS = 500;

export type TicketOutcome = NonNullable<Extract<Awaited<ReturnType<Calls['post']>>, { ok: true }>['data']['followUp']>;

const FILTERS = [
  { id: 'affected', word: 'Affected' },
  { id: 'review', word: 'Needs review' },
  { id: 'never', word: 'Never linked' },
  { id: 'unsure', word: 'AI not sure' },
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
  const [switching, setSwitching] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [note, setNote] = useState<{ text: string; undo?: Item } | null>(null);
  const [justLinked, setJustLinked] = useState<string | null>(null);
  const [arriving, setArriving] = useState(true);
  /** True once someone changed between the map and the list, so the next one slides in. */
  const [entering, setEntering] = useState(false);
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
  const { reading, landing } = useIntro({
    has: (result?.sentences.length ?? 0) > 0,
    ready: shown.length > 0 || (!checking && step !== 'opening'),
    still: narrow || lessMotion.matches,
  });
  const inScope = picked ? shown.filter((item) => reliesOn(item, picked)) : shown;
  const nothingOnMap = step === 'done' && shown.length > 0 && shown.every((item) => item.evidence.length === 0);
  const view = chosenView ?? (narrow || nothingOnMap ? 'list' : 'map');
  const detail = result?.items.find((item) => item.id === detailId) ?? null;
  const toAnswer = byUrgency(inScope.filter(isNeverLinked));
  const fitting = toAnswer.filter((item) => passes(item, filter));
  const open = fitting.find((item) => item.id === openId) ?? fitting[0];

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

  /** The filter stays when someone changes between the map and the list. */
  function show(next: 'map' | 'list', nextFilter: Filter = filter) {
    dropNote();
    setChosenView(next);
    if (next !== view) setEntering(true);
    setFilter(nextFilter);
    setDetailId(null);
    setReviewing(false);
    setArriving(false);
    setSwitching(false);
  }

  function showList(nextFilter: Filter) {
    show('list', nextFilter);
    focusOn('list-title');
  }

  function pick(letter: Letter | null) {
    if (!letter && picked && within('.stage')) focusOn(`ball-${picked}`);
    dropNote();
    setSwitching(false);
    setPicked(letter);
    setChanging(null);
    setDetailId(null);
    setReviewing(false);
  }

  function change(next: Change) {
    dropNote();
    if (next === 'all') setPicked(null);
    if (next && view === 'map') setFilter(null);
    setSwitching(false);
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

  function openItem(item: Item) {
    dropNote();
    setArriving(false);
    setSwitching(true);
    setOpenId(item.id);
    if (!passes(item, filter)) setFilter(null);
    // During a preview the column shows the plan, and Back leads to it again.
    if (changing) showDetail(item);
    else setDetailId(null);
    focusNext.current ??= () => {
      document.getElementById('link-it')?.scrollIntoView({ block: 'nearest' });
      return null;
    };
  }

  async function answer(item: Item, next: Answer) {
    setSwitching(true);
    if (next === 'undo') {
      // "Link it" may appear under the pointer, and a double press must not link the item again.
      movedAt.current = performance.now();
      setOpenId(item.id);
      if (view === 'map') setDetailId(null);
      if (!passes({ ...item, answer: null }, filter)) setFilter(null);
      focusNext.current = () =>
        document.getElementById('link-it') ?? document.querySelector<HTMLElement>('[data-link-it]') ?? document.getElementById('list-title');
      setNote({ text: item.answer === 'linked' ? `${item.key} is no longer linked.` : item.state === 'checked' ? `${item.key} is back.` : `${item.key} will be checked next time.` });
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
      const was = fitting.findIndex((other) => other.id === item.id);
      setOpenId((fitting[was + 1] ?? fitting[was - 1])?.id ?? null);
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
      else if (filter) show(view, null);
    };
    addEventListener('keydown', goBack);
    return () => removeEventListener('keydown', goBack);
  });

  // No empty map while there is nothing to put on it.
  if (!decision || (!result && !problem)) {
    return (
      <div className="screen">
        <header>
          <Brand />
          <CloseButton />
        </header>
        {problem ? <Notice code={problem.code} onTryAgain={analysis.open} /> : <Loading text={decision ? 'Finding what relies on this decision' : 'Opening the page'} />}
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

  const notRelated = result ? [...result.items, ...(result.ruledOut ?? [])].filter((item) => item.answer === 'not_related') : [];

  const stage = !result ? (
    <Notice key="stage" code={problem!.code} onTryAgain={analysis.open} />
  ) : reading ? (
    <Sheet key="stage" page={analysis.page} decision={decision} sentences={result.sentences} checking={checking} />
  ) : shown.length === 0 && checking ? (
    <Loading key="stage" text="Finding what relies on this decision" />
  ) : shown.length === 0 ? (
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
      onDetail={showDetail}
      onAnswer={answer}
    />
  ) : (
    <div key="stage" className={entering ? 'stage-scroll entering' : 'stage-scroll'}>
      <Stage
        result={result}
        checking={checking}
        picked={picked}
        changing={changing}
        play={play}
        filter={filter}
        toAnswer={toAnswer}
        // One thing is pointed out at a time: what the column on the right explains.
        open={!detail || detail === open ? open : undefined}
        detail={detail}
        switching={switching}
        justLinked={justLinked}
        arriving={arriving}
        onPick={pick}
        onOpen={openItem}
        onDetail={showDetail}
        onMore={showList}
        notRelated={notRelated}
        onUndo={(item) => answer(item, 'undo')}
        onNotRelated={() => {
          showList(null);
          focusNext.current = () => {
            const title = document.getElementById('not-related-title');
            title?.scrollIntoView({ block: 'center' });
            return title;
          };
        }}
      />
    </div>
  );

  const found = result?.items.filter((item) => item.source === 'found' && item.state === 'checked') ?? [];
  const answered = found.filter((item) => item.answer).length;

  const outcome = result && !(reading && !checking) && (shown.length > 0 || checking) && (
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
      filter={filter}
      open={view === 'map' && !changing && !detail ? open : undefined}
      detail={detail}
      note={note}
      reviewing={reviewing}
      isPosted={(item) => postedFor(item)?.ok === true}
      onAnswer={answer}
      onDetail={showDetail}
      onDraft={() => {
        setArriving(false);
        setReviewing(true);
        focusOn('review-title');
      }}
      onAffectedList={() => showList('affected')}
      onTryAgain={analysis.tryAgain}
    />
  );

  return (
    <div className={['screen', reading && 'intro', landing && 'landing'].filter(Boolean).join(' ')}>
      <header>
        <Brand />
        {shown.length > 0 && !reading && (
          <Choices className="filters" label="Show only">
            {FILTERS.filter(({ id }) => id !== 'unsure' || shown.some((item) => passes(item, id))).map(({ id, word }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => show(view, filter === id ? null : id)}
              >
                <svg className="sign" viewBox="-8 -8 16 16" aria-hidden="true">
                  {id === 'review' || id === 'unsure' ? <rect className={id} x="-5" y="-5" width="10" height="10" /> : <circle className={id} r={id === 'never' ? 6.5 : 6} />}
                </svg>
                {word} <strong>{inScope.filter((item) => passes(item, id)).length}</strong>
              </button>
            ))}
          </Choices>
        )}
        <div className="views">
          {result && !reading && (
            <Choices label="View">
              <button type="button" aria-pressed={view === 'map' && !reviewing} onClick={() => show('map')}>
                Map
              </button>
              <button type="button" aria-pressed={view === 'list' && !reviewing} onClick={() => show('list')}>
                List
              </button>
            </Choices>
          )}
          <CloseButton />
        </div>
      </header>
      <main>
        <DecisionColumn
          key="decision"
          decision={decision}
          result={result}
          checking={checking || step === 'opening'}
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
        {/* Stacked columns put the result above the long list, in reading order too. Below the map, next to the items it explains. */}
        {narrow && view === 'list' ? [outcome, stage] : [stage, outcome]}
      </main>
      {step === 'done' && !reading && !reviewing && found.length > 0 && (
        <div className="answered">
          <p>
            {answered} of {found.length} answered
          </p>
          <Bar share={answered / found.length} />
        </div>
      )}
    </div>
  );
}

function CloseButton() {
  return (
    <button type="button" className="close" aria-label="Close Blast Radius" title="Close Blast Radius" onClick={close}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M2.5 2.5l11 11M13.5 2.5l-11 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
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
