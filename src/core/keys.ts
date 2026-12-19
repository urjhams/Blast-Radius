// Everything the app stores. See docs/SPECS.md, "Storage".
export const keys = {
  /** The last finished result of one person. */
  result: (account: string, pageId: string) => 'run:' + account + ':' + pageId,
  /** The analysis in progress. The account is part of the key, so nobody can reach another person's run. */
  current: (account: string, pageId: string) => 'current:' + account + ':' + pageId,
  texts: (runId: string, batch: number) => 'texts:' + runId + ':' + batch,
  /** How often the model was asked about a batch. */
  calls: (runId: string, batch: number) => 'calls:' + runId + ':' + batch,
  batch: (runId: string, batch: number) => 'batch:' + runId + ':' + batch,
  /** One key per item, so two quick answers never overwrite each other. */
  answers: (pageId: string) => 'answers:' + pageId + ':',
  answer: (pageId: string, itemId: string) => 'answers:' + pageId + ':' + itemId,
  /** Comments posted about this version of the page, so nobody is asked twice. */
  comments: (pageId: string, version: number) => 'comments:' + pageId + ':' + version + ':',
  sample: 'sample',
  /** Held while one call creates or removes the sample. */
  sampleLock: 'sample-lock',
  usage: (date: string) => 'usage:' + date,
  confluenceAppId: 'confluence-app-id',
};
