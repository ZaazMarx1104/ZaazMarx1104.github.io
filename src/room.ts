// Paint in whole pixels. The monitor and desk links stay native HTML.
const skies = {
  dawn: ["#54517b", "#d58287", "#ffca85", "#945166", "#572e47"],
  day: ["#7596ac", "#f6bb87", "#ffe4a8", "#c47c5f", "#794351"],
  golden: ["#a35c80", "#f88358", "#ffda87", "#ae5151", "#663447"],
  dusk: ["#342958", "#be536b", "#ff9960", "#713554", "#422241"],
  night: ["#110f2a", "#392951", "#a65468", "#39223f", "#211933"],
};

// Local wall time drives an illustrated 12-hour arc. Matching endpoints
// keep both the sky and indoor lighting continuous across midnight.
const stops: [number, keyof typeof skies, number][] = [
  [0, "night", 1], [4.5, "night", 1], [6, "dawn", 0.5],
  [9, "day", 0], [14, "day", 0], [17.5, "golden", 0.12],
  [18.75, "dusk", 0.7], [20, "night", 1], [24, "night", 1],
];

function mix(a: string, b: string, t: number) {
  return "#" + a.slice(1).replace(/../g, (pair, i) => {
    const start = parseInt(pair, 16);
    const end = parseInt(b.slice(i + 1, i + 3), 16);
    return Math.round(start + (end - start) * t).toString(16).padStart(2, "0");
  });
}

function lighting(hour: number) {
  const i = stops.findIndex(([at]) => at > hour);
  const [start, from, low] = stops[i - 1];
  const [end, to, high] = stops[i];
  const f = (hour - start) / (end - start);
  const t = f * f * (3 - 2 * f);
  const darkness = low + (high - low) * t;
  const tint = (day: string, night: string) => mix(day, night, darkness);
  const sky = skies[from].map((color, j) => mix(color, skies[to][j], t));
  const moon = hour < 6 || hour >= 18;
  const progress = ((hour + 6) % 12) / 12;
  const altitude = Math.sin(Math.PI * progress);
  return { sky, tint, darkness, moon, progress, altitude };
}

