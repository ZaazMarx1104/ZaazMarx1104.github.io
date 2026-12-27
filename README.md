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

The site is one pixel-art room (`room.html`, `room.css`, `src/room.ts`).
`/` is the desk. `/songbook/` is the same room served with the radio already
open (`songbook.html`, `songbook.css`, `src/player.ts`), and `/contact/` with
the envelope open (`letter.html`, `letter.css`), and `/about/` with the coffee
receipt open (`receipt.html`, `receipt.css`), so no other page ever shows first. `src/desk.ts` matches the address to the open item. Any other address lands on the desk.

The puzzle opens projects at `/work/` and the camcorder opens research at
`/field-notes/`. Both use `content/projects.json` and `content/art/`. Each tape
keeps its introduction under the title while Kanji's speech bubble shows the
current scene caption or answer. With JavaScript off, the introduction appears
in the bubble and each picture has its own caption.

## Room code

`src/room.ts` connects the controls and schedules one repaint per frame.
The clock, lamp and window resize all share that repaint.

- `src/room/clock.ts` handles the dial and calendar. `lighting.ts` maps local time to colors and shadows.
- `src/room/scene.ts` measures the room and supplies pixel drawing tools. `bay.ts` paints the view before `interior.ts` paints the window and desk. They share a seeded random sequence, so drawing order affects the scenery.
- `src/room/wildlife.ts` animates sea lions on a separate canvas. `crt.ts` draws the monitor and curves its glass.
- `src/kanji/character.ts` handles power, idle behavior and reactions. `greeting.ts` times the intro and `dialogue.ts` handles chat.

## Edit content

- `content/site.json`: `name`, `role`, `description`, `custom_domain`, and the email
  and LinkedIn links in the letter.
- `content/resume.json`: the lines on the coffee receipt. Keep it in step with
  `static/resume.pdf`.
- `content/songbook-links.json`: the radio's songs, each with a `youtubeId`.
- Kanji's answers are in `room.html` and `src/kanji/dialogue.ts`.
- The QR code in `receipt.html` points at the live contact page. Redraw it if
  the site moves to a new address.
- `docs/resume.html` is the source of `static/resume.pdf`. Edit it, then print it
  to that file from Chrome with headers and footers off.

## Tests

Install the browser once:

```
python -m pip install playwright==1.66.1
python -m playwright install chromium
```

Then build both sites and run everything, or name the tests to run:

```
npm run build
python build.py --video-test
python tests/run.py
python tests/run.py clock kanji
```

`songbook_links` is skipped unless the private `songbook.local.json` exists. It
also needs `python build.py --preview-songbook`.

## Working with agents

`AGENTS.md` describes the architect, test writer, implementer and reviewer roles.
Plans start from `.agent/PLAN.template.md`.

## Deploy

Push to `main`. `.github/workflows/deploy.yml` builds and publishes to GitHub
Pages. One-time setup: repo **Settings → Pages → Source: GitHub Actions**.

Links are relative, except in `404.html`, which expects the site at the root of
its domain.

## Custom domain

Set `custom_domain` in `content/site.json` (the build writes `CNAME`), add the
DNS records GitHub lists, then set the domain under Settings → Pages.
