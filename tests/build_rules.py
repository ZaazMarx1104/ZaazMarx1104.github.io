"""Build-time art/project validation and hidden projects staying out of dist."""

import copy
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import build  # noqa: E402

SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90">'
SVG_CLOSE = "</svg>"


def valid_svg(body, open_tag=SVG_OPEN):
    return open_tag + body + SVG_CLOSE


def reject(fn, value, label):
    try:
        fn(value)
    except ValueError:
        return
    except Exception as error:  # noqa: BLE001
        raise AssertionError(f"{label}: raised {type(error).__name__}, not ValueError: {error}")
    raise AssertionError(f"{label}: was accepted")


def check_art():
    assert hasattr(build, "check_art"), "build.py has no check_art()"
    inner = build.check_art(
        valid_svg(
            '<g class="bob" transform="translate(1 2)">'
            '<path d="M0 0L10 10Z" fill="#abc"/>'
            '<path d="M0 0" fill="#11223344" class="glow"/>'
            "</g>"
        )
    )
    assert isinstance(inner, str) and inner.strip(), f"check_art returned {inner!r}"
    assert "M0 0L10 10Z" in inner, f"check_art dropped the drawing: {inner!r}"
    assert "viewBox" not in inner, f"check_art did not strip the outer svg: {inner!r}"

    # xmlns is optional; class and 3, 6 and 8 digit hex fills are allowed.
    build.check_art('<svg viewBox="0 0 160 90"><path d="M0 0" fill="#a1b2c3"/></svg>')
    build.check_art(valid_svg('<g class="glow"><path d="M0 0" fill="#12345678"/></g>'))
    build.check_art(valid_svg('<path d="M0 0" fill="#abcdef"/>'))
    build.check_art(valid_svg('<g transform="rotate(45 80 45)"><path d="M0 0" fill="#fff"/></g>'))

    bad = {
        "script": valid_svg("<script>alert(1)</script>"),
        "image": valid_svg('<image href="x"/>'),
        "use": valid_svg('<use href="#x"/>'),
        "foreignObject": valid_svg("<foreignObject><div>hi</div></foreignObject>"),
        "style": valid_svg("<style>path{fill:red}</style>"),
        "href attribute": valid_svg('<path href="#x" d="M0 0"/>'),
        "onload attribute": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" onload="alert(1)"><path d="M0 0"/></svg>',
        "url fill": valid_svg('<path d="M0 0" fill="url(#x)"/>'),
        "named fill": valid_svg('<path d="M0 0" fill="red"/>'),
        "short fill": valid_svg('<path d="M0 0" fill="#12"/>'),
        "long fill": valid_svg('<path d="M0 0" fill="#123456789"/>'),
        "bad class": valid_svg('<g class="spin"><path d="M0 0"/></g>'),
        "rect element": valid_svg('<rect width="1" height="1"/>'),
        "doctype": '<!DOCTYPE svg>' + valid_svg('<path d="M0 0"/>'),
        "wrong viewBox": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M0 0"/></svg>',
        "missing viewBox": '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>',
        "malformed xml": '<svg viewBox="0 0 160 90"><path d="M0 0"></svg>',
    }
    for label, text in bad.items():
        reject(build.check_art, text, f"check_art {label}")


def made(slug="made-one", **overrides):
    item = {
        "slug": slug,
        "shelf": "made",
        "title": "Made One",
        "say": "An explanation.",
        "answers": [{"q": "What is it?", "a": "A thing.", "words": ["what", "thing"]}],
        "source": "",
        "result": "It works",
        "finished": True,
    }
    item.update(overrides)
    return item


def tape(slug="tape-one", **overrides):
    item = {
        "slug": slug,
        "shelf": "field-notes",
        "title": "Tape One",
        "say": "A tape.",
        "answers": [{"q": "What is it?", "a": "A tape.", "words": ["what", "tape"]}],
        "source": "https://github.com/ZaazMarx1104/Tape",
        "scenes": ["Scene one.", "Scene two.", "Scene three."],
    }
    item.update(overrides)
    return item


