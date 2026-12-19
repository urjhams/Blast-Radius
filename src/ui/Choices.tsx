import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** A group of buttons. The highlight glides from one pressed button to the next, and fades in and out in place. */
export function Choices({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const highlight = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const mark = highlight.current!;
    const group = mark.parentElement!;
    const place = () => {
      const on = group.querySelector<HTMLElement>('[aria-pressed="true"]');
      mark.classList.toggle('glides', on !== null && mark.classList.contains('shown'));
      mark.classList.toggle('shown', on !== null);
      if (!on) return;
      mark.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
      mark.style.width = `${on.offsetWidth}px`;
      mark.style.height = `${on.offsetHeight}px`;
    };
    place();
    // The buttons change width when a font arrives or a count gets another digit.
    const watch = new ResizeObserver(place);
    watch.observe(group);
    return () => watch.disconnect();
  });
  return (
    <div role="group" aria-label={label} className={className ? `toggles ${className}` : 'toggles'}>
      <span ref={highlight} className="highlight" />
      {children}
    </div>
  );
}
