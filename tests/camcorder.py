"""The camcorder dialog: scenes, captions, controls, pausing and reduced motion."""

import shutil
import sys

from playwright.sync_api import expect, sync_playwright

from exhibit_common import FIELD_NOTES, block_outside, shelf_items, send_question, visible_form

EPOCH = "2027-01-01T00:00:00Z"
PAUSED = "2027-01-01T00:01:00Z"


def open_camcorder(browser, base, reduced=False):
    options = {"reduced_motion": "reduce"} if reduced else {}
    page = browser.new_page(**options)
    block_outside(page)
    page.clock.install(time=EPOCH)
    page.goto(base)
    skip = page.locator(".skip")
    if skip.count() and skip.is_visible():
        skip.click()
    page.clock.pause_at(PAUSED)
    link = page.locator(FIELD_NOTES["link"])
    expect(link).to_be_visible(timeout=3000)
    link.click()
    dialog = page.locator(FIELD_NOTES["dialog"])
    expect(dialog).to_be_visible()
    return page, dialog


def say(dialog):
    return dialog.locator(".entry:visible .say")


def count(dialog):
    visible = dialog.locator(".scene-count:visible")
    if visible.count():
        return visible.first
    return dialog.locator(".scene-count").first


def button(dialog, name):
    return dialog.get_by_role("button", name=name, exact=True)


def assert_scenes_data(dialog, items):
    entries = dialog.locator(".entry")
    expect(entries).to_have_count(len(items))
    for i, item in enumerate(items):
        entry = entries.nth(i)
        scenes = entry.locator(".scene")
        expect(scenes).to_have_count(3)
        for j, caption in enumerate(item["scenes"]):
            expect(scenes.nth(j)).to_contain_text(caption)


def check_timeline(browser, base):
    items = shelf_items(FIELD_NOTES["shelf"])
    first = items[0]
    page, dialog = open_camcorder(browser, base)
    assert_scenes_data(dialog, items)
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(first["scenes"][0])
    expect(button(dialog, "Pause")).to_be_visible()
    expect(button(dialog, "Previous scene")).to_be_disabled()

    page.clock.run_for(6900)
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(first["scenes"][0])
    page.clock.run_for(200)
    expect(count(dialog)).to_have_text("2/3")
    expect(say(dialog)).to_have_text(first["scenes"][1])
    expect(dialog.get_by_text(first["say"], exact=True)).to_be_visible()
    page.clock.run_for(6800)
    expect(count(dialog)).to_have_text("2/3")
    page.clock.run_for(200)
    expect(count(dialog)).to_have_text("3/3")
    expect(say(dialog)).to_have_text(first["scenes"][2])
    page.clock.run_for(6800)
    expect(count(dialog)).to_have_text("3/3")
    page.clock.run_for(200)
    expect(count(dialog)).to_have_text("3/3")
    expect(button(dialog, "Play")).to_be_visible()
    page.clock.run_for(20000)
    expect(count(dialog)).to_have_text("3/3")
    expect(say(dialog)).to_have_text(first["scenes"][2])

    # Play starts again from scene 1.
    button(dialog, "Play").click()
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(first["scenes"][0])
    expect(button(dialog, "Pause")).to_be_visible()
    page.clock.run_for(7200)
    expect(count(dialog)).to_have_text("2/3")
    expect(say(dialog)).to_have_text(first["scenes"][1])

    # Choosing another tape starts that tape at scene 1.
    dialog.locator(".shelf-row button").nth(1).click()
    second = items[1]
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(second["scenes"][0])
    expect(button(dialog, "Pause")).to_be_visible()
    page.clock.run_for(7200)
    expect(count(dialog)).to_have_text("2/3")
    expect(say(dialog)).to_have_text(second["scenes"][1])
    page.close()


def check_pause(browser, base):
    items = shelf_items(FIELD_NOTES["shelf"])
    first = items[0]
    page, dialog = open_camcorder(browser, base)
    button(dialog, "Pause").click()
    expect(button(dialog, "Play")).to_be_visible()
    page.clock.run_for(20000)
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(first["scenes"][0])
    button(dialog, "Play").click()
    expect(button(dialog, "Pause")).to_be_visible()
    page.clock.run_for(7200)
    expect(count(dialog)).to_have_text("2/3")
    expect(say(dialog)).to_have_text(first["scenes"][1])
    page.close()


