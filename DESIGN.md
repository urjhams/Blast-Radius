# Blast Radius design

Status: locked on 2026-12-19, again after the last changes to the screen (production 2.3.0). Only bug fixes from here. The source of truth for how the app looks, reads and moves.
What it does is in [docs/SPECS.md](docs/SPECS.md). Reference pictures are in [docs/design](docs/design).

## Destination

We want a tech lead who is about to change a technical decision to see in seconds what relies on it, including the work nobody linked, and end up telling the right people before anything breaks.

Two feelings: **certain** (every claim shows the sentence it comes from) and **in control** (nothing is written to Jira until they press the button).

## The idea in one picture

Inside the circle is what people linked. In the panel outside it is what everyone forgot. The column on the right explains the one item that is open.

![First screen](docs/design/overview-dark.png)

The decision is split into sentences, A to F. Each sentence is a ball inside the circle. A glow around the ball shows how much relies on it. Pick a ball and the circle grows until that one sentence fills the screen.

## Colour

Two themes follow the Confluence setting. Never use a raw hex in a component.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | #0B1F47 | #F3F6FC | page |
| `--glow` | #16366F | #FFFFFF | soft light behind the stage |
| `--panel` | #0F2856 | #FFFFFF | never linked panel, hover |
| `--circle` | #1B3C78 | #FFFFFF | inside the circle, left half when zoomed |
| `--line` | #3D5A97 | #B4C3E0 | borders, dividers, the rim when quiet |
| `--ink` | #F3F7FF | #0F2657 | main text |
| `--ink2` | #B4C6EA | #4A5F8C | secondary text, the rim, connecting lines |
| `--disc` | #0A1936 | #FFFFFF | inside a ball |
| `--hot` | #7A2E0E | #B23A08 | inside a ball whose sentence changes, with white text |
| `--act` | #FFFFFF | #0F2657 | primary button |
| `--onact` | #0B1F47 | #FFFFFF | text on the primary button |
| `--hit` | #FF8F4D | #C2410C | affected |
| `--rev` | #8FC1FF | #2F6FD0 | needs review |
| `--ai` | #FFF3A0 | #5B2A86 | found by AI, never linked |

Text contrast, worst case across page, glow, panel and circle: ink 10 dark and 13.5 light, ink2 6.2 dark and 5.9 light, hit 4.7 dark and 4.8 light, rev 5.7 dark and 4.5 light, ai 9.5 dark and 9.1 light. The floor is 4.5.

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
| Panel heading | 20/26 | 600 |
| Item name in the panel | 19/23 | 500 |
| Sentence, body | 16/22 | 400 |
| Quote | 15/20 | 400 |
| Key, owner, notes | 13 or 14/20 | 400 |
| Smallest allowed | 12 | 400 |

## Layout

Three columns at 1440 wide, 24 px page padding, 16 px gaps.

| Column | Width | Holds |
|---|---|---|
| Decision | 264 to 380 | title, the sentences, "What if this changes?" |
| Stage | 832 x 820 | the map, or the list |
| Result | 264 to 380 | the headline count, then the open item, or the plan |

On a wide window the outer columns grow with it, up to 380. At 1280 px they shrink to 208 and the page padding shrinks to 8. Below 1264 px the result moves under the decision. Below 1180 px the list opens first and the columns stack. The map stays one press away.

### First screen

