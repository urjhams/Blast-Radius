import Resolver from '@forge/resolver';
import { route } from '@forge/api';
import { buildPrompt, readAnswer } from '../core/judge';
import { keys } from '../core/keys';
import { batchesOf, ITEM_LIMIT, joinResult, judgeBatch, mergeBatches, withAnswers, type Answers, type Batch, type Run } from '../core/result';
import { decisionSentences, letteredSentences } from '../core/sentences';
import { textToAdf } from '../core/text';
import type { Calls, PostOutcome, Reply } from '../shared/api';
import { LETTERS, type Decision, type Item, type Result } from '../shared/types';
import { findItems, jiraConnected, ownLinkId, readPage, readPages, readTickets, updatedOn } from './find';
import type { Products } from './products';
import { createSample, linkTicket, readSample, removeSample, sampleLink, savedSampleAnswer } from './sample';
import { badInput, eachOf, ignore, isRefused, needsConsent, Problem, readId, readText, statusOf, timeIsUp, within, type Visit } from './shared';

type Name = keyof Calls;
type Data<N extends Name> = Extract<Awaited<ReturnType<Calls[N]>>, { ok: true }>['data'];
/** The input comes from the browser, so nothing about it is known yet. */
type Input = Record<string, unknown>;

const ANALYSES_PER_DAY = 20;
const MODEL_CALLS_PER_BATCH = 6;
const COMMENT_LIMIT = 4000;
/** Ticket text is kept only while it waits to be checked. */
const KEPT_DAYS = 1;

async function readAnswers({ products }: Visit, pageId: string): Promise<Answers> {
  const found = await products.store.list<Item['answer']>(keys.answers(pageId));
  return Object.fromEntries(found.map(({ key, value }) => [key.slice(keys.answers(pageId).length), value]));
}

async function readResult(visit: Visit, pageId: string): Promise<Result | null> {
  const { store } = visit.products;
  const key = keys.result(visit.account, pageId);
  let result = (await store.get<Result>(key)) ?? null;
  if (!result) {
    result = await savedSampleAnswer(visit, pageId);
    if (result) await store.set(key, result);
  }
  if (!result) return null;
  const answers = await readAnswers(visit, pageId);
  const ruledOut = (result.ruledOut ?? []).filter(({ id }) => answers[id] === 'not_related');
  return withComments(visit, { ...result, items: withAnswers(result.items, answers), ruledOut });
}

/** Only for items on this person's screen: they may not know about the others. */
async function withComments({ products }: Visit, result: Result): Promise<Result> {
  const { pageId, version } = result.decision;
  const posted = await products.store.list<NonNullable<Result['comments']>[number]>(keys.comments(pageId, version));
  return { ...result, comments: posted.map(({ value }) => value).filter(({ itemId }) => result.items.some(({ id }) => id === itemId)) };
}

const readBatches = ({ products }: Visit, run: Run) =>
  Promise.all(batchesOf(run.items).map((_, n) => products.store.get<Batch>(keys.batch(run.id, n))));

async function readRun({ products, account }: Visit, runId: unknown): Promise<Run> {
  const pageId = typeof runId === 'string' ? runId.split('-')[0]! : '';
  const run = await products.store.get<Run>(keys.current(account, readId(pageId)));
  if (run?.id !== runId) throw new Problem('bad_input', 'This check is no longer open. Press Check again.');
  return run as Run;
}

/** The items this person has on the screen: the saved result, and what the open run has checked so far. */
async function readShown(visit: Visit, pageId: string): Promise<{ decision: Decision; items: Item[]; ruledOut: Item[] }> {
  const [saved, run] = await Promise.all([readResult(visit, pageId), visit.products.store.get<Run>(keys.current(visit.account, pageId))]);
  const decision = saved?.decision ?? run?.decision;
  if (!decision) throw badInput();
  const open = run ? joinResult(run, await readBatches(visit, run), await readAnswers(visit, pageId), false).items : [];
  const items = new Map((saved?.items ?? []).map((item) => [item.id, item]));
  for (const item of open) if (item.state === 'checked' || !items.has(item.id)) items.set(item.id, item);
  return { decision, items: [...items.values()], ruledOut: [...(saved?.ruledOut ?? []), ...(run?.ruledOut ?? [])] };
}

