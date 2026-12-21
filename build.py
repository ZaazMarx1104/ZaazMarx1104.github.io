"""Build the static site into dist/.

All content lives in content/*.json in this repo; git is the database.
Run after `npx tsc` (which writes build/js/). Standard library only.
See docs/user-journeys.md for why the pages are laid out this way.
"""

from __future__ import annotations

import json
import math
import random
import re
import shutil
import sys
from datetime import date
from html import escape
from pathlib import Path
from typing import NamedTuple

ROOT = Path(__file__).parent
CONTENT = ROOT / "content"
STATIC = ROOT / "static"
JS_BUILD = ROOT / "build" / "js"
DIST = ROOT / "dist"

YOUTUBE_ID = re.compile(
    r"(?:youtube(?:-nocookie)?\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})"
)


def load_content() -> tuple[dict, dict]:
    site = json.loads((CONTENT / "site.json").read_text(encoding="utf-8"))
    projects = json.loads((CONTENT / "projects.json").read_text(encoding="utf-8"))
    songs = CONTENT / "songs.json"
    projects["songbook"] = json.loads(songs.read_text(encoding="utf-8")) if songs.exists() else {}
    inspirations = CONTENT / "inspirations.json"
    projects["inspirations"] = (
        json.loads(inspirations.read_text(encoding="utf-8")) if inspirations.exists() else {}
    )
    return site, projects


def e(value: str) -> str:
    return escape(value, quote=True)


def is_external(url: str) -> bool:
    return url.startswith(("http://", "https://", "mailto:"))


def link(url: str, prefix: str) -> str:
    return url if is_external(url) else prefix + url


def project_href(p: dict, prefix: str) -> str:
    return p["external_url"] if p.get("external_url") else f'{prefix}projects/{p["slug"]}/'


# ---------------------------------------------------------------- layout

FONTS = (
    "https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@0;1"
    "&family=Literata:ital,opsz,wght@0,7..72,400..600;1,7..72,400"
    "&family=Silkscreen&display=swap"
)


def head_script() -> str:
    """The compiled src/head.ts, inlined so the theme and sky are right on first paint."""
    path = JS_BUILD / "head.js"
    return path.read_text(encoding="utf-8").strip() if path.exists() else ""


THEME_TOGGLE = (
    '<button type="button" class="theme-toggle" aria-label="Night mode" aria-pressed="false" title="Night mode" hidden>'
    '<svg class="i-moon" viewBox="0 0 9 9" width="18" height="18" shape-rendering="crispEdges" aria-hidden="true" focusable="false">'
    '<path d="M3 0h4v1h1v1H5v1H4v3h1v1h3v1H7v1H3V8H2V7H1V2h1V1h1z" fill="currentColor"/></svg>'
    '<svg class="i-sun" viewBox="0 0 9 9" width="18" height="18" shape-rendering="crispEdges" aria-hidden="true" focusable="false">'
    '<path d="M4 0h1v1H4zM4 8h1v1H4zM0 4h1v1H0zM8 4h1v1H8zM1 1h1v1H1zM7 1h1v1H7zM1 7h1v1H1zM7 7h1v1H7z'
    'M3 2h3v1h1v3H6v1H3V6H2V3h1z" fill="currentColor"/></svg></button>'
)


# ---------------------------------------------------------------- theme CSS
# styles.css writes night styles the natural way, in
# `@media (prefers-color-scheme: dark)` blocks. The day/night toggle needs
# them to follow html[data-theme] too, so each block becomes two:
#   - system dark, unless the visitor chose day:  :root:not([data-theme="day"]) …
#   - the visitor chose night, whatever the system: :root[data-theme="night"] …

DARK_MEDIA = "@media (prefers-color-scheme: dark) {"
NOT_DAY = ':not([data-theme="day"])'
NIGHT = '[data-theme="night"]'


