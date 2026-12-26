"""Test the video receiver with a network-independent YouTube API double."""
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

# No external playback. The stub implements only the documented methods we use.
API = """
window.YT = {Player: class {
  constructor(el, config) {
    this.frame = document.createElement("iframe");
    el.replaceWith(this.frame);
    window.receiver = this;
    this.options = config;
    this.state = 2;
    this.time = 0;
    setTimeout(config.events.onReady);
  }
  destroy() { this.frame.remove(); }
  playVideo() { this.state = 1; this.options.events.onStateChange(); }
  pauseVideo() { this.state = 2; this.options.events.onStateChange(); }
  getPlayerState() { return this.state; }
  getDuration() { return 19; }
  getCurrentTime() { return this.time; }
  setVolume(value) { this.volume = value; }
  seekTo(time) { this.time = time; }
}};
window.onYouTubeIframeAPIReady();
"""


def check(url):
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        for w, h in [(1280, 800), (390, 844), (320, 568), (844, 390)]:
            page = browser.new_page(viewport=dict(width=w, height=h), reduced_motion="reduce")
            page.set_default_timeout(5000)
            page.route("https://**/*", lambda route: route.abort())
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(url)
            start = page.locator(".video-start")
            expect(start).to_have_text("Retry YouTube")
            expect(page.locator(".watch-original")).to_have_attribute("href", "https://www.youtube.com/watch?v=S9HdPi9Ikhk")
            # Retry with a deterministic player and check every physical control.
            page.route("https://www.youtube.com/iframe_api", lambda route: route.fulfill(body=API,content_type="application/javascript"))
            start.click()
            frame = page.locator(".video-slot iframe")
            expect(frame).to_be_visible()
            box = frame.bounding_box()
            assert min(box["width"], box["height"]) >= 200
            assert page.locator("#radio").evaluate("e=>e.scrollWidth<=e.clientWidth")
            play = page.locator(".play")
            play.click()
            expect(play).to_have_attribute("aria-label", "Pause")
            page.locator(".timeline input").click()
            assert 7 < page.evaluate("receiver.time") < 12
            # Click outside the initial thumb, which covers the center on small dials.
            dial = page.locator(".knob input")
            dial.click(position={"x": 14, "y": 22})
            assert int(dial.input_value()) == page.evaluate("receiver.volume") < 40
            play.click()
            expect(play).to_have_attribute("aria-label", "Play")
            page.locator(".next").click()
            # Changing tapes replaces the player instead of stacking another.
            expect(frame).to_have_count(1)
            assert page.evaluate("receiver.options.videoId") != "S9HdPi9Ikhk"
            page.locator(".previous").click()
            play.click()
            page.locator("#radio .desk-return").click()
            expect(frame).to_have_count(0)
            # Reopening the receiver should mount exactly one fresh, paused player.
            page.locator(".tape").click()
            expect(frame).to_have_count(1)
            expect(play).to_have_attribute("aria-label", "Play")
            page.keyboard.press("Escape")
            expect(frame).to_have_count(0)
            assert not errors, errors
            print(w, "passed", flush=True)
            page.close()
        browser.close()


if __name__ == "__main__":
    check(sys.argv[1])
