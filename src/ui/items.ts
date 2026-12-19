import type { Decision, Item, Letter, Result, Sentence } from '../shared/types';

/** Items a person ruled out are gone, and a found item waits until AI has checked it. */
export const isShown = (item: Item) =>
  item.answer !== 'not_related' && (item.source === 'linked' || item.answer === 'linked' || item.state === 'checked');
export const isNeverLinked = (item: Item) => item.source === 'found' && item.answer === null;
export const isAffected = (item: Item) => item.state === 'checked' && item.impact === 'affected';
export const needsReview = (item: Item) => item.state === 'checked' && item.impact === 'review';
/** AI had to guess, so a person decides. Part of "Needs review", whether someone linked the item or not. */
export const isUnsure = (item: Item) => item.state === 'checked' && item.confidence === 'low';
export type Filter = 'affected' | 'review' | 'never' | 'unsure' | null;
export const passes = (item: Item, filter: Filter) =>
  filter === null || { affected: isAffected, review: needsReview, never: isNeverLinked, unsure: isUnsure }[filter](item);
export const FILTER_WORDS = { affected: 'affected', review: 'to review', never: 'never linked', unsure: 'where AI is not sure' };

export const reliesOn = (item: Item, letter: Letter) => item.evidence.some((e) => e.sentence === letter);

export const evidenceFor = (item: Item, letter: Letter | null) =>
  item.evidence.find((e) => e.sentence === letter) ?? item.evidence[0];

const rank = (item: Item) => (isNeverLinked(item) ? 0 : 3) + (isAffected(item) ? 0 : isUnsure(item) ? 1.5 : needsReview(item) ? 1 : 2);
const mainSentence = (item: Item) => item.evidence[0]?.sentence ?? 'Z';

/** Never linked first, then affected, then needs review, each in sentence order. */
export const byUrgency = (items: Item[]) =>
  [...items].sort((a, b) => rank(a) - rank(b) || mainSentence(a).localeCompare(mainSentence(b)));

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Nothing a person linked disappears without a trace. */
export function notAffectedText({ notAffected, notAffectedKeys }: Result) {
  if (notAffected === 0) return '';
  const keys = notAffectedKeys?.length ? `: ${notAffectedKeys.join(', ')}` : '';
  return `${count(notAffected, 'linked item')} checked, not affected${keys}. `;
}

export function stateWord(item: Item) {
  if (item.state !== 'checked') return 'Not checked yet';
  return item.impact === 'affected' ? 'Affected' : isUnsure(item) ? 'Needs review, AI is not sure' : 'Needs review';
}

export const whereFrom = (item: Item, decision: Decision) =>
  [item.key, item.owner ? ownerName(item.owner, decision) : 'no owner'].join(', ');

/** The sample's owners are invented, so they are never shown as real people. */
export const ownerName = (owner: string, decision: Decision) => (decision.isSample ? `${owner} (sample)` : owner);

export function ownersText(items: Item[], byName: boolean) {
  const owners = [...new Set(items.flatMap((item) => item.owner ?? []))];
  if (owners.length === 0) return '';
  if (!byName || owners.length > 4) return `${count(owners.length, 'person', 'people')} ${owners.length === 1 ? 'owns' : 'own'} them.`;
  const last = owners.pop()!;
  return owners.length ? `${owners.join(', ')} and ${last} own them.` : `${last} owns ${items.length === 1 ? 'it' : 'them'}.`;
}

/** A comment names the sentence and shows the ticket's own words, so its reader can check the claim. */
export function commentText(decision: Decision, sentences: Sentence[], letter: Letter | null, item: Item) {
  const evidence = evidenceFor(item, letter);
  const sentence = sentences.find((s) => s.id === evidence?.sentence);
  const kind = item.kind === 'jira' ? 'ticket' : 'page';
  return [
    `Hello, we may change a decision this ${kind} relies on: ${decision.title}.`,
    sentence && `The decision says: “${sentence.text}”`,
    evidence && `This ${kind} says: “${evidence.quote}”`,
    item.reason,
    'Could you tell us here what would break if we change it? Thank you.',
    decision.url,
  ]
    .filter(Boolean)
    .join('\n');
}
