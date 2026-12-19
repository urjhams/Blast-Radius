// Everything the app stores. See docs/SPECS.md, "Storage".
export const keys = {
  /** The last finished result of one person. */
  result: (account: string, pageId: string) => 'run:' + account + ':' + pageId,
  /** The analysis in progress. The account is part of the key, so nobody can reach another person's run. */
  current: (account: string, pageId: string) => 'current:' + account + ':' + pageId,
  texts: (runId: string, batch: number) => 'texts:' + runId + ':' + batch,
  batch: (runId: string, batch: number) => 'batch:' + runId + ':' + batch,
  /** One key per item, so two quick answers never overwrite each other. */
  answers: (pageId: string) => 'answers:' + pageId + ':',
  answer: (pageId: string, itemId: string) => 'answers:' + pageId + ':' + itemId,
  sample: 'sample',
  usage: (date: string) => 'usage:' + date,
  confluenceAppId: 'confluence-app-id',
};