/** Rights change after a check, so a saved result leaves out what this person can no longer open. */
async function onlyReadable(visit: Visit, result: Result): Promise<Result> {
  const all = [...result.items, ...(result.ruledOut ?? [])];
  const idsOf = (kind: Item['kind']) => all.filter((item) => item.kind === kind).map(({ id }) => id.slice(5));
  const [tickets, pages] = await Promise.all([readTickets(visit, idsOf('jira')), readPages(visit, idsOf('page'))]);
  const readable = new Set([...tickets.map(({ id }) => 'jira:' + id), ...pages.map(({ id }) => 'page:' + id)]);
  const keep = (items: Item[]) => items.filter(({ id }) => readable.has(id));
  return { ...result, items: keep(result.items), ruledOut: keep(result.ruledOut ?? []) };
}

const usageKey = () => keys.usage(new Date().toISOString().slice(0, 10));

async function open(visit: Visit, _input: Input, context: any): Promise<Data<'open'>> {
  const content = context.extension?.content;
  if (!content?.id) return { place: 'home', jiraConnected: await jiraConnected(visit), decision: null, saved: null };
  if (content.type === 'blogpost') throw new Problem('bad_input', 'Blast Radius works on pages, not on blog posts.');
  const pageId = readId(String(content.id));
  const [connected, { decision, storage }] = await Promise.all([jiraConnected(visit), readPage(visit, pageId)]);
  const saved = await readResult(visit, pageId);
  const current = connected && saved?.decision.version === decision.version ? await onlyReadable(visit, saved) : null;
  return { place: 'page', jiraConnected: connected, decision, sentences: letteredSentences(storage), saved: current };
}

async function start(visit: Visit, input: Input): Promise<Data<'start'>> {
  const { store } = visit.products;
  const pageId = readId(input.pageId);
  const [page, connected, used = 0, answers] = await Promise.all([
    readPage(visit, pageId),
    jiraConnected(visit),
    store.get<number>(usageKey()),
    readAnswers(visit, pageId),
  ]);
  if (!connected) throw new Problem('no_jira', 'Jira is not connected. Ask a site admin to connect it.');
  const texts = decisionSentences(page.storage);
  if (!texts.length) {
    throw new Problem('no_decision_text', 'This page has no decision text. Add a heading called Decision, with the decision below it.');
  }
  if (used >= ANALYSES_PER_DAY) {
    throw new Problem('daily_cap', 'This site has used its ' + ANALYSES_PER_DAY + ' checks for today. Try again tomorrow.');
  }
  const { entries, ruledOut, found, scanned } = await findItems(visit, page, texts, answers);
  const kept = entries.slice(0, ITEM_LIMIT);
  const run: Run = {
    id: pageId + '-' + crypto.randomUUID(),
    decision: page.decision,
    sentences: letteredSentences(page.storage),
    items: kept.map(({ item }) => item),
    found,
    scanned,
    ruledOut,
  };
  console.log('Looked for items', Date.now() - visit.startedAt, 'ms', JSON.stringify({ found, scanned }));
  const batches = batchesOf(kept);
  await Promise.all([
    store.set(keys.current(visit.account, pageId), run, KEPT_DAYS),
    ...batches.map((batch, n) => store.set(keys.texts(run.id, n), batch.map(({ text }) => text), KEPT_DAYS)),
    // ponytail: two starts at the same moment count as one. Move to a transaction if the cap must be exact.
    // Looking through recent tickets costs money too, also when nothing comes of it.
    ...(batches.length || scanned || scanned === null ? [store.set(usageKey(), used + 1, 2)] : []),
  ]);
  return { runId: run.id, batches: batches.length, result: joinResult(run, [], answers, false) };
}

