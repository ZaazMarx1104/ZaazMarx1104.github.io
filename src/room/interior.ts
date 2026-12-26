import { mix } from "./lighting.js";
import type { Scene } from "./scene.js";

const round = Math.round;

// Match the traffic mask to the painted posts and the visible part of the deck.
export function drawWindow(scene: Scene, traffic: HTMLElement, bridge: { deck: number; end: number }) {
  const { w, h, tall, desk, pcTop, pcWidth, ink, wood, edge, box, glow } = scene;
  const { tint } = scene.light;
  // Deep timber window jambs.
  const margin = round(w * (tall ? 0.026 : 0.06));
  for (const x of [0, w - margin]) {
    box(x, 0, margin, desk, wood);
    for (let j = 0; j < margin; j += 4) box(x + j, 0, 1, desk, "#23142b40");
  }
  function jamb(x: number, size: number) {
    box(x, 0, size, desk, ink);
    box(x + 1, 0, size - 3, desk, wood);
    box(x + size - 2, 0, 1, desk, edge);
  }
  jamb(margin - 5, 9);
  jamb(w - margin - 4, 9);
  const posts = [0.296, 0.5, 0.715].map(x => round(w * x - 2));
  for (const x of posts) jamb(x, 5);

  // Clip the moving sprites to the gaps in the window, behind the monitor.
  const start = margin + 4;
  // Keep the crossing duration tied to the visible road on wide screens.
  const end = tall ? bridge.end : Math.min(bridge.end, (w - pcWidth) / 2);
  const pct = (x: number) => (x - start) * 100 / (end - start) + "%";
  const gaps = posts.filter(x => x < end).map(x =>
    `black ${pct(x)}, transparent ${pct(x)} ${pct(x + 5)}, black ${pct(x + 5)}`);
  traffic.style.maskImage = gaps.length
    ? `linear-gradient(to right, black, ${gaps.join(", ")}, black)`
    : "none";
  traffic.style.left = start * 100 / w + "%";
  traffic.style.width = (end - start) * 100 / w + "%";
  traffic.style.bottom = (h - bridge.deck - 2) * 100 / h + "%";
  traffic.style.height = 7 * 100 / h + "%";
  for (const y of [
    0,
    tall ? pcTop * 0.12 : desk * 0.15,
    tall ? pcTop * 0.9 : desk * 0.835,
    desk - 10,
  ]) {
    box(margin, y, w - 2 * margin, 6, ink);
    box(margin, y + 1, w - 2 * margin, 2, wood);
    box(margin, y, w - 2 * margin, 1, edge);
  }
  box(margin - 6, desk - 8, w - margin * 2 + 12, 8, wood);
  box(margin - 6, desk - 8, w - margin * 2 + 12, 2, edge);
  // Festoon lights sag between the window corners.
  const point = (x: number) =>
    round(1 + desk * 0.11 * Math.abs(Math.sin((x / w) * Math.PI * 2)));
  for (let x = 0; x < w; x++) box(x, point(x), 1, 1, ink);
  for (let x = w / 36; x < w; x += w / 18) {
    const y = point(x);
    box(x, y, 1, 4, ink);
    box(x - 1, y + 3, 3, 2, wood);
    glow(x, y + 6, 12, tint("#ffae4320", "#ffae43b0"));
    box(x - 1, y + 5, 3, 3, "#fff1a9");
  }
}

// Layer the foreground in order so the light falls across the wood.
export function drawDesk(scene: Scene, toggle: HTMLButtonElement) {
  drawBoards(scene);
  drawPlant(scene);
  drawLamp(scene, toggle);
  drawKeyboard(scene);
}

function drawBoards(scene: Scene) {
  const { w, h, desk, edge, wood, ink, sunX, visibility, box, rand, gradient, glow } = scene;
  const { moon } = scene.light;
  // Desk boards, grain and reflected light.
  box(0, desk, w, h - desk, gradient(desk, h, [edge, wood, ink]));
  for (let i = 0; i < w * 2; i++)
    box(
      rand() * w,
      desk + rand() * (h - desk),
      rand() * 16,
      1,
      rand() > 0.5 ? "#ffb76b16" : "#1e102320",
    );
  for (const y of [0.03, 0.27, 0.62, 0.97]) {
    box(0, desk + (h - desk) * y, w, 1, "#261323aa");
    box(0, desk + (h - desk) * y + 1, w, 1, "#ffbd712e");
  }
  glow(sunX, desk, w * 0.26, mix("#ffa46600", moon ? "#9484fd42" : "#ffb06799", visibility));
}

