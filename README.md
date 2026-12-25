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
open (`songbook.html`, `songbook.css`, `src/songbook.ts`), so no other page
ever shows first. Any other address lands on the desk.

The other desk objects don't open anything yet. `content/projects.json` and
`content/inspirations.json` are kept for when they do.

## Edit content

- `content/site.json`: `name`, `role`, `description` and `custom_domain`.
- `content/songbook-links.json`: the radio's songs, each with a `youtubeId`.
- Kanji's answers are in `room.html` and `src/room.ts`.
- Put your resume at `static/resume.pdf`.

## Tests

With the site running and Python Playwright and Chromium installed, run
`python tests/navigation.py http://localhost:8000/`. The other files in
`tests/` run the same way.

## Deploy

Push to `main`. `.github/workflows/deploy.yml` builds and publishes to GitHub
Pages. One-time setup: repo **Settings → Pages → Source: GitHub Actions**.

Links are relative, except in `404.html`, which expects the site at the root of
its domain.

## Custom domain

Set `custom_domain` in `content/site.json` (the build writes `CNAME`), add the
DNS records GitHub lists, then set the domain under Settings → Pages.
