import type { Song } from "./player.js";

// Only the public YouTube IFrame API controls the visible third-party player.
type Receiver = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(percent: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy(): void;
};
type YouTube = {
  Player: new (element: HTMLElement, options: {
    videoId: string;
    playerVars: { playsinline: number; origin?: string };
    events: { onReady(): void; onStateChange(): void; onError(): void };
  }) => Receiver;
};
const ytWindow = window as Window & { YT?: YouTube; onYouTubeIframeAPIReady?: () => void };
let pending: Promise<YouTube> | undefined;

// Load the API once, only while the receiver is open. A failed request can be retried.
function loadAPI() {
  if (ytWindow.YT?.Player) return Promise.resolve(ytWindow.YT);
  return pending ??= new Promise<YouTube>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    const timer = window.setTimeout(fail, 12000);
    function fail() {
      clearTimeout(timer);
      script.remove();
      pending = undefined;
      reject(new Error("YouTube API unavailable"));
    }
    script.onerror = fail;
    ytWindow.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      if (ytWindow.YT?.Player) resolve(ytWindow.YT);
      else fail();
    };
    document.head.append(script);
  });
}

// Return a controller immediately so navigation can cancel an in-flight load.
export function mountVideo(bay: HTMLElement, song: Song, note: HTMLElement,
                           volume: HTMLInputElement, update: (p?: Receiver) => void) {
  const slot = bay.querySelector<HTMLElement>(".video-slot")!;
  const start = bay.querySelector<HTMLButtonElement>(".video-start")!;
  let player: Receiver | undefined;
  let generation = 0;
  let timeout = 0;
  let interval = 0;

  // Discard late callbacks and stop playback when the radio leaves the screen.
  function reset() {
    generation++;
    clearTimeout(timeout);
    clearInterval(interval);
    player?.destroy();
    player = undefined;
    slot.replaceChildren();
    start.hidden = false;
    start.disabled = false;
    start.textContent = "Connecting…";
    note.textContent = [song.title, song.artist, song.collection].join(" · ");
    update();
  }

  // Keep the fallback visible even if embeds are restricted by the browser.
  async function connect() {
    const attempt = ++generation;
    start.disabled = true;
    start.textContent = "Connecting…";
    const fail = () => {
      if (attempt !== generation) return;
      reset();
      start.textContent = "Retry YouTube";
      note.textContent = "Player unavailable here";
    };
    try {
      const api = await loadAPI();
      if (attempt !== generation) return;
      start.hidden = true;
      const target = slot.appendChild(document.createElement("div"));
      timeout = window.setTimeout(fail, 15000);
      const sync = () => {
        if (attempt === generation && player) update(player);
      };
      player = new api.Player(target, {
        videoId: song.youtubeId,
        playerVars: { playsinline: 1, origin: location.origin === "null" ? undefined : location.origin },
        events: {
          onReady() {
            if (attempt !== generation || !player) return;
            clearTimeout(timeout);
            player.setVolume(volume.valueAsNumber);
            sync();
            interval = window.setInterval(sync, 250);
          },
          onStateChange: sync,
          onError: fail,
        },
      });
    } catch { fail(); }
  }

  reset();
  start.onclick = connect;
  void connect();
  return {
    reset,
    // Reflect the actual player state, including clicks inside the iframe.
    toggle() {
      if (player?.getPlayerState() === 1) player.pauseVideo();
      else player?.playVideo();
    },
    seek(seconds: number) { player?.seekTo(seconds, true); },
    adjust() { player?.setVolume(volume.valueAsNumber); },
  };
}
