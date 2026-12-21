"""Browser smoke test for the built site. See README for setup."""

import shutil
import sys

from playwright.sync_api import sync_playwright


def check(base: str) -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(reduced_motion="reduce")
        page.route("https://fonts.**/*", lambda route: route.abort())
        page.goto(base)
        page.evaluate("window.initialSky = document.querySelector('.sky')")
        links = page.locator(".nav a")
        destinations = links.evaluate_all("links => links.map(link => link.href)")
        for index in [*range(1, len(destinations)), 0]:
            links.nth(index).click()
            page.wait_for_url(destinations[index])
            assert page.evaluate("window.initialSky === document.querySelector('.sky')")
            assert page.locator(".nav [aria-current=page]").evaluate("a => a.href") == page.url
            assert page.locator("h1").count() == 1

        page.go_back()
        page.wait_for_url(destinations[-1])
        assert page.locator(".letter").is_visible()
        page.go_forward()
        page.wait_for_url(base)
        assert page.locator(".hero-panel").is_visible()
        assert page.evaluate("window.initialSky === document.querySelector('.sky')")

        # A wrapped nav should not stack the theater above the neighborhood.
        for width, height in [(544, 800), (768, 1024), (917, 902), (932, 902), (960, 720), (961, 720)]:
            page.set_viewport_size({"width": width, "height": height})
            lot = page.locator(".parking-lot").bounding_box()
            cottage = page.locator(".siding").bounding_box()
            skyline = page.locator(".towers").bounding_box()
            assert lot["x"] + lot["width"] < cottage["x"]
            assert skyline["y"] + skyline["height"] < lot["y"] + lot["height"] <= height

        # The phone layout scales all the art from one width, including
        # across the old breakpoint where the lot jumped above the skyline.
        ratios = []
        for width, height in [(320, 568), (375, 812), (390, 844), (430, 932), (543, 800), (544, 800), (599, 900)]:
            page.set_viewport_size({"width": width, "height": height})
            film, lot, car, house, skyline, sun = [
                page.locator(selector).first.bounding_box() for selector in
                (".projection", ".parking-lot", ".parking-lot use", ".siding", ".towers", ".sun")
            ]
            assert film["x"] > 0 and lot["x"] + lot["width"] < house["x"]
            assert skyline["y"] + skyline["height"] < lot["y"] + lot["height"] <= height
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            for link in page.locator(".credits a, .replay").all():
                link.click(trial=True, timeout=2000)
            ratios.append([box["width"] / width for box in (film, lot, car, house, skyline, sun)])
        for values in zip(*ratios):
            assert max(values) - min(values) < .002

        # A failed route request must still leave every page reachable.
        page.route("**/routes.json", lambda route: route.abort())
        page.reload()
        page.locator(".nav-cta").click()
        page.wait_for_url(base + "contact/")
        assert page.locator(".letter").is_visible()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1].rstrip("/") + "/")
