import { mountKanji } from "./kanji/character.js";
import { drawBay } from "./room/bay.js";
import { mountClock } from "./room/clock.js";
import { mountCrt } from "./room/crt.js";
import { drawDesk, drawWindow } from "./room/interior.js";
import { applyLighting, lighting } from "./room/lighting.js";
import { createScene } from "./room/scene.js";
import { mountSeaLions } from "./room/wildlife.js";

// Coordinate the room's independent controls and paint layers.
export function mountRoom(room: HTMLElement) {
  const canvas = room.querySelector<HTMLCanvasElement>(".scenery")!;
  const sprites = room.querySelector<HTMLCanvasElement>(".sea-lions")!;
  const traffic = room.querySelector<HTMLElement>(".bridge-traffic")!;
  const lamp = room.querySelector<HTMLButtonElement>(".desk-lamp")!;
  const screen = room.querySelector<HTMLElement>(".crt")!;

  const crt = mountCrt(room, screen);
  const kanji = mountKanji(room, screen, crt.repaint);
  const wildlife = mountSeaLions(sprites, kanji.lookAtLeap);
  let frame = 0;
  const clock = mountClock(room, schedule);

  // One snapshot drives the hands, lighting, canvas and moving overlays.
  function paint() {
    frame = 0;
    const hour = clock.paint();
    const light = lighting(hour);
    kanji.lookAtSunset(hour);
    applyLighting(room, light);
    crt.repaint();

    const scene = createScene(room, canvas, light);
    const bridge = drawBay(scene);
    drawWindow(scene, traffic, bridge);
    drawDesk(scene, lamp);
    wildlife.update(scene);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  lamp.onclick = () => {
    lamp.setAttribute("aria-pressed", String(lamp.getAttribute("aria-pressed") !== "true"));
    schedule();
  };

  const observer = new ResizeObserver(() => {
    crt.resize();
    schedule();
  });
  observer.observe(room);

  return () => {
    observer.disconnect();
    lamp.onclick = null;
    clock.dispose();
    wildlife.dispose();
    kanji.dispose();
    cancelAnimationFrame(frame);
  };
}
