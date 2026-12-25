"""Build the static site into dist/.

The site is one room. Each desk item has an address that serves the same room
with that item already open, so a direct visit never shows another page first. Run after `npx tsc`. Standard library only.
"""

from __future__ import annotations

import json
import re
import shutil
import sys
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
STYLES = [STATIC / "styles.css", ROOT / "room.css", ROOT / "songbook.css", ROOT / "letter.css"]


def e(value: str) -> str:
    return escape(value, quote=True)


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


# ---------------------------------------------------------------- pages


def render(site: dict, songs: list[dict], prefix: str, current: str = "") -> str:
    """The room, with the item at `current` already open."""
    home = f'{site["name"]}, {site["role"]}'
    titles = {"songbook": f'Songbook | {site["name"]}', "contact": f'Contact | {site["name"]}'}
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
    room = (ROOT / "room.html").read_text(encoding="utf-8")
    room = room.replace("{{home}}", f'data-root="{{{{root}}}}" data-title="{e(home)}"')
    room = room.replace("{{songbook}}", radio).replace("{{letter}}", item("letter.html", "contact"))
    room = room.replace("{{name}}", e(site["name"]))
    for key in ("email", "linkedin"):
        room = room.replace("{{" + key + "}}", e(site["links"][key]))
    scripts = "".join(
        f'<link rel="modulepreload" href="{{{{root}}}}assets/{f.name}">' for f in sorted(JS_BUILD.glob("*.js"))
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
    songs = catalog()
    pages = {
        "index.html": render(site, songs, ""),
        "songbook/index.html": render(site, songs, "../", "songbook"),
        "contact/index.html": render(site, songs, "../", "contact"),
        # Retired pages land on the desk.
        "404.html": render(site, songs, "/"),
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
    # GitHub Pages: skip Jekyll; set the custom domain once there is one.
    write(DIST / ".nojekyll", "")
    if site.get("custom_domain"):
        write(DIST / "CNAME", site["custom_domain"] + "\n")
    print(f"Built {len(pages)} pages into {DIST.name}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