def _scope_rules(block: str, attr: str) -> str:
    block = re.sub(r"/\*.*?\*/", "", block, flags=re.S)
    out, i = [], 0
    while True:
        start = block.find("{", i)
        if start < 0:
            break
        end = block.index("}", start)
        selectors = block[i:start].strip()
        assert "@" not in selectors and "{" not in block[start + 1 : end], "nested rules in a dark block"
        scoped = []
        for sel in selectors.split(","):
            sel = sel.strip()
            scoped.append(f":root{attr}{sel[5:]}" if sel.startswith(":root") else f":root{attr} {sel}")
        out.append(f"{', '.join(scoped)} {{{block[start + 1 : end]}}}")
        i = end + 1
    return "\n".join(out)


def theme_css(css: str) -> str:
    out, i = [], 0
    while (j := css.find(DARK_MEDIA, i)) >= 0:
        out.append(css[i:j])
        k, depth = j + len(DARK_MEDIA), 1
        while depth:
            depth += {"{": 1, "}": -1}.get(css[k], 0)
            k += 1
        inner = css[j + len(DARK_MEDIA) : k - 1]
        out.append(f"{DARK_MEDIA}\n{_scope_rules(inner, NOT_DAY)}\n}}\n")
        out.append(_scope_rules(inner, NIGHT) + "\n")
        i = k
    out.append(css[i:])
    return "".join(out)


class MenuPage(NamedTuple):
    label: str
    body: str


def page(
    *, site: dict, menu: dict[str, MenuPage], title: str, description: str,
    prefix: str, body: str, current: str,
) -> str:
    year = date.today().year

    def nav_link(slug: str) -> str:
        attrs = ' class="nav-cta"' if slug == "contact" else ""
        if not current:
            # The former home-page anchors now point to their menu links.
            attrs += f' id="{slug}"'
        elif current == slug:
            attrs += ' aria-current="page"'
        elif current == "projects" and slug == "work":
            attrs += ' aria-current="true"'
        return f'<a href="{prefix}{slug}/"{attrs}>{e(menu[slug].label)}</a>'

    links = "".join(f"<li>{nav_link(slug)}</li>" for slug in menu if slug != "contact")
    home = ' aria-current="page"' if not current else ""

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(description)}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f6e7d2" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#151020" media="(prefers-color-scheme: dark)">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:type" content="website">
<link rel="icon" href="{prefix}favicon.svg" type="image/svg+xml">
<script>{head_script()}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{e(FONTS)}" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="{e(FONTS)}"></noscript>
<link rel="stylesheet" href="{prefix}styles.css">
<script type="module" src="{prefix}assets/main.js"></script>
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <nav class="nav" aria-label="Main">
    <a class="brand" href="{prefix or './'}"{home}>{e(site["name"])}</a>
    <ul>{links}</ul>
    {THEME_TOGGLE}
    {nav_link("contact")}
  </nav>
</header>
<main id="main" tabindex="-1">
{body}
</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <span>&copy; {year} {e(site["name"])}</span>
    <span>Built with HTML, CSS and a little TypeScript. No trackers.</span>
  </div>
