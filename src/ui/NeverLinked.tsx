import type { Decision, Item, Letter } from '../shared/types';
import { isUnsure, passes, reliesOn, whereFrom, type Filter } from './items';
import { Bar, Marker } from './marks';
import { NotRelated } from './NotRelated';

export interface NeverLinkedProps {
  decision: Decision;
  /** Still to answer, in a fixed order. */
  items: Item[];
  open: Item | undefined;
  /** Everything AI found, answered or not. */
  found: Item[];
  /** Items marked as not related, in earlier checks too. */
  notRelated: Item[];
  picked: Letter | null;
  filter: Filter;
  checking: boolean;
  onOpen: (item: Item) => void;
  onMore: () => void;
  onUndo: (item: Item) => void;
  onNotRelated: () => void;
}

const MOST = 5;

/** What nobody linked, above the one item that is open. The reason and the buttons stand below, always in one place. */
export function NeverLinked(props: NeverLinkedProps) {
  const { decision, items, open, found, picked, filter, checking } = props;
  const here = (item: Item) => !picked || reliesOn(item, picked);
  const foundHere = found.filter(here);
  const notRelated = props.notRelated.filter(here);
  const answered = found.filter((item) => item.answer).length;

  // Those that pass the filter come first, and the open one is always there.
  const sorted = items.length > MOST ? [...items].sort((a, b) => Number(passes(b, filter)) - Number(passes(a, filter))) : items;
  const rows = sorted.slice(0, MOST);
  if (open && !rows.includes(open)) rows[MOST - 1] = open;
  const hidden = items.length - rows.length;

  // As high as everything found here needs, not only what is left. So the buttons below never move while someone answers.
  const full = checking || foundHere.length > MOST;
  const set = full ? MOST * 48 + 88 : foundHere.length * 48 + (notRelated.some((item) => !foundHere.some(({ id }) => id === item.id)) ? 44 : 0);

  return (
    <section className="never-linked" aria-labelledby="never-linked-title" data-row="never linked">
      <h2 id="never-linked-title" tabIndex={-1} className={items.length > 0 ? 'never' : undefined}>
        {items.length > 0
          ? `Never linked, ${items.length}`
          : checking
            ? 'Looking for more'
            : foundHere.length > 0
              ? 'Nothing left to link'
              : picked
                ? 'Nothing to link here'
                : 'Every item found is linked'}
      </h2>
      {found.length > 0 && !checking && (
        <div className="answered">
          <p>
            {answered} of {found.length} answered
          </p>
          <Bar share={answered / found.length} />
        </div>
      )}
      <div style={{ minHeight: set }}>
        {items.length === 0 && (
          <p className="second">
            {checking
              ? 'Items nobody linked show up here with their quote.'
              : foundHere.length > 0
                ? 'Every item is answered. See what a change would cost.'
                : picked
                  ? 'Nothing found for this sentence was missing a link.'
                  : 'Every item we found was already linked.'}
          </p>
        )}
        <ul>
          {rows.map((item) => (
            <li key={item.id} data-row={item.id} className={[item === open && 'open', !passes(item, filter) && 'dim'].filter(Boolean).join(' ')}>
              <button type="button" title={item.title} aria-pressed={item === open} onClick={() => props.onOpen(item)}>
                <Marker item={item} />
                <span className="name">
                  <span className="title">{item.title}</span>
                  <span className="where">{whereFrom(item, decision) + (isUnsure(item) ? ', AI not sure' : '')}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {hidden > 0 && (
          <button type="button" className="more never" data-row="more" onClick={props.onMore}>
            {hidden} more in the list
          </button>
        )}
        <NotRelated decision={decision} picked={picked} items={notRelated} onUndo={props.onUndo} onMore={props.onNotRelated} />
      </div>
    </section>
  );
}
