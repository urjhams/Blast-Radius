import { useRef } from 'react';
import type { Decision, Item, Letter, Result } from '../shared/types';
import { byUrgency, count, evidenceFor, isAffected, isNeverLinked, isShown, ownersText, reliesOn, passes, stateWord, whereFrom, type Filter } from './items';
import { Bar, Link, Marker } from './marks';
import { Soft, useGlide } from './motion';
import { NeverLinked, type NeverLinkedProps } from './NeverLinked';
import type { Change } from './Stage';
import type { Answer, Problem } from './useAnalysis';
import { PROBLEMS } from './words';

interface Props {
  decision: Decision;
  result: Result;
  checking: boolean;
  checked: number;
  total: number;
  problem: Problem | null;
  picked: Letter | null;
  changing: Change;
  filter: Filter;
  /** What nobody linked, on the map only. The list view has these items itself. */
  neverLinked: NeverLinkedProps | null;
  /** The open never linked item on the map. Its detail stands below the list. */
  open: Item | undefined;
  detail: Item | null;
  note: { text: string; undo?: Item } | null;
  reviewing: boolean;
  isPosted: (item: Item) => boolean;
  onAnswer: (item: Item, answer: Answer) => void;
  onDetail: (item: Item | null) => void;
  onDraft: () => void;
  onAffectedList: () => void;
  onTryAgain: () => void;
}

const PLAN_ROWS = 6;

export function ResultColumn(props: Props) {
  const { note, detail, changing, open } = props;
  const summary = !detail && !changing;
  const column = useRef<HTMLElement>(null);
  useGlide(column);
  // What the words on top are about. Counts that tick during a check are left out, they would never stand still.
  const about = detail?.id ?? changing ?? [props.picked, props.filter, props.checking, open !== undefined, props.result.items.filter((item) => item.answer).length].join();
  return (
    <section ref={column} className={open || props.neverLinked ? 'result with-item' : 'result'} aria-label="Result">
      <Soft on={about}>{detail ? <ItemDetail {...props} item={detail} /> : changing ? <Plan {...props} /> : <Summary {...props} />}</Soft>
      <div role="status" data-row="note" className="note">
        {note && <p>{note.text}</p>}
        {note?.undo && (
          <button type="button" id="undo" className="button" onClick={() => props.onAnswer(note.undo!, 'undo')}>
            Undo
          </button>
        )}
      </div>
      {props.neverLinked && <NeverLinked {...props.neverLinked} />}
      {open && <ItemDetail {...props} item={open} />}
      {summary && <HowFar {...props} />}
    </section>
  );
}

function headline(items: Item[], { filter, picked }: Props) {
  const n = items.filter((item) => passes(item, filter)).length;
  const all = `${count(items.length, 'item')}${picked ? ` for sentence ${picked}` : ''}`;
  const one = n === 1;
  switch (filter) {
    case 'affected':
      return `${n} of ${all} ${one ? 'is' : 'are'} affected.`;
    case 'review':
      return `${n} of ${all} ${one ? 'needs' : 'need'} review.`;
    case 'never':
      return `${n} of ${all} ${one ? 'was' : 'were'} never linked.`;
    case 'unsure':
      return `AI is not sure about ${n} of ${all}.`;
    default:
      return `${all}${picked ? '' : ' found'}, ${items.filter(isAffected).length} affected.`;
  }
}

function Summary(props: Props) {
  const { result, checking, checked, total, problem, picked, onTryAgain } = props;
  const shown = result.items.filter(isShown);
  const items = picked ? shown.filter((item) => reliesOn(item, picked)) : shown;
  const neverLinked = items.filter(isNeverLinked).length;
  const found = result.items.filter((item) => item.source === 'found' && item.state === 'checked');
  const unchecked = shown.filter((item) => item.state !== 'checked').length;

  return (
    <>
      <h2>
        {checking && !picked
          ? 'Checking what relies on this decision.'
          : unchecked > 0 && unchecked === shown.length
            ? `${count(unchecked, 'linked item')} not checked yet.`
            : headline(items, props)}
      </h2>
      <p className="second">
        {/* Not when the list below it or the headline says it already. */}
        {neverLinked > 0 && !props.neverLinked && props.filter !== 'never' && <strong className="never">{neverLinked === 1 ? '1 was never linked.' : `${neverLinked} were never linked.`} </strong>}
        {ownersText(items, false)}
        {!checking && !picked && !props.neverLinked && twice(shown)}
      </p>
      {checking && (
        <div className="progress">
          <p>{total === 0 ? 'Finding tickets and pages' : checked === 0 ? `AI is reading ${count(total, 'item')}` : `Checked ${checked} of ${total}`}</p>
          <Bar share={total ? checked / total : 0} busy />
        </div>
      )}
      {!checking && problem && (
        <div className="problem">
          <p>
            <strong>{PROBLEMS[problem.code].title}</strong> {unchecked > 0 && unchecked < shown.length && `${count(unchecked, 'linked item')} not checked yet. `}
            {PROBLEMS[problem.code].next}
          </p>
          <button type="button" className="button" onClick={onTryAgain}>
            Try again
          </button>
        </div>
      )}
      {!checking && !picked && !props.neverLinked && found.length > 0 && (
        <p className="second">
          {found.some((item) => !item.answer)
            ? 'Answer the never linked items first. Then pick a sentence to see what changing it would affect.'
            : 'Pick a sentence to see what changing it would affect.'}
        </p>
      )}
    </>
  );
}

