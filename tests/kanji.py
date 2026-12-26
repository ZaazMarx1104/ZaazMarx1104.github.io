"""Run with python tests/kanji.py http://localhost:8000/."""

import shutil
import sys

from playwright.sync_api import expect, sync_playwright


def check(base: str) -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for width, height in [(390, 844), (1440, 900)]:
            page = browser.new_page(viewport={"width": width, "height": height})
            page.route("https://fonts.**/*", lambda route: route.abort())
            page.clock.install()
            page.goto(base)
            mascot = page.locator(".kanji")
            power = page.locator(".power")
            field = page.locator(".ask input")
            expect(page.locator(".greeting")).to_be_visible()
            power.click()
            page.clock.fast_forward(9000)
            expect(field).to_be_hidden()
            expect(mascot).to_have_accessible_name("Wake Kanji")
            mascot.click()
            expect(field).to_be_visible()
            mascot.click()
            page.locator(".skip").click()
            field.fill("Are you an AI?")
            field.press("Enter")
            messages = page.locator(".messages")
            expect(messages).to_contain_text("spotting sea lions")
            field.fill("A draft")
            power.click()
            expect(messages).to_be_hidden()
            power.click()
            expect(field).to_have_value("A draft")
            expect(messages).to_contain_text("spotting sea lions")
            page.locator(".back").click()
            page.clock.fast_forward(66000)
            expect(mascot).to_have_accessible_name("Wake Kanji")
            mascot.click()
            expect(field).to_be_visible()
            page.reload()
            expect(field).to_be_visible()
            page.close()

        page = browser.new_page(reduced_motion="reduce")
        page.route("https://fonts.**/*", lambda route: route.abort())
        page.goto(base)
        expect(page.locator(".ask input")).to_be_visible()
        power = page.locator(".power")
        power.press("Enter")
        page.locator(".kanji").press("Space")
        expect(page.locator(".ask input")).to_be_visible()
        # The receipt can wake Kanji and hand focus back to the CRT input.
        power.click()
        page.locator(".cup").click()
        page.locator("#receipt [data-ask]").click()
        expect(page.locator(".ask input")).to_be_focused()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