async function askModel(visit: Visit, prompt: ReturnType<typeof buildPrompt>) {
  const left = 22_000 - (Date.now() - visit.startedAt);
  try {
    return await within(left, visit.products.chat(prompt));
  } catch (error) {
    ignore(error);
    const { code } = error as { code?: string };
    // Never the message: it can hold text from a ticket.
    console.error('The model failed', statusOf(error), code);
    if (statusOf(error) !== 429) return null;
    const isQuota = code === 'FORGE_LLMS_USAGE_QUOTA_EXCEEDED';
    throw new Problem('ai_limit', 'The AI limit for this ' + (isQuota ? 'hour' : 'minute') + ' is reached. Try again later.');
  }
}

async function check(visit: Visit, input: Input): Promise<Data<'check'>> {
  const { store } = visit.products;
  const run = await readRun(visit, input.runId);
  const n = Number(input.batch);
  const items = batchesOf(run.items)[n];
  if (!items) throw badInput();
  const reply = ({ items: checked, dropped, topics }: Batch) => ({ items: checked, dropped, ...(n === 0 ? { topics } : {}) });

  const [done, texts, asked = 0] = await Promise.all([
    store.get<Batch>(keys.batch(run.id, n)),
    store.get<string[]>(keys.texts(run.id, n)),
    store.get<number>(keys.calls(run.id, n)),
  ]);
  // Without texts every item was checked, so asking again would only cost money.
  if (done && !texts) return reply(done);
  if (!texts) throw badInput();
  if (asked >= MODEL_CALLS_PER_BATCH) throw new Problem('ai_failed', 'The AI could not check these items. Press Check again to start over.');

  const letters = run.sentences.map(({ id }) => id);
  const prompt = buildPrompt(run.sentences, texts, n === 0);
  let latest: Batch | undefined;
  for (let attempt = 1; attempt <= 2; attempt++) {
    // A second try needs enough time to finish.
    if (attempt === 2 && Date.now() - visit.startedAt > 11_000) break;
    await store.set(keys.calls(run.id, n), asked + attempt, KEPT_DAYS);
    const raw = await askModel(visit, prompt);
    const answer = readAnswer(raw, items.length, letters);
    if (!answer) continue;
    const judged = judgeBatch(items, texts, answer.verdicts, answer.topics);
    // Read again, because the same batch may have been checked while the model was thinking.
    const stored = await store.get<Batch>(keys.batch(run.id, n));
    const batch = stored ? mergeBatches(items, stored, judged) : judged;
    await store.set(keys.batch(run.id, n), batch, KEPT_DAYS);
    console.log('Checked batch', n, Date.now() - visit.startedAt, 'ms', JSON.stringify((raw as { usage?: unknown } | null)?.usage ?? null));
    if (batch.items.every((item) => item.state === 'checked')) {
      await store.delete(keys.texts(run.id, n));
      return reply(batch);
    }
    // The model left an item out, so it is asked once more.
    latest = batch;
  }
  if (latest) return reply(latest);
  throw new Problem('ai_failed', 'The AI did not answer. Try again.');
}

async function finish(visit: Visit, input: Input): Promise<Data<'finish'>> {
  const run = await readRun(visit, input.runId);
  const { pageId } = run.decision;
  const [batches, answers] = await Promise.all([readBatches(visit, run), readAnswers(visit, pageId)]);
  const result = joinResult(run, batches, answers, true);
  // An earlier result for the same text is worth more than one the AI did not finish.
  const isComplete = batches.every(Boolean);
  const earlier = isComplete ? null : await readResult(visit, pageId);
  if (isComplete || (batches.some(Boolean) && earlier?.decision.version !== run.decision.version)) {
    await visit.products.store.set(keys.result(visit.account, pageId), result);
  }
  return withComments(visit, result);
}

