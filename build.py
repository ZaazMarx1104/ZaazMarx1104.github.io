"""Build the static site into dist/.

The site is one room. Each desk item has an address that serves the same room
with that item already open, so a direct visit never shows another page first. Run after `npx tsc`. Standard library only.
"""

from __future__ import annotations

import json
import re
import shutil
import sys
import xml.etree.ElementTree as ET
from html import escape
from pathlib import Path

ROOT = Path(__file__).parent
CONTENT = ROOT / "content"
STATIC = ROOT / "static"
JS_BUILD = ROOT / "build" / "js"
# Keep unpublished rows out of the Pages build.
PREVIEW_SONGS = "--preview-songbook" in sys.argv
# Only the dedicated receiver preview includes the archival test tape.
VIDEO_TEST = "--video-test" in sys.argv
DIST = ROOT / ("dist-video" if VIDEO_TEST else "dist-songbook" if PREVIEW_SONGS else "dist")

FONTS = (
    "https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@0;1"
    "&family=Literata:ital,opsz,wght@0,7..72,400..600;1,7..72,400"
    "&family=Silkscreen&display=swap"
)
STYLES = [
    STATIC / "styles.css",
    ROOT / "room.css",
    ROOT / "songbook.css",
    ROOT / "letter.css",
    ROOT / "receipt.css",
    ROOT / "puzzle.css",
    ROOT / "camcorder.css",
]

SVG_NS = "http://www.w3.org/2000/svg"
ALLOWED_SVG_TAGS = {"svg", "g", "path"}
ALLOWED_SVG_ATTRS = {"viewBox", "d", "fill", "class", "transform"}
ALLOWED_SVG_CLASSES = {"bob", "glow"}
HEX_COLOR = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$")
SLUG_RE = re.compile(r"^[a-z0-9-]+$")
GITHUB_PREFIX = "https://github.com/ZaazMarx1104/"


def e(value: str) -> str:
    return escape(value, quote=True)


def _local_tag(tag: str) -> str:
    if tag.startswith("{"):
        ns, _, local = tag[1:].partition("}")
        if ns != SVG_NS:
            raise ValueError(f"Disallowed XML namespace: {ns!r}")
        return local
    return tag


def _serialize_art_node(node: ET.Element) -> str:
    tag = _local_tag(node.tag)
    if tag not in ALLOWED_SVG_TAGS:
        raise ValueError(f"Disallowed SVG element: {tag!r}")
    attrs = []
    for key, value in node.attrib.items():
        if key.startswith("{") or key not in ALLOWED_SVG_ATTRS:
            raise ValueError(f"Disallowed SVG attribute: {key!r}")
        if key == "viewBox" and value != "0 0 160 90":
            raise ValueError(f"Invalid viewBox: {value!r}")
        if key == "fill" and not HEX_COLOR.match(value):
            raise ValueError(f"Invalid fill color: {value!r}")
        if key == "class" and value not in ALLOWED_SVG_CLASSES:
            raise ValueError(f"Disallowed class: {value!r}")
        attrs.append(f' {key}="{e(value)}"')
    children = "".join(_serialize_art_node(child) for child in node)
    if children:
        return f"<{tag}{''.join(attrs)}>{children}</{tag}>"
    return f"<{tag}{''.join(attrs)}/>"