</footer>
</body>
</html>
"""


# ---------------------------------------------------------------- the sky
# A pixel-art landscape drawn once at build time: stepped hills, little trees
# and a pixel sun, all on a 16px grid. Colours and the sun's height come from
# CSS (one set per time of day), so the same SVG serves every sky.

W, H = 1280, 820


def _hill(base: float, amp: float, freq: float, phase: float, unit: int = 16) -> str:
    d = [f"M0,{H}"]
    for x in range(0, W, unit):
        wave = base - amp * math.sin(x * freq + phase) - amp * 0.35 * math.sin(x * freq * 2.7 + phase * 1.7)
        y = int(math.floor(wave / unit + 0.5)) * unit
        d.append(f"L{x},{y}L{x + unit},{y}")
    return "".join(d) + f"L{W},{H}Z"


def _sun(cx: int, cy: int, r: int, unit: int = 8) -> str:
    d = []
    for y in range(-r, r, unit):
        mid = y + unit / 2
        half = int(math.floor(math.sqrt(max(0, r * r - mid * mid)) / unit + 0.5)) * unit
        if half > 0:
            d.append(f"M{cx - half},{cy + y}h{half * 2}v{unit}h{-half * 2}Z")
    return "".join(d)


def _trees(unit: int = 16) -> str:
    d = []
    for i, x in enumerate((760, 830, 880, 1010, 1060, 1180)):
        h = 6 + (i % 3) * 2
        base_y = 600 - (i % 2) * 16
        for k in range(h):
            w = max(1, round((h - k) / 2.2)) * unit
            d.append(f"M{x - w // 2},{base_y - k * unit}h{w}v{unit}h{-w}Z")
    return "".join(d)


def _stars() -> str:
    rng = random.Random(2016)
    d = []
    for _ in range(46):
        x, y, s = rng.randrange(0, W, 8), rng.randrange(16, 420, 8), rng.choice((4, 4, 4, 8))
        d.append(f"M{x},{y}h{s}v{s}h{-s}Z")
    return "".join(d)


LEAF = (
    '<svg viewBox="0 0 5 5" width="15" height="15" shape-rendering="crispEdges">'
    '<path d="M2 0h2v1h1v2h-1v1h-1v1h-2v-1h-1v-2h1v-1h1z" fill="currentColor"/>'
    '<path d="M1 4h1v-1h1v-1h1v1h-1v1h-1v1h-1z" fill="#2a1e2b" opacity=".35"/></svg>'
)


def sky_art() -> str:
    """Everything behind the hero's glass panel. All decorative."""
    layer = (
        f'viewBox="0 0 {W} {H}" '
        'shape-rendering="crispEdges" aria-hidden="true" focusable="false"'
    )
    stars = f'<svg class="stars" preserveAspectRatio="xMidYMin slice" {layer}><path d="{_stars()}"/></svg>'
    # The disc and glow share a square viewport, independent of the hills.
    sun = (
        '<svg class="sun" viewBox="-88 -88 176 176" aria-hidden="true" focusable="false">'
        '<defs><radialGradient id="sun-glow"><stop offset="0" class="g0"/><stop offset=".4" class="g1"/>'
        '<stop offset=".7" class="g2"/></radialGradient></defs>'
        '<circle class="sky-glow" r="300" fill="url(#sun-glow)"/>'
        f'<path shape-rendering="crispEdges" d="{_sun(0, 0, 88)}"/></svg>'
    )
    landscape = (
        f'<svg class="sky-land" preserveAspectRatio="none" {layer}>'
        f'<path class="hill-far" d="{_hill(560, 40, 0.004, 0.6)}"/>'
        f'<path class="hill-mid" d="{_hill(640, 34, 0.006, 2.1)}"/>'
        f'<path class="hill-near" d="{_hill(730, 26, 0.005, 4.0)}"/>'
        "</svg>"
    )
    trees = f'<svg class="trees" {layer}><path d="{_trees()}"/></svg>'
    grain = (
        '<svg class="sky-grain" aria-hidden="true" focusable="false"><filter id="grain">'
        '<feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/></filter>'
        '<rect width="100%" height="100%" filter="url(#grain)"/></svg>'
    )
    leaves = "".join(f'<span class="leaf leaf-{i}" aria-hidden="true">{LEAF}</span>' for i in (1, 2, 3))
    fireflies = "".join(f'<span class="firefly ff-{i}" aria-hidden="true"></span>' for i in range(1, 8))
    return stars + sun + landscape + trees + leaves + fireflies + grain


def sky_note() -> str:
    return '<p class="sky-note"><span class="sky-pip" aria-hidden="true"></span><span data-sky-label>Golden hour</span></p>'


def contact_actions(site: dict, prefix: str, *, include_social: bool = True) -> str:
    links = site["links"]
    out = []
    if links.get("email"):
        out.append(f'<a class="button primary" href="mailto:{e(links["email"])}">Email me</a>')
    if links.get("resume"):
        out.append(f'<a class="button" href="{e(link(links["resume"], prefix))}">Resume</a>')
    if include_social:
        for label, key in (("GitHub", "github"), ("LinkedIn", "linkedin")):
            if links.get(key):
                out.append(f'<a class="text-link" href="{e(links[key])}" rel="me noopener">{label}</a>')
    return '<div class="actions">' + "".join(out) + "</div>"


