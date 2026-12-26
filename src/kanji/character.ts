import { mountDialogue } from "./dialogue.js";
import { playGreeting } from "./greeting.js";

// Kanji owns the CRT modes, nap timer and reactions to the room.
export function mountKanji(room: HTMLElement, screen: HTMLElement, repaintCabinet: () => void) {
  const dialogue = mountDialogue(room, activity);
  const { welcome, conversation } = dialogue;
  const kanji = room.querySelector<HTMLButtonElement>(".kanji")!;
  const power = room.querySelector<HTMLButtonElement>(".power")!;
  const greeting = room.querySelector<HTMLElement>(".greeting")!;
  const skip = room.querySelector<HTMLElement>(".skip")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let stopGreeting: (() => void) | undefined;
  let nap = 0, glance = 0;
  let audio: AudioContext | undefined;

  // Browsers allow sound only after interaction. Keep the first visit silent.
  function hum() {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(82, now);
    oscillator.frequency.exponentialRampToValueAtTime(123, now + .35);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(.045, now + .09);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .85);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(now + .9);
  }

  // Only react to wildlife while awake on the welcome screen.
  function lookAtLeap(left: boolean) {
    if (screen.dataset.mode || welcome.hidden || kanji.classList.contains("dozing")) return;
    kanji.style.setProperty("--look", left ? "-2px" : "2px");
    glance = window.setTimeout(() => kanji.style.removeProperty("--look"), 1300);
  }

  function lookAtSunset(hour: number) {
    const sunset = hour >= 17 && hour < 19;
    screen.style.setProperty("--look", sunset ? "2px" : "0px");
    screen.style.setProperty("--up", sunset ? "-1px" : "0px");
  }

  // The idle timer runs only on the welcome screen.
  function activity() {
    if (screen.dataset.mode) return;
    clearTimeout(nap);
    kanji.classList.remove("dozing");
    kanji.setAttribute("aria-label", "Meet Kanji");
    if (!motion.matches && !welcome.hidden) {
      nap = window.setTimeout(() => {
        kanji.classList.add("dozing");
        kanji.setAttribute("aria-label", "Wake Kanji");
      }, 65000);
    }
  }

  // Stop the old sequence before changing power, focus or visibility.
  function mode(next: "intro" | "sleep" | "desktop") {
    stopGreeting?.();
    stopGreeting = undefined;
    clearTimeout(nap);
    const asleep = next === "sleep";
    const waking = screen.dataset.mode === "sleep" && next === "desktop";
    screen.classList.toggle("waking", waking);
    if (next === "desktop") delete screen.dataset.mode;
    else screen.dataset.mode = next;
    power.setAttribute("aria-label", asleep ? "Wake Kanji" : "Put Kanji to sleep");
    power.title = power.getAttribute("aria-label")!;
    power.classList.toggle("off", asleep);
    kanji.classList.toggle("dozing", asleep);
    kanji.setAttribute("aria-label", asleep ? "Wake Kanji" : "Skip intro");
    greeting.hidden = skip.hidden = next !== "intro";
    welcome.hidden = next === "desktop" && !conversation.hidden;
    repaintCabinet();
    if (next === "intro") {
      stopGreeting = playGreeting(greeting, motion, finish);
    } else if (next === "desktop") {
      activity();
      if (waking) hum();
    }
  }

  function finish() {
    const skipped = document.activeElement === skip;
    mode("desktop");
    if (skipped) kanji.focus({ preventScroll: true });
  }

  power.hidden = kanji.disabled = false;
  power.onclick = () => mode(screen.dataset.mode === "sleep" ? "desktop" : "sleep");
  skip.onclick = finish;
  kanji.onclick = () => {
    if (screen.dataset.mode) {
      if (!conversation.hidden) power.focus({ preventScroll: true });
      finish();
    } else if (kanji.classList.contains("dozing")) {
      activity();
      hum();
    } else {
      mode("intro");
      hum();
    }
  };
  screen.onkeydown = event => {
    if (event.key === "Escape" && screen.dataset.mode === "intro") finish();
  };
  room.addEventListener("pointerdown", interact);
  room.addEventListener("keydown", interact);
  function interact(event: Event) {
    if (!kanji.contains(event.target as Node)) activity();
  }

  // The receipt sends questions here.
  room.addEventListener("askkanji", takeQuestion);
  function takeQuestion() {
    if (screen.dataset.mode) finish();
    activity();
    dialogue.focus();
  }

  // Save the greeting for a visitor who can see the desk.
  let firstVisit = !room.querySelector("dialog[open]");
  if (firstVisit) try {
    firstVisit = !sessionStorage.getItem("kanji-intro");
    sessionStorage.setItem("kanji-intro", "seen");
  } catch { /* Storage is optional. */ }
  mode(firstVisit && !motion.matches ? "intro" : "desktop");

  return {
    lookAtLeap,
    lookAtSunset,
    dispose() {
      stopGreeting?.();
      clearTimeout(nap);
      clearTimeout(glance);
      room.removeEventListener("pointerdown", interact);
      room.removeEventListener("keydown", interact);
      room.removeEventListener("askkanji", takeQuestion);
      void audio?.close();
      screen.onkeydown = null;
      power.onclick = skip.onclick = kanji.onclick = null;
      kanji.style.removeProperty("--look");
      dialogue.dispose();
    },
  };
}
