# Build plan

Hackathon mode: one flow, finished in every state, before anything extra. Specs: [SPECS.md](SPECS.md). Design: [DESIGN.md](../DESIGN.md).

Deadline: Tuesday 2026-12-22, 21:00 CET. Submit by 19:00.

## The demo is the spec

| Step | Action | What the screen shows |
|---|---|---|
| DS-0 | "Create sample decision" on the app's home page | ADR-012 and its tickets exist |
| DS-1 | Open ADR-012, press Blast Radius | 40 items rely on this decision, 5 were never linked |
| DS-2 | Press Link it on "Alert on events table bloat" | It flies into the circle, Jira has the link |
| DS-3 | Pick sentence B | Camera moves into the 12 items that rely on it |
| DS-4 | What if this changes? | Nine items light up, the plan fills in with quotes. All of the decision would affect 28 |
| DS-5 | Draft 9 comments, then Post | Eight comments in Jira and one on a Confluence page, each with its link |

A task that improves none of these goes to the backlog.

## Checkpoints

| When (CET) | Must be true | Needs the builder |
|---|---|---|
| Sat 19 Dec, 14:00 | The whole flow runs on this machine with sample data, no Forge | no |
| Sat 19 Dec, 20:00 | **Spike:** deployed, opens on a real page, lists one real linked ticket | `forge login`, demo site |
| Sun 20 Dec, 20:00 | DS-0 to DS-5 work on the demo site with live AI | payment method for AI |
| Mon 21 Dec, 20:00 | A clean site works from the install link. Demo rehearsed twice | one rehearsal |
| Tue 22 Dec, 12:00 | Code frozen | |
| Tue 22 Dec, 19:00 | Submitted | video, Devpost form |

## Slices

| # | Slice | Proves | Depends on | Owner |
|---|---|---|---|---|
| 1 | Project setup, shared types, sample data, checks | builds and tests run | | lead |
| 2 | Analysis logic: sentences, keywords, quote check, join | unit tests | 1 | core |
| 3 | Map, zoom, panel, list, what if | BH-005, 007 to 009, 016 to 018 | 1 | ui |
| 4 | Loading, empty and error states, home, comment review | BH-001 to 004, 010 to 015 | 3 | ui |
| 5 | Resolver: open, start, check, finish with a fake Jira and AI | contract tests | 2 | core |
| 6 | **Spike** on the demo site | a real ticket on the screen | 5, login | lead |
| 7 | Write actions: link, undo, comment, follow-up | BH-006, 010, 011 | 6 | core |
| 8 | Sample create and remove | BH-001, 019 | 6 | core |
| 9 | Live AI, 20 item test, saved answer recorded | 17 of 20 | 6, payment method | lead |
| 10 | Clean site run, polish, demo script, setup guide | DS-0 to DS-5 | all | lead |

Slices 2 and 3 run at the same time. `core` owns `src/core` and `src/resolver`, `ui` owns `src/ui`. Shared types, `package.json` and `manifest.yml` belong to the lead.

## Rules written before the results

| If | Then |
|---|---|
| No login by Sunday 12:00 | Keep building against the fake Jira and tell the builder the clean site run is at risk |
| The graph gives nothing useful after 2 hours | Read links from the page body, do not claim the graph prize |
| A batch takes over 20 s | Batches of 4, then the Forge queue |
| Haiku gets under 17 of 20 | Sonnet 5.5 |
| Behind on Monday 12:00 | Cut in this order: follow-up ticket, decision list on the home page, comments on pages |
| Anything in DS-1 to DS-5 breaks after the freeze | Go back to the last good checkpoint |

Never cut: the quote check, the press before any write, the list, the sample decision.

## Merging

- Work happens on `build/mvp`. Each slice lands there once build, types and tests pass.
- At each checkpoint a reviewer who did not write the code checks correctness, security and the design. Serious findings are fixed before the next slice.
- The builder delegated merging on 2026-12-19. `build/mvp` goes into `main` at a checkpoint when every check passes and no serious finding is open. `main` always runs.

## Only the builder can do

1. Create the Forge token and run the login. Never paste the token into a chat.
2. Ask for the demo site.
3. Add a payment method before the first AI call.
4. Join on Devpost and read the rules.
5. Switch on the install link, record the video, submit.