PIXEL_STAMP = (
    '<svg class="stamp" viewBox="0 0 12 12" width="72" height="72" shape-rendering="crispEdges" aria-hidden="true" focusable="false">'
    '<path d="M0 0h12v12H0z" fill="#ee9a55"/><path d="M1 1h10v10H1z" fill="#fbd89a"/>'
    '<path d="M4 3h4v1h1v4h-1v1H4V8H3V4h1z" fill="#ee9a55"/>'
    '<path d="M1 9h3v-1h2v1h2v-1h3v3H1z" fill="#9a4526"/></svg>'
)


def contact_page(site: dict, prefix: str) -> str:
    return f"""<section class="hero sky" aria-labelledby="contact-title">
  {sky_art()}
  <div class="wrap">
    <div class="letter">
      {PIXEL_STAMP}
      <h1 id="contact-title">Say <em>hello</em></h1>
      <p>{e(site["contact_line"])}</p>
      {contact_actions(site, prefix)}
    </div>
  </div>
  {sky_note()}
</section>"""


# ---------------------------------------------------------------- menu pages


def page_header(heading: str, *, crumbs: str = "", badge: str = "") -> str:
    return f"""<header class="hero sky">
  {sky_art()}
  <div class="wrap">
    <div class="glass page-panel">
      {crumbs}
      <h1 id="page-title">{heading}</h1>
      {badge}
    </div>
  </div>
  <a class="scroll-link" href="#content" aria-label="Scroll to content">
    <svg viewBox="0 0 9 9" width="18" height="18" aria-hidden="true" shape-rendering="crispEdges">
      <path fill="currentColor" d="M4 0h1v7h1V6h1V5h1V4h1v1H8v1H7v1H6v1H5v1H4V8H3V7H2V6H1V5H0V4h1v1h1v1h1v1h1z"/>
    </svg>
  </a>
  {sky_note()}
</header>"""


def section_page(heading: str, content: str) -> str:
    return f'{page_header(heading)}<div id="content" class="wrap page-content">{content}</div>'


def snapshot(p: dict, prefix: str) -> str:
    """The photo part of a polaroid: the demo GIF if there is one, else a
    pixel-dithered little landscape waiting for it."""
    status = f'<span class="snap-status">{e(p["status"])}</span>' if p.get("status") else ""
    demo = p.get("demo", "")
    if demo.lower().endswith(".gif") and not YOUTUBE_ID.search(demo):
        still = (
            f'<source srcset="{e(link(p["demo_poster"], prefix))}" media="(prefers-reduced-motion: reduce)">'
            if p.get("demo_poster")
            else ""
        )
        img = (
            f'<picture>{still}<img src="{e(link(demo, prefix))}" alt="{e(p.get("demo_alt") or "")}" '
            f'loading="lazy" decoding="async"></picture>'
        )
        return f'<div class="snap has-img">{img}{status}</div>'
    return f'<div class="snap">{status}</div>' if status else '<div class="snap" aria-hidden="true"></div>'


def project_card(p: dict, prefix: str, tone: int = 0) -> str:
    tags = "".join(f"<li>{e(s)}</li>" for s in p.get("stack", [])[:4])
    external = bool(p.get("external_url"))
    more = "Open" if external else "Read the story"
    rel = ' rel="noopener"' if external else ""
    return f"""<li class="card tone-{tone % 3}">
  {snapshot(p, prefix)}
  <h3><a href="{e(project_href(p, prefix))}"{rel}>{e(p["title"])}</a></h3>
  <p>{e(p["summary"])}</p>
  {f'<ul class="tags small" aria-label="Stack">{tags}</ul>' if tags else ""}
  <p class="card-more" aria-hidden="true">{more} <span>&rarr;</span></p>
</li>"""


def field_notes(data: dict, prefix: str) -> str:
    notes = data.get("field_notes", {})
    items = []
    for n in notes.get("items", []):
        meta = " · ".join(e(v) for v in (n.get("kind", ""), n.get("date", "")) if v)
        title = e(n["title"])
        if n.get("url"):
            rel = ' rel="noopener"' if is_external(n["url"]) else ""
            title = f'<a href="{e(link(n["url"], prefix))}"{rel}>{title}</a>'
        meta_html = f'<p class="label">{meta}</p>' if meta else ""
        summary = f'<p>{e(n["summary"])}</p>' if n.get("summary") else ""
        items.append(f"<li>{meta_html}<h2>{title}</h2>{summary}</li>")
    intro = f'<p class="section-intro">{e(notes["intro"])}</p>' if notes.get("intro") else ""
    listing = (
        f'<ul class="notes" aria-labelledby="page-title">{"".join(items)}</ul>'
        if items
        else f'<p class="notes-empty">{e(notes.get("empty", "Nothing here yet."))}</p>'
    )
    return intro + listing


