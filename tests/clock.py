"""Run against a built room with python tests/clock.py http://localhost:8000/."""

import math
import shutil
import sys

from playwright.sync_api import expect, sync_playwright


def check(base: str) -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for width, height in [(390, 844), (1440, 900)]:
            page = browser.new_page(
                viewport={"width": width, "height": height},
                timezone_id="America/Los_Angeles",
            )
            page.route("https://fonts.**/*", lambda route: route.abort())
            page.clock.set_fixed_time("2027-01-01T07:30:00Z")
            page.goto(base)
            dial = page.get_by_role("slider", name="Room time")
            stamp = page.locator(".system time")
            expect(stamp).to_have_attribute("datetime", "2026-12-31T23:30")
            rect = dial.bounding_box()

            def point(hour):
                angle = hour * math.pi / 6
                return (
                    rect["x"] + rect["width"] * (0.5 + 0.19 * math.sin(angle)),
                    rect["y"] + rect["height"] * (0.5 - 0.19 * math.cos(angle)),
                )

            scene = page.locator(".scenery")
            night = scene.evaluate("canvas => canvas.toDataURL()")
            # Repainting the lamp must preserve the seeded landscape and time.
            lamp = page.get_by_role("button", name="Desk lamp")
            lamp.click()
            expect(lamp).to_have_attribute("aria-pressed", "false")
            page.wait_for_function("night => document.querySelector('.scenery').toDataURL() !== night", arg=night)
            lamp.click()
            expect(lamp).to_have_attribute("aria-pressed", "true")
            page.wait_for_function("night => document.querySelector('.scenery').toDataURL() === night", arg=night)

            page.mouse.move(*point(11.5))
            page.mouse.down()
            for step in range(1, 13):
                page.mouse.move(*point(11.5 + step))
            expect(stamp).to_have_attribute("datetime", "2027-01-01T11:30")
            assert scene.evaluate("canvas => canvas.toDataURL()") != night
            for step in range(1, 13):
                page.mouse.move(*point(11.5 - step))
            page.mouse.up()
            expect(stamp).to_have_attribute("datetime", "2026-12-31T23:30")
            assert scene.evaluate("canvas => canvas.toDataURL()") == night
            dial.press("PageUp")
            expect(stamp).to_have_attribute("datetime", "2027-01-01T00:30")
            page.locator(".live").click()
            expect(stamp).to_have_attribute("datetime", "2026-12-31T23:30")
            page.close()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
