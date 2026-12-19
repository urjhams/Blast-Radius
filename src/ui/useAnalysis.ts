import { useEffect, useRef, useState } from 'react';
import type { ErrorCode, Reply } from '../shared/api';
import type { Decision, Item, PageView, Result, Sentence } from '../shared/types';
import { calls, readPage } from './calls';

export interface Problem {
  code: ErrorCode;
  message: string;
}
interface State {
  page: PageView | null;
  /** 'stopped' means there is nothing to show but the problem. */
  step: 'opening' | 'checking' | 'done' | 'stopped' | 'home';
  problem: Problem | null;
  decision: Decision | null;
  result: Result | null;
  total: number;
  checked: number;
}
export type Answer = 'link' | 'not_related' | 'undo';

const AT_ONCE = 4;
const START: State = { page: null, step: 'opening', problem: null, decision: null, result: null, total: 0, checked: 0 };
const NOTHING_YET = { items: [], notAffected: 0, found: 0, checked: 0, savedAnswer: false, generatedAt: '' };
const isLimit = (code: ErrorCode) => code === 'ai_limit' || code === 'daily_cap';
const withAnswer = (result: Result, itemId: string, answer: Item['answer']): Result => ({
  ...result,
  items: result.items.map((item) => (item.id === itemId ? { ...item, answer } : item)),
  ruledOut: result.ruledOut?.map((item) => (item.id === itemId ? { ...item, answer } : item)),
});