CASSETTE = (
    '<svg class="cassette" viewBox="0 0 22 14" width="88" height="56" shape-rendering="crispEdges" aria-hidden="true" focusable="false">'
    '<path class="c-body" d="M1 0h20v1h1v12h-1v1H1v-1H0V1h1z" fill="#2a1e2b"/>'
    '<path d="M2 2h18v7H2z" fill="#fbd89a"/><path d="M2 2h18v2H2z" fill="#ee9a55"/>'
    '<path d="M5 5h3v3H5zM14 5h3v3h-3z" fill="#2a1e2b"/><path d="M6 6h1v1H6zM15 6h1v1h-1z" fill="#fbd89a"/>'
    '<path d="M8 6h6v1H8z" fill="#9a4526"/><path d="M5 10h12v3H5z" fill="#5e5b3a"/>'
    '<path d="M7 11h1v1H7zM14 11h1v1h-1z" fill="#2a1e2b"/></svg>'
)


def songbook(data: dict, prefix: str) -> str:
    book = data.get("songbook") or {}
    rows = []
    for i, s in enumerate(book.get("songs", [])):
        side, n = ("A", i + 1) if i < 6 else ("B", i - 5)
        listen = (
            f'<a class="listen" href="{e(link(s["url"], prefix))}" rel="noopener" aria-label="Listen to {e(s["title"])}">Listen</a>'
            if s.get("url")
            else ""
        )
        year = f'<span class="label">{e(s["year"])}</span>' if s.get("year") else ""
        note = f'<p>{e(s["note"])}</p>' if s.get("note") else ""
        rows.append(
            f'<li><span class="track" aria-hidden="true">{side}{n}</span>'
            f'<div class="track-body"><h2>{e(s["title"])}</h2>{note}</div>'
            f'<div class="track-meta">{year}{listen}</div></li>'
        )
    intro = f'<p class="section-intro">{e(book["intro"])}</p>' if book.get("intro") else ""
    listing = (
        f'<ol class="tracklist" aria-labelledby="page-title">{"".join(rows)}</ol>'
        if rows
        else f'<p class="notes-empty">{e(book.get("empty", "No songs up yet."))}</p>'
    )
    return intro + listing


def inspirations(data: dict, prefix: str) -> str:
    """A pinboard of what has shaped Aetazaz: books, music, people, anything."""
    board = data.get("inspirations") or {}
    groups = []
    for g in board.get("groups", []):
        cards = []
        for item in g.get("items", []):
            title = e(item["title"])
            if item.get("url"):
                title = f'<a href="{e(link(item["url"], prefix))}" rel="noopener">{title}</a>'
            by = f'<p class="by">{e(item["by"])}</p>' if item.get("by") else ""
            note = f'<p>{e(item["note"])}</p>' if item.get("note") else ""
            cards.append(f'<li class="pin"><h3>{title}</h3>{by}{note}</li>')
        if not cards:
            continue
        gid = "insp-" + re.sub(r"[^a-z0-9]+", "-", g["title"].lower()).strip("-")
        groups.append(
            f'<section class="pin-group" aria-labelledby="{gid}"><h2 class="label" id="{gid}">{e(g["title"])}</h2>'
            f'<ul class="pins">{"".join(cards)}</ul></section>'
        )
    intro = f'<p class="section-intro">{e(board["intro"])}</p>' if board.get("intro") else ""
    body = f'<div class="pin-board">{"".join(groups)}</div>' if groups else f'<p class="notes-empty">{e(board.get("empty", "Nothing pinned up yet."))}</p>'
    return intro + body


