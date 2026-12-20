import { useLayoutEffect, useRef, useState } from 'react';
import type { Decision, Item, Letter } from '../shared/types';
import { whereFrom } from './items';
import { EASE, isStill } from './motion';

interface Props {
  decision: Decision;
  picked: Letter | null;
  items: Item[];
  onUndo: (item: Item) => void;
  onMore: () => void;
}

const MOST = 3;

/** What people set aside stays at the foot of the list it came from, each with its own Undo. */
export function NotRelated({ decision, picked, items, onUndo, onMore }: Props) {
  const [open, setOpen] = useState(false);
  const hidden = items.length - MOST;

  // The title travels between the list and this group, so people see where the item went.
  const traveller = useRef<HTMLSpanElement>(null);
  const last = useRef<{ picked: Letter | null; titles: Map<string, string>; row: number; foot: number } | null>(null);
  useLayoutEffect(() => {
    const before = last.current;
    const titles = new Map(items.map(({ id, title }) => [id, title]));
    const top = (selector: string) => traveller.current!.closest('.never-linked')!.querySelector<HTMLElement>(selector)?.offsetTop;
    const row = top('li.open') ?? before?.row ?? 0;
    const foot = top('.not-related') ?? before?.foot ?? row;
    last.current = { picked, titles, row, foot };
    if (!before || isStill()) return;
    const added = items.find(({ id }) => !before.titles.has(id));
    const removed = [...before.titles].find(([id]) => !titles.has(id));
    // Another sentence shows other items, and nothing travels then.
    if (before.picked !== picked || Math.abs(titles.size - before.titles.size) !== 1) return;
    traveller.current!.textContent = added?.title ?? removed![1];
    const [from, to] = added ? [before.row, foot] : [before.foot, row];
    traveller.current!.animate(
      { transform: [`translateY(${from}px)`, `translateY(${to}px)`], opacity: [1, 0.9, 0] },
      { duration: 420, easing: EASE },
    );
  });

  return (
    <>
      <span ref={traveller} className="traveller" aria-hidden="true" />
      {items.length > 0 && (
        <section className="not-related" aria-label="Not related" data-row="not related">
          <button type="button" className="toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span>
              Not related, <span key={items.length} className="count">{items.length}</span>
            </span>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 4.5 7 9.5 12 4.5" />
            </svg>
          </button>
          {open && (
            <>
              <ul>
                {items.slice(0, MOST).map((item) => (
                  <li key={item.id}>
                    <span className="name">
                      <span className="title" title={item.title}>{item.title}</span>
                      <span className="where">{whereFrom(item, decision)}</span>
                    </span>
                    <button type="button" className="button" aria-label={`Undo: ${item.title}`} onClick={() => onUndo(item)}>
                      Undo
                    </button>
                  </li>
                ))}
              </ul>
              {hidden > 0 && (
                <button type="button" className="more" onClick={onMore}>
                  {hidden} more in the list
                </button>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
