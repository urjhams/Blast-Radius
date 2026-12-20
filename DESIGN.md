# Blast Radius design

Status: locked on 2026-12-20, after the map became the branch wheel (D-013). Only bug fixes from here. The source of truth for how the app looks, reads and moves.
What it does is in [docs/SPECS.md](docs/SPECS.md). Reference pictures are in [docs/design](docs/design).

## Destination

We want a tech lead who is about to change a technical decision to see in seconds what relies on it, including the work nobody linked, and end up telling the right people before anything breaks.

Two feelings: **certain** (every claim shows the sentence it comes from) and **in control** (nothing is written to Jira until they press the button).

## The idea in one picture

The decision is in the middle, its sentences around it, and on each sentence hangs everything that relies on it, by name. What nobody linked stands at the end, with a dashed ring. The column on the right explains the one item that is open.

![First screen](docs/design/overview-dark.png)

## Colour

Two themes follow the Confluence setting. Never use a raw hex in a component.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | #0B1F47 | #F3F6FC | page |
| `--glow` | #16366F | #FFFFFF | soft light behind the stage |
| `--panel` | #0F2856 | #FFFFFF | hover |
| `--circle` | #28509A | #DFE8F8 | sentence arcs and the bands that hold linked items |
| `--line` | #3D5A97 | #B4C3E0 | borders, dividers, branches, tracks, the picked sentence |
| `--ink` | #F3F7FF | #0F2657 | main text |
| `--ink2` | #B4C6EA | #4A5F8C | secondary text |
| `--disc` | #0A1936 | #FFFFFF | the hub, behind dots and their rings |
| `--hot` | #7A2E0E | #B23A08 | the arc of a sentence that changes, with white text |
| `--act` | #FFFFFF | #0F2657 | primary button |
| `--onact` | #0B1F47 | #FFFFFF | text on the primary button |
| `--hit` | #FF8F4D | #C2410C | affected |
| `--rev` | #8FC1FF | #2F6FD0 | needs review |
| `--ai` | #FFF3A0 | #5B2A86 | found by AI, never linked |

Text contrast, worst case across page, glow and panel: 5.2 dark (hit on glow) and 4.5 light (rev on page). The floor is 4.5. Dots on the bands are shapes, so their floor is 3.

**Colour never works alone.** Each state also has a shape and a word:

| State | Colour | Shape | Word |
|---|---|---|---|
| Affected | `--hit` | filled round dot | Affected |
| Needs review | `--rev` | hollow square | Needs review |
| Never linked | `--ai` | dashed ring around the dot or square | Never linked |
| Linked just now | `--ai` | solid ring | Linked |

## Type

Saira for everything, Saira Semi Condensed for item names and quotes on the map. Both are bundled with the app, so nothing loads from outside.

| Use | Size and line | Weight |
|---|---|---|
| Decision title, result headline | 25/30 | 600 |
| List heading | 20/26 | 600 |
| Item name in the list of never linked items | 16/21 | 500 |
| Name on the wheel | 12.5, and 15 in the picked sentence | 400, 500 |
| Sentence, body | 16/22 | 400 |
| Quote | 15/20 | 400 |
| Key, owner, notes | 13 or 14/20 | 400 |
| Smallest allowed | 12 | 400 |

## Layout

Three columns at 1440 wide, 24 px page padding, 16 px gaps.

| Column | Width | Holds |
|---|---|---|
| Decision | 264 to 380 | title, the sentences, "What if this changes?" |
| Stage | 832 x 804, or 832 x 724 in a window lower than 880 px | the map, or the list |
| Result | 264 to 380 | the headline count, what was never linked, then the open item, or the plan |

On a wide window the outer columns grow with it, up to 380. At 1280 px they shrink to 208 and the page padding shrinks to 8. Below 1264 px the result moves under the decision. Below 1180 px the list opens first and the columns stack. The map stays one press away.

### First screen

- The hub holds the total count. Around it, one arc per sentence, A to F, clockwise from the top. Places never change order between visits.
- Each item is one dot on the band of its sentence, with its name. Linked and affected first, then linked and needs review, then never linked.
- The band holds what people linked. Never linked items stand past its end, with a dashed ring and their name in `--ai`.
- Three tracks around the wheel repeat the state by place: Affected, Needs review, Never linked. In a window lower than 880 px they leave. The wheel is never scaled.
- Names get shorter where places get tight, and never smaller than 12 px.
- An item that relies on two sentences stands in both. While it is open, a dashed curve joins the two.
- Never linked items are listed in the result column, at most 5, then "9 more in the list". One press opens another item, on the wheel or in the list.
- **The list points, the detail below it explains.** There stand the state, the two buttons, the reason, the quote and every sentence the item relies on. The list keeps its height while someone works through it, and two lines are kept free for the name, so **the buttons never move**. A longer name pushes them down.
- "2 of 5 answered" with its bar stands under the heading of the list.
- An item marked as not related leaves the wheel and moves to "Not related, 2" at the foot of the same list. One press opens the group in place, and each item there has its own Undo. After three it says "1 more in the list". The list view has the same group at its end.
- An item someone linked here keeps a solid ring. Pressing it shows the item with "Unlink", so every link can be taken back at any time, not only the latest. The list view has the same button.
- Items that are not checked yet have no sentence. The corner of the stage counts them: "7 without a sentence, in the list".

