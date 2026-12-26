import { mix } from "./lighting.js";
import type { Scene } from "./scene.js";

const round = Math.round;

// Draw from back to front. The window uses the bridge geometry to align traffic.
export function drawBay(scene: Scene) {
  drawSky(scene);
  drawWater(scene);
  drawDowntown(scene);
  return drawBridge(scene);
}

function drawSky(scene: Scene) {
  const { w, desk, sunX, sunY, sunRadius, visibility, context: c, rand, box, glow, oval, gradient } = scene;
  const { darkness, moon, sky, tint } = scene.light;
  const { top, mid, skyline } = sky;
  box(0, 0, w, desk, gradient(0, desk, [top, mid, skyline]));
  c.globalAlpha = darkness;
  for (let i = 0; i < w * 0.37; i++) {
    const x = rand() * w,
      y = rand() * desk * 0.7;
    box(x, y, 1, 1, "#ffe9bdac");
    if (i % 12 === 0) {
      box(x - 1, y, 3, 1, "#ffecc4a8");
      box(x, y - 1, 1, 3, "#ffecc4a8");
    }
  }
  c.globalAlpha = 1;
  c.globalAlpha = visibility;
  glow(sunX, sunY, sunRadius * 3.7, moon ? "#fff3cf61" : "#ffda70d9");
  oval(sunX, sunY, sunRadius, sunRadius, moon ? "#fff2d6" : "#fff4bd");
  c.globalAlpha = 1;
  const cloud = tint("#ffb58755", "#24163159");
  const lining = tint("#ffe8a951", "#af66862a");
  for (let i = 0; i < w * 0.17; i++) {
    const x = rand() * w,
      y = desk * (0.18 + rand() * 0.57),
      len = rand() * w * 0.1 + 6;
    for (let j = 0; j < len; j += 3) {
      const thick = round(
        (2 + rand() * 2 + len * 0.075) * Math.sin((Math.PI * j) / len),
      );
      box(x + j, y - thick, 3, thick, cloud);
      box(x + j, y, 3, 1, lining);
    }
  }
}

function drawWater(scene: Scene) {
  const { w, desk, horizon, water, sunX, sunRadius, visibility, box, rand, gradient } = scene;
  const { sky, moon, tint } = scene.light;
  const { far, near } = sky;
  for (let x = 0; x < w; x += 2) {
    const hill =
      water -
      round(
        horizon *
          (0.052 +
            0.026 * Math.sin(x / 13) +
            0.018 * Math.sin(x / 6) +
            0.065 * Math.cos((x / w) * 9)),
      );
    box(x, hill, 2, desk - hill, far);
  }
  box(
    0,
    water,
    w,
    desk - water,
    gradient(water, desk, [
      tint("#dc846f", "#734060"),
      tint("#72516a", "#232441"),
      near,
    ]),
  );
  const glint = mix("#ffe39b00", moon ? "#eee1ff99" : "#ffe39bcc", visibility);
  for (let i = 0; i < w * 1.5; i++) {
    const x = rand() * w,
      y = water + rand() * (desk - water);
    const shine = Math.abs(x - sunX) < sunRadius * rand();
    // Consume the same random numbers regardless of the reflection position.
    const length = 1 + rand() * 7;
    const ripple = rand() > 0.5 ? "#ffad952f" : "#2a203341";
    box(x, y, length, 1, ripple);
    if (shine) box(x, y, length, 1, glint);
  }
}