- Circle: centre 254,410, radius 250, 1.5 px rim in `--ink2`. Flat, with no shadow and no sphere shading.
- Core: the total count at 240,412, radius 34.
- Balls: radius 27, a ring split by share of affected and needs review, the letter and count inside, the topic and "10 of 17 affected" below.
- Glow: 9 stacked discs of `--rev` at 7% and 7 of `--hit` at 16%. Outer radius grows with the number of items. It is a feeling, not a measure, so the number is always printed.
- Straight lines join the core to each ball, behind everything.
- Panel: x 540, y 120, width 290, radius 14, 1.5 px border. The heading, one line of help, then the items.
- The first item in the panel is open: a frame around it, and its quote below its name. Nothing else. One press opens another item.
- **The panel points, the result column explains.** There stand the state, the two buttons, the reason and every sentence the item relies on. Only the words change from item to item, so **the buttons never move** while someone works through the list. Two lines are kept free for the name. A longer name pushes the buttons down.
- One plain dashed curve in `--ai` runs from the open item to a small dashed gap in the glow of the sentence it belongs to. It may pass behind another circle. Dashed always means never linked.
- An item marked as not related leaves the map and moves to "Not related, 2" at the foot of the same panel. One press opens the group in place, and each item there has its own Undo. After three it says "1 more in the list". The list has the same group at its end.
- A linked item stays in its gap as a solid ring. Pressing it shows the item with "Unlink", so every link can be taken back at any time, not only the latest. The list has the same button.
- "2 of 5 answered" with its bar stands at the bottom edge of the window, on the map and in the list.
- At most 6 items show. Then "8 more in the list", which opens the list filtered to never linked.

Four sentences are placed at A 332,272, B 362,486, C 206,528, D 118,368. Other counts from 1 to 6 get their own fixed places. Positions never change between visits, so people learn where things are.

### Filters

Affected, Needs review and Never linked in the header filter what is on screen, on the map and in the list. They never change the view, and the filter stays when someone changes between the two.

- The circles count only what passes, the rings take that one colour, and the other glow steps back.
- Items that do not pass dim to 40% and stay where they are. Pressing one opens it and ends the filter.
- A second press or Escape ends the filter. A preview starts without one.

### Zoomed into one sentence

![Zoomed in](docs/design/zoom-dark.png)

- The circle has grown into the left half. A thin line at x 450 divides the stage.
- Left: items people linked, affected first. Right: never linked, with quotes.
- The sentence ball stands on the line at 450,410, radius 56. The small "40, see all" ball above it goes back.
- At 12 or more items on one side, show 11 and "N more in the list".

### A sentence changes

![What if this changes](docs/design/change-dark.png)

Nothing is saved. The sentence is struck through, the ball turns `--hot`, lines light up one after another, and the result column becomes the plan: who to tell, about what, and the quote that proves it.

## Motion

CSS only. Transforms and opacity only, with one exception: the frame, the panel and the highlight of a button also change size. Every animation can be replayed and none blocks a click.

| Moment | What moves | Time |
|---|---|---|
| Opening the app | the page stands there as in Confluence, its sentences get their letters, then the title and the sentences fly to the left column. A press or a key ends the reading | 1700 ms at least, loading included, then 1100 ms |
| Loading | rings leave the dot of the app's sign, with one line that says what is going on. No empty map | 2100 ms, until there is a result |
| Opening | never linked items leave their sentence and land in the panel, then names appear | 1100 ms, once |
| Zoom in or out | one camera move: the circle grows or shrinks, items travel with it | 700 ms |
| What if this changes | strike through, wave from the ball, lines in order | 200 ms, then 45 ms per item, 976 ms measured |
| Link it | the item flies into the gap in its glow and the count goes up | 500 ms |
| Open another item | the frame glides there, the old quote fades out, then the new one and the words on the right fade in | 280 ms |
| Words in the outer columns | the old ones fade out where they stood, the new ones rise 8 px into place, rows glide, buttons stay | 200 ms out, 420 ms in |
| Map to list and back | the list comes in from the right, the map from the left, 14 px | 280 ms |
| Filter | the highlight glides to the pressed button, glows step back, rows in the list that stay glide to their new place and others fade in | 280 ms |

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
- Targets are at least 44 px high. The map/list switch is 40 px. The cross next to it closes the app and shows the page again. A linked item in a glow is 28 px, and the list has the same action at 44.
- The map is a section with a label. Each ball reads as "Sentence B, 12 items, 4 affected. Zoom in".
- Results of an action are announced politely, for example "OPS-19 is linked. Undo".

## Where this came from

The full exploration is on the [design canvas](https://claude.ai/artifact/1dUSUa1K1DTb16JpkvhQ7r#page-round11), round 11, first board. How items open, and the filters on the map, come from [three options](https://claude.ai/artifact/9LQmD1G3RCaPvNBjwrj6ue), option A.
