import { LETTERS, type Sentence } from '../shared/types';
import { storageToText } from './text';

const MOST = 6;
const LONGEST = 2000;

// A full stop after one of these does not end a sentence. "etc." is left out: before a capital it usually does.
const ABBREVIATION = /(?:^|[\s(])(?:e\.g|i\.e|eg|ie|vs|cf|approx|fig|dr|mr|mrs|ms|prof|inc|ltd|dept|resp|incl|excl|ver|\p{L}|(?:\p{L}\.)+\p{L})\.$/iu;

export function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  for (const line of text.split('\n')) {
    let start = 0;
    for (const end of line.matchAll(/[.!?]["')\]”’]*\s+(?=["'(\[“‘]*[\p{Lu}\d])/gu)) {
      const stop = end.index + end[0].length;
      const before = line.slice(start, end.index + 1);
      const isNumber = /\bno\.$/i.test(before) && /^\d/.test(line.slice(stop));
      if (ABBREVIATION.test(before) || isNumber) continue;
      sentences.push(line.slice(start, stop).trim());
      start = stop;
    }
    sentences.push(line.slice(start).trim());
  }
  // Leaves out fillers such as "TBD" and "N/A".
  return sentences.filter((sentence) => sentence.length >= 8);
}

/** "Decision" and "Decision outcome" win over "Decision drivers". */
function pickDecision(parts: { label: string; html: string }[]): string[] {
  const named = parts
    .map(({ label, html }) => ({ label: label.replace(/^[\d.)\s]+|[\s:]+$/g, ''), sentences: splitSentences(storageToText(html)) }))
    .filter(({ label, sentences }) => /^(decision|outcome)/i.test(label) && sentences.length > 0);
  return (named.find(({ label }) => /^(decision|outcome|decision outcome)$/i.test(label)) ?? named[0])?.sentences ?? [];
}

export function decisionSentences(storage: string): string[] {
  const headings = [...storage.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)];
  const sections = headings.map((heading, i) => {
    const next = headings.slice(i + 1).find((later) => later[1]! <= heading[1]!);
    const html = storage.slice(heading.index + heading[0].length, next?.index);
    return { label: storageToText(heading[2]!), html: html.replace(/<h([1-6])\b[^>]*>[\s\S]*?<\/h\1>/g, '') };
  });
  const rows = [...storage.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map(([, row]) => {
    const [label = '', ...cells] = [...row!.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map((cell) => cell[1]!);
    return { label: storageToText(label), html: cells.join('<br/>') };
  });

  let sentences = pickDecision(sections);
  if (!sentences.length) sentences = pickDecision(rows);
  if (!sentences.length) {
    const paragraphs = [...storage.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((p) => splitSentences(storageToText(p[1]!)));
    sentences = paragraphs.find((paragraph) => paragraph.length >= 2) ?? [];
  }
  const kept = sentences.length > MOST ? [...sentences.slice(0, MOST - 1), sentences.slice(MOST - 1).join(' ')] : sentences;
  return kept.map((sentence) => sentence.slice(0, LONGEST));
}

export const firstWords = (sentence: string): string =>
  sentence.split(/\s+/).slice(0, 3).join(' ').replace(/[\s.,;:!?]+$/, '').slice(0, 40);

/** The sentences of the decision with their letters. The topics are the first words until AI names them. */
export const letteredSentences = (storage: string): Sentence[] =>
  decisionSentences(storage).map((text, i) => ({ id: LETTERS[i]!, text, topic: firstWords(text) }));
