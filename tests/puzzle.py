"""The puzzle dialog: solving states, pieces, result and reduced motion."""

import shutil
import sys

from playwright.sync_api import expect, sync_playwright

from exhibit_common import WORK, block_outside, chosen_entry, shelf_items

SOLVED_TIMEOUT = 1500


def open_work(browser, base, reduced=False):
    options = {"reduced_motion": "reduce"} if reduced else {}
    page = browser.new_page(**options)
    block_outside(page)
    page.goto(base + WORK["path"])
    dialog = page.locator(WORK["dialog"])
    expect(dialog).to_be_visible()
    return page, dialog


def assert_pieces(board, count, page):
    pieces = board.locator(".piece")
    expect(pieces).to_have_count(count)
    info = pieces.evaluate_all(
        """els => els.map(el => ({
          tag: el.tagName,
          transform: getComputedStyle(el).transform,
          inline: el.style.transform || '',
          children: el.childElementCount,
          text: el.textContent.trim(),
          role: el.getAttribute('role') || ''
        }))"""
    )
    for piece in info:
        assert piece["tag"] != "BUTTON" and piece["role"] != "button", piece
        assert piece["transform"] == "none" and not piece["inline"], piece
        assert piece["children"] == 0 and piece["text"] == "", piece
    assert board.locator("button, a, input, select, textarea").count() == 0
    # Nothing is animating once the board is solved.
    page.wait_for_function(
        "board => [...board.querySelectorAll('.piece')].every(p => getComputedStyle(p).transform === 'none')",
        arg=board.element_handle(),
        timeout=2000,
    )


def result_of(dialog):
    result = dialog.locator(".result:visible")
    expect(result).to_have_count(1)
    return result


def wait_solved(page, dialog):
    board = dialog.locator(".board:visible")
    expect(board).to_have_count(1)
    expect(board).to_have_attribute("data-state", "solving")
    expect(board).to_have_attribute("data-state", "solved", timeout=SOLVED_TIMEOUT)
    return board


def check_finished_and_unfinished(browser, base):
    items = shelf_items(WORK["shelf"])
    page, dialog = open_work(browser, base)
    board = wait_solved(page, dialog)
    finished = next(i for i, item in enumerate(items) if item["finished"])
    unfinished = next(i for i, item in enumerate(items) if not item["finished"])
    item = items[finished]
    assert_pieces(board, 9, page)
    result = result_of(dialog)
    expect(result).to_be_visible()
    expect(result).to_contain_text(item["result"])
    expect(result).not_to_contain_text("Shipping soon")

    # Choosing a project starts it solving again.
    buttons = dialog.locator(".shelf-row button")
    buttons.nth(unfinished).click()
    board = wait_solved(page, dialog)
    assert_pieces(board, 7, page)
    result = result_of(dialog)
    expect(result).to_be_visible()
    expect(result).to_have_text("Shipping soon")

    # Solve again goes through solving and back to solved.
    solve = dialog.get_by_role("button", name="Solve again")
    expect(solve).to_be_visible()
    solve.click()
    expect(board).to_have_attribute("data-state", "solving")
    expect(board).to_have_attribute("data-state", "solved", timeout=SOLVED_TIMEOUT)
    assert_pieces(board, 7, page)
    expect(result_of(dialog)).to_have_text("Shipping soon")

    buttons.nth(finished).click()
    board = wait_solved(page, dialog)
    solve = dialog.get_by_role("button", name="Solve again")
    solve.click()
    expect(board).to_have_attribute("data-state", "solving")
    expect(board).to_have_attribute("data-state", "solved", timeout=SOLVED_TIMEOUT)
    assert_pieces(board, 9, page)
    expect(result_of(dialog)).to_contain_text(items[finished]["result"])

    # Reopening starts it solving again.
    dialog.locator("a.desk-return:visible").click()
    expect(dialog).to_be_hidden()
    page.locator(WORK["link"]).click()
    expect(dialog).to_be_visible()
    board = wait_solved(page, dialog)
    assert_pieces(board, 9, page)
    page.close()


def check_reduced_motion(browser, base):
    items = shelf_items(WORK["shelf"])
    page, dialog = open_work(browser, base, reduced=True)
    board = dialog.locator(".board:visible")
    expect(board).to_have_count(1)
    expect(board).to_have_attribute("data-state", "solved", timeout=250)
    assert_pieces(board, 9, page)
    result = result_of(dialog)
    expect(result).to_be_visible()
    finished = next(item for item in items if item["finished"])
    expect(result).to_contain_text(finished["result"])
    # Still solved at once after choosing an unfinished project.
    unfinished = next(i for i, item in enumerate(items) if not item["finished"])
    dialog.locator(".shelf-row button").nth(unfinished).click()
    board = dialog.locator(".board:visible")
    expect(board).to_have_attribute("data-state", "solved", timeout=250)
    assert_pieces(board, 7, page)
    expect(result_of(dialog)).to_have_text("Shipping soon")
    page.close()


def check(base):
    base = base.rstrip("/") + "/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        check_finished_and_unfinished(browser, base)
        print("puzzle passed", flush=True)
        check_reduced_motion(browser, base)
        print("puzzle reduced motion passed", flush=True)
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
