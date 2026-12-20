# Decisions

Written once. A decision changes only through a new entry that supersedes it,
and only with new data. `A-###` entries are assumptions, each with the signal that would revisit it.

## A-001 · 2026-12-19 · Idea source: the builder's own idea, judged by the critic; blind generators not run
- Why: The handoff fixes the idea and scope with about 3.5 days left
- Revisit when: not recorded
- Commit: 3c48498
- Status: active

## D-001 · 2026-12-19 · Main screen is concept C, Redline, taken to Round 4 with a per-sentence preview
- Why: Builder's Round 4 brief names option C; replaces the radar in the handoff
- Commit: 3c48498
- Status: superseded by D-002

## D-002 · 2026-12-19 · Main screen is the zooming radar; the Round 4 list is its second view (Round 6)
- Why: User chose option 1 after Round 5, with a radial overview, click a big circle to zoom, and a dark look from two references
- Supersedes: D-001
- Commit: 3c48498
- Status: active

## D-003 · 2026-12-19 · Each item stores one to three evidence pairs, one per sentence it relies on: evidence: { decisionQuote, itemQuote }[]
- Why: One quote can only cover neighbouring sentences, so items would go missing without any sign. User chose option 1 after the Round 6 research.
- Commit: 3c48498
- Status: active

## D-004 · 2026-12-19 · Main graph is Blind spots (Round 7): items nobody linked stand apart from the items people linked; Half radar is dropped
- Why: It answers "what did I forget" first, which is the story in the product summary. Round 8 explores how to draw it: sphere, density, levels of detail.
- Commit: 3c48498
- Status: active

## D-005 · 2026-12-19 · Main graph is drawn as Dark side with density (Round 8, option 1): the lit side is what people linked, shown as density, and the dark side names what nobody linked
- Why: It shows what was forgotten with no click and gives the sphere and the density a meaning. Round 9 settles density style, forgotten item style, opening and zoom.
- Commit: 3c48498
- Status: superseded by D-007

## D-006 · 2026-12-19 · Glow is the density presentation on the first screen (Round 9). Beads, Levels, Rings and Contours are dropped.
- Why: Picked by the builder after comparing all options live. Known weak spot: amounts are hard to compare from glow alone, so every circle must also carry its numbers in text.
- Commit: 3c48498
- Status: superseded by D-013

## D-007 · 2026-12-19 · Main graph is a full circle holding what people linked, with Glow density. No shadow and no sphere shading. Items nobody linked sit outside the circle, on its right.
- Why: Builder kept the Round 9 Shadow composition but removed the shadow after Round 10. Open: whether the outside items sit in a panel (recommended) or stand free. Zoom now grows the circle into the left half.
- Supersedes: D-005
- Commit: 3c48498
- Status: superseded by D-013

## D-008 · 2026-12-19 · Never linked items sit in a panel outside the circle, at its right.
- Why: Picked by the builder after Round 11. The box makes the items read as one group.
- Commit: 3c48498
- Status: superseded by D-013

## D-009 · 2026-12-19 · The screen drives AI batches of 8 items, 4 at once. No queue.
- Why: Forge gives a call 25 seconds. This needs no polling. The queue is the fallback if a batch is slower than 20 s.
- Commit: 3c48498
- Status: active

## D-010 · 2026-12-19 · Teamwork Graph is used for linked pages and owners. Tickets come from Jira search and the page body.
- Why: New apps cannot send raw graph queries, and no ready-made query goes from a page to its tickets.
- Commit: 3c48498
- Status: active

## D-011 · 2026-12-19 · The sample decision opens with a saved, labelled AI answer.
- Why: Forge AI has no free allowance, is billed to the developer and stops at 1 USD per hour for the whole app.
- Commit: 3c48498
- Status: active

## D-012 · 2026-12-19 · Merging is automatic, main included, when every check passes and no serious finding is open.
- Why: The builder delegated the build and the merging on 2026-12-19.
- Commit: 3c48498
- Status: active

## D-013 · 2026-12-20 · The map is the branch wheel: one dot and one name per item, on a band per sentence. Never linked items stand at the end of their band and are listed in the result column.
- Why: Picked by the builder after comparing three radial options live. Every item can be counted and read without zooming, which the glow could not do (the weak spot noted in D-006). The builder accepts redoing the video and the rehearsal.
- Known cost: most names are tilted, and "inside is linked, outside is forgotten" no longer holds.
- Supersedes: D-006, D-007, D-008
- Commit: 8cb363d
- Status: active
