import { mountVideo } from "./receiver.js";
import { showPoster, watchLink } from "./youtube.js";
import { paintSleeve } from "./sleeves.js";

// Visual presets only apply to local files. The catalog has no BPM data yet.
const presets = [
  { bpm: 84, feel: "Sway" },
  { bpm: 68, feel: "Float" },
  { bpm: 112, feel: "Bounce" },
];
type Song = { kind?: "archive"; youtubeId: string; id: string; title: string; artist: string; collection: string };
export type Selection = { song: Song; provider: string; preset: number; title: string; bpm: number; feel: string; local: boolean; index: number };

// The player owns the selected source and any optional local recordings.
export function mountPlayer(room: HTMLElement, onSelect: (track: Selection) => void) {
  const find = <T extends HTMLElement>(selector: string) => room.querySelector<T>("#radio " + selector)!;
  const seek = find<HTMLInputElement>(".timeline input");
  const volume = find<HTMLInputElement>(".knob input");
  const picker = find<HTMLInputElement>("input[type=file]");
  const play = find<HTMLButtonElement>(".play");
  const note = find(".file-note");
  const media = new Audio();
  const listen = find<HTMLAnchorElement>(".listen");
  const poster = find<HTMLAnchorElement>(".poster");
  const credit = find(".artist-credit");
  // Keep draft rows without a YouTube ID off the tape shelf.
  const rows: Song[] = JSON.parse(room.querySelector<HTMLElement>("#radio")!.dataset.catalog || "[]");
  const catalog = rows.filter(song => /^[A-Za-z0-9_-]{11}$/.test(song.youtubeId));
  // Keep the local file URL separate from the source URL. Never stream a page as audio.
  if (!catalog.length) {
    find(".now").textContent = "No songs yet";
    for (const selector of [".keys", ".timeline", ".shelf", ".sidecar"]) find(selector).hidden = true;
    return () => {};
  }
  const slots = catalog.map((song, i) => {
    const preset = i % presets.length;
    return { ...presets[preset], preset, title: song.title, song, seconds: 0,
      provider: "YouTube", url: "", position: 0 };
  });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let index = 0, playing = false, frame = 0;
  const current = () => slots[index];
  const clock = (seconds: number) => Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");

  // Seeking or returning from the desk resumes the same beat phase.
  function draw() {
    const slot = current();
    seek.value = String(slot.position);
    seek.style.setProperty("--played", (slot.seconds ? slot.position / slot.seconds * 100 : 0) + "%");
    find(".elapsed").textContent = clock(slot.position);
    if (reduced.matches) return;
    const beat = slot.position * slot.bpm / 60;
    room.style.setProperty("--spin", (beat * 90) + "deg");
    const wave = Math.sin(beat * Math.PI);
    const movement = [`rotate(${wave * 8}deg)`, `translateY(${wave * 6}%)`, `translateY(${-Math.abs(wave) * 10}%)`];
    room.style.setProperty("--dance", movement[slot.preset]);
  }

  // Limit visible motion to CRT cadence while keeping the clock accurate.
  let lastPaint = -Infinity;
  function tick() {
    const slot = current();
    slot.position = media.currentTime;
    if (slot.position >= slot.seconds) return stopAtEnd();
    const now = performance.now();
    const interval = 1000 / 24;
    if (now - lastPaint >= interval) {
      draw();
      // Carry fractional frame time across refreshes, even on 60 Hz screens.
      lastPaint = Number.isFinite(lastPaint) ? now - (now - lastPaint) % interval : now;
    }
    frame = requestAnimationFrame(tick);
  }

  // Use the same keycap for both sources without starting the audio clock.
  function playIcon(active: boolean) {
    play.setAttribute("aria-label", active ? "Pause" : "Play");
    play.querySelector("path")!.setAttribute("d", active ? "M4 3h4v14H4zM12 3h4v14h-4z" : "M5 2v16l13-8Z");
  }

  // Stop scheduling animation frames immediately on pause or navigation away.
  function setPlaying(active: boolean) {
    cancelAnimationFrame(frame);
    const changed = playing !== active;
    playing = active;
    room.classList.toggle("listening", active);
    if (changed) room.dispatchEvent(new Event("playbackchange"));
    playIcon(active);
    find(".status").textContent = active ? "Playing" : current().position ? "Paused" : "Ready";
    if (!active) return media.pause();
    if (current().url) void media.play().catch(error => {
      if (error.name !== "AbortError") playbackError();
    });
    tick();
  }

  // Rewind after the final frame so Play always starts a fresh pass.
  function stopAtEnd() {
    current().position = 0;
    if (current().url) media.currentTime = 0;
    setPlaying(false);
    draw();
  }

  // Ignore cleanup events from a tape that has already been ejected.
  function playbackError() {
    if (!current().url || !media.src) return;
    setPlaying(false);
    note.textContent = "Can’t play this file. Load another with ⏏.";
  }

  const bay = find(".video-bay");
  const original = find<HTMLAnchorElement>(".watch-original");
  let video: ReturnType<typeof mountVideo> | undefined;
  // Keep the player visible and let YouTube own timing and playback.
  function videoMode(enabled: boolean) {
    bay.hidden = original.hidden = !enabled;
    for (const selector of [".track-info", ".poster", ".load"]) find(selector).hidden = enabled;
    seek.disabled = volume.disabled = enabled;
    if (!enabled) return;
    original.href = watchLink(current().song.youtubeId);
    if (!room.querySelector("#radio[open]") || video) return;
    video = mountVideo(bay, original.href, current().title, note, volume, player => {
      const duration = player?.getDuration() || 0;
      const position = player?.getCurrentTime() || 0;
      play.disabled = volume.disabled = !player;
      seek.disabled = !duration;
      seek.max = String(duration);
      seek.value = String(position);
      seek.style.setProperty("--played", (duration ? position / duration * 100 : 0) + "%");
      find(".elapsed").textContent = clock(position);
      find(".duration").textContent = clock(duration);
      playIcon(player?.getPlayerState() === 1);
    });
  }

  // Keep the archive fixture separate from the external catalog links.
  function stopVideo() {
    video?.reset();
    video = undefined;
  }
  function openVideo() {
    if (!bay.hidden) videoMode(true);
  }
  room.addEventListener("radioshow", openVideo);
  room.addEventListener("radiohide", stopVideo);

  // A linked song gets a platform key. Local audio keeps the physical controls.
  function showSource() {
    const { song, provider, url } = current();
    const embedded = song.kind === "archive" && !url;
    videoMode(embedded);
    const linked = !url && !embedded;
    listen.hidden = credit.hidden = !linked;
    // Load a single poster when the dialog becomes visible, never on the desk.
    const destination = watchLink(song.youtubeId);
    showPoster(poster, linked ? song.youtubeId : undefined);
    poster.removeAttribute("href");
    play.hidden = find(".timeline").hidden = find(".knob").hidden = linked;
    if (!linked) {
      listen.removeAttribute("href");
      return;
    }
    credit.textContent = song.artist;
    poster.href = listen.href = destination;
    poster.setAttribute("aria-label", "Open " + song.title + " on " + provider);
    listen.textContent = "▶ " + provider;
    listen.setAttribute("aria-label", "Open " + song.title + " on " + provider);
    find(".status").textContent = "Tape " + (index + 1) + " / " + slots.length;
    find(".feel").textContent = song.collection;
    note.textContent = "Opens " + provider + " in this tab";
  }

  // Each tape remembers its own position and optional local file.
  function select(next: number) {
    setPlaying(false);
    stopVideo();
    index = (next + slots.length) % slots.length;
    const slot = current();
    media.removeAttribute("src");
    if (slot.url) media.src = slot.url;
    media.load();
    paintSleeve(find<HTMLCanvasElement>(".sleeve"), slot.preset);
    find(".now").textContent = slot.title;
    find(".feel").textContent = slot.bpm + " BPM · " + slot.feel;
    find(".status").textContent = slot.position ? "Paused" : "Ready";
    note.textContent = "Local audio · tempo preset";
    play.disabled = !slot.seconds;
    seek.max = String(slot.seconds);
    find(".duration").textContent = clock(slot.seconds);
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === index)));
    reveal(index);
    draw();
    showSource();
    onSelect({ song: slot.song, provider: slot.provider, preset: slot.preset, title: slot.title, bpm: slot.bpm, feel: slot.feel, local: !!slot.url, index });
  }

  const row = find(".tapes");
  const earlier = find<HTMLButtonElement>(".earlier");
  const later = find<HTMLButtonElement>(".later");

  // Move only the shelf, even when the dialog itself can scroll vertically.
  function reveal(i: number) {
    const tab = tabs[i];
    const left = tab.offsetLeft - tabs[0].offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < row.scrollLeft - 1) row.scrollLeft = left;
    else if (right > row.scrollLeft + row.clientWidth + 1) row.scrollLeft = right - row.clientWidth;
  }

  // Native swipes, keyboard focus and the two arrows all share the same bounds.
  function updateEdges() {
    earlier.disabled = row.scrollLeft <= 1;
    later.disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
  }

  // Browse a page of labels at a time without selecting a different tape.
  function browse(direction: number) {
    row.scrollBy({ left: direction * row.clientWidth, behavior: reduced.matches ? "instant" : "smooth" });
  }
  earlier.onclick = () => browse(-1);
  later.onclick = () => browse(1);
  row.onscroll = updateEdges;

  // Build the selector once so keyboard focus survives track changes.
  const tabs = slots.map((slot, i) => {
    const button = document.createElement("button");
    button.title = button.textContent = slot.title;
    button.onclick = () => select(i);
    row.append(button);
    return button;
  });
  // Keyboard browsing leaves playback alone until Enter or Space.
  row.onkeydown = event => {
    const i = tabs.indexOf(event.target as HTMLButtonElement);
    const destinations: Record<string, number> = {
      ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1,
    };
    const next = destinations[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (!tabs[next]) return;
    tabs[next].focus({ preventScroll: true });
    reveal(next);
  };
  // Recalculate after opening the hidden dialog and after device rotation.
  const resize = new ResizeObserver(() => {
    reveal(index);
    updateEdges();
    if (row.clientWidth && !current().url) showPoster(poster, current().song.youtubeId);
  });
  resize.observe(row);
  play.onclick = () => video ? video.toggle() : setPlaying(!playing);
  find(".previous").onclick = () => select(index - 1);
  find(".next").onclick = () => select(index + 1);
  // Refresh the display when the listener scrubs the timeline.
  seek.oninput = () => {
    if (video) return video.seek(seek.valueAsNumber);
    current().position = seek.valueAsNumber;
    if (current().url) media.currentTime = current().position;
    draw();
  };
  // Map a keyboard-accessible slider onto the physical dial.
  function adjustVolume() {
    video?.adjust();
    media.volume = volume.valueAsNumber / 100;
    volume.parentElement!.style.setProperty("--dial", (media.volume * 270 - 135) + "deg");
  }
  volume.oninput = adjustVolume;
  adjustVolume();

  // File handles stay in the browser. Revoke them on replacement and teardown.
  find(".load").onclick = () => picker.click();
  picker.onchange = () => {
    const file = picker.files?.[0];
    if (!file) return;
    const slot = current();
    if (slot.url) URL.revokeObjectURL(slot.url);
    slot.seconds = 0;
    slot.url = URL.createObjectURL(file);
    slot.title = file.name.replace(/\.[^.]+$/, "");
    tabs[index].title = tabs[index].textContent = slot.title;
    slot.position = 0;
    picker.value = "";
    select(index);
  };
  // Only trust duration after the browser has decoded the file header.
  media.onloadedmetadata = () => {
    if (!Number.isFinite(media.duration) || !media.duration) return playbackError();
    current().seconds = media.duration;
    play.disabled = false;
    seek.max = String(media.duration);
    media.currentTime = current().position;
    find(".duration").textContent = clock(media.duration);
    draw();
  };
  media.onended = stopAtEnd;
  media.onerror = playbackError;
  // Restore the selected tape on browser Back without touching the SPA route.
  poster.onclick = listen.onclick = () => {
    if (location.protocol.startsWith("http")) {
      history.replaceState({ ...history.state, songId: current().song.id }, "");
    }
  };
  select(Math.max(0, slots.findIndex(slot => slot.song.id === history.state?.songId)));
  return () => {
    room.removeEventListener("radiohide", stopVideo);
    room.removeEventListener("radioshow", openVideo);
    stopVideo();
    resize.disconnect();
    setPlaying(false);
    media.removeAttribute("src");
    media.load();
    for (const slot of slots) if (slot.url) URL.revokeObjectURL(slot.url);
  };
}
