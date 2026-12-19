import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';

export const EASE = 'cubic-bezier(0.25, 0.75, 0.15, 1)';
export const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Rows with data-row that stay glide to their new place, and new ones fade in, so nothing jumps. */
export function useGlide(box: RefObject<HTMLElement | null>) {
  const places = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const before = places.current;
    const still = isStill();
    places.current = new Map();
    for (const row of box.current!.querySelectorAll<HTMLElement>('[data-row]')) {
      const top = row.offsetTop;
      const was = before.get(row.dataset.row!);
      places.current.set(row.dataset.row!, top);
      if (still || before.size === 0 || was === top) continue;
      const far = was === undefined ? 0 : Math.max(-400, Math.min(400, was - top));
      row.animate(was === undefined ? { opacity: [0, 1] } : { transform: [`translateY(${far}px)`, 'none'] }, { duration: 280, easing: EASE });
    }
  });
}

/** When `on` changes, the old words fade out where they stood while the new ones settle in. */
export function Soft({ on, className, children }: { on: string; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const old = useRef<HTMLDivElement>(null);
  const last = useRef<{ on: string; copy: HTMLElement } | null>(null);
  useLayoutEffect(() => {
    const before = last.current;
    const now = [...box.current!.children].filter((child) => child !== old.current);
    const copy = document.createElement('div');
    copy.className = box.current!.className;
    copy.append(...now.map((child) => child.cloneNode(true)));
    copy.querySelectorAll('[id]').forEach((child) => child.removeAttribute('id'));
    last.current = { on, copy };
    if (!before || before.on === on || before.copy.textContent === copy.textContent || isStill()) return;
    old.current!.replaceChildren(before.copy);
    before.copy.animate({ opacity: [1, 0] }, { duration: 200, easing: 'ease-out', fill: 'forwards' }).finished.then(
      () => before.copy.remove(),
      () => {},
    );
    for (const child of now) {
      child.animate({ opacity: [0, 1], transform: ['translateY(8px)', 'none'] }, { duration: 420, delay: 120, easing: EASE, fill: 'backwards' });
    }
  });
  return (
    <div ref={box} className={className ? `soft ${className}` : 'soft'}>
      {children}
      <div ref={old} className="old-words" aria-hidden="true" inert />
    </div>
  );
}