### Filters

Affected, Needs review and Never linked in the header filter what is on screen, on the map and in the list. They never change the view, and the filter stays when someone changes between the two.

- The hub counts only what passes.
- Items that do not pass dim to 22% on the wheel and 40% in the list, and stay where they are. Pressing one opens it and ends the filter.
- A second press or Escape ends the filter. A preview starts without one.

### One sentence

![One sentence](docs/design/zoom-dark.png)

- The picked sentence opens to most of the wheel. The others fold up in their places and show their letter.
- Names grow and show their key and owner.
- The hub says "see all" and goes back. So do Escape and a second press on the sentence.

### A sentence changes

![What if this changes](docs/design/change-dark.png)

Nothing is saved. The sentence is struck through, its arc turns `--hot`, branches light up one after another, and the result column becomes the plan: who to tell, about what, and the quote that proves it.

## Motion

CSS only. Transforms and opacity only, with two exceptions: the highlight of a button changes size, and the length of an arc changes with `stroke-dasharray`. The speed test covers the second one. Every animation can be replayed and none blocks a click.

| Moment | What moves | Time |
|---|---|---|
| Opening the app | the page stands there as in Confluence, its sentences get their letters, then the title and the sentences fly to the left column. A press or a key ends the reading | 1700 ms at least, loading included, then 1100 ms |
| Loading | a light runs over the empty places of the wheel, with one line that says what is going on. Once the page shows, only the line of words stays. No empty map | 1800 ms, until there is a result |
| Opening | dots and names arrive clockwise, after the sentences have landed | about 1200 ms, once |
| Pick a sentence, or back | the whole wheel turns and stretches in one move, names fade in at their new size | 700 ms, names until 800 ms |
| What if this changes | the arc turns `--hot`, branches light in order | 200 ms, then 45 ms per item, 976 ms at most |
| Link it | the band grows and takes the item in, its ring turns solid | 700 ms |
| Not related | the item fades, its neighbours close the space, and its name travels to the group in the list | 280 ms, 700 ms |
| Open another item | the ring and the frame move there, the old words fade out, then the new ones fade in | 280 ms |
| Words in the outer columns | the old ones fade out where they stood, the new ones rise 8 px into place, rows glide, buttons stay | 200 ms out, 420 ms in |
| Map to list and back | the list comes in from the right, the map from the left, 14 px | 280 ms |
| Filter | the highlight glides to the pressed button, other dots step back, rows in the list that stay glide to their new place and others fade in | 280 ms |

Easing: `cubic-bezier(.25,.75,.15,1)`. With Reduce Motion on, everything jumps to the final state.

## Words

English, sentence case, plain verbs. Say what it is and what happens next.

| Say | Not |
|---|---|
| Never linked | AI-suggested relationship |
| Link it, Not related | Accept, Reject |
| Already linked, Never linked | Linked by people, Forgotten |
| What if this changes? | Run simulation |
| Draft 4 comments, then Post 4 comments | Submit |
| We could not match a quote, so check this one yourself | Low confidence |
| Jira is not connected. Ask a site admin to connect it. | Error 401 |

A button keeps its name through the whole flow. Errors say what happened and what to do. Errors do not apologise.

## Do and don't

- Do show the number next to anything that only suggests an amount.
- Do keep the list one press away, with the same items and the same actions.
- Do say "Never linked" before anything else when there is something to check.
- Don't add a second accent, a shadow, a gradient card, an emoji or an all caps label.
- Don't cut a count silently. If something is hidden, say how many and where it is.
- Don't show a claim without its quote.

## Access

- Every control works by keyboard, in reading order. After an answer, focus stays on "Link it" for the next item.
- Targets are at least 44 px high. The map/list switch is 40 px. The cross next to it closes the app and shows the page again. A name on the wheel can be lower where places are tight, and the list has the same action at 44.
- The map is a section with a label. Each arc reads as "Sentence B, Consumer polling, 12 items. Open it". Single items on the wheel are not in the Tab order, because up to 70 stops before the next column is a trap. The label of the wheel says the list has the same items.
- Results of an action are announced politely, for example "OPS-19 is linked. Undo".

## Where this came from

The full exploration is on the [design canvas](https://claude.ai/artifact/1dUSUa1K1DTb16JpkvhQ7r#page-round11), round 11, first board. The branch wheel was picked from [three radial options](https://claude.ai/artifact/J9GBS3JXQDKoQuAUBwfZdA#play-BranchWheel). How items open, and the filters on the map, come from [three options](https://claude.ai/artifact/9LQmD1G3RCaPvNBjwrj6ue), option A.
