# Plan: Things I’ve made and Field notes

## Goal

Two desk items open. The **puzzle** holds projects Aetazaz mainly coded. The
**camcorder** holds research. In both, a shelf shows everything at once, one
item is on show, and Kanji explains it.

Out of scope: finding new repos, generating pictures, live AI answers, video
files, and the CRT chat.

Needs first, in its own content pull request (no plan, one agent): the new
`content/projects.json` and `content/art/*.svg` described below.

## Interfaces

### Desk

| | Puzzle | Camcorder |
|---|---|---|
| Desk link in `nav.objects` | `a.puzzle-link` | `a.camcorder-link` |
| Accessible name | `Things I’ve made` | `Field notes` |
| Address | `/work/` | `/field-notes/` |
| Dialog | `#puzzle[data-view="work/"]` | `#camcorder[data-view="field-notes/"]` |
| Page title | `Things I’ve made \| Aetazaz Siddiqi` | `Field notes \| Aetazaz Siddiqi` |

`a.camcorder-link` replaces the notebook, `.journal`. Both dialogs use the
existing router in `src/desk.ts`: `a.desk-return` (`← Desk`), Escape, browser
Back and a click outside all return to the desk and focus the desk link.

### Inside both dialogs

- `.entry[data-slug]`: one per item, in file order. All are in the served HTML.
  Contains `h2` (title), `.say` (Kanji’s words), `dl.answers` (`dt` question,
  `dd` answer) and, when the item has one, `a.source` (`target="_blank"`,
  `rel="noopener"`).
- `.shelf-row`: a `role="group"` of one `button` per item, each with a small
  picture and the title. The chosen one has `aria-pressed="true"`, the rest
  `"false"`. Group names: `All projects` and `All tapes`.
- `.questions button`: one per `dt`, in order.
- `form.ask-item` with an `input` named `Ask Kanji` (`maxlength="240"`) and a
  button named `Send question`.
- `.say` has `aria-live="polite"`.

Puzzle only: `.board[data-state]` (`solving` or `solved`), `.piece` groups
(nine, or seven when the project is unfinished), `.result`, and a button named
`Solve again`.

Camcorder only: three `.scene` elements per entry with one caption each,
`.scene-count` (`1/3`), and buttons named `Previous scene`, `Next scene` and
`Play` or `Pause`.

### Data

`content/projects.json` becomes `{"projects": [...]}`. Each project has:

| Field | Value |
|---|---|
| `slug` | lowercase letters, digits and hyphens, unique |
| `shelf` | `made`, `field-notes` or `hidden` |
| `title`, `say` | plain text |
| `answers` | list of `{"q", "a", "words"}`; `words` are lowercase match words |
| `source` | an `https://github.com/ZaazMarx1104/` address, or empty |
| `result`, `finished` | `made` only: plain text, true or false |
| `scenes` | `field-notes` only: exactly three captions |

Pictures are `content/art/<slug>.svg`, or `<slug>-1.svg` to `<slug>-3.svg` for
research. Each is 160 by 90.

`build.py` gains two functions, both raising `ValueError` on bad input:

- `check_art(text: str) -> str` returns the SVG’s inner markup. It parses the
  file as XML and allows only `svg`, `g` and `path` elements and the attributes
  `viewBox`, `d`, `fill`, `class` and `transform`. `viewBox` must be
  `0 0 160 90`. `fill` must be a hex color of 3, 6 or 8 digits (8 includes
  opacity). `class` must be `bob` or `glow`. The standard SVG `xmlns` is
  optional, so files work with or without it.
- `check_projects(data: dict) -> list[dict]` applies the table above and
  returns the projects that aren’t `hidden`.

Hidden projects must not appear anywhere in `dist/`.

## Behavior

**Choosing.** The first item is chosen on load. Clicking a shelf button shows
that entry and hides the others. The choice survives closing and reopening.
Left, Right, Home and End move focus along the shelf without choosing. Enter or
Space chooses. The shelf scrolls sideways when it doesn’t fit; move the
songbook’s shelf code into `src/shelf.ts` and use it in all three places.