function twice(shown: Item[]) {
  const n = shown.filter((item) => item.evidence.length > 1).length;
  return n > 0 && ` ${count(n, 'item')} ${n === 1 ? 'relies' : 'rely'} on more than one sentence and ${n === 1 ? 'counts' : 'count'} in each.`;
}

/** How to read the numbers, and what AI did and did not look at. */
function HowFar({ result, checking, picked, neverLinked }: Props) {
  const both = !checking && !picked && neverLinked && twice(result.items.filter(isShown));
  return (
    <>
      {both && <p className="second">{both}</p>}
      {!checking && !picked && result.scanned !== undefined && result.scanned !== 0 && (
        <p className="second">
          {result.scanned === null
            ? 'This time we only found tickets with a link or a keyword. Check again to let AI look through recent tickets too.'
            : `AI also looked through ${count(result.scanned, 'recent ticket')} with no link or keyword.`}
        </p>
      )}
      {!checking && result.found > result.checked && (
        <p className="second">
          Checked {result.checked} of {result.found}. The other {result.found - result.checked} were not checked.
        </p>
      )}
    </>
  );
}

/** Who to tell, about what, and the quote that proves it. */
function Plan({ decision, result, changing, reviewing, isPosted, onDetail, onDraft, onAffectedList }: Props) {
  const letter = changing === 'all' ? null : changing;
  const affected = byUrgency(affectedBy(result, changing));
  const neverLinked = affected.filter(isNeverLinked).length;
  const toDraft = affected.filter((item) => !isPosted(item)).length;
  return (
    <div className="plan">
      <h2>
        {affected.length === 0
          ? 'Changing this affects nothing we know of.'
          : `Changing ${changing === 'all' ? 'all of it' : 'this'} affects ${count(affected.length, 'item')}.`}
      </h2>
      <p className="second">
        {neverLinked > 0 && <strong className="never">{neverLinked === 1 ? '1 was never linked.' : `${neverLinked} were never linked.`} </strong>}
        {ownersText(affected, true)} This is a preview. Nothing is saved.
      </p>
      {affected.length > 0 && !reviewing && (
        <button type="button" id="draft" className="button primary" onClick={onDraft}>
          {toDraft > 0 ? `Draft ${count(toDraft, 'comment')}` : 'See the posted comments'}
        </button>
      )}
      <ul>
        {affected.slice(0, PLAN_ROWS).map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => onDetail(item)}>
              <Marker item={item} />
              <span>
                <span className="title">{item.title}</span>
                <span className="quote">“{evidenceFor(item, letter)?.quote}”</span>
                <span className="where">{whereFrom(item, decision)}</span>
                {isNeverLinked(item) && <strong className="where never">Never linked</strong>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {affected.length > PLAN_ROWS && (
        <button type="button" className="button" onClick={onAffectedList}>
          {affected.length - PLAN_ROWS} more in the list
        </button>
      )}
    </div>
  );
}

export const affectedBy = (result: Result, changing: Change) =>
  result.items.filter((item) => isShown(item) && isAffected(item) && (changing === 'all' || (changing !== null && reliesOn(item, changing))));

/** Only the words change from item to item. The buttons stay the same two, in the same place. */
function ItemDetail({ decision, result, item, open, onAnswer, onDetail }: Props & { item: Item }) {
  return (
    <div className="detail" data-row={item === open ? 'open' : undefined}>
      {item !== open && (
        <button type="button" id="detail-back" className="button" onClick={() => onDetail(null)}>
          Back
        </button>
      )}
      <Soft className="words name" on={item === open ? item.id : ''}>
        <h2>{item.title}</h2>
        <p className="state">
          <Marker item={item} /> {stateWord(item)}
          {item.source === 'found' && (item.answer === 'linked' ? ', linked' : ', never linked')}
        </p>
        <p className="where">
          {whereFrom(item, decision)}
          {item.status && `, ${item.status.toLowerCase()}`}
        </p>
      </Soft>
      {isNeverLinked(item) && (
        <div className="answers" key="answers" role="group" aria-label={item.title}>
          <button type="button" id="link-it" className="button primary" onClick={() => onAnswer(item, 'link')}>
            Link it
          </button>
          <button type="button" className="button" onClick={() => onAnswer(item, 'not_related')}>
            Not related
          </button>
        </div>
      )}
      {item.source === 'found' && item.answer === 'linked' && (
        <button type="button" id="unlink" className="button" onClick={() => onAnswer(item, 'undo')}>
          Unlink
        </button>
      )}
      <Soft className="words" on={item === open ? item.id : ''}>
        {item.reason && <p>{item.reason}</p>}
        {item !== open && item.evidence.length > 0 && <h3>What it relies on</h3>}
        {item.evidence.map((e) => (
          <div className="evidence" key={e.sentence}>
            <p className="quote">“{e.quote}”</p>
            <p className="where">
              {e.sentence}. {result.sentences.find((s) => s.id === e.sentence)?.text}
            </p>
          </div>
        ))}
        {item.evidence.length === 0 && item.state === 'checked' && <p>We could not match a quote, so check this one yourself.</p>}
        <p>
          <Link url={item.url}>{item.kind === 'jira' ? `Open ${item.key} in Jira` : 'Open the page'}</Link>
        </p>
      </Soft>
    </div>
  );
}
