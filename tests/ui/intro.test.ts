import { expect, test } from 'vitest';
import type { PageBlock, Sentence } from '../../src/shared/types';
import { pieces } from '../../src/ui/Intro';

const sentences: Sentence[] = [
  { id: 'A', topic: '', text: 'We use one table.' },
  { id: 'B', topic: '', text: 'We keep it for a year.' },
];
const text = (words: string): PageBlock => ({ kind: 'text', text: words });
const heading = (words: string): PageBlock => ({ kind: 'heading', text: words });
/** The numbers of the blocks that hold a sentence. */
const holding = (blocks: PageBlock[]) => pieces(blocks, sentences).flatMap(({ parts }, n) => (parts.some((part) => typeof part !== 'string') ? [n] : []));

test('the letters go to the decision, not to a summary above it', () => {
  const both = text('We use one table. We keep it for a year.');
  expect(holding([heading('Summary'), both, heading('Decision drivers'), text('Cost.'), heading('2. Decision'), both])).toEqual([5]);
  expect(holding([both, heading('Context'), text('Old.')])).toEqual([0]);
});

test('without the sentences word for word, the decision stands alone', () => {
  expect(pieces([heading('Decision'), text('Something else.')], sentences).map(({ kind }) => kind)).toEqual(['heading', 'text']);
  expect(holding([])).toEqual([1]);
});