def check_asking(browser, base):
    items = shelf_items(FIELD_NOTES["shelf"])
    first = items[0]
    page, dialog = open_camcorder(browser, base)
    form = visible_form(dialog)
    answer = first["answers"][0]
    word = next(w for w in answer["words"] if w.isalpha() and len(w) > 2)
    send_question(form, word)
    expect(say(dialog)).to_contain_text(answer["a"])
    expect(button(dialog, "Play")).to_be_visible()
    page.clock.run_for(20000)
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_contain_text(answer["a"])
    # Play after a question restores the current caption and continues.
    button(dialog, "Play").click()
    expect(button(dialog, "Pause")).to_be_visible()
    expect(say(dialog)).to_have_text(first["scenes"][0])
    page.clock.run_for(7200)
    expect(count(dialog)).to_have_text("2/3")
    expect(say(dialog)).to_have_text(first["scenes"][1])

    # Question buttons pause too.
    dialog.locator(".questions button:visible").nth(0).click()
    expect(button(dialog, "Play")).to_be_visible()
    page.clock.run_for(20000)
    expect(count(dialog)).to_have_text("2/3")
    button(dialog, "Play").click()
    expect(say(dialog)).to_have_text(first["scenes"][1])
    page.close()


def check_closing(browser, base):
    items = shelf_items(FIELD_NOTES["shelf"])
    first = items[0]
    page, dialog = open_camcorder(browser, base)
    page.clock.run_for(7200)
    expect(count(dialog)).to_have_text("2/3")
    dialog.locator("a.desk-return:visible").click()
    expect(dialog).to_be_hidden()
    page.clock.run_for(30000)
    expect(count(dialog)).to_have_text("2/3")
    page.locator(FIELD_NOTES["link"]).click()
    expect(dialog).to_be_visible()
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(first["scenes"][0])
    page.close()


def check_hidden_tab(browser, base):
    items = shelf_items(FIELD_NOTES["shelf"])
    first = items[0]
    page, dialog = open_camcorder(browser, base)
    page.evaluate(
        """() => {
          Object.defineProperty(document, 'hidden', {configurable: true, get: () => true});
          Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'});
          document.dispatchEvent(new Event('visibilitychange'));
        }"""
    )
    page.clock.run_for(30000)
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(first["scenes"][0])
    expect(button(dialog, "Play")).to_be_visible()
    page.close()


def check_reduced_motion(browser, base):
    items = shelf_items(FIELD_NOTES["shelf"])
    first = items[0]
    page, dialog = open_camcorder(browser, base, reduced=True)
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(first["scenes"][0])
    expect(button(dialog, "Play")).to_be_visible()
    expect(button(dialog, "Previous scene")).to_be_disabled()
    page.clock.run_for(30000)
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(first["scenes"][0])

    # The controls still step without motion, and stop at the ends.
    button(dialog, "Next scene").click()
    expect(count(dialog)).to_have_text("2/3")
    expect(say(dialog)).to_have_text(first["scenes"][1])
    button(dialog, "Next scene").click()
    expect(count(dialog)).to_have_text("3/3")
    expect(say(dialog)).to_have_text(first["scenes"][2])
    expect(button(dialog, "Next scene")).to_be_disabled()
    expect(button(dialog, "Play")).to_be_visible()
    button(dialog, "Previous scene").click()
    expect(count(dialog)).to_have_text("2/3")
    expect(say(dialog)).to_have_text(first["scenes"][1])
    button(dialog, "Previous scene").click()
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(first["scenes"][0])
    expect(button(dialog, "Previous scene")).to_be_disabled()

    dialog.locator(".shelf-row button").nth(1).click()
    expect(count(dialog)).to_have_text("1/3")
    expect(say(dialog)).to_have_text(items[1]["scenes"][0])
    expect(button(dialog, "Play")).to_be_visible()
    page.close()


def check(base):
    base = base.rstrip("/") + "/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        check_timeline(browser, base)
        print("camcorder timeline passed", flush=True)
        check_pause(browser, base)
        print("camcorder pause passed", flush=True)
        check_asking(browser, base)
        print("camcorder asking passed", flush=True)
        check_closing(browser, base)
        print("camcorder closing passed", flush=True)
        check_hidden_tab(browser, base)
        print("camcorder hidden tab passed", flush=True)
        check_reduced_motion(browser, base)
        print("camcorder reduced motion passed", flush=True)
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