function draw(
  room: HTMLElement,
  canvas: HTMLCanvasElement,
  light: ReturnType<typeof lighting>,
) {
  const pixel = Math.max(
    1.5,
    Math.min(room.clientWidth / 320, room.clientHeight / 300),
  );
  const w = (canvas.width = Math.round(room.clientWidth / pixel));
  const h = (canvas.height = Math.round(room.clientHeight / pixel));
  const c = canvas.getContext("2d")!;
  const desk = Math.round(
    (h * parseFloat(getComputedStyle(room).getPropertyValue("--desk"))) / 100,
  );
  const tall = desk < h * 0.65;
  const { sky, tint, darkness, moon, progress, altitude } = light;
  const [top, mid, skyline, far, near] = sky;
  const ink = "#241527",
    wood = tint("#71373a", "#482839"),
    edge = tint("#cb7550", "#92514c"),
    honey = "#ffda84";
  const round = Math.round;
  let seed = 2463;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function box(
    x: number,
    y: number,
    a: number,
    b: number,
    color: string | CanvasGradient,
  ) {
    c.fillStyle = color;
    c.fillRect(round(x), round(y), round(a), round(b));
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
    const g = c.createRadialGradient(x, y, 0, x, y, r);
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
    const g = c.createLinearGradient(0, y, 0, end);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  }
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
  const pcTop =
    (room.querySelector<HTMLElement>(".pc")!.getBoundingClientRect().top -
      room.getBoundingClientRect().top) /
    pixel;
  const horizon = tall ? pcTop : desk;
  // Rise behind the bridge and set beyond downtown. Clear the CRT at noon.
  const sx = w * (0.13 + 0.74 * progress);
  const peak = tall ? horizon * 0.29 : Math.min(horizon * 0.21, pcTop * 0.32);
  const sy = peak + (horizon * 0.7 - peak) * (1 - altitude) ** 2;
  const sr = Math.max(2, round(Math.min(horizon * 0.09, w * 0.055, peak * 0.8)));
  const visibility = Math.min(1, altitude * 5);
  c.globalAlpha = visibility;
  glow(sx, sy, sr * 3.7, moon ? "#fff3cf61" : "#ffda70d9");
  oval(sx, sy, sr, sr, moon ? "#fff2d6" : "#fff4bd");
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
  // The bridge and skyline share one compressed panorama. On narrow screens
  // the whole bay sits in the glass above the monitor.
  const water = round(horizon * 0.69);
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
    const shine = Math.abs(x - sx) < sr * rand();
    // Consume the same random numbers regardless of the reflection position.
    const length = 1 + rand() * 7;
    const ripple = rand() > 0.5 ? "#ffad952f" : "#2a203341";
    box(x, y, length, 1, ripple);
    if (shine) box(x, y, length, 1, glint);
  }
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
  const traffic = room.querySelector<HTMLElement>(".bridge-traffic")!;
  const start = margin + 4;
  // Keep the crossing duration tied to the visible road on wide screens.
  const pcWidth = room.querySelector<HTMLElement>(".pc")!.offsetWidth / pixel;
  const end = tall ? right + span : Math.min(right + span, (w - pcWidth) / 2);
  const pct = (x: number) => (x - start) * 100 / (end - start) + "%";
  const gaps = posts.filter(x => x < end).map(x =>
    `black ${pct(x)}, transparent ${pct(x)} ${pct(x + 5)}, black ${pct(x + 5)}`);
  traffic.style.maskImage = gaps.length
    ? `linear-gradient(to right, black, ${gaps.join(", ")}, black)`
    : "none";
  traffic.style.left = start * 100 / w + "%";
  traffic.style.width = (end - start) * 100 / w + "%";
  traffic.style.bottom = (h - deck - 2) * 100 / h + "%";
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
  glow(sx, desk, w * 0.26, mix("#ffa46600", moon ? "#9484fd42" : "#ffb06799", visibility));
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
  // Articulated brass desk light.
  const toggle = room.querySelector<HTMLButtonElement>(".desk-lamp")!;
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

  // Stay within open water, clear of sailboats, window posts and the lamp.
  const shallow = tall && pcTop - pcWidth * .089 - water < horizon * .14;
  const spots = shallow
    ? [[4, 12], [20, 28]]
    : tall
      ? [[5, 16], [31, 48], [52, 67]]
      : [[19, 25.5], [74, 82]];
  return {
    w, h, spots,
    maxWidth: Math.min(13, 100 * horizon * .27 / w),
    low: (water + horizon * (shallow ? .045 : .068)) * 100 / h,
    high: (water + horizon * (shallow ? .075 : .115)) * 100 / h,
    foam: tint("#ffedc9", "#d8c3ee"),
    fur: tint("#925746", "#9a7892"),
  };
}

