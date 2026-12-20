import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Decision, PageBlock, PageView, Sentence } from '../shared/types';

/** Long enough to see where the sentences come from. A press or a key ends it earlier. */
const READING = 1700;
const FLIGHT = 750;
const STAGGER = 90;

interface TakeOff {
  sheet: HTMLElement;
  scrolled: number;
  title: DOMRect;
  letters: DOMRect[];
}

/**
 * The app opens with the decision as it stands on the page. Once there is something to show,
 * its title and sentences fly to their places in the left column.
 */
export function useIntro({ has, ready, still }: { has: boolean; ready: boolean; still: boolean }) {
  const [phase, setPhase] = useState<'reading' | 'landing' | 'done'>('reading');
  const [wasRead, setWasRead] = useState(false);
  const from = useRef<TakeOff | null>(null);

  useEffect(() => {
    if (!has || phase !== 'reading') return;
    const go = () => setWasRead(true);
    const timer = setTimeout(go, READING);
    addEventListener('pointerdown', go);
    addEventListener('keydown', go);
    return () => {
      clearTimeout(timer);
      removeEventListener('pointerdown', go);
      removeEventListener('keydown', go);
    };
  }, [has, phase]);

  useLayoutEffect(() => {
    if (phase !== 'reading' || !has || !ready || !(still || wasRead)) return;
    const sheet = document.querySelector<HTMLElement>('.sheet');
    if (still || !sheet) return setPhase('done');
    const copy = sheet.cloneNode(true) as HTMLElement;
    const { left, top, width, height } = sheet.getBoundingClientRect();
    Object.assign(copy.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    copy.classList.add('leaving');
    copy.setAttribute('aria-hidden', 'true');
    from.current = {
      sheet: copy,
      scrolled: sheet.scrollTop,
      title: sheet.querySelector('h2')!.getBoundingClientRect(),
      letters: [...sheet.querySelectorAll('.said b')].map((letter) => letter.getBoundingClientRect()),
    };
    setPhase('landing');
  }, [phase, has, ready, still, wasRead]);

  useLayoutEffect(() => {
    if (phase !== 'landing') return;
    const { sheet, scrolled, title, letters } = from.current!;
    // The paper goes first, and its sentences stay until they take off.
    const paper = sheet.cloneNode(true) as HTMLElement;
    paper.querySelectorAll<HTMLElement>('.said').forEach((sentence) => (sentence.style.visibility = 'hidden'));
    sheet.classList.add('only-said');
    document.querySelector('.screen')!.append(paper, sheet);
    paper.scrollTop = sheet.scrollTop = scrolled;
    const fadeOut = (part: Element, delay: number) => part.animate({ opacity: [1, 0] }, { duration: 260, delay, fill: 'both', easing: 'ease-out' });
    const fly = (part: HTMLElement | null | undefined, anchor: Element | null | undefined, start: DOMRect | undefined, delay: number) => {
      if (!part || !anchor || !start) return;
      const end = anchor.getBoundingClientRect();
      const away = `translate(${start.left - end.left}px, ${start.top - end.top}px)`;
      part.animate(
        [{ transform: away, opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: 'none', opacity: 1 }],
        { duration: FLIGHT, delay, fill: 'backwards', easing: 'cubic-bezier(0.5, 0, 0.15, 1)' },
      );
    };
    const column = document.querySelector('.decision')!;
    const heading = column.querySelector('h1');
    fadeOut(paper, 0);
    fly(heading, heading, title, 0);
    sheet.querySelectorAll('.said').forEach((sentence, i) => fadeOut(sentence, (i + 1) * STAGGER));
    column.querySelectorAll<HTMLElement>('.sentence-button').forEach((row, i) => fly(row, row.querySelector('.letter'), letters[i], (i + 1) * STAGGER));
    // Everything that was not on the page comes in quietly behind them.
    document
      .querySelectorAll('.decision > .where, .decision-foot, .checked-on, .filters, main > :not(.decision)')
      .forEach((part) => part.animate({ opacity: [0, 1] }, { duration: 450, delay: 600, fill: 'backwards', easing: 'ease-out' }));
    const timer = setTimeout(() => setPhase('done'), FLIGHT + letters.length * STAGGER + 50);
    return () => {
      clearTimeout(timer);
      paper.remove();
      sheet.remove();
    };
  }, [phase]);

  return { reading: has && phase === 'reading' && !(still && ready), landing: phase === 'landing' };
}

type Piece = PageBlock & { parts: (string | Sentence)[] };

/** Finds the sentences in the page, first below the heading of the decision, because a summary above it can repeat them. */
export function pieces(blocks: PageBlock[], sentences: Sentence[]): Piece[] {
  const heading = blocks.findIndex(({ kind, text }) => kind === 'heading' && /^[\d.)\s]*(decision|outcome)[\s:]*(outcome)?[\s:]*$/i.test(text));
  return piecesFrom(heading, blocks, sentences) ?? piecesFrom(0, blocks, sentences) ?? [
    // A sentence is not there word for word, so the decision stands alone.
    { kind: 'heading', text: 'Decision', parts: ['Decision'] },
    { kind: 'text', text: '', parts: sentences.flatMap((sentence) => [sentence, ' ']) },
  ];
}

function piecesFrom(start: number, blocks: PageBlock[], sentences: Sentence[]): Piece[] | null {
  const left = [...sentences];
  const found = blocks.map((block, n): Piece => {
    const parts: Piece['parts'] = [];
    let rest = block.text;
    while (n >= start && block.kind !== 'heading' && left[0]) {
      const at = rest.indexOf(left[0].text);
      if (at < 0) break;
      parts.push(rest.slice(0, at), left[0]);
      rest = rest.slice(at + left.shift()!.text.length);
    }
    return { ...block, parts: [...parts, rest].filter(Boolean) };
  });
  return left.length === 0 ? found : null;
}

/** The page as it stands, with the letters the app gives to the sentences of the decision. */
export function Sheet({ page, decision, sentences, checking }: { page: PageView | null; decision: Decision; sentences: Sentence[]; checking: boolean }) {
  const sheet = useRef<HTMLDivElement>(null);
  // On a long page the decision can start below the edge.
  useLayoutEffect(() => {
    const box = sheet.current!;
    const top = box.querySelector<HTMLElement>('.said')!.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (top > box.clientHeight * 0.5) box.scrollTop = top - box.clientHeight * 0.3;
  }, []);
  return (
    <section className="reading" aria-label="The decision on the page">
      <div ref={sheet} className="sheet">
        <h2>{page?.title ?? decision.title}</h2>
        {pieces(page?.blocks ?? [], sentences).map(({ kind, parts }, n) => {
          const Tag = kind === 'heading' ? 'h3' : 'p';
          const holds = parts.some((part) => typeof part !== 'string');
          return (
            <Tag key={n} className={[kind, !holds && 'other'].filter(Boolean).join(' ')}>
              {parts.map((part, i) => {
                if (typeof part === 'string') return part;
                const delay = { animationDelay: `${400 + sentences.indexOf(part) * 220}ms` };
                return (
                  <span key={i} className="said" style={delay}>
                    <b style={delay}>{part.id}</b>
                    {part.text}
                  </span>
                );
              })}
            </Tag>
          );
        })}
      </div>
      {/* No animation here: the page itself shows that the app is nearly there. */}
      <div className="loading" role="status">
        <p>{checking ? 'Finding what relies on this decision' : 'Reading the decision on this page'}</p>
      </div>
    </section>
  );
}
