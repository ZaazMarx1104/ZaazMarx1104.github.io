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

        # A failed route request must still leave every page reachable.
        page.route("**/routes.json", lambda route: route.abort())
        page.reload()
        page.locator(".nav-cta").click()
        page.wait_for_url(base + "contact/")
        assert page.locator(".letter").is_visible()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1].rstrip("/") + "/")