def check_art(text: str) -> str:
    """Validate an SVG illustration and return its safe inner markup."""
    if not isinstance(text, str):
        raise ValueError("SVG art must be text")
    lowered = text.lower()
    if "<!doctype" in lowered or "<!entity" in lowered:
        raise ValueError("Doctype and entity declarations are not allowed")
    try:
        root = ET.fromstring(text)
    except ET.ParseError as error:
        raise ValueError(f"Invalid XML: {error}") from error
    if _local_tag(root.tag) != "svg":
        raise ValueError("Root element must be <svg>")
    if root.attrib.get("viewBox") != "0 0 160 90":
        raise ValueError("SVG viewBox must be '0 0 160 90'")
    # Validate root attributes too.
    for key, value in root.attrib.items():
        if key.startswith("{") or key not in ALLOWED_SVG_ATTRS:
            raise ValueError(f"Disallowed SVG attribute: {key!r}")
        if key == "viewBox" and value != "0 0 160 90":
            raise ValueError(f"Invalid viewBox: {value!r}")
        if key == "fill" and not HEX_COLOR.match(value):
            raise ValueError(f"Invalid fill color: {value!r}")
        if key == "class" and value not in ALLOWED_SVG_CLASSES:
            raise ValueError(f"Disallowed class: {value!r}")
    return "".join(_serialize_art_node(child) for child in root)


def check_projects(data: dict) -> list[dict]:
    """Validate content/projects.json and return visible projects in order."""
    if not isinstance(data, dict) or not isinstance(data.get("projects"), list):
        raise ValueError("projects.json must contain a 'projects' list")
    seen: set[str] = set()
    visible: list[dict] = []
    for item in data["projects"]:
        if not isinstance(item, dict):
            raise ValueError("Each project must be an object")
        slug = item.get("slug")
        if not isinstance(slug, str) or not SLUG_RE.match(slug):
            raise ValueError(f"Invalid project slug: {slug!r}")
        if slug in seen:
            raise ValueError(f"Duplicate project slug: {slug!r}")
        seen.add(slug)
        shelf = item.get("shelf")
        if shelf not in ("made", "field-notes", "hidden"):
            raise ValueError(f"Unknown shelf for {slug!r}: {shelf!r}")
        for field in ("title", "say"):
            if not isinstance(item.get(field), str):
                raise ValueError(f"Project {slug!r} missing string field {field!r}")
        source = item.get("source")
        if not isinstance(source, str) or (source and not source.startswith(GITHUB_PREFIX)):
            raise ValueError(f"Invalid source URL for {slug!r}: {source!r}")
        answers = item.get("answers")
        if not isinstance(answers, list):
            raise ValueError(f"Project {slug!r} must have an 'answers' list")
        for answer in answers:
            if not isinstance(answer, dict):
                raise ValueError(f"Answer in {slug!r} must be an object")
            if not isinstance(answer.get("q"), str) or not isinstance(answer.get("a"), str):
                raise ValueError(f"Answer in {slug!r} must have string 'q' and 'a'")
            words = answer.get("words")
            if not isinstance(words, list) or not all(isinstance(w, str) and w == w.lower() for w in words):
                raise ValueError(f"Answer words in {slug!r} must be lowercase strings")
        if shelf == "made":
            if not isinstance(item.get("result"), str):
                raise ValueError(f"Made project {slug!r} must have string 'result'")
            if not isinstance(item.get("finished"), bool):
                raise ValueError(f"Made project {slug!r} must have boolean 'finished'")
        elif shelf == "field-notes":
            scenes = item.get("scenes")
            if not isinstance(scenes, list) or len(scenes) != 3 or not all(isinstance(s, str) for s in scenes):
                raise ValueError(f"Field note {slug!r} must have exactly 3 scene captions")
        if shelf != "hidden":
            visible.append(item)
    return visible


def catalog() -> list[dict]:
    # The regular snapshot contains only checked rows. Drafts stay local.
    source = ROOT / "songbook.local.json" if PREVIEW_SONGS else CONTENT / "songbook-links.json"
    songs = json.loads(source.read_text(encoding="utf-8"))
    if not isinstance(songs, list):
        raise ValueError("Expected a list of songs")
    songs = [song for song in songs if song.get("youtubeId")]
    if VIDEO_TEST:
        songs.insert(0, dict(id="apollo-11", title="Apollo 11", artist="NASA",
                             collection="Mission archive", youtubeId="S9HdPi9Ikhk"))
    return songs


