"""Dialog layout, viewports, breakpoints and desk item overlap."""

import shutil
import sys

from playwright.sync_api import expect, sync_playwright

from exhibit_common import (
    FIELD_NOTES,
    WORK,
    assert_no_horizontal_scroll,
    block_outside,
    visible_form,
)

SIZES = [(320, 568), (390, 844), (768, 1024), (844, 390), (1440, 900)]
ASK_IN_VIEW = {(390, 844), (844, 390), (768, 1024), (1440, 900)}


def overlaps(a, b):
    width = min(a["x"] + a["width"], b["x"] + b["width"]) - max(a["x"], b["x"])
    height = min(a["y"] + a["height"], b["y"] + b["height"]) - max(a["y"], b["y"])
    return width > 0.5 and height > 0.5


def check_desk(browser, base, width, height):
    page = browser.new_page(
        viewport={"width": width, "height": height}, reduced_motion="reduce"
    )
    block_outside(page)
    page.goto(base)
    expect(page.locator(WORK["link"])).to_be_visible()
    expect(page.locator(FIELD_NOTES["link"])).to_be_visible()
    assert_no_horizontal_scroll(page)
    selectors = [WORK["link"], FIELD_NOTES["link"], ".tape", ".letter-link", ".cup"]
    boxes = []
    for selector in selectors:
        locator = page.locator(selector)
        for i in range(locator.count()):
            el = locator.nth(i)
            if el.is_visible():
                box = el.bounding_box()
                if box and box["width"] > 0 and box["height"] > 0:
                    boxes.append((selector, box))
    new_boxes = [(s, b) for s, b in boxes if s in (WORK["link"], FIELD_NOTES["link"])]
    assert len(new_boxes) == 2, f"desk items not visible at {width}x{height}: {new_boxes}"
    for i, (s1, b1) in enumerate(new_boxes):
        for s2, b2 in boxes:
            if (s1, b1) == (s2, b2):
                continue
            assert not overlaps(b1, b2), (
                f"{s1} overlaps {s2} at {width}x{height}: {b1} vs {b2}"
            )
        for s2, b2 in new_boxes[i + 1:]:
            assert not overlaps(b1, b2), f"{s1} overlaps {s2} at {width}x{height}"
    page.close()


def check_dialog(browser, base, cfg, width, height):
    page = browser.new_page(
        viewport={"width": width, "height": height}, reduced_motion="reduce"
    )
    block_outside(page)
    page.goto(base + cfg["path"])
    dialog = page.locator(cfg["dialog"])
    expect(dialog).to_be_visible()
    assert_no_horizontal_scroll(page)
    assert dialog.evaluate("e => e.scrollWidth <= e.clientWidth"), (
        f"{cfg['dialog']} scrolls sideways at {width}x{height}"
    )
    expected = "stacked" if width / height <= 1.2 else "columns"
    got = orientation(dialog)
    assert got == expected, (
        f"{cfg['path']} at {width}x{height}: expected {expected} layout, got {got}"
    )
    if (width, height) in ASK_IN_VIEW:
        form = visible_form(dialog)
        box = form.bounding_box()
        assert box is not None, f"ask box has no box at {width}x{height}"
        assert box["x"] >= -1 and box["y"] >= -1, f"ask box clipped at top/left at {width}x{height}: {box}"
        assert box["x"] + box["width"] <= width + 1, f"ask box clipped at right at {width}x{height}: {box}"
        assert box["y"] + box["height"] <= height + 1, f"ask box below viewport at {width}x{height}: {box}"
    page.close()


def orientation(dialog):
    shelf = dialog.locator(".shelf-row").bounding_box()
    entry = dialog.locator(".entry:visible").bounding_box()
    assert shelf and entry, "shelf or entry has no box"
    if shelf["y"] + shelf["height"] <= entry["y"] + 2:
        return "stacked"
    if entry["y"] + entry["height"] <= shelf["y"] + 2:
        return "stacked"
    if shelf["x"] + shelf["width"] <= entry["x"] + 2:
        return "columns"
    if entry["x"] + entry["width"] <= shelf["x"] + 2:
        return "columns"
    return "overlap"


def check_breakpoints(browser, base, cfg):
    for width, height, expected in [
        (800, 900, "stacked"),   # wide, but max-aspect-ratio 6/5 is one column
        (800, 600, "columns"),   # same width, landscape is two columns
        (700, 600, "stacked"),   # 700/600 is under 6/5
        (700, 550, "columns"),   # 700/550 is over 6/5, same width
        (800, 500, "columns"),   # landscape with max-height 540px
    ]:
        page = browser.new_page(
            viewport={"width": width, "height": height}, reduced_motion="reduce"
        )
        block_outside(page)
        page.goto(base + cfg["path"])
        dialog = page.locator(cfg["dialog"])
        expect(dialog).to_be_visible()
        got = orientation(dialog)
        assert got == expected, (
            f"{cfg['path']} at {width}x{height}: expected {expected} layout, got {got}"
        )
        assert_no_horizontal_scroll(page)
        page.close()


def check(base):
    base = base.rstrip("/") + "/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for width, height in SIZES:
            check_desk(browser, base, width, height)
            check_dialog(browser, base, WORK, width, height)
            check_dialog(browser, base, FIELD_NOTES, width, height)
            print(f"{width}x{height} passed", flush=True)
        for cfg in (WORK, FIELD_NOTES):
            check_breakpoints(browser, base, cfg)
        print("breakpoints passed", flush=True)
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