def hidden(slug="hidden-one", **overrides):
    item = {
        "slug": slug,
        "shelf": "hidden",
        "title": "Hidden One",
        "say": "Not shown.",
        "answers": [{"q": "What is it?", "a": "Hidden.", "words": ["what", "hidden"]}],
        "source": "",
    }
    item.update(overrides)
    return item


def check_projects():
    assert hasattr(build, "check_projects"), "build.py has no check_projects()"
    projects = [made(), tape(), hidden()]
    result = build.check_projects({"projects": projects})
    assert isinstance(result, list), f"check_projects returned {type(result).__name__}"
    slugs = [item["slug"] for item in result]
    assert slugs == ["made-one", "tape-one"], f"check_projects visible order/exclusion: {slugs}"
    assert all(item["shelf"] != "hidden" for item in result)

    def bad(label, mutate):
        data = {"projects": [made(), tape(), hidden()]}
        mutate(data["projects"])
        reject(build.check_projects, data, f"check_projects {label}")

    bad("duplicate slug", lambda p: p.append(made("made-one")))
    bad("duplicate hidden slug", lambda p: p.append(hidden("made-one")))
    bad("parent slug", lambda p: p[0].update(slug="../x"))
    bad("uppercase slug", lambda p: p[0].update(slug="MadeOne"))
    bad("space in slug", lambda p: p[0].update(slug="made one"))
    bad("underscore slug", lambda p: p[0].update(slug="made_one"))
    bad("unknown shelf", lambda p: p[0].update(shelf="work"))
    bad("empty shelf", lambda p: p[0].update(shelf=""))
    bad("source another site", lambda p: p[0].update(source="https://evil.example/x"))
    bad("source on http", lambda p: p[0].update(source="http://github.com/ZaazMarx1104/x"))
    bad("source another account", lambda p: p[0].update(source="https://github.com/other/x"))
    bad("hidden source another site", lambda p: p[2].update(source="https://evil.example/x"))
    bad("two scenes", lambda p: p[1].update(scenes=["One.", "Two."]))
    bad("four scenes", lambda p: p[1].update(scenes=["One.", "Two.", "Three.", "Four."]))
    bad("no scenes", lambda p: p[1].pop("scenes"))
    bad("no result", lambda p: p[0].pop("result"))
    bad("no finished", lambda p: p[0].pop("finished"))


def check_hidden_build():
    project = hidden("hidden-marker", title="Hidden Marker Title", say="Hidden marker explanation.")
    with tempfile.TemporaryDirectory() as tmp:
        site = Path(tmp) / "site"

        def ignore(directory, names):
            return {
                n
                for n in names
                if n in {".git", "node_modules", "__pycache__", "dist-video", "dist-songbook"}
            }

        shutil.copytree(ROOT, site, ignore=ignore)
        data_path = site / "content" / "projects.json"
        data = json.loads(data_path.read_text(encoding="utf-8"))
        data["projects"].append(project)
        data_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        art = site / "content" / "art" / "hidden-marker.svg"
        art.write_text(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90">'
            '<path d="M0 0h160v90H0z" fill="#123"/></svg>',
            encoding="utf-8",
        )
        done = subprocess.run(
            [sys.executable, "build.py"],
            cwd=site,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        assert done.returncode == 0, f"build.py failed with a hidden project:\n{done.stdout}"
        dist = site / "dist"
        work_page = dist / "work" / "index.html"
        assert work_page.exists(), "build did not produce dist/work/index.html"
        html = work_page.read_text(encoding="utf-8")
        assert "Oracle" in html, "dist/work/index.html does not contain the visible projects"
        for file in dist.rglob("*"):
            rel = file.relative_to(dist).as_posix()
            assert "hidden-marker" not in rel, f"hidden project file leaked: {rel}"
            if file.is_file():
                content = file.read_bytes()
                assert b"Hidden Marker Title" not in content, f"hidden title leaked in {rel}"
                assert b"hidden-marker" not in content, f"hidden slug leaked in {rel}"


def check(base):
    check_art()
    print("check_art passed", flush=True)
    check_projects()
    print("check_projects passed", flush=True)
    check_hidden_build()
    print("hidden build passed", flush=True)


if __name__ == "__main__":
    check(sys.argv[1])
