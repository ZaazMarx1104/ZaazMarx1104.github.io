"""Check lazy poster loading and watch destinations without fetching media."""
import json
import shutil
import sys
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def check(base):
    songs = json.loads(Path("content/songbook-links.json").read_text())
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        for w, h in [(1280, 800), (390, 844), (320, 568), (844, 390)]:
            page = browser.new_page(viewport=dict(width=w, height=h), reduced_motion="reduce")
            page.set_default_timeout(5000)
            posters = []
            page.route("https://**", lambda route: route.abort())

            # Stand in for the poster CDN so the suite also works offline.
            def thumbnail(route):
                posters.append(route.request.url)
                route.fulfill(content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"/>')

            page.route("https://i.ytimg.com/**", thumbnail)
            page.goto(base)
            assert not posters
            page.locator(".tape").click()
            expect(page.locator(".poster img")).to_be_visible()
            assert len(posters) == 1
            page.evaluate("""() => document.addEventListener('click', e => {
                const link = e.target.closest('#radio a');
                if (link) { e.preventDefault(); window.clicked = link.href; }
            }, true)""")
            tabs = page.locator(".tapes button")
            expect(tabs).to_have_count(len(songs))
            for i, song in enumerate(songs):
                tabs.nth(i).click()
                expect(page.locator(".poster img")).to_be_visible()
                assert posters[-1].endswith("/" + song["youtubeId"] + "/mqdefault.jpg")
                expect(page.locator("#radio .alternate")).to_have_count(0)
                for key in [".listen", ".poster"]:
                    page.locator(key).click()
                    target = "https://www.youtube.com/watch?v=" + song["youtubeId"]
                    assert page.evaluate("window.clicked") == target
                assert page.locator("#radio").evaluate("e=>e.scrollWidth<=e.clientWidth")
            page.locator(".desk-return").click()
            expect(page.locator("#radio")).to_be_hidden()
            print(w, "passed", flush=True)
            page.close()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
