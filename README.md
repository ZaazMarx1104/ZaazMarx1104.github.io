# Portfolio

Static site: HTML and CSS, a little TypeScript, and a Python build script that
renders pages from `content/*.json` into `dist/`.

## Run locally

```
npm install
npm run build
npm run serve      # http://localhost:8000
```

## Pages

The build generates complete HTML for direct visits and a shared `routes.json`
for single-page navigation. Both use the same page templates. Edit
`menu_pages()` in `build.py` to change the menu order or add pages.

On the first hover, focus or press on a page link, `src/main.ts` loads the
route data. It swaps the panel and content while keeping the navigation,
animated sky and theme controls mounted. Keep persistent elements such as a
future audio player outside `#panel` and `#content`. Media files load separately.

Every URL works without JavaScript. Older homepage links like `/#songbook`
forward to their new pages with JavaScript enabled. If the route data fails
to load, the browser follows the original link.

## Navigation smoke test

With the site running and Python Playwright and Chromium installed, run
`python tests/navigation.py http://localhost:8000/`. The test also accepts
a URL under a subdirectory.

## Edit content

Why the pages are laid out the way they are: [docs/user-journeys.md](docs/user-journeys.md).

- `content/site.json`: name, role, hero `headline` (+ `headline_italic`, the
  part set in italics) and `intro` line, availability (leave empty to hide
  it), links, About text, "How I build" principles, contact line, custom
  domain.
- `content/projects.json`: sections (with a one-line intro) and one entry per
  project. Each becomes a card on `/work/` and a case study at
  `projects/<slug>/`.
  - `role`, `timeline`, `status`, `stack`, `live_url`, `repo_url` fill the
    "At a glance" box. Empty fields are hidden.
  - `demo`: a YouTube link (any form: watch, youtu.be, shorts) or a GIF
    path under `static/` (e.g. `demos/barber.gif`). YouTube loads only when
    clicked. For a GIF, set `demo_alt` (what it shows) and, ideally,
    `demo_poster`: a still image shown to visitors who prefer reduced motion.
  - `external_url`: for a patent or paper, the card links straight to it and
    no case study page is built.
  - `architecture`: the boxes of a simple flow diagram, in order. Or set
    `architecture_image` + `architecture_alt` to use an image instead.
  - `live_url` / `install`: either or both; empty shows "Not public yet".
  - A GIF `demo` also fills the project's polaroid on `/work/`;
    without one the polaroid shows a pixel-dithered placeholder.
  - `field_notes.items`: writing, patents and research for the Field notes
    page, each `{title, kind, date, summary, url}`. Empty shows
    `field_notes.empty`.
- `content/songs.json`: the Songbook page. An `intro` line, then one
  entry per song: `title`, `year`, `note` (a line about it) and `url` (where
  to listen; empty hides the Listen link). An empty `songs` list shows
  `empty`; delete the file to remove its page and menu link.
- `content/inspirations.json`: the Inspirations pinboard (books, music,
  people, anything that shaped you). `groups` each have a `title` (shown as
  the column label) and `items` of `title`, `by`, `note`, `url` (optional;
  makes the title a link). Add, rename or remove groups freely; empty groups
  are hidden, and deleting the file removes its page and menu link.
- Put your resume at `static/resume.pdf`.

## Look and feel

The "Golden Hour" brand: palette, fonts (IM Fell English, Literata,
Silkscreen from Google Fonts) and motion rules are at the top of
`static/styles.css`. The hero sky and pixel landscape are drawn by
`build.py` (`sky_art`). `src/head.ts` is inlined into each page's `<head>`:
day mode shows afternoon gold or golden hour and night mode dusk or night,
picked by the visitor's clock. Switching walks the sky through each time of
day in between (with a "blue hour" where the sun sets behind the hills before
the moon rises), 2.4s a step, instantly under reduced motion. It also runs
the day/night button in the nav (the choice is remembered; matching
the system again forgets it).

Night styles are written as ordinary `@media (prefers-color-scheme: dark)`
blocks in `styles.css`; `build.py` (`theme_css`) also scopes each one to
`html[data-theme="night"]` so the button can override the system. Keep those
blocks to plain rules (no nested `@media` inside them).

Without JavaScript there is no button: the system theme applies and the sky
is golden hour (dusk in dark mode).

## Deploy

Push to `main`. `.github/workflows/deploy.yml` builds and publishes to GitHub
Pages. One-time setup: repo **Settings → Pages → Source: GitHub Actions**.

All links are relative, so the site works at `user.github.io/repo/` and on a
custom domain.

## Custom domain

Set `custom_domain` in `content/site.json` (the build writes `CNAME`), add the
DNS records GitHub lists, then set the domain under Settings → Pages.

## Adding a case study, project, patent or paper

The repo is the database. Add an entry to `content/projects.json`, put any
video, diagram or PDF under `static/`, commit and push; the workflow publishes
it. Git history is the edit log.

GitHub rejects files over 100 MB and warns above 50 MB, so keep demo videos
short and compressed, or host them elsewhere and put the full URL in `video`.