def receipt(resume: dict) -> tuple[str, str]:
    """The order lines and the sections a recruiter can unfold."""
    order = "".join(f"<li>1 × {e(line)}</li>" for line in resume["order"])
    sections = ""
    for name in ("experience", "education", "skills", "achievements"):
        rows = "".join(
            f'<li><p class="line"><strong>{e(row["place"])}</strong><span>{e(row.get("when", ""))}</span></p>'
            f'<p>{e(row["what"])}</p>' + (f'<p class="detail">{e(row["detail"])}</p>' if row.get("detail") else "") + "</li>"
            for row in resume[name]
        )
        # Work history is what most visitors came for.
        opened = " open" if name == "experience" else ""
        sections += f"<details{opened}><summary>{name.title()}</summary><ul>{rows}</ul></details>"
    return order, sections


def vcard(site: dict, resume: dict) -> str:
    first, last = site["name"].split(" ", 1)
    return "\r\n".join([
        "BEGIN:VCARD", "VERSION:3.0", f"N:{last};{first};;;", f'FN:{site["name"]}', f'TITLE:{resume["order"][0]}',
        f'EMAIL;TYPE=INTERNET:{site["links"]["email"]}', f'URL:{site["links"]["linkedin"]}',
        f'URL:{site["links"]["github"]}', "END:VCARD", "",
    ])


def _load_art(name: str) -> str:
    path = CONTENT / "art" / f"{name}.svg"
    return check_art(path.read_text(encoding="utf-8"))


def _source_link(url: str) -> str:
    if not url:
        return ""
    return f'<a class="source" href="{e(url)}" target="_blank" rel="noopener">Source on GitHub ↗</a>'


def _answers_html(answers: list[dict]) -> tuple[str, str]:
    buttons = "".join(f'<button type="button">{e(a["q"])}</button>' for a in answers)
    defs = "".join(f'<dt>{e(a["q"])}</dt><dd>{e(a["a"])}</dd>' for a in answers)
    return buttons, f'<dl class="answers">{defs}</dl>'


def _bubble(item: dict) -> str:
    return (
        f'<div class="speech"><div class="entry-head"><h2>{e(item["title"])}</h2>{_source_link(item["source"])}</div>'
        f'<p class="say" aria-live="polite">{e(item["say"])}</p></div>'
    )


def render_puzzle(projects: list[dict]) -> tuple[str, str]:
    shelf = []
    entries = []
    for i, item in enumerate(projects):
        art = _load_art(item["slug"])
        pressed = "true" if i == 0 else "false"
        count = 9 if item["finished"] else 7
        # The jigsaw shapes are drawn once, in puzzle.html.
        outlines = "".join(
            f'<use class="{"seam" if n < count else "gap"}" href="#piece-{n}"/>' for n in range(9)
        )
        shelf.append(
            f'<button type="button" aria-pressed="{pressed}">'
            f'<svg viewBox="0 0 160 90" aria-hidden="true">{art}{outlines}</svg>'
            f'<span>{e(item["title"])}</span></button>'
        )
        picture = f'pic-{e(item["slug"])}'
        slots = "".join(f'<use class="hole" href="#piece-{n}"/>' for n in range(9))
        pieces = "".join(
            f'<use class="piece fit-{n}" href="#{picture}" clip-path="url(#cut-{n})"/>'
            f'<use class="seam fit-{n}" href="#piece-{n}"/>'
            for n in range(count)
        )
        result = item["result"] if item["finished"] else "Shipping soon"
        _, dl = _answers_html(item["answers"])
        answers_attr = e(json.dumps(item["answers"], ensure_ascii=False))
        finished = "true" if item["finished"] else "false"
        entries.append(
            f'<article class="entry" data-slug="{e(item["slug"])}" data-finished="{finished}" '
            f'data-say="{e(item["say"])}" data-answers="{answers_attr}">'
            f'{_bubble(item)}'
            f'<div class="board" data-state="solved" data-pieces="{count}">'
            f'<svg viewBox="0 0 160 90" aria-hidden="true"><defs><g id="{picture}">{art}</g></defs>'
            f'{slots}{pieces}</svg></div>'
            f'<p class="result">{e(result)}</p>'
            f'{dl}'
            f'</article>'
        )
    return "".join(shelf), "".join(entries)


