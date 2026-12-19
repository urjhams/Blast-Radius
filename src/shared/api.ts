import type { Decision, Item, Letter, PageBlock, Result, Sentence } from './types';

export type ErrorCode =
  | 'no_jira'
  | 'no_access'
  | 'no_decision_text'
  | 'ai_limit'
  | 'ai_failed'
  | 'daily_cap'
  | 'bad_input'
  | 'unknown';

export type Reply<T> = { ok: true; data: T } | { ok: false; code: ErrorCode; message: string };

export interface Place {
  id: string;
  name: string;
}
export interface CommentDraft {
  itemId: string;
  text: string;
  /** The sentence the comment is about. */
  sentence?: Letter;
}
export interface PostOutcome {
  itemId: string;
  ok: boolean;
  url?: string;
  message?: string;
}

/** Every call the screen can make. Names match the resolver functions. */
export interface Calls {
  open(): Promise<Reply<{ place: 'page' | 'home'; jiraConnected: boolean; decision: Decision | null; /** Shown while the first check looks for items. */ sentences?: Sentence[]; /** The page as it stands, for the opening. */ page?: { title: string; blocks: PageBlock[] }; saved: Result | null }>>;
  start(input: { pageId: string }): Promise<Reply<{ runId: string; batches: number; result: Result }>>;
  check(input: { runId: string; batch: number }): Promise<Reply<{ items: Item[]; dropped: string[]; topics?: Pick<Sentence, 'id' | 'topic'>[] }>>;
  finish(input: { runId: string }): Promise<Reply<Result>>;
  answer(input: { pageId: string; itemId: string; answer: 'link' | 'not_related' | 'undo' }): Promise<Reply<Item>>;
  post(input: {
    pageId: string;
    comments: CommentDraft[];
    followUp?: { title: string; text: string };
  }): Promise<Reply<{ outcomes: PostOutcome[]; followUp?: { ok: boolean; key?: string; url?: string; message?: string } }>>;
  home(): Promise<Reply<{ decisions: Decision[]; projects: Place[]; spaces: Place[]; sample: { url: string; items: number } | null; /** Creating the sample stopped halfway: offer both "go on" and "remove". */ sampleUnfinished?: boolean }>>;
  createSample(input: { projectId: string; spaceId: string }): Promise<Reply<{ url: string; items: number; /** Forge allows 25 seconds per call, so call again with the same input to go on. */ unfinished?: boolean }>>;
  removeSample(): Promise<Reply<{ removed: number }>>;
}
