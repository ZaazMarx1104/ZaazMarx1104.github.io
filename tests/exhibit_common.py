"""Shared data and helpers for the exhibit tests (no main block)."""

import json
from pathlib import Path

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parent.parent

WORK = {
    "link": "a.puzzle-link",
    "name": "Things I\u2019ve made",
    "path": "work/",
    "dialog": "#puzzle",
    "view": "work/",
    "title": "Things I\u2019ve made | Aetazaz Siddiqi",
    "shelf": "made",
    "shelf_name": "All projects",
}

FIELD_NOTES = {
    "link": "a.camcorder-link",
    "name": "Field notes",
    "path": "field-notes/",
    "dialog": "#camcorder",
    "view": "field-notes/",
    "title": "Field notes | Aetazaz Siddiqi",
    "shelf": "field-notes",
    "shelf_name": "All tapes",
}


def all_projects():
    data = json.loads((ROOT / "content" / "projects.json").read_text(encoding="utf-8"))
    return data["projects"]


def shelf_items(kind):
    return [p for p in all_projects() if p["shelf"] == kind]


def base_url(path):
    return path.rstrip("/") + "/"


def block_outside(page):
    page.route("https://**/*", lambda route: route.abort())


def chosen_entry(dialog, slug):
    return dialog.locator(f'.entry[data-slug="{slug}"]')


def visible_form(dialog):
    form = dialog.locator("form.ask-item:visible")
    expect(form).to_have_count(1)
    return form


def assert_source(entry, item):
    link = entry.locator("a.source")
    if item.get("source"):
        expect(link).to_have_count(1)
        expect(link).to_be_visible()
        expect(link).to_have_attribute("href", item["source"])
        expect(link).to_have_attribute("target", "_blank")
        assert "noopener" in (link.get_attribute("rel") or "").split()
    else:
        expect(link).to_have_count(0)


def assert_no_horizontal_scroll(page):
    overflow = page.evaluate(
        "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
    )
    assert overflow <= 0, f"page scrolls sideways by {overflow}px"


def send_question(form, text):
    field = form.get_by_role("textbox", name="Ask Kanji")
    field.fill(text)
    form.get_by_role("button", name="Send question").click()