function drawDowntown(scene: Scene) {
  const { w, tall, horizon, water, honey, edge, box, oval, rand } = scene;
  const { sky, tint } = scene.light;
  const { near } = sky;
  const windows = tint("#ffcc8833", honey + "ff");
  // Downtown, with a tapered Transamerica Pyramid and rounded Salesforce crown.
  for (let x = w * (tall ? 0.52 : 0.68); x < w;) {
    const width = round(3 + rand() * w * 0.019);
    const roof = water - round(horizon * (0.04 + 0.14 * rand()));
    box(x, roof, width, water - roof, near);
    box(x, roof, 1, water - roof, edge);
    for (let j = roof + 2; j < water - 1; j += 3)
      for (let i = 2; i < width; i += 3)
        if (rand() > 0.56) box(x + i, j, 1, 1, windows);
    x += width + 1;
  }
  const towerX = round(w * (tall ? 0.585 : 0.816)),
    pyramidX = round(w * (tall ? 0.68 : 0.764));
  const half = round(w * 0.012);
  const towerTop = water - round(horizon * 0.32);
  box(towerX - half, towerTop + 4, 2 * half + 1, water - towerTop - 4, near);
  oval(towerX, towerTop + 4, half, 5, near);
  for (let i = 1; i <= 3; i++)
    box(
      towerX - half + 1,
      towerTop + i,
      half * 2 - 1,
      1,
      tint("#f5ac82", "#ffe5bc"),
    );
  for (let i = 7; i < water - towerTop; i += 3)
    box(towerX - half + 1, towerTop + i, half, 1, edge);
  for (let j = 0; j < horizon * 0.28; j++) {
    const r = round(j * 0.135);
    box(pyramidX - r, water - horizon * 0.28 + j, 2 * r + 1, 1, near);
    box(
      pyramidX - r,
      water - horizon * 0.28 + j,
      1,
      1,
      tint("#ffcb94", "#cc8779"),
    );
  }
  box(pyramidX, water - horizon * 0.28 - 3, 1, 4, honey);
}

function drawBridge(scene: Scene) {
  const { w, tall, horizon, water, desk, honey, ink, box, line, glow, rand } = scene;
  const { sky, tint } = scene.light;
  const { near } = sky;
  const windows = tint("#ffcc8833", honey + "ff");
  // Golden Gate. Suspension cables, vertical hangers, stepped steel piers.
  const left = round(w * (tall ? 0.13 : 0.108)),
    right = round(w * (tall ? 0.438 : 0.226));
  const deck = water - round(horizon * 0.09),
    rise = round(horizon * 0.3);
  const steel = tint("#b83825", "#8a3e48"),
    rim = tint("#ff8446", "#fa8250");
  const span = right - left;
  for (let x = 0; x < right + span; x++) {
    const t = (x - left) / span;
    const sag = t < 0 ? -t * 1.48 : t > 1 ? (t - 1) * 1.48 : 3.24 * t * (1 - t);
    const y = deck - rise + round(sag * rise);
    if (y < deck) {
      box(x, y, 1, 2, steel);
      if ((x - left) % Math.max(3, round(span / 13)) === 0)
        box(x, y, 1, deck - y, steel);
      if (x % 5 === 0) box(x, y, 1, 1, windows);
    }
  }
  for (const x of [left, right]) {
    const top = deck - rise - 3;
    const d = Math.max(3, round(rise * 0.11));
    const leg = Math.max(2, round(d * 0.56));
    box(x - d - leg, water + 3, 2 * d + leg * 2, 4, near);
    for (const offset of [-d, d]) {
      box(x + offset, top, leg, water - top + 4, steel);
      box(x + offset, top, 1, water - top + 2, rim);
      box(x + offset, top - 1, 1, 1, "#ffe9a0");
      glow(x + offset, top - 1, 4, "#ff744560");
    }
    for (let i = 0; i < 4; i++)
      box(
        x - d,
        top + 3 + round(i * rise * 0.235),
        2 * d,
        Math.max(2, round(rise * 0.055)),
        steel,
      );
    for (let j = 8; j < desk - water; j += 3)
      box(x - d + rand() * d, water + j, d * rand() + 1, 1, "#e86c5380");
  }
  box(0, deck, right + span, 4, steel);
  box(0, deck + 3, right + span, 1, near);
  for (let i = 0; i < right + span; i += 5) box(i, deck, 1, 1, honey);
  for (const x of [w * 0.18, w * 0.71]) {
    const y = water + round(horizon * 0.105);
    line(x - 4, y, x + 5, y, 1, ink);
    for (let i = 0; i < 6; i++)
      box(x - i * 0.55, y - 7 + i, 1 + i * 0.55, 1, "#ffddb9");
  }
  return { deck, end: right + span };
}
