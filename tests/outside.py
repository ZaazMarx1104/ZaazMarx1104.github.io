"""Pages make no outside requests beyond the fonts and the songbook's YouTube."""

import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from exhibit_common import FIELD_NOTES, WORK

PAGES = [
    ("", None),
    (WORK["path"], WORK["dialog"]),
    (FIELD_NOTES["path"], FIELD_NOTES["dialog"]),
    ("songbook/", None),
    ("contact/", None),
    ("about/", None),
]


def allowed(host, path):
    if not host:
        return True
    if "fonts." in host or host.startswith("fonts"):
        return True
    if path.startswith("songbook/") and (
        host == "youtube.com"
        or host.endswith(".youtube.com")
        or host.endswith(".ytimg.com")
        or host == "ytimg.com"
        or host == "youtube-nocookie.com"
        or host.endswith(".youtube-nocookie.com")
    ):
        return True
    return False


def check(base):
    base = base.rstrip("/") + "/"
    local_host = urlsplit(base).hostname
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        for path, dialog_selector in PAGES:
            page = browser.new_page(reduced_motion="reduce")
            requests = []
            page.on("request", lambda request: requests.append(request.url))
            page.route("https://**/*", lambda route: route.abort())
            page.goto(base + path)
            if dialog_selector:
                dialog = page.locator(dialog_selector)
                expect(dialog).to_be_visible()
                hrefs = dialog.evaluate(
                    "d => [...d.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))"
                )
                for href in hrefs:
                    if href.startswith("http://") or href.startswith("https://"):
                        assert href.startswith("https://github.com/ZaazMarx1104/"), (
                            f"{path} links outside the owner's GitHub: {href}"
                        )
                    else:
                        assert not href.lower().startswith("javascript:"), (
                            f"{path} has a javascript link: {href}"
                        )
            page.wait_for_timeout(500)
            outside = []
            for url in requests:
                parts = urlsplit(url)
                if parts.scheme not in ("http", "https"):
                    continue
                if parts.hostname == local_host:
                    continue
                if allowed(parts.hostname or "", path):
                    continue
                outside.append(url)
            assert not outside, f"{path or 'desk'} requested outside resources: {outside}"
            print(f"{path or 'desk'} passed", flush=True)
            page.close()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
