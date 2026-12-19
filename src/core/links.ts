import { decodeEntities } from './text';

export interface PageLinks {
  tickets: string[];
  pageIds: string[];
  /** The Confluence editor stores many page links by title only. space is null for the same space. */
  pageTitles: { title: string; space: string | null }[];
}

const KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

export function pageLinks(storage: string, site: string): PageLinks {
  const tickets = new Set<string>();
  const pageIds = new Set<string>();
  const pageTitles: PageLinks['pageTitles'] = [];

  for (const [, href] of storage.matchAll(/\shref="([^"]*)"/g)) {
    let url: URL;
    try {
      url = new URL(decodeEntities(href!), site);
    } catch {
      continue;
    }
    if (url.origin !== site) continue;
    const key = url.pathname.match(/\/(?:browse|issues)\/([^/]+)/)?.[1] ?? url.searchParams.get('selectedIssue') ?? '';
    if (KEY.test(key)) tickets.add(key);
    const pageId = url.pathname.match(/\/pages\/(\d+)/)?.[1] ?? url.searchParams.get('pageId') ?? '';
    if (/^\d+$/.test(pageId)) pageIds.add(pageId);
  }
  for (const [macro] of storage.matchAll(/<ac:structured-macro\b[^>]*ac:name="jira"[\s\S]*?<\/ac:structured-macro>/g)) {
    const key = macro.match(/<ac:parameter ac:name="key">\s*([^<\s]+)/)?.[1] ?? '';
    if (KEY.test(key)) tickets.add(key);
  }
  for (const [tag] of storage.matchAll(/<ri:page\b[^>]*>/g)) {
    const title = tag.match(/ri:content-title="([^"]*)"/)?.[1];
    const space = tag.match(/ri:space-key="([^"]*)"/)?.[1];
    if (title) pageTitles.push({ title: decodeEntities(title), space: space ? decodeEntities(space) : null });
  }
  return { tickets: [...tickets], pageIds: [...pageIds], pageTitles };
}
