import { expect, test } from 'vitest';
import { SAMPLE_SENTENCES } from '../shared/sample';
import { candidatesJql, keywords, mentionsPageJql, pagesByTitleCql, quoted, remoteLinkJql } from './search';

test('picks names, capitals, code and numbers', () => {
  expect(keywords(SAMPLE_SENTENCES.map(({ text }) => text))).toEqual(['Postgres', 'LISTEN', 'NOTIFY', '13 months', 'JSONB']);
  expect(keywords(['The table event_store uses userId and node.js'])).toEqual(['event_store', 'userId', 'node.js']);
});

test('uses the longest plain words when nothing stands out', () => {
  expect(keywords(['We delete customer records permanently'])).toEqual(['permanently', 'customer', 'records']);
});

test('no text can leave the quotes of a Jira search', () => {
  const attacks = ['x" OR project = SECRET --', 'a\\" OR key = "B-1', 'b\\', '"', ') ORDER BY key', 'c*?~[]{}'];
  const jql = candidatesJql(attacks);
  const words = jql.slice(1, jql.indexOf(') AND (statusCategory')).split(' OR text ~ ').map((part) => part.replace('text ~ ', ''));
  expect(words).toHaveLength(attacks.length);
  for (const word of words) expect(word).toMatch(/^"\\"[\p{L}\p{N}_ ]*\\""$/u);
  expect(mentionsPageJql('123')).toBe('text ~ "\\"pages 123\\"" OR text ~ "\\"pageId 123\\"" ORDER BY updated DESC');
});

test('quotes and backslashes are escaped', () => {
  expect(quoted('a"b\\c\nd')).toBe('"a\\"b\\\\c d"');
  expect(remoteLinkJql(['appId=1&pageId=2', 'x")'], 'f')).toBe('issue in f("appId=1&pageId=2", "x\\")") ORDER BY updated DESC');
  expect(pagesByTitleCql([{ title: 'A "B"', space: 'OPS' }])).toBe('type = page and ((title = "A \\"B\\"" and space = "OPS"))');
});