/** Opens the page, drives the AI batches and keeps the answers. */
export function useAnalysis() {
  const [state, setState] = useState(START);
  /** The run on screen and its batches that failed, so Try again repeats only those. */
  const run = useRef<{ id: string; failed: number[] } | null>(null);
  const lastAnswer = useRef<Promise<unknown>>(Promise.resolve());
  /** What Jira really has, for taking back an answer that failed. */
  const saved = useRef(new Map<string, Item['answer']>());
  const change = (part: Partial<State>) => setState((old) => ({ ...old, ...part }));
  const changeResult = (update: (result: Result) => Result) =>
    setState((old) => (old.result ? { ...old, result: update(old.result) } : old));

  async function open() {
    setState(START);
    let answered = false;
    // Only a head start: the opening never waits for it.
    void readPage().then((page) => {
      if (answered || !page?.sentences.length) return;
      const decision = { pageId: page.id, title: page.title, url: '', meta: '', version: 0, isSample: false };
      change({ page, decision, result: { ...NOTHING_YET, decision, sentences: page.sentences } });
    });
    const reply = await calls.open();
    answered = true;
    // What was read for the opening makes way for the answer.
    change({ decision: null, result: null });
    if (!reply.ok) return change({ step: 'stopped', problem: reply });
    const { place, jiraConnected, decision, sentences, saved } = reply.data;
    if (place === 'home') return change({ step: 'home' });
    if (!decision) return change({ step: 'stopped', problem: { code: 'no_access', message: '' } });
    if (!jiraConnected) return change({ step: 'stopped', decision, problem: { code: 'no_jira', message: '' } });
    if (saved?.decision.version === decision.version) return change({ step: 'done', decision, result: saved });
    return start(decision, sentences);
  }

  async function start(decision: Decision, sentences: Sentence[] = []) {
    const earlier = sentences.length ? null : state.result;
    change({ step: 'checking', problem: null, decision, total: 0, checked: 0 });
    // Finding the items takes some seconds, so a first visit starts with the sentences.
    if (sentences.length) change({ result: { ...NOTHING_YET, decision, sentences } });
    const reply = await calls.start({ pageId: decision.pageId });
    // An earlier result stays on screen when a new check cannot start.
    if (!reply.ok) return change({ step: earlier ? 'done' : 'stopped', problem: reply, result: earlier });
    const { runId, batches, result } = reply.data;
    run.current = { id: runId, failed: [] };
    change({ result, total: result.items.length });
    return check(runId, Array.from({ length: batches }, (_, i) => i), earlier);
  }

  async function check(runId: string, batches: number[], earlier: Result | null) {
    const queue = [...batches];
    const failed: number[] = [];
    let problem = null as Problem | null;
    let answered = false;

    async function work() {
      for (let batch = queue.shift(); batch !== undefined; batch = queue.shift()) {
        let reply = await calls.check({ runId, batch });
        if (!reply.ok && !isLimit(reply.code)) reply = await calls.check({ runId, batch });
        if (reply.ok) {
          answered = true;
          addChecked(reply.data);
          // AI left some items out, even when asked twice.
          if (reply.data.items.some((item) => item.state !== 'checked')) {
            problem = { code: 'ai_failed', message: '' };
            failed.push(batch);
          }
        } else {
          problem = reply;
          failed.push(batch);
          if (isLimit(reply.code)) failed.push(...queue.splice(0));
        }
      }
    }
    await Promise.all(Array.from({ length: AT_ONCE }, work));

    // Nothing new to save. An earlier result is worth more than a page of unchecked items.
    if (problem && !answered) {
      // 'bad_input' means the run is gone, so Try again has to start a new one.
      run.current = earlier || problem.code === 'bad_input' ? null : { id: runId, failed };
      return change(earlier ? { step: 'done', problem, result: earlier } : { step: 'done', problem });
    }
    run.current = { id: runId, failed };
    const finished = await calls.finish({ runId });
    setState((old) => {
      if (!finished.ok || !old.result) return { ...old, step: 'done', problem: problem ?? (finished.ok ? null : finished) };
      // Someone may have answered while the last batches were running.
      const answers = new Map(old.result.items.map((item) => [item.id, item.answer]));
      const items = finished.data.items.map((item) => ({ ...item, answer: answers.get(item.id) ?? item.answer }));
      return { ...old, step: 'done', problem, result: { ...finished.data, items } };
    });
  }

  function addChecked({ items, dropped, topics }: CheckedBatch) {
    const byId = new Map(items.map((item) => [item.id, item]));
    setState((old) => {
      if (!old.result) return old;
      const unchecked = new Set(old.result.items.filter((item) => item.state !== 'checked').map((item) => item.id));
      const done = [...items.filter((item) => item.state === 'checked').map((item) => item.id), ...dropped].filter((id) => unchecked.has(id));
      const droppedKeys = old.result.items.filter((item) => dropped.includes(item.id) && (item.source === 'linked' || item.answer === 'linked')).map((item) => item.key);
      return {
        ...old,
        checked: old.checked + done.length,
        result: {
          ...old.result,
          notAffected: old.result.notAffected + droppedKeys.length,
          notAffectedKeys: [...(old.result.notAffectedKeys ?? []), ...droppedKeys],
          sentences: old.result.sentences.map((s) => ({ ...s, topic: topics?.find((t) => t.id === s.id)?.topic ?? s.topic })),
          items: old.result.items
            .filter((item) => !dropped.includes(item.id))
            .map((item) => ({ ...(byId.get(item.id) ?? item), answer: item.answer })),
        },
      };
    });
  }

  /** Tries the failed batches again, or the whole page when there is no run to continue. */
  async function tryAgain() {
    if (!state.decision) return open();
    if (!run.current?.failed.length) return start(state.decision);
    change({ step: 'checking', problem: null });
    return check(run.current.id, run.current.failed, null);
  }

  /** Shows the answer at once and takes it back if Jira refuses. Answers are sent one after another. */
  async function answer(item: Item, next: Answer): Promise<boolean> {
    const shown = next === 'undo' ? null : next === 'link' ? 'linked' : 'not_related';
    if (!saved.current.has(item.id)) saved.current.set(item.id, item.answer);
    changeResult((result) => withAnswer(result, item.id, shown));
    const call = lastAnswer.current.then(() =>
      calls.answer({ pageId: state.decision!.pageId, itemId: item.id, answer: next }),
    );
    lastAnswer.current = call;
    const reply: Reply<Item> = await call;
    if (reply.ok) saved.current.set(item.id, shown);
    else changeResult((result) => withAnswer(result, item.id, saved.current.get(item.id) ?? null));
    return reply.ok;
  }

  useEffect(() => void open(), []);

  return { ...state, open, start, tryAgain, answer };
}

type CheckedBatch = Extract<Awaited<ReturnType<typeof calls.check>>, { ok: true }>['data'];