// Only this small, transparent sprite layer repaints during a leap.
function seaLions(canvas: HTMLCanvasElement, onLeap: (left: boolean) => void) {
  const ctx = canvas.getContext("2d")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let timer = 0;
  let frame = 0;
  let bay: ReturnType<typeof draw> | undefined;
  let previous = -1;
  const random = (low: number, high: number) => low + Math.random() * (high - low);

  const body = new Path2D("M-10 2l-7 -1 3 4 -2 3 7 -3Q-3 8 5 3L10 -2L15 -3L15 -6L12 -7Q9 -13 5 -6Q-5 -7 -10 2");
  const highlight = new Path2D("M-11 4Q-5 -7 5 -5L8 -8L12 -7L10 -4L6 -2Q-2 -3 -11 4");
  const flipper = new Path2D("M3 0Q1 7 -7 9L-2 1Z");
  function splash(x: number, t: number) {
    if (t < 0 || t >= 1) return;
    ctx.fillStyle = bay!.foam;
    ctx.globalAlpha = 1 - t * t;
    for (const sign of [-1, 1]) {
      ctx.fillRect(x + sign * Math.round(3 + 10 * t) - 4, 39, 8, 1);
      ctx.fillRect(x + sign * Math.round(4 + 7 * t) - 2, 41, 4, 1);
      for (let i = 0; i < 4; i++) {
        const rise = (5 + i * 3) * 4 * t * (1 - t);
        ctx.fillRect(x + sign * Math.round((16 - i * 4) * t), 38 - Math.round(rise), 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function leap() {
    if (!bay) return;
    const spots = bay.spots.filter((_, i) => i !== previous);
    const spot = spots[Math.floor(Math.random() * spots.length)];
    previous = bay.spots.indexOf(spot);
    const width = Math.min(spot[1] - spot[0], bay.maxWidth) * random(.88, 1);
    canvas.style.width = width + "%";
    canvas.style.left = random(spot[0], spot[1] - width) + "%";
    canvas.style.top = random(bay.low, bay.high) + "%";
    canvas.style.transform = Math.random() < .5 ? "scaleX(-1)" : "none";
    onLeap(spot[0] < 50);
    const duration = random(1000, 1450);
    const height = random(22, 30);
    const start = performance.now();

    function animate(now: number) {
      const t = (now - start) / duration;
      ctx.clearRect(0, 0, 100, 44);
      if (t >= 1.42) {
        timer = window.setTimeout(leap, random(2200, 6700));
        return;
      }
      if (t <= 1) {
        const x = Math.round(15 + 70 * t);
        const y = Math.round(52 - 4 * (height + 13) * t * (1 - t));
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, 100, 39);
        ctx.clip();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(4 * (height + 13) * (2 * t - 1), 70));
        // Paired hind flippers, arched back, muzzle and a sweeping foreflipper.
        ctx.fillStyle = "#261d2d";
        ctx.fill(body);
        ctx.fillStyle = bay!.fur;
        ctx.fill(highlight);
        ctx.fillStyle = "#21192b";
        ctx.fillRect(10, -7, 2, 2);
        ctx.fillRect(14, -6, 2, 2);
        ctx.rotate(.4 * Math.sin(t * Math.PI * 2));
        ctx.fill(flipper);
        ctx.restore();
      }
      splash(21, (t - .06) / .44);
      splash(79, (t - .89) / .53);
      frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  }

  function stop() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, 100, 44);
  }
  function restart() {
    stop();
    if (!motion.matches && !document.hidden && bay)
      timer = window.setTimeout(leap, random(900, 2300));
  }
  motion.addEventListener("change", restart);
  document.addEventListener("visibilitychange", restart);
  return {
    update(next: ReturnType<typeof draw>) {
      const resized = next.w !== bay?.w || next.h !== bay?.h;
      bay = next;
      if (resized) restart();
    },
    dispose() {
      stop();
      motion.removeEventListener("change", restart);
      document.removeEventListener("visibilitychange", restart);
    },
  };
}


// Draw vertical pixel strips so the shell, switches and foot share a bowed profile.
function cabinet(room: HTMLElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const sleeping = !!room.querySelector(".crt[data-mode=sleep]");
  const style = getComputedStyle(room);
  const ink = style.getPropertyValue("--outline");
  const cream = style.getPropertyValue("--shell");
  const shade = style.getPropertyValue("--shade");
  ctx.clearRect(0, 0, 180, 170);
  for (let x = 0; x < 180; x++) {
    const dx = Math.abs(x - 89.5);
    const curve = (dx / 90) ** 2;
    const strip = (a: number, b: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, Math.round(a), 1, Math.round(b) - Math.round(a));
    };

    if (dx < 68) {
      const foot = 170 - 13 * curve;
      const shoulder = 138 + Math.max(0, dx - 54) ** 1.4 * 0.39;
      strip(shoulder, foot, ink);
      strip(shoulder + 2, foot - 1, shade);
      const lip = Math.max(shoulder + 3, foot - 9 + (x < 67 ? 5 : 0));
      if (lip < foot - 3) strip(lip, foot - 3, cream);
      if (shoulder + 1 < foot - 12) strip(shoulder + 1, foot - 12, "#55313e");
    }

    const top = 15 * curve;
    const bottom = 154 - 16 * curve;
    strip(top, bottom, ink);
    if (dx > 88) continue;
    strip(top + 1, bottom - 1, shade);
    strip(top + 2, bottom - 6, cream);
    strip(top + 1, top + 3, "#ffe9b5");
    strip(top + 1, Math.min(bottom - 6, Math.max(top + 1, 113 - x)), "#32193450");

    // Recess and dark rubber lip behind the curved glass.
    const rim = Math.max(0, dx - 78) ** 2;
    if (dx < 84) {
      strip(13 + 10 * curve + rim, 135 - 10 * curve - rim, shade);
      strip(80, 136 - 10 * curve - rim, "#ffe6b3");
      strip(15 + 10 * curve + rim, 134 - 10 * curve - rim, ink);
    }

    const y = bottom - 11;
    if (x >= 54 && x < 90 && x % 12 < 11) {
      strip(y - 1, y + 2, ink);
      if (x % 12 > 0) strip(y - 1, y + 1, shade);
    }
    if (x >= 115 && x < 124) {
      const edge = Math.abs(x - 119) > 3 ? 1 : 0;
      strip(y - 2 + edge, y + 2 - edge, ink);
      strip(y - 1 + edge, y + 2 - edge, shade);
    }
    if (x >= 150 && x < 155) {
      const edge = Math.abs(x - 152) === 2 ? 1 : 0;
      strip(y - 3 + edge, y + 2 - edge, ink);
      strip(y - 2 + edge, y + 1 - edge, sleeping ? "#789367" : "#cefa96");
    }
    if (x >= 156 && x < 160) strip(y - 2, y, shade);
  }
}

