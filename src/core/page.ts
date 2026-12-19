import type { PageBlock } from '../shared/types';
import { storageToText } from './text';

const MOST = 40;
const LONGEST = 1500;

/** The headings, paragraphs and list points of a page as plain text, so the app can open with the page itself. */
export function pageBlocks(storage: string): PageBlock[] {
  return [...storage.matchAll(/<(h[1-6]|li|p)\b[^>]*>([\s\S]*?)<\/\1>/g)]
    .map(([, tag, html]): PageBlock => ({
      kind: tag === 'li' ? 'point' : tag === 'p' ? 'text' : 'heading',
      text: storageToText(html!).replace(/\n/g, ' ').slice(0, LONGEST),
    }))
    .filter(({ text }) => text)
    .slice(0, MOST);
}
