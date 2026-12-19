import { expect, test } from 'vitest';
import { SAMPLE_SENTENCES } from '../shared/sample';
import { buildScoutPrompt, readPicks } from './scout';

const answer = (input: unknown, name = 'pick_tickets') => ({ choices: [{ message: { tool_calls: [{ function: { name, arguments: input } }] } }] });

test('the prompt holds only the start of each ticket', () => {
  const prompt = buildScoutPrompt(SAMPLE_SENTENCES, ['Slow consumers ' + 'x'.repeat(2000)]);
  const { tickets } = JSON.parse(prompt.messages[1]!.content);
  expect(tickets).toHaveLength(1);
  expect(tickets[0].text).toHaveLength(240);
});

test('picks outside the list and repeats are ignored', () => {
  expect(readPicks(answer({ tickets: [2, 2, '1', 0, 9, 1.5, 'x'] }), 3)).toEqual([1, 0]);
  expect(readPicks(answer('{"tickets":[3]}'), 3)).toEqual([2]);
  expect(readPicks(answer({ tickets: [] }), 3)).toEqual([]);
  for (const bad of [null, {}, answer('{'), answer({}), answer({ tickets: [1] }, 'other')]) expect(readPicks(bad, 3)).toBeNull();
});
