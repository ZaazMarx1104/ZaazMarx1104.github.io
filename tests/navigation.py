"""Check that every address is the same room. Run against a local build."""

import shutil
import sys

from playwright.sync_api import expect, sync_playwright


def check(base: str) -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for path, item, link in [("songbook/", "#radio", ".tape"), ("contact/", "#letter", ".letter-link"),
                                 ("about/", "#receipt", ".cup")]:
            # The served page already has the item open, before any script runs.
            page = browser.new_page(java_script_enabled=False)
            page.route("https://**/*", lambda route: route.abort())
            page.goto(base + path)
            expect(page.locator(item)).to_be_visible()
            expect(page.locator(".sky, .site-header")).to_have_count(0)
            page.close()

            page = browser.new_page(reduced_motion="reduce")
            page.route("https://**/*", lambda route: route.abort())
            page.goto(base + path)
            dialog = page.locator(item)
            expect(dialog).to_be_visible()
            dialog.locator(".desk-return").click()
            expect(dialog).to_be_hidden()
            assert page.url == base
            page.locator(link).click()
            expect(dialog).to_be_visible()
            page.go_back()
            expect(dialog).to_be_hidden()
            assert page.url == base
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1].rstrip("/") + "/")