def render_camcorder(projects: list[dict]) -> tuple[str, str]:
    shelf = []
    entries = []
    for i, item in enumerate(projects):
        arts = [_load_art(f'{item["slug"]}-{n}') for n in (1, 2, 3)]
        pressed = "true" if i == 0 else "false"
        shelf.append(
            f'<button type="button" aria-pressed="{pressed}">'
            f'<svg viewBox="0 0 160 90" aria-hidden="true">{arts[0]}</svg>'
            f'<span>{e(item["title"])}</span></button>'
        )
        scenes = "".join(
            f'<figure class="scene">'
            f'<svg viewBox="0 0 160 90" aria-hidden="true">{arts[idx]}</svg>'
            f'<figcaption>{e(caption)}</figcaption></figure>'
            for idx, caption in enumerate(item["scenes"])
        )
        _, dl = _answers_html(item["answers"])
        answers_attr = e(json.dumps(item["answers"], ensure_ascii=False))
        entries.append(
            f'<article class="entry" data-slug="{e(item["slug"])}" '
            f'data-say="{e(item["say"])}" data-answers="{answers_attr}">'
            f'{_bubble(item)}'
            f'<div class="scenes">{scenes}</div>'
            f'{dl}'
            f'</article>'
        )
    return "".join(shelf), "".join(entries)


# ---------------------------------------------------------------- pages


