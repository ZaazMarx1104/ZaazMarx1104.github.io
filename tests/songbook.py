"""Exercise the radio with real clicks. Run against a local build."""
import sys
import json
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect

from receiver import API


# Short screens scroll the radio itself, so compare the tape with its shelf
# instead of the viewport.
ON_SHELF = """tab => {
  const label = tab.getBoundingClientRect(), shelf = tab.parentElement.getBoundingClientRect();
  return label.left >= shelf.left - 2 && label.right <= shelf.right + 2;
}"""


def check(base):
    songs = json.loads(Path("content/songbook-links.json").read_text())
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        for w, h in [(1440, 900), (390, 844), (844, 390), (320, 568), (768, 1024)]:
            page = browser.new_page(viewport={"width": w, "height": h})
            page.route("https://**/*", lambda route: route.abort())
            page.route("https://www.youtube.com/iframe_api", lambda route: route.fulfill(body=API, content_type="application/javascript"))
            page.set_default_timeout(4500)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(base)
            page.locator(".skip").click()
            page.evaluate("window.desk=document.querySelector('.room')")
            radio = page.locator("#radio")
            tape = page.locator(".tape")
            tape.click()
            expect(radio).to_be_visible()
            page.wait_for_url(base+"songbook/")
            # Browsing should leave the loaded tape and playback untouched.
            row = page.locator(".tapes")
            tabs = row.locator("button")
            expect(tabs).to_have_count(len(songs))
            expect(page.locator(".earlier")).to_be_disabled()
            page.locator(".later").click()
            expect(tabs.first).not_to_be_in_viewport()
            expect(page.locator(".tape-note")).to_contain_text(songs[0]["title"])
            page.locator(".earlier").click()
            page.wait_for_function(ON_SHELF, arg=tabs.first.element_handle())
            # A resize partway through browsing must not jump back to the loaded tape.
            row.evaluate("""row => {
              document.querySelector(".later").click();
              setTimeout(() => { row.style.maxWidth = row.clientWidth - 1 + "px"; }, 60);
            }""")
            page.wait_for_timeout(900)
            expect(tabs.first).not_to_be_in_viewport()
            row.evaluate("row => { row.style.maxWidth = ''; }")
            page.locator(".earlier").click()
            page.wait_for_function(ON_SHELF, arg=tabs.first.element_handle())
            # Keyboard navigation only selects on activation.
            tabs.first.press("End")
            expect(tabs.last).to_be_focused()
            page.wait_for_function(ON_SHELF, arg=tabs.last.element_handle())
            tabs.last.press("ArrowLeft")
            expect(tabs.nth(-2)).to_be_focused()
            tabs.nth(-2).press("ArrowRight")
            tabs.last.press("Home")
            expect(tabs.first).to_be_focused()
            # Run every transport key, including wraparound and direct selection.
            page.locator(".next").click()
            expect(page.locator(".tape-note")).to_contain_text(songs[1]["title"])
            page.locator(".previous").click()
            page.locator(".previous").click()
            expect(page.locator(".tape-note")).to_contain_text(songs[-1]["title"])
            page.wait_for_function(ON_SHELF, arg=tabs.last.element_handle())
            expect(page.locator(".later")).to_be_disabled()
            page.locator(".next").click()
            page.wait_for_function(ON_SHELF, arg=tabs.first.element_handle())
            for tab in page.locator(".tapes button").all():
                tab.click()
                expect(tab).to_have_attribute("aria-pressed", "true")
            # Visitors only watch. The radio must never accept a file.
            expect(page.locator("input[type=file]")).to_have_count(0)
            # Questions and drafts stay with their tape even after hiding chat.
            assert radio.evaluate("e => e.scrollWidth <= e.clientWidth")
            page.locator(".prompts button").first.click()
            log = page.locator(".tape-log")
            expect(log).to_contain_text("tempo")
            page.locator(".prompts button").last.click()
            ask = page.locator(".ask-tape input")
            ask.click()
            ask.fill("How do I listen?")
            page.locator(".ask-tape button").click()
            expect(log).to_contain_text("orange key")
            ask.fill("draft")
            page.locator(".previous").click()
            expect(ask).to_have_value("")
            page.locator(".next").click()
            expect(ask).to_have_value("draft")
            toggle = page.locator(".host button")
            toggle.click()
            expect(log).to_be_hidden()
            toggle.click()
            expect(log).to_be_visible()
            # The physical controls drive the embedded player.
            play = page.locator(".play")
            play.click()
            expect(play).to_have_attribute("aria-label", "Pause")
            page.locator(".timeline input").click()
            assert page.evaluate("receiver.time") > 5
            # The desk button, Escape and backdrop all restore the room.
            page.locator("#radio .desk-return").click()
            expect(radio).to_be_hidden()
            page.go_forward()
            expect(radio).to_be_visible()
            # Reopening mounts one fresh, paused player.
            expect(page.locator(".video-slot iframe")).to_have_count(1)
            expect(play).to_have_attribute("aria-label", "Play")
            page.keyboard.press("Escape")
            expect(radio).to_be_hidden()
            tape.click()
            expect(radio).to_be_visible()
            page.mouse.click(1, 1)
            expect(radio).to_be_hidden()
            assert page.evaluate("window.desk===document.querySelector('.room')")
            page.goto(base+"songbook/")
            expect(radio).to_be_visible()
            page.locator("#radio .desk-return").click()
            page.wait_for_url(base)
            assert not errors, errors
            print(w, "passed", flush=True)
            page.close()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
