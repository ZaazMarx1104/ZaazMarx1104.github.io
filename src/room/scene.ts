import type { Lighting } from "./lighting.js";

// Size the painting in whole pixels. DOM controls use the same coordinates
// when we place the cars, the lamp hit area and the sea lion overlay.
export function createScene(room: HTMLElement, canvas: HTMLCanvasElement, light: Lighting) {
  const pixel = Math.max(
    1.5,
    Math.min(room.clientWidth / 320, room.clientHeight / 300),
  );
  canvas.width = Math.round(room.clientWidth / pixel);
  canvas.height = Math.round(room.clientHeight / pixel);
  const { width: w, height: h } = canvas;
  const context = canvas.getContext("2d")!;
  const desk = Math.round(
    (h * parseFloat(getComputedStyle(room).getPropertyValue("--desk"))) / 100,
  );
  const tall = desk < h * 0.65;
  const pc = room.querySelector<HTMLElement>(".pc")!;
  const pcTop = (pc.getBoundingClientRect().top - room.getBoundingClientRect().top) / pixel;
  const pcWidth = pc.offsetWidth / pixel;

  // On narrow screens the entire panorama fits above the monitor.
  const horizon = tall ? pcTop : desk;
  const water = Math.round(horizon * 0.69);
  const { tint, progress, altitude } = light;
  const ink = "#241527",
    wood = tint("#71373a", "#482839"),
    edge = tint("#cb7550", "#92514c"),
    honey = "#ffda84";
  const round = Math.round;

  // Rise behind the bridge and set beyond downtown. Clear the CRT at noon.
  const sunX = w * (0.13 + 0.74 * progress);
  const peak = tall ? horizon * 0.29 : Math.min(horizon * 0.21, pcTop * 0.32);
  const sunY = peak + (horizon * 0.7 - peak) * (1 - altitude) ** 2;
  const sunRadius = Math.max(2, round(Math.min(horizon * 0.09, w * 0.055, peak * 0.8)));
  const visibility = Math.min(1, altitude * 5);

  // Reset the seed once per painting. All layers consume the same stream,
  // keeping stars, windows and wood grain still as the clock moves.
  let seed = 2463;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function box(
    x: number,
    y: number,
    a: number,
    b: number,
    color: string | CanvasGradient,
  ) {
    context.fillStyle = color;
    context.fillRect(round(x), round(y), round(a), round(b));
  }

  function line(
    x: number,
    y: number,
    u: number,
    v: number,
    r: number,
    color: string,
  ) {
    const n = Math.max(Math.abs(u - x), Math.abs(v - y), 1);
    for (let i = 0; i <= n; i++)
      box(x + ((u - x) * i) / n, y + ((v - y) * i) / n, r, r, color);
  }

  function glow(x: number, y: number, r: number, col: string) {
    const g = context.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, col.slice(0, 7) + "00");
    box(x - r, y - r, 2 * r, 2 * r, g);
  }

  function oval(x: number, y: number, a: number, b: number, color: string) {
    for (let j = -b; j <= b; j++) {
      const radius = round(a * Math.sqrt(1 - (j * j) / (b * b)));
      box(x - radius, y + j, radius * 2 + 1, 1, color);
    }
  }

  function gradient(y: number, end: number, colors: string[]) {
    const g = context.createLinearGradient(0, y, 0, end);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  }

  return {
    w, h, desk, tall, pcTop, pcWidth, horizon, water,
    light, ink, wood, edge, honey, sunX, sunY, sunRadius, visibility,
    context, rand, box, line, glow, oval, gradient,
  };
}

export type Scene = ReturnType<typeof createScene>;
