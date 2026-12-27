"""Exhibit dialogs: routing, no-JS content, shelves and questions."""

import shutil
import sys

from playwright.sync_api import expect, sync_playwright

from exhibit_common import (
    FIELD_NOTES,
    WORK,
    assert_no_horizontal_scroll,
    assert_source,
    block_outside,
    chosen_entry,
    shelf_items,
    send_question,
    visible_form,
)

FALLBACK = "I don\u2019t know that one. Try one of the questions here!"


def open_exhibit(browser, base, cfg, **kwargs):
    page = browser.new_page(reduced_motion="reduce", **kwargs)
    block_outside(page)
    page.goto(base + cfg["path"])
    dialog = page.locator(cfg["dialog"] + f'[data-view="{cfg["view"]}"]')
    expect(dialog).to_be_visible()
    return page, dialog


def check_navigation(browser, base, cfg):
    page = browser.new_page(reduced_motion="reduce")
    block_outside(page)
    page.goto(base)
    link = page.locator(cfg["link"])
    expect(link).to_be_visible()
    expect(link).to_have_accessible_name(cfg["name"])
    dialog = page.locator(cfg["dialog"])

    for way in ("desk-return", "Escape", "Back", "outside"):
        link.click()
        expect(page).to_have_url(base + cfg["path"])
        expect(page).to_have_title(cfg["title"])
        expect(dialog).to_have_attribute("data-view", cfg["view"])
        expect(dialog).to_be_visible()
        if way == "desk-return":
            dialog.locator("a.desk-return:visible").click()
        elif way == "Escape":
            page.keyboard.press("Escape")
        elif way == "Back":
            page.go_back()
        else:
            page.mouse.click(1, 1)
        expect(dialog).to_be_hidden()
        expect(page).to_have_url(base)
        expect(link).to_be_focused()
    page.close()

    page = browser.new_page(reduced_motion="reduce")
    block_outside(page)
    page.goto(base + cfg["path"])
    dialog = page.locator(cfg["dialog"])
    expect(dialog).to_have_attribute("data-view", cfg["view"])
    expect(dialog).to_be_visible()
    expect(page).to_have_title(cfg["title"])
    page.close()


def check_no_js(browser, base, cfg):
    items = shelf_items(cfg["shelf"])
    page = browser.new_page(java_script_enabled=False)
    block_outside(page)
    page.goto(base + cfg["path"])
    dialog = page.locator(cfg["dialog"])
    expect(dialog).to_be_visible()
    entries = dialog.locator(".entry")
    expect(entries).to_have_count(len(items))
    for i, item in enumerate(items):
        entry = entries.nth(i)
        expect(entry).to_have_attribute("data-slug", item["slug"])
        expect(entry).to_be_visible()
        expect(entry.locator("h2")).to_have_text(item["title"])
        expect(entry.locator(".say")).to_be_visible()
        expect(entry.locator(".say")).to_contain_text(item["say"])
        assert entry.locator("svg, img").count() >= 1, f"no picture for {item['slug']}"
        answers = item["answers"]
        dts = entry.locator("dl.answers dt")
        dds = entry.locator("dl.answers dd")
        expect(dts).to_have_count(len(answers))
        expect(dds).to_have_count(len(answers))
        for j, answer in enumerate(answers):
            expect(dts.nth(j)).to_be_visible()
            expect(dts.nth(j)).to_have_text(answer["q"])
            expect(dds.nth(j)).to_be_visible()
            expect(dds.nth(j)).to_have_text(answer["a"])
        assert_source(entry, item)
        if cfg is WORK:
            expect(entry.locator(".result")).to_be_visible()
            expect(entry.locator(".result")).to_contain_text(item["result"])
        else:
            scenes = entry.locator(".scene")
            expect(scenes).to_have_count(3)
            for j, caption in enumerate(item["scenes"]):
                expect(scenes.nth(j)).to_be_visible()
                expect(scenes.nth(j)).to_contain_text(caption)
    # JavaScript-only controls must not be shown.
    expect(dialog.locator(".shelf-row")).to_be_hidden()
    expect(dialog.locator(".questions")).to_be_hidden()
    expect(dialog.locator("form.ask-item")).to_be_hidden()
    if cfg is WORK:
        expect(dialog.get_by_role("button", name="Solve again")).to_be_hidden()
    else:
        for name in ("Previous scene", "Next scene", "Play", "Pause"):
            expect(dialog.get_by_role("button", name=name)).to_be_hidden()
    page.close()