**Asking.** A question button puts its question and answer in `.say`. A typed
question gets the first answer that has one of its `words` as a whole word in
the question, ignoring case. Otherwise Kanji says exactly
`I don’t know that one. Try one of the questions here!` Blank questions do
nothing. The input clears after sending. Choosing an item restores its
explanation, even if it was already chosen.

**Puzzle.** Opening the dialog, choosing a project or pressing `Solve again`
sets `solving`, and the pieces slide and turn into place one by one. Within 1.5
seconds the state is `solved`, no piece has a transform, and `.result` is
visible. Pieces are not buttons and hold no content. An unfinished project
leaves out the last two pieces, and its result is `Shipping soon`.

**Camcorder.** Opening the dialog or choosing a tape starts scene 1. Each scene
stays 7 seconds and its caption is in `.say`. After scene 3 it stops there and
the button reads `Play`, which starts again from scene 1. `Previous scene` and
`Next scene` stop at the ends, where they are disabled. Asking anything pauses.
Pressing `Play` after a question restores the current caption and continues.
Closing the dialog pauses. A hidden browser tab pauses too.

**Reduced motion.** The puzzle is `solved` at once. The camcorder waits on scene
1 with `Play` showing, and scenes change without movement.

**No JavaScript.** `/work/` and `/field-notes/` show their open dialog with
every entry, picture, result, caption, answer and link readable. Controls that
need JavaScript are not shown.

**Layout.** Use the room’s own breakpoints: `max-aspect-ratio: 6/5` for one
column, and landscape with `max-height: 540px` for two short columns. Never
switch by width. No sideways page scrolling at any size. At 390x844, 844x390,
768x1024 and 1440x900 the ask box is on screen without scrolling. At 320x568
the dialog may scroll. On the desk, the two new items and their labels overlap
no other item or label at any of these sizes.

## Acceptance criteria

1. Each desk link opens its dialog, address and title. `← Desk`, Escape and
   Back each return to the desk with focus on that link.
2. Visiting either address directly shows its dialog open.
3. With JavaScript off, each address shows every entry’s title, explanation and
   answers, and no shelf, question buttons or ask box.
4. The shelf has one button per visible project of its kind, in file order, and
   exactly one is pressed.
5. Choosing each item shows only that entry, with its own title, explanation
   and source link.
6. Shelf keys move focus without choosing. Enter chooses.
7. A finished project ends `solved` within 1.5 seconds with nine pieces, no
   transforms and its result. An unfinished one has seven and `Shipping soon`.
8. `Solve again` goes through `solving` back to `solved`.
9. There are no buttons or links inside `.board`.
10. The camcorder goes from `1/3` to `2/3` to `3/3` by itself, then shows
    `Play`. Captions match the scenes. Test this with Playwright’s clock.
11. Pause, asking, closing the dialog and a hidden tab each stop the scenes.
12. Question buttons, a typed match, a typed miss and a blank question behave
    as described. Typing `<img src=x onerror=alert(1)>` adds no element.
13. With reduced motion, the puzzle is `solved` at once and the camcorder stays
    on `1/3` until told to move.
14. The layout rules hold at 320x568, 390x844, 768x1024, 844x390 and 1440x900.
15. `check_art` rejects `script`, `image`, `use`, `foreignObject`, `style`,
    `href`, `onload`, `fill="url(#x)"`, a doctype and a wrong `viewBox`.
16. `check_projects` rejects a duplicate slug, a slug like `../x`, an unknown
    shelf, a source on another site and two or four scenes.
17. No hidden project’s title or slug appears in `dist/`.
18. No page asks for anything outside the site beyond the current fonts and, in
    the songbook, YouTube.

## Threat model

- `content/projects.json` and the pictures become page HTML. Text is escaped,
  and pictures go through `check_art`. This matters more later, when a
  workflow, not a person, may write these files.
- Typed questions stay in the page as plain text. Nothing is sent or stored.
- New outside links go only to the owner’s GitHub account.
- No new requests, embeds, secrets or workflow permissions.
- Private repos are named only if a person adds them to the file.

