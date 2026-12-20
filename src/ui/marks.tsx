import type { MouseEvent, ReactNode } from 'react';
import type { Item } from '../shared/types';
import { openLink } from './calls';
import { isAffected, needsReview } from './items';

/** Dot for affected, square for needs review, hollow dot for not checked. A ring marks what AI found. */
export function MarkerShape({ item }: { item: Item }) {
  const square = needsReview(item);
  const ring = item.source === 'linked' ? null : item.answer === 'linked' ? 'ring' : 'ring dashed';
  return (
    <>
      {ring && (square ? <rect className={ring} x="-10" y="-10" width="20" height="20" rx="5" /> : <circle className={ring} r="10" />)}
      {square ? (
        <rect className="review" x="-5" y="-5" width="10" height="10" />
      ) : (
        <circle className={isAffected(item) ? 'affected' : 'unchecked'} r={isAffected(item) ? 6 : 5} />
      )}
    </>
  );
}
export const Marker = ({ item }: { item: Item }) => (
  <svg className="marker" viewBox="-12 -12 24 24" aria-hidden="true">
    <MarkerShape item={item} />
  </svg>
);

/** The split between affected and needs review, as the background of a ring. */
export function ringSplit(items: Item[]) {
  const checked = items.filter((item) => item.state === 'checked');
  if (checked.length === 0) return 'var(--line)';
  const share = (checked.filter(isAffected).length / checked.length) * 100;
  return `conic-gradient(var(--hit) ${share}%, var(--rev) 0)`;
}

export function Link({ url, children }: { url: string; children: ReactNode }) {
  const open = (event: MouseEvent) => {
    event.preventDefault();
    openLink(url);
  };
  return (
    <a href={url} onClick={open}>
      {children}
    </a>
  );
}

export function Bar({ share, busy }: { share: number; busy?: boolean }) {
  return (
    <div className={busy ? 'bar busy' : 'bar'}>
      <div style={{ transform: `scaleX(${share})` }} />
    </div>
  );
}

export function Brand() {
  return (
    <span className="brand">
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" fill="none" strokeWidth="1.8">
        <circle cx="13" cy="13" r="4" fill="var(--hit)" />
        <path d="M13 4.5A8.5 8.5 0 1 1 5 10" stroke="var(--ink)" />
        <path d="M13 1A12 12 0 0 1 25 13" stroke="var(--ink2)" />
      </svg>
      Blast Radius
    </span>
  );
}
