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


def keyboard_box(page):
    # The keyboard is painted behind the links. Measure the two case colors
    # in the canvas itself, including the dark side and bottom outlines.
    return page.locator("canvas.scenery").evaluate("""canvas => {
        const {width: w, height: h} = canvas;
        const pixels = canvas.getContext("2d").getImageData(0, 0, w, h).data;
        let left = w, top = h, right = 0, bottom = 0;
        for (let y = Math.floor(h * 0.75); y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = 4 * (y * w + x);
                const rgb = pixels[i] << 16 | pixels[i + 1] << 8 | pixels[i + 2];
                if (rgb !== 0xedb783 && rgb !== 0xa76650) continue;
                left = Math.min(left, x - 1);
                right = Math.max(right, x + 2);
                top = Math.min(top, y);
                bottom = Math.max(bottom, y + 4);
            }
        }
        if (right <= left) throw Error("Keyboard case not found on desk");
        const rect = canvas.getBoundingClientRect();
        const sx = rect.width / w, sy = rect.height / h;
        return {x: rect.x + left * sx, y: rect.y + top * sy,
                width: (right - left) * sx, height: (bottom - top) * sy};
    }""")


def check_desk(browser, base, width, height):
    page = browser.new_page(
        viewport={"width": width, "height": height}, reduced_motion="reduce"
    )
    block_outside(page)
    page.goto(base)
    expect(page.locator(WORK["link"])).to_be_visible()
    expect(page.locator(FIELD_NOTES["link"])).to_be_visible()
    assert_no_horizontal_scroll(page)
    page.evaluate("document.fonts.ready")
    page.wait_for_function("document.querySelector('.desk-lamp').style.left !== ''")
    links = [WORK["link"], FIELD_NOTES["link"]]
    boxes = {"keyboard": [keyboard_box(page)]}
    for selector in links + [".tape", ".letter-link", ".cup", ".snapshots", ".desk-clock"]:
        item = page.locator(selector)
        boxes[selector] = [item.bounding_box(), item.locator("span").bounding_box()]
        assert all(boxes[selector]), f"Missing {selector} or label at {width}x{height}"
    for link in links:
        for other, bounds in boxes.items():
            if link == other:
                continue
            for a in boxes[link]:
                for b in bounds:
                    assert not overlaps(a, b), (
                        f"{link} overlaps {other} at {width}x{height}: {a} vs {b}"
                    )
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
    # Side by side counts as columns even when one starts below the other.
    if shelf["x"] + shelf["width"] <= entry["x"] + 2:
        return "columns"
    if entry["x"] + entry["width"] <= shelf["x"] + 2:
        return "columns"
    if shelf["y"] + shelf["height"] <= entry["y"] + 2:
        return "stacked"
    if entry["y"] + entry["height"] <= shelf["y"] + 2:
        return "stacked"
    return "overlap"


def check_design(browser, base, cfg, width, height):
    """Every picture sits inside its puzzle tray or camera, with Kanji beside it."""
    page = browser.new_page(
        viewport={"width": width, "height": height}, reduced_motion="reduce"
    )
    block_outside(page)
    page.goto(base + cfg["path"])
    dialog = page.locator(cfg["dialog"])
    frame, picture = (".tray", ".board") if cfg is WORK else (".camera", ".scene")
    expect(dialog.locator(".guide")).to_be_visible()
    buttons = dialog.locator(".shelf-row button")
    for i in range(buttons.count()):
        buttons.nth(i).click()
        outer = dialog.locator(frame).bounding_box()
        inner = dialog.locator(f"{picture}:visible").bounding_box()
        where = f"{cfg['path']} item {i} at {width}x{height}: {inner} vs {outer}"
        assert inner["x"] >= outer["x"] and inner["y"] >= outer["y"], where
        assert inner["x"] + inner["width"] <= outer["x"] + outer["width"], where
        assert inner["y"] + inner["height"] <= outer["y"] + outer["height"], where
        assert inner["width"] >= outer["width"] * 0.6, where
        clipped = dialog.locator(".shelf-row span, .result:visible").evaluate_all(
            "els => els.filter(e => e.scrollWidth > e.clientWidth + 1"
            " || e.scrollHeight > e.clientHeight + 1).map(e => e.textContent)"
        )
        assert not clipped, f"{cfg['path']} at {width}x{height} cuts off {clipped}"
        entry = dialog.locator(".entry:visible").bounding_box()
        assert entry["width"] >= 190, f"Kanji's words are squeezed: {where}, {entry}"
    page.close()


def check_no_script_width(browser, base, cfg):
    """Without scripts, entries use the dialog's width at every shape."""
    for width, height in SIZES:
        page = browser.new_page(
            viewport={"width": width, "height": height}, java_script_enabled=False
        )
        block_outside(page)
        page.goto(base + cfg["path"])
        entry = page.locator(cfg["dialog"] + " .entry").first.bounding_box()
        assert entry["width"] >= min(width * 0.8, 560), (
            f"{cfg['path']} without scripts is {entry['width']}px wide at {width}x{height}"
        )
        page.close()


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
            check_design(browser, base, WORK, width, height)
            check_design(browser, base, FIELD_NOTES, width, height)
            print(f"{width}x{height} passed", flush=True)
        for cfg in (WORK, FIELD_NOTES):
            # Short windows that are nearly square leave the least room beside the object.
            for width, height in [(720, 540), (660, 540)]:
                check_design(browser, base, cfg, width, height)
            check_breakpoints(browser, base, cfg)
            check_no_script_width(browser, base, cfg)
        print("breakpoints passed", flush=True)
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