def render(site: dict, songs: list[dict], resume: dict, projects: list[dict], prefix: str, current: str = "") -> str:
    """The room, with the item at `current` already open."""
    home = f'{site["name"]}, {site["role"]}'
    titles = {
        "songbook": f'Songbook | {site["name"]}',
        "contact": f'Contact | {site["name"]}',
        "about": f'About | {site["name"]}',
        "work": f'Things I\u2019ve made | {site["name"]}',
        "field-notes": f'Field notes | {site["name"]}',
    }
    title = titles.get(current, home)
    description = site["description"]

    def item(template: str, slug: str) -> str:
        attrs = f'data-view="{slug}/" data-title="{e(titles[slug])}"' + (" open" if slug == current else "")
        return (ROOT / template).read_text(encoding="utf-8").replace("{{attrs}}", attrs)

    radio = item("songbook.html", "songbook")
    radio = radio.replace("{{catalog}}", e(json.dumps(songs)))
    radio = radio.replace("{{songs}}", "".join(
        f'<li><a href="https://www.youtube.com/watch?v={e(s["youtubeId"])}">{e(s["title"])}</a> {e(s["artist"])}</li>'
        for s in songs
    ))
    made = [p for p in projects if p["shelf"] == "made"]
    notes = [p for p in projects if p["shelf"] == "field-notes"]
    puzzle_shelf, puzzle_entries = render_puzzle(made)
    cam_shelf, cam_entries = render_camcorder(notes)
    puzzle = item("puzzle.html", "work").replace("{{shelf}}", puzzle_shelf).replace("{{entries}}", puzzle_entries)
    camcorder = item("camcorder.html", "field-notes").replace("{{shelf}}", cam_shelf).replace("{{entries}}", cam_entries)

    room = (ROOT / "room.html").read_text(encoding="utf-8")
    room = room.replace("{{home}}", f'data-root="{{{{root}}}}" data-title="{e(home)}"')
    room = room.replace("{{songbook}}", radio).replace("{{letter}}", item("letter.html", "contact"))
    # The receipt borrows Kanji and the cup as they are drawn on the desk.
    kanji = re.search(r'<svg[^>]*class="buddy"[^>]*>(.*?)</svg>', room, re.S).group(1)
    # He is awake, so leave out the snoring. On the receipt he is busy too, so no sparkles.
    kanji = re.sub(r'<path class="zzz".*?/>', "", kanji)
    guide = f'<svg class="guide" viewBox="0 -12 64 49" shape-rendering="crispEdges" aria-hidden="true">{kanji}</svg>'
    kanji = kanji.replace(re.search(r"<path.*?/>", kanji).group(), "", 1)
    cup = re.search(r'<a class="cup"[^>]*>\s*<svg[^>]*>(.*?)</svg>', room, re.S).group(1)
    # Its saucer stays on the desk, and the receipt draws a longer straw.
    cup = re.sub(r'<ellipse.*?/>|<path fill="#(287875|96e2bf)".*?/>', "", cup)
    order, sections = receipt(resume)
    paper = item("receipt.html", "about").replace("{{kanji}}", kanji).replace("{{cup}}", cup)
    paper = paper.replace("{{order}}", order).replace("{{sections}}", sections)
    room = room.replace("{{receipt}}", paper)
    room = room.replace("{{puzzle}}", puzzle).replace("{{camcorder}}", camcorder)
    room = room.replace("{{kanji}}", guide)
    room = room.replace("{{name}}", e(site["name"]))
    for key in ("email", "linkedin", "resume"):
        room = room.replace("{{" + key + "}}", e(site["links"][key]))
    # Keep nested room and Kanji imports in the initial module preload list.
    scripts = "".join(
        f'<link rel="modulepreload" href="{{{{root}}}}assets/{f.relative_to(JS_BUILD).as_posix()}">'
        for f in sorted(JS_BUILD.rglob("*.js"))
    )

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(description)}">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#2b1926">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:type" content="website">
<link rel="icon" href="{{{{root}}}}favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{e(FONTS)}" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="{e(FONTS)}"></noscript>
<link rel="stylesheet" href="{{{{root}}}}styles.css">
{scripts}
<script type="module" src="{{{{root}}}}assets/main.js"></script>
</head>
<body>
<main>
{room}
</main>
</body>
</html>
"""
    return html.replace("{{root}}", prefix or "./")


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def main() -> int:
    if not JS_BUILD.exists():
        print("build/js missing: run `npx tsc` first", file=sys.stderr)
        return 1
    site = json.loads((CONTENT / "site.json").read_text(encoding="utf-8"))
    resume = json.loads((CONTENT / "resume.json").read_text(encoding="utf-8"))
    projects = check_projects(json.loads((CONTENT / "projects.json").read_text(encoding="utf-8")))
    songs = catalog()
    pages = {
        "index.html": render(site, songs, resume, projects, ""),
        "songbook/index.html": render(site, songs, resume, projects, "../", "songbook"),
        "contact/index.html": render(site, songs, resume, projects, "../", "contact"),
        "about/index.html": render(site, songs, resume, projects, "../", "about"),
        "work/index.html": render(site, songs, resume, projects, "../", "work"),
        "field-notes/index.html": render(site, songs, resume, projects, "../", "field-notes"),
        # Retired pages land on the desk.
        "404.html": render(site, songs, resume, projects, "/"),
    }

    for name, html in pages.items():
        # Placeholder copy must never reach visitors.
        if leftover := re.search(r"TODO|\{\{\w+\}\}", html):
            print(f"{name}: unfinished text {leftover.group()!r}", file=sys.stderr)
            return 1

    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(STATIC, DIST)
    shutil.copytree(JS_BUILD, DIST / "assets")
    for name, html in pages.items():
        write(DIST / name, html)
    write(DIST / "styles.css", "\n".join(f.read_text(encoding="utf-8") for f in STYLES))
    (DIST / "aetazaz-siddiqi.vcf").write_bytes(vcard(site, resume).encode())
    # GitHub Pages: skip Jekyll; set the custom domain once there is one.
    write(DIST / ".nojekyll", "")
    if site.get("custom_domain"):
        write(DIST / "CNAME", site["custom_domain"] + "\n")
    print(f"Built {len(pages)} pages into {DIST.name}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
