"""Exercise the radio with real clicks. Run against a local build."""
import io
import wave
import sys
import json
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect


def check(base):
    songs = json.loads(Path("content/songbook-links.json").read_text())
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        for w, h in [(1440, 900), (390, 844), (844, 390), (320, 568), (768, 1024)]:
            page = browser.new_page(viewport={"width": w, "height": h})
            page.route("https://**", lambda route: route.abort())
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
            expect(page.locator(".now")).to_have_text(songs[0]["title"])
            page.locator(".earlier").click()
            expect(tabs.first).to_be_in_viewport(ratio=0.98)
            # Keyboard navigation only selects on activation.
            tabs.first.press("End")
            expect(tabs.last).to_be_focused()
            expect(tabs.last).to_be_in_viewport(ratio=0.98)
            tabs.last.press("ArrowLeft")
            expect(tabs.nth(-2)).to_be_focused()
            tabs.nth(-2).press("ArrowRight")
            tabs.last.press("Home")
            expect(tabs.first).to_be_focused()
            # Run every transport key, including wraparound and direct selection.
            page.locator(".next").click()
            expect(page.locator(".now")).to_have_text(songs[1]["title"])
            page.locator(".previous").click()
            page.locator(".previous").click()
            expect(page.locator(".now")).to_have_text(songs[-1]["title"])
            expect(tabs.last).to_be_in_viewport(ratio=0.98)
            expect(page.locator(".later")).to_be_disabled()
            page.locator(".next").click()
            expect(tabs.first).to_be_in_viewport(ratio=0.98)
            for tab in page.locator(".tapes button").all():
                tab.click()
                expect(tab).to_have_attribute("aria-pressed", "true")
            with page.expect_file_chooser() as picker:
                page.locator(".load").click()
            picker.value.set_files([])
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
            expect(log).to_contain_text("YouTube")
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
            # Exercise decoding and persistence using ten seconds of silence.
            buf = io.BytesIO()
            with wave.open(buf, "wb") as wav:
                wav.setparams((1, 2, 8000, 0, "NONE", "NONE"))
                wav.writeframes(bytes(160000))
            with page.expect_file_chooser() as picker:
                page.locator(".load").click()
            picker.value.set_files({"name":"test.wav","mimeType":"audio/wav","buffer":buf.getvalue()})
            expect(page.locator(".duration")).to_have_text("0:10")
            seek = page.locator(".timeline input")
            seek.click()
            page.locator(".play").click()
            page.wait_for_timeout(350)
            page.locator(".play").click()
            assert float(seek.input_value()) > 5
            page.locator(".knob input").click()
            page.locator(".play").click()
            # The desk button, Escape and backdrop all restore the room.
            page.locator(".desk-return").click()
            expect(radio).to_be_hidden()
            page.go_forward()
            expect(radio).to_be_visible()
            expect(page.locator(".status")).to_have_text("Playing")
            page.locator(".play").click()
            assert float(seek.input_value()) > 0
            page.keyboard.press("Escape")
            expect(radio).to_be_hidden()
            tape.click()
            expect(radio).to_be_visible()
            page.mouse.click(1, 1)
            expect(radio).to_be_hidden()
            assert page.evaluate("window.desk===document.querySelector('.room')")
            page.goto(base+"songbook/")
            expect(radio).to_be_visible()
            page.locator(".desk-return").click()
            page.wait_for_url(base)
            assert not errors, errors
            print(w, "passed", flush=True)
            page.close()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
