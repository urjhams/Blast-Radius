// The contract between the screen and the resolver. See docs/SPECS.md, "Data contract".
export type Impact = 'affected' | 'review';
export type Letter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export const LETTERS: readonly Letter[] = ['A', 'B', 'C', 'D', 'E', 'F'];

export interface Sentence {
  id: Letter;
  text: string;
  /** One to three words, shown under the ball. */
  topic: string;
}

export interface Evidence {
  sentence: Letter;
  /** Word for word from the item. */
  quote: string;
}

export interface Item {
  /** 'jira:10042' or 'page:98765' */
  id: string;
  kind: 'jira' | 'page';
  key: string;
  title: string;
  url: string;
  owner: string | null;
  status: string | null;
  /** 'found' means AI found it and nobody linked it. */
  source: 'linked' | 'found';
  state: 'waiting' | 'checked' | 'failed';
  /** 'review' until checked. */
  impact: Impact;
  confidence: 'high' | 'medium' | 'low';
  /** One to three, main sentence first. Empty when no quote matched. */
  evidence: Evidence[];
  reason: string;
  answer: 'linked' | 'not_related' | null;
}

/** One piece of the page, in its order. */
export interface PageBlock {
  kind: 'heading' | 'text' | 'point';
  text: string;
}

/** The page as it stands, for the opening. */
export interface PageView {
  id: string;
  title: string;
  blocks: PageBlock[];
  sentences: Sentence[];
}

export interface Decision {
  pageId: string;
  title: string;
  url: string;
  /** For example "ADR-012, accepted March 2025". */
  meta: string;
  version: number;
  isSample: boolean;
}

export interface Result {
  decision: Decision;
  sentences: Sentence[];
  items: Item[];
  notAffected: number;
  /** Keys of those linked items, so nothing a person linked disappears without a trace. */
  notAffectedKeys?: string[];
  /** Everything we found, before the cap. */
  found: number;
  /** Items after the cap. */
  checked: number;
  /** Recent tickets without a link or keyword that AI looked at. Null when that failed, so the screen can say so. */
  scanned?: number | null;
  /** Tickets someone marked as not related before this check. They were not checked, and can be brought back. */
  ruledOut?: Item[];
  /** Comments already posted about this version of the page, by anyone. */
  comments?: { itemId: string; sentence: Letter | null; url: string }[];
  /** True for the sample decision's recorded AI answer. */
  savedAnswer: boolean;
  generatedAt: string;
}
