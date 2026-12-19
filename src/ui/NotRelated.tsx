import { useLayoutEffect, useRef } from 'react';
import type { Decision, Item } from '../shared/types';
import { whereFrom } from './items';
import { ASIDE } from './layout';
import { EASE, isStill } from './motion';

interface Props {
  decision: Decision;
  items: Item[];
  /** Where the group starts, and where the open item of the panel stands. */
  top: number;
  openY: number;
  open: boolean;
  onToggle: () => void;
  onUndo: (item: Item) => void;
  onMore: () => void;
}

/** What people set aside stays at the foot of the panel it came from, each with its own Undo. */
export function NotRelated({ decision, items, top, openY, open, onToggle, onUndo, onMore }: Props) {
  const hidden = items.length - ASIDE.most;

  // The title travels between the panel and this group, so people see where the item went.
  const traveller = useRef<HTMLSpanElement>(null);
  const last = useRef({ titles: new Map(items.map(({ id, title }) => [id, title])), openY, top });
  useLayoutEffect(() => {
    const before = last.current;
    const titles = new Map(items.map(({ id, title }) => [id, title]));
    last.current = { titles, openY, top };
    const added = items.find(({ id }) => !before.titles.has(id));
    const removed = [...before.titles].find(([id]) => !titles.has(id));
    if ((!added && !removed) || isStill()) return;
    traveller.current!.textContent = added?.title ?? removed![1];
    const [from, to] = added ? [before.openY, top + 12] : [before.top + 12, openY];
    traveller.current!.animate(
      { transform: [`translateY(${from}px)`, `translateY(${to}px)`], opacity: [1, 0.9, 0] },
      { duration: 420, easing: EASE },
    );
  });

  return (
    <>
      <span ref={traveller} className="traveller" aria-hidden="true" />
      {items.length > 0 && (
        <section className="not-related" aria-label="Not related" style={{ transform: `translateY(${top}px)` }}>
          <button type="button" className="toggle" aria-expanded={open} onClick={onToggle}>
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
                {items.slice(0, ASIDE.most).map((item) => (
                  <li key={item.id} style={{ height: ASIDE.row }}>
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
