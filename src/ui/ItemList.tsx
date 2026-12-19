import { useRef } from 'react';
import type { Item, Letter, Result, Sentence } from '../shared/types';
import { FILTER_WORDS, byUrgency, count, evidenceFor, isNeverLinked, isShown, notAffectedText, passes, reliesOn, stateWord, whereFrom, type Filter } from './items';
import { Marker } from './marks';
import { useGlide } from './motion';
import type { Answer } from './useAnalysis';

interface Props {
  result: Result;
  checking: boolean;
  picked: Letter | null;
  filter: Filter;
  onDetail: (item: Item) => void;
  onAnswer: (item: Item, answer: Answer) => void;
}

/** The map as text: same items, same actions. An item shows under every sentence it relies on, with that quote. */
export function ItemList({ result, checking, picked, filter, onDetail, onAnswer }: Props) {
  const items = byUrgency(result.items.filter((item) => isShown(item) && passes(item, filter) && (!picked || reliesOn(item, picked))));
  const groups = result.sentences
    .filter((s) => !picked || s.id === picked)
    .map((sentence) => ({ sentence, items: items.filter((item) => reliesOn(item, sentence.id)) }))
    .filter((group) => group.items.length > 0);
  const unplaced = picked ? [] : items.filter((item) => item.evidence.length === 0);
  const ruledOut = picked || (filter && filter !== 'never') ? [] : [...result.items, ...(result.ruledOut ?? [])].filter((item) => item.answer === 'not_related');
  const twice = picked ? 0 : items.filter((item) => item.evidence.length > 1).length;

  const list = useRef<HTMLElement>(null);
  useGlide(list);

  const row = (item: Item, sentence: Sentence | null) => {
    const quote = evidenceFor(item, sentence?.id ?? null)?.quote;
    return (
      <li key={item.id} data-row={`${sentence?.id} ${item.id}`}>
        <Marker item={item} />
        <button type="button" onClick={() => onDetail(item)}>
          <span className="title">{item.title}</span>
          <span className="where">
            {whereFrom(item, result.decision)}
            {item.status && `, ${item.status.toLowerCase()}`}
          </span>
        </button>
        <p className="quote">
          {quote
            ? `“${quote}”`
            : item.state === 'checked'
              ? 'We could not match a quote, so check this one yourself.'
              : checking
                ? 'Checking'
                : ''}
        </p>
        <div className="row-state">
          <p>
            {stateWord(item)}
            {isNeverLinked(item) && <strong className="never">, never linked</strong>}
            {item.source === 'found' && item.answer === 'linked' && <strong className="never">, linked</strong>}
          </p>
          {isNeverLinked(item) && (
            <div className="answers">
              <button type="button" data-link-it className="button" onClick={() => onAnswer(item, 'link')}>
                Link it
              </button>
              <button type="button" className="button" onClick={() => onAnswer(item, 'not_related')}>
                Not related
              </button>
            </div>
          )}
          {item.source === 'found' && item.answer === 'linked' && (
            <div className="answers">
              <button type="button" className="button" onClick={() => onAnswer(item, 'undo')}>
                Unlink
              </button>
            </div>
          )}
        </div>
      </li>
    );
  };

  return (
    <section className="list" aria-label="List" ref={list}>
      <h2 id="list-title" tabIndex={-1}>
        {filter === null ? count(items.length, 'item') : `${count(items.length, 'item')} ${FILTER_WORDS[filter]}`}
      </h2>
      <p className="second">
        {twice > 0 && `${count(twice, 'item')} ${twice === 1 ? 'relies' : 'rely'} on more than one sentence and ${twice === 1 ? 'shows' : 'show'} under each. `}
        {notAffectedText(result)}
      </p>
      {groups.map(({ sentence, items }) => (
        <section key={sentence.id} aria-label={`Sentence ${sentence.id}`}>
          <h3 data-row={sentence.id}>
            {sentence.id}. {sentence.text}
          </h3>
          <ul>{items.map((item) => row(item, sentence))}</ul>
        </section>
      ))}
      {unplaced.length > 0 && (
        <section aria-label="Without a sentence">
          <h3>{checking ? 'Being checked' : unplaced.every((item) => item.state !== 'checked') ? 'Not checked yet' : 'Without a matching sentence'}</h3>
          <ul>{unplaced.map((item) => row(item, null))}</ul>
        </section>
      )}
      {items.length === 0 && <p>Nothing to show here.</p>}
      {ruledOut.length > 0 && (
        <section aria-label="Not related">
          <h3 id="not-related-title" tabIndex={-1}>
            Marked as not related
          </h3>
          <ul>
            {ruledOut.map((item) => (
              <li key={item.id}>
                <Marker item={item} />
                <div>
                  <p className="title">{item.title}</p>
                  <p className="where">{whereFrom(item, result.decision)}</p>
                </div>
                <p className="quote">{item.evidence[0] ? `“${item.evidence[0].quote}”` : ''}</p>
                <div className="row-state">
                  <div className="answers">
                    <button type="button" className="button" aria-label={`Undo: ${item.title}`} onClick={() => onAnswer(item, 'undo')}>
                      Undo
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
