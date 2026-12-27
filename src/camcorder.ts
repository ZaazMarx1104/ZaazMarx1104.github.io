import { mountExhibit } from "./exhibit.js";

const SCENE_MS = 7000;
const SCENE_COUNT = 3;

export function mountCamcorder(room: HTMLElement) {
  const dialog = room.querySelector<HTMLDialogElement>("#camcorder");
  if (!dialog) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const prevBtn = dialog.querySelector<HTMLButtonElement>(".scene-prev");
  const nextBtn = dialog.querySelector<HTMLButtonElement>(".scene-next");
  const toggleBtn = dialog.querySelector<HTMLButtonElement>(".scene-toggle");
  const countEl = dialog.querySelector<HTMLElement>(".scene-count");
  const stateEl = dialog.querySelector<HTMLElement>(".tape-state");
  const timeEl = dialog.querySelector<HTMLElement>(".tape-time");

  // Without scripts .say contains the introduction. Keep it by the title
  // when playback takes over the live region for captions and answers.
  for (const entry of dialog.querySelectorAll<HTMLElement>(".entry")) {
    const intro = document.createElement("p");
    intro.className = "tape-intro";
    intro.textContent = entry.dataset.say ?? "";
    entry.querySelector(".entry-head")!.after(intro);
  }

  let sceneIndex = 0;
  let playing = false;
  let asked = false;
  let timer: number | undefined;
  let currentEntry: HTMLElement | undefined;

  function clearTimer() {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function updateToggle() {
    toggleBtn?.setAttribute("aria-label", playing ? "Pause" : "Play");
    if (stateEl) stateEl.textContent = playing ? "▶ PLAY" : "❚❚ PAUSE";
    dialog!.toggleAttribute("data-playing", playing);
  }

  function showScene(entry: HTMLElement, next: number, updateSay = true) {
    sceneIndex = Math.max(0, Math.min(SCENE_COUNT - 1, next));
    const scenes = [...entry.querySelectorAll<HTMLElement>(".scene")];
    scenes.forEach((scene, i) => { scene.hidden = i !== sceneIndex; });
    if (countEl) countEl.textContent = `${sceneIndex + 1}/${SCENE_COUNT}`;
    if (timeEl) timeEl.textContent = `00:${String(sceneIndex * SCENE_MS / 1000).padStart(2, "0")}`;
    if (prevBtn) prevBtn.disabled = sceneIndex === 0;
    if (nextBtn) nextBtn.disabled = sceneIndex === SCENE_COUNT - 1;
    if (updateSay) {
      const caption = scenes[sceneIndex]?.querySelector("figcaption")?.textContent ?? "";
      const say = entry.querySelector<HTMLElement>(".say");
      if (say) say.textContent = caption;
    }
  }

  function pause() {
    clearTimer();
    playing = false;
    updateToggle();
  }

  function schedule() {
    clearTimer();
    timer = window.setTimeout(() => {
      timer = undefined;
      if (!playing || !currentEntry) return;
      if (sceneIndex < SCENE_COUNT - 1) {
        showScene(currentEntry, sceneIndex + 1, true);
        schedule();
      } else {
        pause();
      }
    }, SCENE_MS);
  }

  function startPlayback(entry: HTMLElement, restartFromFirst: boolean) {
    currentEntry = entry;
    if (restartFromFirst) sceneIndex = 0;
    asked = false;
    playing = true;
    showScene(entry, sceneIndex, true);
    updateToggle();
    schedule();
  }

  function openTape(entry: HTMLElement) {
    currentEntry = entry;
    asked = false;
    clearTimer();
    if (reduced.matches) {
      playing = false;
      showScene(entry, 0, true);
      updateToggle();
    } else {
      startPlayback(entry, true);
    }
  }

  const exhibit = mountExhibit(dialog, {
    onSelect: (_i, entry) => {
      if (dialog.open) openTape(entry);
      else {
        currentEntry = entry;
        playing = false;
        showScene(entry, 0, true);
        updateToggle();
      }
    },
    onPickup: (_i, entry) => openTape(entry),
    onPutdown: pause,
    onAsk: () => {
      pause();
      asked = true;
    },
  });

  if (!exhibit) return;

  if (prevBtn) {
    prevBtn.onclick = () => {
      if (!currentEntry) return;
      pause();
      asked = false;
      showScene(currentEntry, sceneIndex - 1, true);
    };
  }
  if (nextBtn) {
    nextBtn.onclick = () => {
      if (!currentEntry) return;
      pause();
      asked = false;
      showScene(currentEntry, sceneIndex + 1, true);
    };
  }
  if (toggleBtn) {
    toggleBtn.onclick = () => {
      if (!currentEntry) return;
      if (playing) {
        pause();
      } else {
        const restart = sceneIndex === SCENE_COUNT - 1 && !asked;
        startPlayback(currentEntry, restart);
      }
    };
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && playing) pause();
  });
}
