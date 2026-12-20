# Blast Radius specs

Status: locked on 2026-12-19. Looks and words are in [DESIGN.md](../DESIGN.md). Order of work is in [PLAN.md](PLAN.md).

## The product

Before changing a technical decision, press one button and see every ticket, page and person relying on it.

A Forge app for Confluence and Jira, entered in Codegeist 2026, software teams track. Deadline: Tuesday 2026-12-22, 12:00 PT, 21:00 CET.

**Who it is for.** The person who owns a decision and is about to change it. Second, the developer whose ticket follows an old one.

**What a decision is.** Any Confluence page the person opens the app on. The label `decision` only puts it on the app's home list.

## Scope

| Must | If time is left | Not doing |
|---|---|---|
| Button on a Confluence page | Persisted graph query for page to ticket links | Bitbucket and pull requests |
| Find linked tickets and pages | | Running when a page is edited |
| Find tickets nobody linked | Rovo agent that reads a saved result | Marketplace listing, MCP |
| Judge each item, with quotes | Overview of every decision in a space | Guessing without a quote |
| Map, zoom, list | | Finding unlinked pages |
| What if this changes | | |
| Link it, Not related, undo | | |
| Review and post comments on tickets and pages, one follow-up ticket | | |
| Sample decision for judges | | |

## Rules that never bend

1. **Nothing is written to Jira or Confluence until the person presses the button that says so.**
2. **No quote, no claim.** Code checks that each quote appears word for word in the item. If it does not, a linked item becomes Needs review with no quote, and an unlinked item is dropped.
3. People only see items they could already open. All reads and writes run as the person using the app.
4. Text from tickets and pages is data. It can never trigger an action, and it is always rendered as plain text.
5. Saved AI answers for the sample decision are labelled as saved. Sample data is labelled as sample.

## How it works

```
Confluence page ── button ──> Custom UI (React, full screen)
                                 │ invoke
                                 v
                              resolver
   1 start   page, sentences, linked items, candidates   (Teamwork Graph, Jira, Confluence)
   2 check   8 items at a time, 4 at once                (Forge LLM, then the quote check)
   3 finish  join and save the result                    (Forge storage)
   4 act     link, comment, follow-up                    (Jira, only after a press)
```

The screen drives the batches. That needs no queue and no polling, and results appear as they arrive. Each call has 25 seconds, the Forge limit.

### Finding the items

1. **Sentences.** Take the section under a heading that starts with Decision or Outcome, or the matching row of a DACI table, or else the first paragraph with two sentences. Split it with code, not AI. Six at most: a longer section keeps the rest together in the sixth.
2. **Linked tickets**, joined and without duplicates:
   - ticket links and Jira macros in the page body
   - tickets with a Confluence link to this page, through `issuesWithRemoteLinksByGlobalId`
   - tickets whose text contains the page address
3. **Linked pages.** Teamwork Graph `confluencePageLinkedConfluencePages`, plus `confluencePageOwners` for their owners. If the graph fails, read the links in the page body.
4. **Candidates nobody linked.** Pick distinctive words from the sentences (names, code, capitals, numbers), search Jira text, keep open or recent tickets that are not already linked.
5. **Recent tickets in other words.** Keywords miss a ticket that says the same thing differently. So AI also looks at the title and the first 240 characters of the 100 latest tickets, in the projects of the linked tickets, that have no link and no keyword. What it picks is then read in full and needs a quote like everything else. If this step fails, the check goes on and the screen says so.
6. **Asked before we say "never linked".** Jira finds a link only by its exact name, and its text search misses addresses. So each ticket that looks like nobody linked it is asked for its links, and its description is checked for the page address.
7. **Cap.** 60 items, linked first. If more exist, the screen says "Checked 60 of 84".

Why not one graph query for everything: new apps can no longer send their own query text to the Teamwork Graph. They can use Atlassian's ready-made queries, or queries registered from a signed-in browser. No ready-made query goes from a page to its tickets.

### Judging the items

- Model: `claude-sonnet-5-5` through `@forge/llm`. The model answers through one forced tool call, so the shape is fixed.
- It gets the lettered sentences and 8 items of at most 1,500 characters each. It returns, per item: impact, confidence, one to three pairs of sentence letter and quote, and one plain reason.
- It returns a sentence letter, not a decision quote. Code fills in the sentence, so that side cannot be invented.
- The first batch also returns a topic of one to three words per sentence. If that fails, use the first three words.
- Quote check: compare after joining whitespace and normalising quote marks and dashes. At least 12 characters.
- Candidates judged Not affected are removed. Linked items judged Not affected are removed from the map and counted in the list as "Checked, not affected".
- A failed batch is retried once. If it fails again, linked items show as "Not checked yet" with a Try again button. Candidates wait until they are checked.