// Inverse map for the bowed tube. Red and green encode horizontal and
// vertical sampling offsets. The center stays flat for legible type.
let tubeMap: string | undefined;
function glassMap() {
  if (tubeMap) return tubeMap;
  const canvas = document.createElement("canvas");
  const w = canvas.width = 480;
  const h = canvas.height = 351;
  const ctx = canvas.getContext("2d")!;
  const pixels = ctx.createImageData(w, h);
  for (let row = 0; row < h; row++) {
    const y = (2 * row + 1) / h - 1;
    for (let col = 0; col < w; col++) {
      const x = (2 * col + 1) / w - 1;
      const i = (row * w + col) * 4;
      pixels.data[i] = 127.5 * (1 + 0.48 * x * y * y);
      pixels.data[i + 1] = 127.5 * (1 + y * x * x);
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  tubeMap = canvas.toDataURL();
  return tubeMap;
}

export function mountRoom(room: HTMLElement) {
  const pick = <T extends HTMLElement>(selector: string) =>
    room.querySelector<T>(selector)!;
  const canvas = pick<HTMLCanvasElement>("canvas");
  const wildlife = seaLions(pick<HTMLCanvasElement>(".sea-lions"), left => {
    if (screen.dataset.mode || welcome.hidden || kanji.classList.contains("dozing")) return;
    kanji.style.setProperty("--look", left ? "-2px" : "2px");
    glance = window.setTimeout(() => kanji.style.removeProperty("--look"), 1300);
  });
  const screen = pick(".crt");
  const map = room.querySelector<SVGFEImageElement>("#tube-warp feImage")!;
  const warp = room.querySelector<SVGFEDisplacementMapElement>("#tube-warp feDisplacementMap")!;
  screen.style.filter = "url(#tube-warp)";
  map.setAttribute("href", glassMap());
  const time = pick("time");
  const dial = pick(".dial");
  const reset = pick(".live");
  const dateFormat = new Intl.DateTimeFormat("en-US", {
    weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
  });
  // Store the visitor's calendar fields on a uniform timeline so even a
  // daylight-saving boundary takes one full rotation per twelve hours.
  function localMinute() {
    const d = new Date();
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) / 60000;
  }
  let preview: number | undefined;
  let pointer: number | undefined;
  let previous = 0;
  let position = 0;
  let frame = 0;
  function paint() {
    frame = 0;
    const date = new Date((preview ?? localMinute()) * 60000);
    const h = date.getUTCHours(), m = date.getUTCMinutes();
    const minute = h * 60 + m;
    const light = lighting(minute / 60);
    screen.style.setProperty("--look", h === 17 || h === 18 ? "2px" : "0px");
    screen.style.setProperty("--up", h === 17 || h === 18 ? "-1px" : "0px");
    const cast = (1 - 2 * light.progress) * Math.min(1, light.altitude * 5);
    room.style.setProperty("--cast", `${cast * (light.moon ? 2 : 7)}px`);
    room.style.setProperty("--shell", light.tint("#efc995", "#c9a78f"));
    room.style.setProperty("--shade", light.tint("#a16a51", "#745064"));
    cabinet(room, pick<HTMLCanvasElement>(".cabinet"));
    const stamp = `${dateFormat.format(date)} · ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
    time.textContent = stamp;
    time.setAttribute("datetime", date.toISOString().slice(0, 16));
    dial.setAttribute("aria-valuenow", String(minute));
    dial.setAttribute("aria-valuetext", stamp);
    pick(".hour").setAttribute("transform", `rotate(${minute / 2} 24 24)`);
    pick(".minute").setAttribute("transform", `rotate(${m * 6} 24 24)`);
    reset.hidden = preview === undefined;
    pick(".desk-clock span").hidden = !reset.hidden;
    wildlife.update(draw(room, canvas, light));
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  const lamp = pick(".desk-lamp");
  lamp.onclick = () => {
    lamp.setAttribute("aria-pressed", String(lamp.getAttribute("aria-pressed") !== "true"));
    schedule();
  };
  function angle(event: PointerEvent) {
    const r = dial.getBoundingClientRect();
    const x = event.clientX - r.left - r.width / 2;
    const y = event.clientY - r.top - r.height / 2;
    return Math.hypot(x, y) < r.width * 0.07 ? undefined : Math.atan2(x, -y);
  }
  dial.onpointerdown = event => {
    if (pointer !== undefined || event.button !== 0) return;
    const start = angle(event);
    pointer = event.pointerId;
    dial.setPointerCapture(pointer);
    position = preview ?? localMinute();
    previous = start ?? (position % 720) * Math.PI / 360;
  };
  dial.onpointermove = event => {
    if (pointer !== event.pointerId) return;
    const current = angle(event);
    if (current === undefined) return;
    const delta = current - previous;
    previous = current;
    // Unwrap at six o'clock and preserve fractions across small movements.
    position += Math.atan2(Math.sin(delta), Math.cos(delta)) * 360 / Math.PI;
    preview = Math.round(position);
    schedule();
  };
  dial.onlostpointercapture = () => { pointer = undefined; };
  function resume() {
    if (pointer !== undefined) dial.releasePointerCapture(pointer);
    pointer = undefined;
    preview = undefined;
    dial.focus({preventScroll: true});
    schedule();
  }
  reset.onclick = resume;
  dial.onkeydown = event => {
    if (event.key === "Escape") return resume();
    const steps: Record<string, number> = {
      ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 60, PageDown: -60,
    };
    const now = preview ?? localMinute();
    const midnight = Math.floor(now / 1440) * 1440;
    if (event.key === "Home") preview = midnight;
    else if (event.key === "End") preview = midnight + 1439;
    else if (Object.hasOwn(steps, event.key)) preview = now + steps[event.key];
    else return;
    event.preventDefault();
    schedule();
  };
  const observer = new ResizeObserver(() => {
    warp.setAttribute("scale", String(screen.clientHeight * 0.135));
    schedule();
  });
  observer.observe(room);
  let clock: number;
  function tick() {
    if (preview === undefined && pointer === undefined) schedule();
    clock = window.setTimeout(tick, 60000 - Date.now() % 60000);
  }
  tick();

  const welcome = pick(".welcome");
  const conversation = pick(".conversation");
  const messages = pick(".messages");
  const form = pick<HTMLFormElement>(".ask");
  const input = pick<HTMLInputElement>(".ask input");
  const suggestions = pick(".suggestions");

  const kanji = pick<HTMLButtonElement>(".kanji");
  const power = pick<HTMLButtonElement>(".power");
  const greeting = pick(".greeting");
  const skip = pick(".skip");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const lines = ["Oh… hey!", "I’m Kanji.", "Aetazaz built me. I live here.", "What would you like to know?"];
  // Dialogue uses a 24 fps timeline. Hold each letter for two frames.
  const frameMs = 1000 / 24;
  let sequence = 0, nap = 0, glance = 0;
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
  function mode(next: "intro" | "sleep" | "desktop") {
    clearTimeout(sequence);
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
    cabinet(room, pick<HTMLCanvasElement>(".cabinet"));
    if (next === "intro") {
      let line = 0;
      greeting.replaceChildren();
      function speak() {
        const text = lines[line++];
        // Lay out the whole sentence up front so words never shift as we type.
        // Announce it once rather than reading individual letters aloud.
        const caption = document.createElement("span");
        caption.className = "caption";
        caption.textContent = text;
        const letters = document.createElement("span");
        letters.setAttribute("aria-hidden", "true");
        const typed = document.createTextNode("");
        const rest = document.createElement("span");
        rest.style.visibility = "hidden";
        letters.append(typed, rest);
        greeting.replaceChildren(caption, letters);
        const start = performance.now();
        let index = 0, frames = 0;
        function type() {
          index = motion.matches ? text.length : index + 1;
          typed.data = text.slice(0, index);
          rest.textContent = text.slice(index);
          if (index === text.length) {
            sequence = window.setTimeout(line === lines.length ? finish : speak, 54 * frameMs);
            return;
          }
          frames += /[.…]/.test(text[index - 1]) ? 10 : 2;
          sequence = window.setTimeout(type, start + frames * frameMs - performance.now());
        }
        type();
      }
      sequence = window.setTimeout(speak, motion.matches ? 0 : 30 * frameMs);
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
    input.focus({ preventScroll: true });
  }
  // Save the greeting for a visitor who can see the desk.
  let firstVisit = !room.querySelector("dialog[open]");
  if (firstVisit) try {
    firstVisit = !sessionStorage.getItem("kanji-intro");
    sessionStorage.setItem("kanji-intro", "seen");
  } catch { /* Storage is optional. */ }
  mode(firstVisit && !motion.matches ? "intro" : "desktop");

  // Local UI preview with authored answers.
  function showTurn(question: string, example?: string) {
    welcome.hidden = suggestions.hidden = true;
    conversation.hidden = false;
    const turn = document.createElement("div");
    const prompt = document.createElement("strong");
    prompt.textContent = question;
    const answer = document.createElement("div");
    const aboutKanji = /\b(?:are you|is kanji|you.re|you are) (?:an? )?(?:ai|artificial intelligence|bot|robot)\b/i.test(question);
    answer.textContent = aboutKanji ? "Technically. But I’m also pretty good at spotting sea lions." : example ??
      "Live answers are coming soon. You can read my résumé in the meantime.";
    const source = document.createElement("a");
    source.href = "resume.pdf";
    source.textContent = "Résumé";
    source.target = "_blank";
    source.rel = "noopener";
    turn.append(prompt, answer);
    if (!aboutKanji) turn.append(source);
    messages.append(turn);
    input.value = "";
    input.placeholder = "Ask a follow-up…";
    messages.scrollTop = turn.offsetTop;
    messages.focus({ preventScroll: true });
  }

  form.hidden = false;
  form.onsubmit = event => {
    event.preventDefault();
    const question = input.value.trim();
    if (question) showTurn(question);
    else input.focus();
  };
  for (const button of suggestions.querySelectorAll("button")) {
    button.hidden = false;
    button.onclick = () => showTurn(button.value, button.dataset.answer);
  }
  pick(".back").onclick = () => {
    messages.replaceChildren();
    input.value = "";
    input.placeholder = "Ask about my work…";
    welcome.hidden = suggestions.hidden = false;
    conversation.hidden = true;
    activity();
    input.focus({ preventScroll: true });
  };
  return () => {
    clearTimeout(sequence);
    clearTimeout(nap);
    clearTimeout(glance);
    room.removeEventListener("pointerdown", interact);
    room.removeEventListener("keydown", interact);
    room.removeEventListener("askkanji", takeQuestion);
    void audio?.close();
    wildlife.dispose();
    observer.disconnect();
    clearTimeout(clock);
    cancelAnimationFrame(frame);
  };
}
