import { mountVideo } from "./receiver.js";
import { watchLink } from "./youtube.js";

export type Song = { youtubeId: string; id: string; title: string; artist: string; collection: string };

// The catalog is fixed at build time. Visitors choose a tape and watch it here.
export function mountPlayer(room: HTMLElement, onSelect: (song: Song) => void) {
  const find = <T extends HTMLElement>(selector: string) => room.querySelector<T>("#radio " + selector)!;
  const seek = find<HTMLInputElement>(".timeline input");
  const volume = find<HTMLInputElement>(".knob input");
  const play = find<HTMLButtonElement>(".play");
  const note = find(".tape-note");
  const bay = find(".video-bay");
  const original = find<HTMLAnchorElement>(".watch-original");
  // Keep draft rows without a YouTube ID off the tape shelf.
  const rows: Song[] = JSON.parse(room.querySelector<HTMLElement>("#radio")!.dataset.catalog || "[]");
  const catalog = rows.filter(song => /^[A-Za-z0-9_-]{11}$/.test(song.youtubeId));
  if (!catalog.length) {
    note.textContent = "No songs yet";
    for (const selector of [".readout", ".keys", ".shelf", ".watch-original", ".sidecar"]) find(selector).hidden = true;
    return () => {};
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let index = 0;
  const clock = (seconds: number) => Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");

  let video: ReturnType<typeof mountVideo> | undefined;
  // Connect only while the radio is open. YouTube owns timing and playback.
  function openVideo() {
    if (!room.querySelector("#radio[open]") || video) return;
    video = mountVideo(bay, catalog[index], note, volume, player => {
      const duration = player?.getDuration() || 0;
      const position = player?.getCurrentTime() || 0;
      const active = player?.getPlayerState() === 1;
      play.disabled = volume.disabled = !player;
      seek.disabled = !duration;
      seek.max = String(duration);
      seek.value = String(position);
      seek.style.setProperty("--played", (duration ? position / duration * 100 : 0) + "%");
      find(".elapsed").textContent = clock(position);
      find(".duration").textContent = clock(duration);
      play.setAttribute("aria-label", active ? "Pause" : "Play");
      play.querySelector("path")!.setAttribute("d", active ? "M4 3h4v14H4zM12 3h4v14h-4z" : "M5 2v16l13-8Z");
    });
  }

  // Eject the embed so only one player ever exists.
  function stopVideo() {
    video?.reset();
    video = undefined;
  }
  const radio = room.querySelector<HTMLElement>("#radio")!;
  radio.addEventListener("pickup", openVideo);
  radio.addEventListener("putdown", stopVideo);

  function select(next: number) {
    stopVideo();
    index = (next + catalog.length) % catalog.length;
    const song = catalog[index];
    original.href = watchLink(song.youtubeId);
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === index)));
    reveal(index);
    openVideo();
    onSelect(song);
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
  const tabs = catalog.map((song, i) => {
    const button = document.createElement("button");
    button.title = button.textContent = song.title;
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
  });
  resize.observe(row);
  play.onclick = () => video?.toggle();
  find(".previous").onclick = () => select(index - 1);
  find(".next").onclick = () => select(index + 1);
  seek.oninput = () => video?.seek(seek.valueAsNumber);
  // Map a keyboard-accessible slider onto the physical dial.
  function adjustVolume() {
    video?.adjust();
    volume.parentElement!.style.setProperty("--dial", (volume.valueAsNumber * 2.7 - 135) + "deg");
  }
  volume.oninput = adjustVolume;
  adjustVolume();

  // Restore the selected tape on browser Back without touching the SPA route.
  original.onclick = () => {
    if (location.protocol.startsWith("http")) {
      history.replaceState({ ...history.state, songId: catalog[index].id }, "");
    }
  };
  select(Math.max(0, catalog.findIndex(song => song.id === history.state?.songId)));
  return () => {
    radio.removeEventListener("putdown", stopVideo);
    radio.removeEventListener("pickup", openVideo);
    stopVideo();
    resize.disconnect();
  };
}