## Allowed files

- `build.py`
- `room.html`
- `room.css`
- `puzzle.html`
- `puzzle.css`
- `camcorder.html`
- `camcorder.css`
- `src/main.ts`
- `src/desk.ts`
- `src/player.ts`
- `src/shelf.ts`
- `src/puzzle.ts`
- `src/camcorder.ts`
- `src/exhibit.ts`
- `README.md`

## Launch content

For the content pull request. Facts come from each repo’s own files or
`content/resume.json`.

### Things I’ve made

| Project | Result | Kanji says |
|---|---|---|
| Oracle | 20 minutes → under 1 | Pricing one item used to take 20 minutes. So Aetazaz built Oracle, an AI pricing engine, with Python, Databricks and Google Lens. Now it takes less than a minute! |
| DJ-Auto | Words in, MIDI out | Type “4-bar jazzy chords in C minor” and DJ-Auto writes the notes for Ableton Live. It was Aetazaz’s master’s degree project. It’s still an early version, but the notes land right on the beat! |
| Model Intel Tracker | 6 AI model families in one place | New AI models show up all the time, and it’s hard to tell which are official. This tracker collects them from Hugging Face and marks the ones that really come from their makers. |
| Battery life | 97% of the variation explained | How long does a battery have left? Aetazaz and two classmates trained two models on its discharge cycles. The LSTM beat XGBoost, and explained about 97% of the variation. |
| Chip yield | Error down from 1.76 to 1.51 | Making chips is fussy work. Aetazaz used temperature, pressure and three other readings to predict how many come out good. A random forest beat plain linear regression. |
| Shopping funnel | 70% leave before the cart, 70% more before checkout | Out of 10,000 visitors, only 225 bought something! Aetazaz traced where the rest left. Reaching the cart and reaching the checkout each lost 70% of the people left. |
| Customer reviews | 2 complaints behind 78% of bad reviews | Aetazaz sorted 3,090 reviews to find out what upset people. Most were happy! But of the 218 bad ones, 78% were about just two things: savings and slow support. |
| Customer churn | Leavers paid $74 a month, stayers $61 | Why do customers leave? Aetazaz studied 7,043 phone company customers. The ones who left were paying more. His best model spotted about half of them, so there’s room to grow. |
| Barber agent | Shipping soon | This one isn’t finished yet, so two pieces are still missing. Come back soon! |
| WhatsApp planner | Shipping soon | This one isn’t finished yet, so two pieces are still missing. Come back soon! |

### Field notes

| Tape | 1. The question | 2. How it was studied | 3. What came out |
|---|---|---|---|
| The iPhone that never was | In 1993, Apple launched the Newton, a computer for your pocket that read handwriting. Why did it flop? | Aetazaz traced it from the first idea in 1986 to the end in 1998, looking at the technology, the market and the arguments inside Apple. | Apple announced it before it worked. But it wasn’t a waste! The ARM chips it helped start went on to power the iPhone. |
| What’s behind crime? | Some police use past data to guess where crime will happen next. But why do some neighborhoods have more of it, and is guessing fair? | Aetazaz combined a year of Chicago crime records with data on jobs, income, age and housing in all 77 community areas. He also trained a model to predict where crimes happen. | Crime was most closely linked to unemployment, then to poverty. The prediction model struggled: it leaned too much on the time of day and memorized its data. |
| Which electric car is best? | There were 42 electric cars to choose from. How do you pick one fairly? | Aetazaz scored each on ten things, like price, range and power, using a method called TOPSIS. It ranks cars by how close they get to a perfect one. | With everything weighted equally, a Porsche Taycan 4S came first. It won again for long-distance drivers, though some cars behind it swapped places. |

### Held back until Aetazaz confirms

- Patent: whether it’s public, and how it works.
- Voice agents, Pressday and verify-service: what each does and whether it can
  be shown. The last two repos are private.
- Credit card fraud: the notebook reads like someone else’s.
- Airplane data: includes a Google course exercise.
- MAD Lab 5, drink-water: coursework, and a README that is still a template.

## Disputes

None yet.