def work(data: dict, prefix: str) -> str:
    sections = []
    shown = 0
    for section in data["sections"]:
        members = [p for p in data["projects"] if p["section"] == section["id"]]
        cards = [project_card(p, prefix, shown + i) for i, p in enumerate(members)]
        shown += len(cards)
        if not cards:
            continue
        intro = f'<p class="section-intro">{e(section["intro"])}</p>' if section.get("intro") else ""
        sections.append(
            f'<section class="work-group" aria-labelledby="sec-{e(section["id"])}">'
            f'<h2 class="label" id="sec-{e(section["id"])}">{e(section["title"])}</h2>{intro}'
            f'<ul class="cards">{"".join(cards)}</ul></section>'
        )

    return "".join(sections)


def about_page(site: dict) -> str:
    about = "".join(f"<p>{e(par)}</p>" for par in site["about"])
    principles = "".join(
        f'<li><h3>{e(pr["title"])}</h3><p>{e(pr["body"])}</p></li>' for pr in site.get("principles", [])
    )
    principles_block = (
        f'<h2 class="label" id="how-title">How I build</h2><ol class="principles" aria-labelledby="how-title">{principles}</ol>'
        if principles
        else ""
    )

    return f'<div class="prose">{about}</div>{principles_block}'


def menu_pages(site: dict, data: dict) -> dict[str, MenuPage]:
    """The same ordered set of pages drives the navigation and static files."""
    prefix = "../"
    menu = {
        "work": MenuPage("Things I’ve made", section_page("Things I’ve <em>made</em>", work(data, prefix))),
        "field-notes": MenuPage("Field notes", section_page("Field <em>notes</em>", field_notes(data, prefix))),
    }
    if data["songbook"]:
        heading = f'{CASSETTE}<span>Song<em>book</em></span>'
        menu["songbook"] = MenuPage("Songbook", section_page(heading, songbook(data, prefix)))
    menu["about"] = MenuPage("About", section_page("About", about_page(site)))
    if data["inspirations"]:
        menu["inspirations"] = MenuPage("Inspirations", section_page("Inspirations", inspirations(data, prefix)))
    menu["contact"] = MenuPage("Say hello", contact_page(site, prefix))
    return menu


def render_index(site: dict, menu: dict[str, MenuPage]) -> str:
    prefix = ""
    eyebrow = " · ".join(e(v) for v in (site.get("role", ""), site.get("availability", "")) if v)
    dot = '<span class="dot" aria-hidden="true"></span>' if site.get("availability") else ""
    eyebrow_html = f'<p class="eyebrow">{dot}{eyebrow}</p>' if eyebrow else ""
    italic = f' <em>{e(site["headline_italic"])}</em>' if site.get("headline_italic") else ""
    body = f"""<section class="hero sky" aria-labelledby="hero-title">
  {sky_art()}
  <div class="wrap">
    <div class="glass hero-panel">
      {eyebrow_html}
      <h1 id="hero-title">{e(site["headline"])}{italic}</h1>
      <p class="intro">{e(site["intro"])}</p>
      {contact_actions(site, prefix, include_social=False)}
    </div>
  </div>
  {sky_note()}
</section>"""
    return page(
        site=site,
        menu=menu,
        title=f'{site["name"]}, {site.get("role", "")}'.rstrip(", "),
        description=site["description"],
        prefix=prefix,
        body=body,
        current="",
    )


# ---------------------------------------------------------------- case study


def render_demo(p: dict, prefix: str) -> str:
    demo = p.get("demo", "")
    if not demo:
        return '<div class="snap snap-wide"><span class="snap-status">Demo coming soon</span></div>'

    yt = YOUTUBE_ID.search(demo)
    if yt:
        vid = yt.group(1)
        label = f'Play the {p["title"]} demo video (opens YouTube)'
        return f"""<a class="yt" href="https://www.youtube.com/watch?v={vid}" data-yt="{vid}" data-title="{e(p["title"])} demo" aria-label="{e(label)}">
  <img src="https://i.ytimg.com/vi/{vid}/hqdefault.jpg" alt="" width="480" height="360" loading="lazy" decoding="async">
  <span class="yt-play" aria-hidden="true"></span>
</a>"""

    src = e(link(demo, prefix))
    alt = e(p.get("demo_alt") or f'Demo of {p["title"]}')
    still = (
        f'<source srcset="{e(link(p["demo_poster"], prefix))}" media="(prefers-reduced-motion: reduce)">'
        if p.get("demo_poster")
        else ""
    )
    return (
        f'<figure class="demo"><picture>{still}'
        f'<img src="{src}" alt="{alt}" loading="lazy" decoding="async"></picture>'
        f'<figcaption><a href="{src}">Open the demo full size</a></figcaption></figure>'
    )