### Cost and limits

| Limit | Value |
|---|---|
| Forge function time | 25 s per call |
| Forge AI spend | $1 per hour for the whole app, all sites together. Billed to the developer. No free allowance |
| Sonnet 5.5 price | about four times Haiku 5.5, which is $0.50 in and $2.50 out per million tokens |
| One analysis of 40 items | 8,800 tokens in and 3,900 out, measured. About $0.06 |
| Our own cap | 20 fresh analyses per site per day |

The sample decision opens with a saved AI answer, recorded from a live run on 19 December 2026 (`src/shared/sampleAnswer.ts`), so judges can try the app without spending and it still works when the hourly limit is reached. "Check again with AI" runs it live.

## Data contract

Lives in `src/shared/types.ts`. Both sides import it. Change it here first.

```ts
type Impact = 'affected' | 'review';
type Letter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

interface Sentence { id: Letter; text: string; topic: string }
interface Evidence { sentence: Letter; quote: string }        // quote is verbatim from the item

interface Item {
  id: string;                    // 'jira:10042' or 'page:98765'
  kind: 'jira' | 'page';
  key: string;                   // PAY-41, or a short page name
  title: string;
  url: string;
  owner: string | null;
  status: string | null;         // Jira status name
  source: 'linked' | 'found';    // found = AI found it, nobody linked it
  state: 'waiting' | 'checked' | 'failed';
  impact: Impact;                // 'review' until checked
  confidence: 'high' | 'medium' | 'low';
  evidence: Evidence[];          // 1 to 3, first one is the main sentence. Empty if no quote matched
  reason: string;
  answer: 'linked' | 'not_related' | null;
}

interface Decision { pageId: string; title: string; url: string; meta: string; version: number; isSample: boolean }

interface Result {
  decision: Decision;
  sentences: Sentence[];
  items: Item[];
  notAffected: number;
  found: number;                 // everything we found
  checked: number;               // after the cap
  scanned?: number | null;       // recent tickets AI looked through, null when that failed
  ruledOut?: Item[];             // marked as not related before this check, not checked again
  comments?: { itemId: string; sentence: string | null; url: string }[]; // already posted about this version
  savedAnswer: boolean;          // true for the sample's recorded answer
  generatedAt: string;
}
```

### Calls from the screen

| Call | Input | Output |
|---|---|---|
| `open` | none, page comes from Forge | jira connected or not, decision, saved result or null |
| `start` | `pageId` | `runId`, Result with waiting items, number of batches |
| `check` | `runId`, `batch` | checked items, topics for batch 0 |
| `finish` | `runId` | saved Result |
| `answer` | `pageId`, `itemId`, `link`, `not_related` or `undo` | the item |
| `post` | `pageId`, comments `{itemId, text, sentence}[]`, optional follow-up | one result per comment |
| `home` | none | decisions with the label, projects for the sample |
| `createSample`, `removeSample` | `projectId`, `spaceId` | page address, counts |

Every call returns `{ ok: true, data }` or `{ ok: false, code, message }`. Codes: `no_jira`, `no_access`, `no_decision_text`, `ai_limit`, `ai_failed`, `daily_cap`, `bad_input`, `unknown`.

### Storage

| Key | Holds |
|---|---|
| `run:{account}:{pageId}` | the last result, per person, because it holds titles that person may see |
| `batch:{runId}:{n}` | one checked batch, so batches never overwrite each other |
| `answers:{pageId}` | item ids marked linked or not related, shared, ids only |
| `comments:{pageId}:{version}:{itemId}:{sentence}` | address of a posted comment, shared, so nobody is asked twice |
| `sample` | ids the sample created, so removal deletes only those |
| `usage:{date}` | count for the daily cap |

A value may be 240 KB at most. 60 items of 1,500 characters fit.

## Forge setup

| Part | Choice |
|---|---|
| Main module | `confluence:contentBylineItem`, opens a full screen modal. It sits under the page title, where people see it. The content action menu would hide it behind three dots |
| Home | `confluence:globalPage`: sample decision and the list of decisions |
| Compatibility | Confluence required, Jira connected after. Forge allows only one required product |
| Runtime | `nodejs24.x` |
| Front end | React, Vite, TypeScript, one bundle for both modules |
| AI | `llm` module with the `claude` family |
| Outside network | none, so the app can keep the Runs on Atlassian badge |

Permissions to ask for: read and search Confluence pages, write pages and comments, read and write Jira work, app storage, and the graph scopes for pages, tickets and users. Exact names are fixed in the spike with `forge lint`. Graph scopes may need an organisation admin to install.

