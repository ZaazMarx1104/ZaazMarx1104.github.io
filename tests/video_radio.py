"""Check that every song plays in the embedded player, without fetching media."""
import json
import shutil
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

from receiver import API


def check(base):
    songs = json.loads(Path("content/songbook-links.json").read_text())
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        for w, h in [(1280, 800), (390, 844), (320, 568), (844, 390)]:
            page = browser.new_page(viewport=dict(width=w, height=h), reduced_motion="reduce")
            page.set_default_timeout(5000)
            requests = []
            page.route("https://**/*", lambda route: route.abort())
            page.on("request", lambda request: requests.append(request.url))
            page.route("https://www.youtube.com/iframe_api", lambda route: route.fulfill(body=API, content_type="application/javascript"))
            page.goto(base)
            # YouTube stays out of the page until the radio opens.
            assert not [url for url in requests if "youtube.com" in url or "ytimg.com" in url]
            page.locator(".tape").click()
            tabs = page.locator(".tapes button")
            expect(tabs).to_have_count(len(songs))
            frame = page.locator(".video-slot iframe")
            for i, song in enumerate(songs):
                tabs.nth(i).click()
                expect(frame).to_have_count(1)
                expect(frame).to_be_visible()
                assert page.evaluate("receiver.options.videoId") == song["youtubeId"]
                # Nothing starts on its own.
                expect(page.locator(".play")).to_have_attribute("aria-label", "Play")
                link = page.locator(".watch-original")
                expect(link).to_have_attribute("href", "https://www.youtube.com/watch?v=" + song["youtubeId"])
                assert page.locator("#radio").evaluate("e=>e.scrollWidth<=e.clientWidth")
            page.locator("#radio .desk-return").click()
            expect(page.locator("#radio")).to_be_hidden()
            print(w, "passed", flush=True)
            page.close()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
