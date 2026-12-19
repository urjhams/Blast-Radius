import { expect, test } from 'vitest';
import { adfToText, decodeEntities, storageToText, textToAdf } from './text';

test('entities are decoded once and unknown ones stay', () => {
  expect(decodeEntities('a &amp;lt; b &#8217;s &#x2014; &uuml; &unknown; &#0;')).toBe('a &lt; b ’s — ü &unknown; &#0;');
});

test('storage HTML becomes lines of text without macro settings', () => {
  const html =
    '<h2>Plan</h2><p data-x="a > b">Use <strong>Post</strong>gres&nbsp;15.</p><ul><li><p>One</p></li><li>Two</li></ul>' +
    '<ac:structured-macro ac:name="code"><ac:parameter ac:name="language">sql</ac:parameter><ac:plain-text-body><![CDATA[a < b && c]]></ac:plain-text-body></ac:structured-macro>' +
    '<ac:task><ac:task-id>7</ac:task-id><ac:task-status>incomplete</ac:task-status><ac:task-body>Ship <time datetime="2026-12-22" /></ac:task-body></ac:task>';
  expect(storageToText(html)).toBe('Plan\nUse Postgres 15.\nOne\nTwo\na < b && c\nShip 2026-12-22');
});

test('Atlassian Document Format becomes lines of text', () => {
  const doc = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Ask ' }, { type: 'mention', attrs: { text: '@Mai' } }, { type: 'hardBreak' }, { type: 'text', text: 'today' }] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'date', attrs: { timestamp: '1766361600000' } }] }] }] },
      { type: 'blockCard', attrs: { url: 'https://a.atlassian.net/x' } },
    ],
  };
  expect(adfToText(doc)).toBe('Ask @Mai\ntoday\n2025-12-22\nhttps://a.atlassian.net/x');
  expect(adfToText(null)).toBe('');
});

test('text goes to the document format and back', () => {
  expect(adfToText(textToAdf('One\n\n  Two  '))).toBe('One\nTwo');
});