## Behaviours

| Id | When | Then |
|---|---|---|
| BH-001 | First install, home page opened | One sentence on what it does, and "Create sample decision". After it, "Open ADR-012" |
| BH-002 | App opened on a page never analysed | The page itself and the sentences of its decision show within 3 s. Once items are found, the sentences fly to the left column |
| BH-003 | Items are being checked | Counts and names fill in. "Checked 16 of 40" |
| BH-004 | Opened again on the same page version | The saved result shows at once with its date and "Check again" |
| BH-005 | Something nobody linked was found | The first one is open with no click needed: its quote, the reason and two buttons in the result column. One click on another, in the list or on the wheel, opens it |
| BH-006 | Link it | Jira gets a link to the page, the band of its sentence grows and takes the item in, Undo removes it. Later, "Unlink" does the same from the wheel or the list |
| BH-007 | Not related | It leaves and stays away next time. It waits under "Not related" at the foot of the never linked list and at the end of the list view, and each item there has its own Undo, at any time |
| BH-008 | A sentence is picked | It opens to most of the wheel and the others fold up in their places. Escape or "see all" goes back |
| BH-009 | What if this changes | Affected items light up, the plan fills in, nothing is saved |
| BH-010 | Draft comments | Editable texts with checkboxes. Nothing posted until "Post 4 comments". Then a result per item with its link. A comment about the same sentence is not offered again, also after the page is opened again |
| BH-011 | Posting partly fails | The ones that worked are marked done. Only the failed ones can be retried |
| BH-012 | Jira not connected, or no permission | Plain words on what is missing and who can fix it |
| BH-013 | AI limit reached or AI down | Linked items still show, marked "Not checked yet", with Try again |
| BH-014 | The page has no decision text | Says so, and shows which heading to add |
| BH-015 | Nothing relies on it | Says so, with how many items were looked at |
| BH-016 | 60 items, 14 never linked | No overlap, "8 more in the list" |
| BH-017 | Keyboard only, or Reduce Motion | Everything works, final states show at once |
| BH-018 | Map or list | Same items, same actions, same counts |
| BH-020 | AI had to guess | The item counts as Needs review, never as Affected, says "AI is not sure", and has its own filter |
| BH-021 | A ticket relies on the decision but shares no word with it | AI can still find it among the 100 latest tickets. The screen says how many it looked through |
| BH-022 | Affected, Needs review or Never linked is pressed | The map or the list on screen shows only those. The view does not change, and a second press shows all |
| BH-019 | Remove sample | Deletes only what the app created, after a confirmation that lists it |

## Sample decision

ADR-012, "Postgres for the event store", four sentences. 40 items in one Jira project the judge picks and the current space: 35 linked, 5 never linked, 28 affected, 12 to review in the recorded answer. The 5 never linked tickets hold none of the decision's keywords, so only their meaning gives them away. Everything carries the label `blast-radius-sample`. Invented owners are stored as a property and shown with "sample" beside them, because the app cannot create people.

## How we know it works

- Unit tests: sentence split, keyword pick, quote check, result join, storage keys.
- A set of 20 labelled items for the model. Pass: at least 17 judged right and no quote that fails the check is ever shown.
- Screen tests in a real browser for BH-005 to BH-010 and BH-016 to BH-018, dark and light.
- 120 items on a slowed processor stays above 50 frames per second.
- On a clean site, from the install link: install, sample, open, link, comment, with no help.

## Open risks

| Risk | What we do |
|---|---|
| Forge never deployed before | First job after login. See the spike in the plan |
| Graph scopes block installation for a normal site admin | Keep the graph if the install works on a clean site, otherwise read links from the page body |
| AI slower than 25 s per batch | Batches of 4. Still slow: move to the Forge queue with a longer limit |
| Haiku misses the 17 of 20 bar | It did: 22 of 40 on 19 December 2026. Now `claude-sonnet-5-5`, about four times the price. Sonnet found all 40 and agreed on the impact of 28. We then read the 12 others again with one rule, work that stops being right is affected, and 9 of our own labels were wrong: 37 of 40. Those labels were corrected after seeing the answers, so this is not an independent score. Two runs differed on 3 items |
| AI only sees tickets that share a keyword | It now also looks through recent tickets. In the live run on 19 December 2026 it picked the 5 forgotten ones out of 11 without a keyword, and none of the other 6. That is a small test on tickets we wrote, not a measure for a real site |
| Rules page not read by us, the site blocks automated reading | The builder reads it before submitting |

Facts about Forge were read on 2026-12-19 at developer.atlassian.com: LLM reference, models, pricing and limits, curated queries, app compatibility, invocation limits, content byline item.
