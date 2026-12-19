import { expect, test } from 'vitest';
import { pageBlocks } from './page';

test('a page becomes headings, text and points, as plain text', () => {
  expect(pageBlocks('<h2>Decision</h2><p>We use <strong>Postgres</strong> &amp; nothing else.</p><p></p><ul><li><p><a href="x">One</a></p></li><li>Two</li></ul>')).toEqual([
    { kind: 'heading', text: 'Decision' },
    { kind: 'text', text: 'We use Postgres & nothing else.' },
    { kind: 'point', text: 'One' },
    { kind: 'point', text: 'Two' },
  ]);
  expect(pageBlocks('<p>a</p>'.repeat(90))).toHaveLength(40);
});
