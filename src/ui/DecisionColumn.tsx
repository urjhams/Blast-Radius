import { useRef } from 'react';
import type { Decision, Letter, Result } from '../shared/types';
import { isAffected, isShown, needsReview, reliesOn } from './items';
import { ringSplit } from './marks';
import { useGlide } from './motion';
import type { Change } from './Stage';

interface Props {
  decision: Decision | null;
  result: Result | null;
  checking: boolean;
  picked: Letter | null;
  changing: Change;
  onPick: (letter: Letter | null) => void;
  onChange: (change: Change) => void;
  onCheckAgain: () => void;
}

const dateAndTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'short' });

export function DecisionColumn({ decision, result, checking, picked, changing, onPick, onChange, onCheckAgain }: Props) {
  const column = useRef<HTMLElement>(null);
  useGlide(column);
  const items = result?.items.filter(isShown) ?? [];
  const anyChecked = items.some((item) => item.state === 'checked');
  const anyUnchecked = items.some((item) => item.state !== 'checked');
  return (
    <section ref={column} className="decision" aria-label="The decision">
      {decision && <p className="where">{decision.meta}</p>}
      <h1>{decision?.title ?? 'Opening the page'}</h1>
      {result?.sentences.map((sentence) => {
        const own = items.filter((item) => reliesOn(item, sentence.id));
        const isPicked = picked === sentence.id;
        const isChanging = changing === 'all' || changing === sentence.id;
        return (
          <div key={sentence.id} data-row={sentence.id} className={picked && !isPicked ? 'sentence quiet' : 'sentence'}>
            <button type="button" className="sentence-button" aria-pressed={isPicked} onClick={() => onPick(isPicked ? null : sentence.id)}>
              <span className={isChanging ? 'letter changing' : 'letter'} style={{ background: ringSplit(own) }}>
                <span>{sentence.id}</span>
              </span>
              <span>
                <span className="sentence-text">
                  {sentence.text}
                  {isChanging && (
                    <span className="strike" aria-hidden="true">
                      {sentence.text}
                    </span>
                  )}
                </span>
                <span className="where">
                  {own.length > 0
                    ? `${own.filter(isAffected).length} affected, ${own.filter(needsReview).length} to review`
                    : checking
                      ? 'Checking'
                      : anyUnchecked
                        ? 'Nothing found yet'
                        : 'Nothing found'}
                </span>
              </span>
            </button>
            {isPicked && own.length > 0 && (
              <div className="sentence-actions">
                <button type="button" className={changing ? 'button' : 'button primary'} onClick={() => onChange(sentence.id)}>
                  {changing ? 'Play again' : 'What if this changes?'}
                </button>
                {changing && (
                  <button type="button" className="button" onClick={() => onChange(null)}>
                    Stop
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {anyChecked && (
        <div data-row="what if" className="decision-foot">
          <button type="button" className="button" onClick={() => onChange(changing === 'all' ? null : 'all')}>
            {changing === 'all' ? 'Stop the preview' : 'What if all of it changes?'}
          </button>
        </div>
      )}
      {result && !checking && (anyChecked || !anyUnchecked) && (
        <div data-row="checked on" className="checked-on">
          <p className="where">
            {result.savedAnswer ? 'Sample data with a saved AI answer from ' : 'Checked with AI on '}
            {dateAndTime.format(new Date(result.generatedAt))}.
          </p>
          <button type="button" className="text-button" onClick={onCheckAgain}>
            {result.savedAnswer ? 'Check again with AI' : 'Check again'}
          </button>
        </div>
      )}
    </section>
  );
}