async function answer(visit: Visit, input: Input): Promise<Data<'answer'>> {
  const { jira, store } = visit.products;
  const pageId = readId(input.pageId);
  const wanted = input.answer;
  if (wanted !== 'link' && wanted !== 'not_related' && wanted !== 'undo') throw badInput();
  const { decision, items, ruledOut } = await readShown(visit, pageId);
  const item = [...items, ...ruledOut].find(({ id }) => id === input.itemId);
  if (!item) throw badInput();
  const key = keys.answer(pageId, item.id);
  // item.answer comes from a query that can be out of date. This read cannot.
  const given = await store.get<Item['answer']>(key);
  const isLinkedByUs = given === 'linked';
  const canAnswer = item.source === 'found' && item.state === 'checked';
  if (!canAnswer && !(wanted === 'undo' && given)) throw badInput();

  const ticketId = item.id.replace('jira:', '');
  if (wanted === 'link') {
    await linkTicket(visit, ticketId, decision);
    await store.set(key, 'linked');
    return { ...item, answer: 'linked' };
  }
  if (isLinkedByUs) {
    try {
      await jira(route`/rest/api/3/issue/${ticketId}/remotelink?globalId=${ownLinkId(pageId)}`, { method: 'DELETE' });
    } catch (error) {
      // 404: someone already removed the link in Jira.
      if (statusOf(error) !== 404) throw error;
    }
  }
  if (wanted === 'undo') {
    await store.delete(key);
    return { ...item, answer: null };
  }
  await store.set(key, 'not_related');
  return { ...item, answer: 'not_related' };
}

async function postComment({ products }: Visit, item: Item, text: string): Promise<PostOutcome> {
  const id = item.id.split(':')[1]!;
  const body = textToAdf(text);
  try {
    const comment =
      item.kind === 'jira'
        ? await products.jira(route`/rest/api/3/issue/${id}/comment`, { method: 'POST', body: { body } })
        : await products.confluence(route`/wiki/api/v2/footer-comments`, {
            method: 'POST',
            body: { pageId: id, body: { representation: 'atlas_doc_format', value: JSON.stringify(body) } },
          });
    return { itemId: item.id, ok: true, url: item.url + '?focusedCommentId=' + comment.id };
  } catch (error) {
    ignore(error);
    const message = isRefused(error) ? 'You do not have permission to comment here.' : 'This comment was not posted. Try again.';
    return { itemId: item.id, ok: false, message };
  }
}

/** The ticket goes into the project of the first ticket that gets a comment. */
async function createFollowUp({ products }: Visit, near: Item | undefined, decision: Decision, title: string, text: string) {
  if (!near) return { ok: false, message: 'There is no ticket here, so we do not know which project to use.' };
  const project = near.key.replace(/-\d+$/, '');
  try {
    const { issueTypes } = await products.jira(route`/rest/api/3/issue/createmeta/${project}/issuetypes`);
    const usable = issueTypes.filter((type: any) => !type.subtask);
    const type = usable.find((candidate: any) => candidate.name === 'Task') ?? usable[0];
    const fields = {
      project: { key: project },
      issuetype: { id: type.id },
      summary: title,
      description: textToAdf(text + '\n' + decision.title + ': ' + decision.url),
    };
    const { key } = await products.jira(route`/rest/api/3/issue`, { method: 'POST', body: { fields } });
    return { ok: true, key, url: new URL(near.url).origin + '/browse/' + key };
  } catch (error) {
    ignore(error);
    return { ok: false, message: 'The follow-up ticket was not created in ' + project + '. Check that you can create tickets there.' };
  }
}

async function post(visit: Visit, input: Input): Promise<Data<'post'>> {
  const pageId = readId(input.pageId);
  const { decision, items } = await readShown(visit, pageId);
  if (!Array.isArray(input.comments) || input.comments.length > ITEM_LIMIT) throw badInput();
  const drafts = input.comments.map((draft: Input | null) => {
    const item = items.find(({ id }) => id === draft?.itemId);
    if (!item) throw badInput();
    const sentence = LETTERS.find((letter) => letter === draft?.sentence) ?? null;
    return { item, sentence, text: readText(draft?.text, COMMENT_LIMIT, 'The comment for ' + item.key) };
  });
  if (new Set(drafts.map(({ item }) => item.id)).size !== drafts.length) throw badInput();
  const followUp = input.followUp as Input | undefined;
  const title = followUp && readText(followUp.title, 250, 'The title of the follow-up ticket').replace(/\s+/g, ' ');
  const text = followUp && readText(followUp.text, 2 * COMMENT_LIMIT, 'The follow-up ticket');
  if (!drafts.length && !followUp) throw badInput();

  const outcomes = new Map<string, PostOutcome>();
  await eachOf(visit, drafts, async ({ item, sentence, text: comment }) => {
    const outcome = await postComment(visit, item, comment);
    outcomes.set(item.id, outcome);
    // The comment is there, whatever happens to this note about it.
    const note = { itemId: item.id, sentence, url: outcome.url };
    if (outcome.ok) await visit.products.store.set(keys.comments(pageId, decision.version) + item.id + ':' + sentence, note).catch(ignore);
  });
  const near = [...drafts.map(({ item }) => item), ...items].find((item) => item.kind === 'jira');
  const late = { ok: false, message: 'There was no time left for this one. Try again.' };
  return {
    outcomes: drafts.map(({ item }) => outcomes.get(item.id) ?? { itemId: item.id, ...late }),
    ...(title && text ? { followUp: timeIsUp(visit) ? late : await createFollowUp(visit, near, decision, title, text) } : {}),
  };
}

