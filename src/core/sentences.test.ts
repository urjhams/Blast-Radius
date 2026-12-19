import { expect, test } from 'vitest';
import { SAMPLE_SENTENCES } from '../shared/sample';
import { decisionSentences, firstWords, splitSentences } from './sentences';

test('does not split on abbreviations, versions or initials', () => {
  expect(splitSentences('Use a queue, e.g. Kafka 3.7. Run v2.1 of it! See fig. 4 and no. 7. Ask J. Doe (approx. 5 min). Done now?')).toEqual([
    'Use a queue, e.g. Kafka 3.7.',
    'Run v2.1 of it!',
    'See fig. 4 and no. 7.',
    'Ask J. Doe (approx. 5 min).',
    'Done now?',
  ]);
});

test('takes the section up to the next heading of the same or a higher level', () => {
  const html =
    '<h1>ADR</h1><h2>Context</h2><p>We had a problem. It was slow.</p><h2><strong>3. Decision:</strong></h2><p>We use Postgres &amp; nothing else.</p>' +
    '<h3>Details</h3><ul><li><p>Poll every minute</p></li></ul><h2>Consequences</h2><p>More work for us.</p>';
  expect(decisionSentences(html)).toEqual(['We use Postgres & nothing else.', 'Poll every minute']);
});

test('prefers "Decision outcome" over "Decision drivers"', () => {
  expect(decisionSentences('<h2>Decision drivers</h2><p>Cost matters.</p><h2>Decision Outcome</h2><p>We buy it.</p>')).toEqual(['We buy it.']);
});

test('reads the row of a DACI table, also when the heading section is empty', () => {
  const html =
    '<h2>Decision</h2><h2>Table</h2><table><tbody><tr><th><p>Driver</p></th><td><p>Mai Tran</p></td></tr>' +
    '<tr><th><p>Outcome</p></th><td><p>We keep events for a year. Then we delete them.</p></td></tr></tbody></table>';
  expect(decisionSentences(html)).toEqual(['We keep events for a year.', 'Then we delete them.']);
});

test('falls back to the first paragraph with two sentences, or finds nothing', () => {
  expect(decisionSentences('<p>One line only.</p><p>We chose Redis. It is fast.</p>')).toEqual(['We chose Redis.', 'It is fast.']);
  expect(decisionSentences('<p>One line only.</p><h2>Decision</h2><p>TBD</p>')).toEqual([]);
});

test('keeps the rest together in the sixth sentence', () => {
  const html = '<h2>Decision</h2><p>' + Array.from({ length: 8 }, (_, i) => 'This is rule ' + (i + 1) + '.').join(' ') + '</p>';
  const sentences = decisionSentences(html);
  expect(sentences).toHaveLength(6);
  expect(sentences[5]).toBe('This is rule 6. This is rule 7. This is rule 8.');
});

test('the sample decision gives its four sentences', () => {
  const texts = SAMPLE_SENTENCES.map(({ text }) => text);
  expect(decisionSentences('<h2>Decision</h2><p>' + texts.join(' ') + '</p>')).toEqual(texts);
});

test('a topic can come from the first words', () => {
  expect(firstWords('Payloads are JSONB, always.')).toBe('Payloads are JSONB');
});