def check_shelf(browser, base, cfg):
    items = shelf_items(cfg["shelf"])
    page, dialog = open_exhibit(browser, base, cfg)
    entries = dialog.locator(".entry")
    expect(entries).to_have_count(len(items))
    for i, item in enumerate(items):
        expect(entries.nth(i)).to_have_attribute("data-slug", item["slug"])

    row = dialog.locator(".shelf-row")
    expect(row).to_be_visible()
    expect(row).to_have_attribute("role", "group")
    expect(row).to_have_accessible_name(cfg["shelf_name"])
    buttons = row.locator("button")
    expect(buttons).to_have_count(len(items))

    def assert_chosen(index):
        item = items[index]
        for j in range(len(items)):
            expect(buttons.nth(j)).to_have_attribute(
                "aria-pressed", "true" if j == index else "false"
            )
            if j == index:
                expect(entries.nth(j)).to_be_visible()
            else:
                expect(entries.nth(j)).to_be_hidden()
        entry = chosen_entry(dialog, item["slug"])
        expect(entry.locator("h2")).to_have_text(item["title"])
        expected = item["say"] if cfg is WORK else item["scenes"][0]
        expect(entry.locator(".say")).to_contain_text(expected)
        if cfg is FIELD_NOTES:
            expect(entry.get_by_text(item["say"], exact=True)).to_be_visible()
        assert_source(entry, item)

    assert_chosen(0)
    for i, item in enumerate(items):
        button = buttons.nth(i)
        expect(button).to_contain_text(item["title"])
        assert button.locator("svg, img").count() >= 1, f"no picture on {item['slug']} shelf button"
        button.click()
        assert_chosen(i)

    # The chosen item survives closing and reopening the dialog.
    last = len(items) - 1
    buttons.nth(last).click()
    assert_chosen(last)
    dialog.locator("a.desk-return:visible").click()
    expect(dialog).to_be_hidden()
    page.locator(cfg["link"]).click()
    expect(dialog).to_be_visible()
    assert_chosen(last)
    page.close()


def check_shelf_keys(browser, base):
    items = shelf_items(WORK["shelf"])
    page, dialog = open_exhibit(browser, base, WORK, viewport={"width": 390, "height": 844})
    row = dialog.locator(".shelf-row")
    buttons = row.locator("button")
    expect(buttons).to_have_count(len(items))
    expect(buttons.nth(0)).to_have_attribute("aria-pressed", "true")

    def shelf_scrolls():
        return row.evaluate(
            """row => {
              if (row.scrollWidth > row.clientWidth) return true;
              let p = row.parentElement;
              while (p && p !== document.body) {
                const s = getComputedStyle(p);
                if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) return true;
                p = p.parentElement;
              }
              return false;
            }"""
        )

    assert shelf_scrolls(), "the project shelf does not scroll sideways when it does not fit"

    def in_shelf_view(btn):
        return btn.evaluate(
            """el => {
              let p = el.parentElement;
              while (p && p !== document.body) {
                const s = getComputedStyle(p);
                if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) {
                  const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
                  return a.left >= b.left - 2 && a.right <= b.right + 2;
                }
                p = p.parentElement;
              }
              const a = el.getBoundingClientRect();
              return a.left >= -2 && a.right <= innerWidth + 2;
            }"""
        )

    buttons.first.focus()
    buttons.first.press("End")
    expect(buttons.last).to_be_focused()
    page.wait_for_function(
        """el => {
          let p = el.parentElement;
          while (p && p !== document.body) {
            const s = getComputedStyle(p);
            if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) {
              const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
              return a.left >= b.left - 2 && a.right <= b.right + 2;
            }
            p = p.parentElement;
          }
          const a = el.getBoundingClientRect();
          return a.left >= -2 && a.right <= innerWidth + 2;
        }""",
        arg=buttons.last.element_handle(),
        timeout=2000,
    )
    assert in_shelf_view(buttons.last)
    expect(buttons.nth(0)).to_have_attribute("aria-pressed", "true")
    expect(chosen_entry(dialog, items[0]["slug"])).to_be_visible()

    buttons.last.press("Home")
    expect(buttons.first).to_be_focused()
    buttons.first.press("ArrowRight")
    expect(buttons.nth(1)).to_be_focused()
    expect(buttons.nth(0)).to_have_attribute("aria-pressed", "true")
    expect(chosen_entry(dialog, items[0]["slug"])).to_be_visible()
    buttons.nth(1).press("ArrowLeft")
    expect(buttons.first).to_be_focused()
    expect(buttons.nth(0)).to_have_attribute("aria-pressed", "true")

    buttons.nth(1).focus()
    buttons.nth(1).press("Enter")
    expect(buttons.nth(1)).to_have_attribute("aria-pressed", "true")
    expect(chosen_entry(dialog, items[1]["slug"])).to_be_visible()
    buttons.nth(2).focus()
    buttons.nth(2).press("Space")
    expect(buttons.nth(2)).to_have_attribute("aria-pressed", "true")
    expect(chosen_entry(dialog, items[2]["slug"])).to_be_visible()
    page.close()