/** Projects where this person may create tickets and also delete them, so the sample can always be removed. */
async function sampleProjects({ products: { jira } }: Visit): Promise<{ id: unknown; name: string }[]> {
  const [creatable, deletable] = await Promise.all([
    jira(route`/rest/api/3/project/search?action=create&maxResults=100`),
    jira(route`/rest/api/3/permissions/project`, { method: 'POST', body: { permissions: ['DELETE_ISSUES'] } }),
  ]);
  const ids = new Set(deletable.projects.map(({ id }: { id: unknown }) => String(id)));
  return creatable.values.filter(({ id }: { id: unknown }) => ids.has(String(id)));
}

async function home(visit: Visit): Promise<Data<'home'>> {
  const { confluence } = visit.products;
  const cql = 'type = page and label = "decision" order by lastmodified desc';
  const [pages, spaces, projects, sample] = await Promise.all([
    confluence(route`/wiki/rest/api/content/search?cql=${cql}&expand=version&limit=25`),
    confluence(route`/wiki/api/v2/spaces?status=current&limit=100`),
    jiraConnected(visit).then((connected) => (connected ? sampleProjects(visit) : [])),
    readSample(visit),
  ]);
  const place = ({ id, name }: { id: unknown; name: string }) => ({ id: String(id), name });
  return {
    decisions: pages.results.map((page: any) => ({
      pageId: String(page.id),
      title: page.title,
      url: pages._links.base + page._links.webui,
      meta: updatedOn(page.version?.when),
      version: page.version?.number ?? 1,
      isSample: String(page.id) === sample?.page?.id,
    })),
    projects: projects.map(place),
    spaces: spaces.results.map(place),
    sample: sampleLink(sample),
    sampleUnfinished: sample?.done === false && sample.account === visit.account,
  };
}

const calls: { [N in Name]: (visit: Visit, input: Input, context: any) => Promise<Data<N>> } = {
  open,
  start,
  check,
  finish,
  answer,
  post,
  home,
  createSample: (visit, input) => createSample(visit, readId(input.projectId), readId(input.spaceId)),
  removeSample,
};

function explain(error: unknown): Extract<Reply<never>, { ok: false }> {
  if (error instanceof Problem) return { ok: false, code: error.code, message: error.message };
  if (isRefused(error)) {
    return { ok: false, code: 'no_access', message: 'You do not have permission to do this in Jira or Confluence. Ask an admin of the project or space.' };
  }
  return { ok: false, code: 'unknown', message: 'Something went wrong. Try again.' };
}

export function createHandler(products: Products) {
  const resolver = new Resolver();
  for (const name of Object.keys(calls) as Name[]) {
    resolver.define(name, async ({ payload, context }): Promise<Reply<unknown>> => {
      const { accountId: account, cloudId } = context;
      if (!account) return { ok: false, code: 'no_access', message: 'Log in to use Blast Radius.' };
      try {
        return { ok: true, data: await calls[name]({ products, account, cloudId, startedAt: Date.now() }, payload, context) };
      } catch (error) {
        if (needsConsent(error)) throw error;
        // Never the message: it can hold text from a ticket.
        if (!(error instanceof Problem)) console.error(name + ' failed', (error as Error)?.name, statusOf(error));
        return explain(error);
      }
    });
  }
  return resolver.getDefinitions();
}