def render_architecture(p: dict, prefix: str) -> str:
    if p.get("architecture_image"):
        return (
            f'<img class="diagram" src="{e(link(p["architecture_image"], prefix))}" '
            f'alt="{e(p.get("architecture_alt", "Architecture diagram"))}" loading="lazy" decoding="async">'
        )
    steps = "".join(f"<li>{e(node)}</li>" for node in p["architecture"])
    return f'<ol class="arch" aria-label="Request flow, in order">{steps}</ol>'


def render_try_it(p: dict) -> str:
    parts = []
    if p.get("install"):
        parts.append(
            f'<div class="code"><pre><code>{e(p["install"])}</code></pre>'
            f'<button type="button" class="copy" data-copy="{e(p["install"])}" hidden>Copy</button></div>'
        )
    buttons = []
    if p.get("live_url"):
        buttons.append(f'<a class="button primary" href="{e(p["live_url"])}" rel="noopener">Open the live app</a>')
    if p.get("repo_url"):
        buttons.append(f'<a class="button" href="{e(p["repo_url"])}" rel="noopener">View the code</a>')
    if buttons:
        parts.append('<div class="actions">' + "".join(buttons) + "</div>")
    return "".join(parts) or '<p class="placeholder">Not public yet.</p>'


def at_a_glance(p: dict) -> str:
    rows = []
    for label, key in (("Role", "role"), ("Timeline", "timeline"), ("Status", "status")):
        if p.get(key):
            rows.append(f"<div><dt>{label}</dt><dd>{e(p[key])}</dd></div>")
    if p.get("stack"):
        rows.append(f'<div><dt>Stack</dt><dd>{e(", ".join(p["stack"]))}</dd></div>')
    links = []
    if p.get("live_url"):
        links.append(f'<a href="{e(p["live_url"])}" rel="noopener">Live app</a>')
    if p.get("repo_url"):
        links.append(f'<a href="{e(p["repo_url"])}" rel="noopener">Code</a>')
    if links:
        rows.append(f'<div><dt>Links</dt><dd>{" · ".join(links)}</dd></div>')
    return (
        '<div class="glance-card"><p class="label" aria-hidden="true">At a glance</p>'
        f'<dl class="glance" aria-label="At a glance">{"".join(rows)}</dl></div>'
    )


CHAPTERS = ("one", "two", "three", "four", "five", "six", "seven", "eight")

SECTIONS = [
    ("problem", "The problem, and who it's for"),
    ("demo", "Demo"),
    ("architecture", "Architecture"),
    ("stack", "Stack"),
    ("try-it", "Try it"),
    ("learned", "What I learned"),
]


def prev_next(projects: list[dict], index: int, prefix: str) -> str:
    internal = [q for q in projects if not q.get("external_url")]
    i = internal.index(projects[index])
    items = []
    if i > 0:
        q = internal[i - 1]
        items.append(f'<a class="pn prev" href="{project_href(q, prefix)}"><span>Previous story</span>{e(q["title"])}</a>')
    if i < len(internal) - 1:
        q = internal[i + 1]
        items.append(f'<a class="pn next" href="{project_href(q, prefix)}"><span>Next story</span>{e(q["title"])}</a>')
    if not items:
        return ""
    return f'<nav class="prev-next wrap" aria-label="More projects">{"".join(items)}</nav>'