def check_questions(browser, base, cfg):
    items = shelf_items(cfg["shelf"])
    page, dialog = open_exhibit(browser, base, cfg)
    item = items[0]
    entry = chosen_entry(dialog, item["slug"])
    say = entry.locator(".say")
    expect(say).to_have_attribute("aria-live", "polite")
    form = visible_form(dialog)
    field = form.get_by_role("textbox", name="Ask Kanji")
    expect(field).to_have_attribute("maxlength", "240")
    expect(form.get_by_role("button", name="Send question")).to_be_visible()

    # The question buttons echo the answers in order.
    questions = dialog.locator(".questions button:visible")
    expect(questions).to_have_count(len(item["answers"]))
    for i, answer in enumerate(item["answers"]):
        expect(questions.nth(i)).to_have_text(answer["q"])
        questions.nth(i).click()
        expect(say).to_contain_text(answer["q"])
        expect(say).to_contain_text(answer["a"])

    # Choosing the item again restores its introduction.
    restored = item["say"] if cfg is WORK else item["scenes"][0]
    dialog.locator(".shelf-row button").nth(0).click()
    expect(say).to_contain_text(restored)

    # A typed question matches a whole word, ignoring case.
    answers = {a["q"]: a["a"] for a in item["answers"]}
    first = item["answers"][0]
    word = next(w for w in first["words"] if w.isalpha() and len(w) > 2)
    send_question(form, word.upper() + "?")
    expect(say).to_contain_text(first["a"])
    expect(field).to_have_value("")

    # A word with extra letters is not a whole-word match.
    send_question(form, word + "zz")
    expect(say).to_have_text(FALLBACK)
    expect(field).to_have_value("")

    # Blank questions do nothing.
    before = say.inner_text()
    send_question(form, "")
    expect(say).to_have_text(before)
    send_question(form, "   ")
    expect(say).to_have_text(before)

    # Typed markup stays text.
    alerts = []
    page.on("dialog", lambda d: (alerts.append(d.message), d.dismiss()))
    send_question(form, "<img src=x onerror=alert(1)>")
    page.wait_for_timeout(150)
    assert not alerts, alerts
    assert page.locator(".say img, img[src='x']").count() == 0
    assert page.locator(".say").first.evaluate("el => !el.querySelector('img')")

    # A typed answer does not survive switching items.
    dialog.locator(".shelf-row button").nth(1).click()
    other = items[1]
    expect(say).to_be_hidden()
    other_entry = chosen_entry(dialog, other["slug"])
    other_say = other["say"] if cfg is WORK else other["scenes"][0]
    expect(other_entry.locator(".say")).to_contain_text(other_say)
    page.close()


def check(base):
    base = base.rstrip("/") + "/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for cfg in (WORK, FIELD_NOTES):
            check_navigation(browser, base, cfg)
            print(cfg["path"], "navigation passed", flush=True)
            check_no_js(browser, base, cfg)
            print(cfg["path"], "no-JS passed", flush=True)
            check_shelf(browser, base, cfg)
            print(cfg["path"], "shelf passed", flush=True)
            check_questions(browser, base, cfg)
            print(cfg["path"], "questions passed", flush=True)
        check_shelf_keys(browser, base)
        print("shelf keys passed", flush=True)
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
