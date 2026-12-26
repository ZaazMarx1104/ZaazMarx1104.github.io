"""Run against python build.py --preview-songbook and a local HTTP server."""
import json
import shutil
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from receiver import API


def check(base):
    songs = json.loads(Path("songbook.local.json").read_text())
    songs = [song for song in songs if song.get("youtubeId")]
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        for w, h in [(1280, 800), (390, 844), (320, 568), (844, 390)]:
            page = browser.new_page(viewport={"width": w, "height": h}, reduced_motion="reduce")
            page.set_default_timeout(4500)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            # Intercept outbound requests before contacting any listening service.
            page.route("https://**/*", lambda route: route.abort())
            page.route("https://www.youtube.com/iframe_api", lambda route: route.fulfill(body=API, content_type="application/javascript"))
            page.goto(base)
            page.locator(".tape").click()
            tabs = page.locator(".tapes button")
            expect(tabs).to_have_count(len(songs))
            # Capture the exact destination a normal click would follow.
            page.evaluate("""() => document.addEventListener('click', e => {
                const link = e.target.closest('#radio a');
                if (link) { e.preventDefault(); window.clicked = link.href; }
            }, true)""")
            for i, song in enumerate(songs):
                tabs.nth(i).click()
                expect(page.locator(".tape-note")).to_contain_text(song["title"])
                expect(page.locator(".tape-note")).to_contain_text(song["artist"])
                expect(page.locator(".tape-log")).to_contain_text(song["artist"])
                expect(page.locator(".video-slot iframe")).to_have_count(1)
                assert page.evaluate("receiver.options.videoId") == song["youtubeId"]
                page.locator(".watch-original").click()
                assert page.evaluate("window.clicked") == "https://www.youtube.com/watch?v=" + song["youtubeId"]
                assert page.evaluate("history.state.songId") == song["id"]
                assert page.locator("#radio").evaluate("e=>e.scrollWidth<=e.clientWidth")
            page.locator(".next").click()
            expect(page.locator(".watch-original")).to_have_attribute("href", "https://www.youtube.com/watch?v=" + songs[0]["youtubeId"])
            page.locator(".previous").click()
            expect(page.locator(".watch-original")).to_have_attribute("href", "https://www.youtube.com/watch?v=" + songs[-1]["youtubeId"])
            page.locator("#radio .desk-return").click()
            expect(page.locator("#radio")).to_be_hidden()
            assert not errors, errors
            print(w, "passed", flush=True)
            page.close()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
