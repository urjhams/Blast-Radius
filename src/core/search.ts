const MOST_KEYWORDS = 8;
const COMMON = new Set(
  'because between through without another however therefore whether against already everything anything something'.split(' '),
);

/** Words worth searching Jira for: names, code, capitals, and numbers with the word after them. */
export function keywords(sentences: string[]): string[] {
  const picked = new Map<string, string>();
  const add = (word: string) => picked.has(word.toLowerCase()) || picked.set(word.toLowerCase(), word);
  const plain: string[] = [];

  for (const sentence of sentences) {
    const words = sentence
      .split(/[\s/,;:()"“”]+/)
      .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
      .filter(Boolean);
    words.forEach((word, i) => {
      const next = words[i + 1];
      if (/^\d[\d.,]*$/.test(word)) {
        if (next && /^\p{L}/u.test(next)) add(word + ' ' + next);
      } else if (/^[\p{Lu}\d]{2,}$/u.test(word) || /\p{Ll}\p{Lu}|[_\d]|\p{L}[.]\p{L}/u.test(word)) add(word);
      else if (i > 0 && /^\p{Lu}\p{L}{2,}/u.test(word)) add(word);
      else if (word.length >= 7 && !COMMON.has(word.toLowerCase())) plain.push(word);
    });
  }
  plain.sort((a, b) => b.length - a.length);
  while (picked.size < 3 && plain.length) add(plain.shift()!);
  return [...picked.values()].slice(0, MOST_KEYWORDS);
}

/** A quoted string for JQL and CQL. */
export const quoted = (value: string): string => '"' + value.replace(/[\x00-\x1f]/g, ' ').replace(/[\\"]/g, '\\$&') + '"';

/** Only letters, digits, underscores and spaces survive, so no text can close the quotes or use a search operator. */
const phrase = (words: string): string => 'text ~ "\\"' + words.replace(/[^\p{L}\p{N}_]+/gu, ' ').trim() + '\\""';

export const candidatesJql = (words: string[]): string =>
  '(' + words.map(phrase).join(' OR ') + ') AND (statusCategory != Done OR updated >= -90d) ORDER BY updated DESC';

/** Recent work in these projects, whatever its words are. Without projects, all recent work this person can see. */
export const recentJql = (projects: string[]): string =>
  (projects.length ? 'project in (' + projects.map(quoted).join(', ') + ') AND (statusCategory != Done OR updated >= -90d)' : 'updated >= -90d') +
  ' ORDER BY updated DESC';

export const mentionsPageJql = (pageId: string): string =>
  phrase('pages ' + pageId) + ' OR ' + phrase('pageId ' + pageId) + ' ORDER BY updated DESC';

export const remoteLinkJql = (globalIds: string[], jqlFunction: string): string =>
  'issue in ' + jqlFunction + '(' + globalIds.map(quoted).join(', ') + ') ORDER BY updated DESC';

export const labelJql = (projectId: string, label: string): string => 'project = ' + projectId + ' AND labels = ' + quoted(label);

export const pagesByTitleCql = (links: { title: string; space: string }[]): string =>
  'type = page and (' + links.map(({ title, space }) => '(title = ' + quoted(title) + ' and space = ' + quoted(space) + ')').join(' or ') + ')';