def render_case_study(site: dict, data: dict, index: int, menu: dict[str, MenuPage]) -> str:
    p = data["projects"][index]
    prefix = "../../"
    section_title = next((s["title"] for s in data["sections"] if s["id"] == p["section"]), "Work")
    badge = f'<p class="badge">{e(p["status"])}</p>' if p.get("status") else ""
    stack = "".join(f"<li>{e(s)}</li>" for s in p["stack"])
    learned = "".join(f"<li>{e(item)}</li>" for item in p["learned"])
    toc = "".join(f'<li><a href="#{sid}">{e(title)}</a></li>' for sid, title in SECTIONS)

    content = {
        "problem": f'<p>{e(p["problem"])}</p><p><strong>Who it\'s for:</strong> {e(p["audience"])}</p>',
        "demo": render_demo(p, prefix),
        "architecture": render_architecture(p, prefix),
        "stack": f'<ul class="tags">{stack}</ul>',
        "try-it": render_try_it(p),
        "learned": f"<ul>{learned}</ul>",
    }
    sections = "".join(
        f'<section aria-labelledby="{sid}"><h2 id="{sid}"><span class="chapter">Chapter {CHAPTERS[i]}</span> '
        f"{e(title)}</h2>{content[sid]}</section>"
        for i, (sid, title) in enumerate(SECTIONS)
    )

    crumbs = f"""<nav aria-label="Breadcrumb" class="crumbs"><ol>
      <li><a href="{prefix}work/">{e(menu["work"].label)}</a></li>
      <li><span>{e(section_title)}</span></li>
    </ol></nav>"""
    body = f"""<div class="case">
  {page_header(e(p["title"]), crumbs=crumbs, badge=badge)}
  <div id="content" class="case-head wrap">
    <p class="lead">{e(p["summary"])}</p>
    {at_a_glance(p)}
  </div>
  <div class="case-layout wrap">
    <nav class="toc" aria-labelledby="toc-title">
      <h2 id="toc-title">Chapters</h2>
      <ol>{toc}</ol>
    </nav>
    <article class="case-body">{sections}</article>
  </div>
  {prev_next(data["projects"], index, prefix)}
  <div id="contact" class="wrap case-contact">
    <a class="button primary" href="{prefix}contact/">{e(menu["contact"].label)}</a>
  </div>
</div>"""
    return page(
        site=site,
        menu=menu,
        title=f'{p["title"]}: case study | {site["name"]}',
        description=p["summary"],
        prefix=prefix,
        body=body,
        current="projects",
    )


# ---------------------------------------------------------------- main


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def main() -> int:
    site, data = load_content()
    if not JS_BUILD.exists():
        print("build/js missing: run `npx tsc` first", file=sys.stderr)
        return 1

    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(STATIC, DIST)
    shutil.copytree(JS_BUILD, DIST / "assets", ignore=shutil.ignore_patterns("head.js"))  # head.js is inlined
    write(DIST / "styles.css", theme_css((STATIC / "styles.css").read_text(encoding="utf-8")))

    menu = menu_pages(site, data)
    write(DIST / "index.html", render_index(site, menu))
    for slug, entry in menu.items():
        html = page(
            site=site,
            menu=menu,
            title=f'{entry.label} | {site["name"]}',
            description=f'{entry.label} — {site["description"]}',
            prefix="../",
            body=entry.body,
            current=slug,
        )
        write(DIST / slug / "index.html", html)
    pages = 1 + len(menu)
    for i, p in enumerate(data["projects"]):
        if p.get("external_url"):
            continue
        write(DIST / "projects" / p["slug"] / "index.html", render_case_study(site, data, i, menu))
        pages += 1
        demo = p.get("demo", "")
        if demo and not YOUTUBE_ID.search(demo) and not demo.lower().endswith(".gif") and not is_external(demo):
            print(f"warning: {p['slug']}: demo is neither a YouTube link nor a .gif", file=sys.stderr)

    # GitHub Pages: skip Jekyll; set the custom domain once there is one.
    write(DIST / ".nojekyll", "")
    if site.get("custom_domain"):
        write(DIST / "CNAME", site["custom_domain"] + "\n")

    resume = site["links"].get("resume", "")
    if resume and not is_external(resume) and not (DIST / resume).exists():
        print(f"warning: {resume} not found in static/; the Resume link will 404", file=sys.stderr)

    print(f"Built {pages} pages into {DIST.relative_to(ROOT)}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