function drawPlant(scene: Scene) {
  const { w, tall, desk, line, box, rand } = scene;
  // A leafy plant on the sill.
  const pot = w * (tall ? 0.04 : 0.12),
    base = desk - 7;
  const scale = tall ? 0.62 : 1;
  for (let i = 0; i < 14; i++) {
    const angle = (i / 13 - 0.5) * 2.85,
      length = (23 + rand() * 26) * scale;
    const dx = Math.sin(angle),
      dy = -Math.cos(angle);
    line(
      pot,
      base - 15,
      pot + dx * length,
      base - 15 + dy * length,
      1,
      "#22372c",
    );
    for (let j = 0; j < 18 * scale; j++) {
      const r = Math.sin((j / (18 * scale)) * Math.PI) * 5 * scale;
      const x = pot + dx * (length - j),
        y = base - 15 + dy * (length - j);
      line(
        x - dy * r,
        y + dx * r,
        x + dy * r,
        y - dx * r,
        2,
        ["#283634", "#425638", "#66753e"][i % 3],
      );
    }
  }
  box(pot - 10, base - 15, 20, 15, "#8c4138");
  box(pot - 12, base - 17, 24, 4, "#dc7f4d");
  box(pot - 7, base - 13, 10, 12, "#bd5938");
}

function drawLamp(scene: Scene, toggle: HTMLButtonElement) {
  const { w, h, tall, desk, pcTop, pcWidth, ink, edge, line, oval, glow, box } = scene;
  const { tint } = scene.light;
  // Articulated brass desk light.
  const lit = toggle.getAttribute("aria-pressed") === "true";
  const lamp = round(w * (tall ? 0.97 : 0.93));
  // Lift the shade above the CRT when the desk is narrow.
  const lampScale = tall ? Math.min(0.85, w / 300) : 1;
  const bulbX = round(w * (tall ? 0.855 : 0.845));
  const bulbY = tall && pcWidth > w * 0.55
    ? round(pcTop - pcWidth * 0.089 - 9)
    : desk - 63;
  const joint = bulbY - round(7 * lampScale);
  const shadeTop = bulbY - round(19 * lampScale);
  const pivot = lamp + (tall ? 0 : 5);
  line(lamp, desk, pivot, joint, 4, ink);
  line(pivot, joint, bulbX, shadeTop, 4, ink);
  line(pivot + 1, joint + 1, bulbX, shadeTop + 1, 1, "#e79955");
  oval(pivot + 1, joint + 1, 5, 5, ink);
  oval(pivot + 1, joint + 1, 2, 2, edge);
  oval(lamp, desk, 14, 3, ink);
  if (lit) {
    glow(bulbX, bulbY + 8, 56 * lampScale, tint("#ffb34c65", "#ffb34cda"));
    glow(bulbX, desk + 8, 49 * lampScale, tint("#ffbe6535", "#ffb35188"));
  }
  const radius = round(22 * lampScale);
  const height = round(16 * lampScale);
  for (let i = 0; i < height; i++) {
    const halfWidth = radius - height + i;
    box(bulbX - halfWidth, bulbY - height + i, halfWidth * 2, 1,
      i < 3 ? "#d79752" : lit ? "#2a4140" : "#1d3034");
  }
  box(bulbX - radius, bulbY, radius * 2, 2, lit ? "#ffcb79" : "#865648");
  oval(bulbX, bulbY + 2, round(5 * lampScale), 3, lit ? "#fff2ad" : "#73616b");
  toggle.style.left = bulbX * 100 / w + "%";
  toggle.style.top = (bulbY - height / 2) * 100 / h + "%";
  toggle.style.width = radius * 200 / w + "%";
  toggle.style.height = (height + 14) * 100 / h + "%";
}

function drawKeyboard(scene: Scene) {
  const { w, h, tall, ink, wood, box, oval } = scene;
  const kw = round(Math.min(w * (tall ? 0.54 : 0.34), h * 0.58)),
    kh = round(kw * 0.17),
    ky = round(h * (tall ? 0.886 : 0.855));
  // Keyboard and coiled mouse lead.
  const mx = w * 0.5 + kw * 0.64;
  for (let i = 0; i < 26; i++)
    box(mx + 4 * Math.sin(i * 0.25), ky - i, 1, 1, ink);
  oval(mx, ky + kh * 0.5, round(kw * 0.052), round(kh * 0.48), ink);
  oval(mx, ky + kh * 0.5 - 2, round(kw * 0.045), round(kh * 0.43), "#d89971");
  box(mx, ky + 1, 1, kh * 0.35, wood);
  for (let j = 0; j < kh; j++) {
    const extra = round(j * 0.35);
    box(w / 2 - kw / 2 - extra, ky + j, kw + 2 * extra, 5, ink);
    box(
      w / 2 - kw / 2 - extra + 1,
      ky + j,
      kw + 2 * extra - 2,
      2,
      j > kh - 3 ? "#a76650" : "#edb783",
    );
  }
  for (let row = 0; row < 4; row++) {
    const cell = (kw - 6 + row * 3) / 14;
    for (let k = 0; k < 14; k++) {
      if (row === 3 && k > 3 && k < 10) continue;
      const x = w / 2 + (k - 7) * cell,
        y = ky + 2 + (row * (kh - 4)) / 4;
      const len = cell * (row === 3 && k === 3 ? 7 : 1) - 1;
      box(x, y, len, kh / 4 - 1, "#713f3f");
      box(
        x,
        y,
        len,
        Math.max(1, kh / 4 - 3),
        k === 13 ? "#bb5e43" : k < 2 ? "#b88062" : "#ffe0ab",
      );
    }
  }
}
