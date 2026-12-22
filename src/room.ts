// Paint in whole pixels. The monitor and desk links stay native HTML.
const skies = {
  dawn: ["#54517b", "#d58287", "#ffca85", "#945166", "#572e47"],
  day: ["#7596ac", "#f6bb87", "#ffe4a8", "#c47c5f", "#794351"],
  golden: ["#a35c80", "#f88358", "#ffda87", "#ae5151", "#663447"],
  dusk: ["#342958", "#be536b", "#ff9960", "#713554", "#422241"],
  night: ["#110f2a", "#392951", "#a65468", "#39223f", "#211933"],
};

function phase(hour: number) {
  return hour < 5 || hour >= 21
    ? "night"
    : hour < 8
      ? "dawn"
      : hour < 16
        ? "day"
        : hour < 19
          ? "golden"
          : "dusk";
}

function draw(
  room: HTMLElement,
  canvas: HTMLCanvasElement,
  light: keyof typeof skies,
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
  const [top, mid, skyline, far, near] = skies[light];
  const night = light === "night",
    dim = night || light === "dusk";
  const ink = "#241527",
    wood = night ? "#482839" : "#71373a",
    edge = dim ? "#92514c" : "#cb7550",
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
  for (let i = 0; i < w * 0.37; i++) {
    const x = rand() * w,
      y = rand() * desk * 0.7;
    if (dim || y < desk * 0.24) {
      box(x, y, 1, 1, dim ? "#ffe9bdac" : "#ffecd94a");
      if (dim && i % 12 === 0) {
        box(x - 1, y, 3, 1, "#ffecc4a8");
        box(x, y - 1, 1, 3, "#ffecc4a8");
      }
    }
  }
  const pcTop =
    (room.querySelector<HTMLElement>(".pc")!.getBoundingClientRect().top -
      room.getBoundingClientRect().top) /
    pixel;
  const horizon = tall ? pcTop : desk;
  const sx = w * (tall ? 0.805 : 0.774);
  const sy = tall
    ? pcTop * (light === "night" ? 0.29 : 0.36)
    : desk *
      { dawn: 0.39, day: 0.29, golden: 0.37, dusk: 0.41, night: 0.3 }[light];
  const sr = round(Math.min(horizon * 0.095, w * 0.055));
  glow(sx, sy, sr * 3.7, night ? "#fff3cf61" : "#ffda70d9");
  oval(sx, sy, sr, sr, night ? "#fff2d6" : "#fff4bd");
  for (let i = 0; i < w * 0.17; i++) {
    const x = rand() * w,
      y = desk * (0.18 + rand() * 0.57),
      len = rand() * w * 0.1 + 6;
    for (let j = 0; j < len; j += 3) {
      const thick = round(
        (2 + rand() * 2 + len * 0.075) * Math.sin((Math.PI * j) / len),
      );
      box(x + j, y - thick, 3, thick, night ? "#24163159" : "#ffb58755");
      box(x + j, y, 3, 1, night ? "#af66862a" : "#ffe8a951");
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
      dim ? "#734060" : "#dc846f",
      dim ? "#232441" : "#72516a",
      near,
    ]),
  );
  for (let i = 0; i < w * 1.5; i++) {
    const x = rand() * w,
      y = water + rand() * (desk - water);
    const shine = Math.abs(x - sx) < sr * rand();
    box(
      x,
      y,
      1 + rand() * 7,
      1,
      shine ? "#ffe39bb0" : rand() > 0.5 ? "#ffad952f" : "#2a203341",
    );
  }
  // Downtown, with a tapered Transamerica Pyramid and rounded Salesforce crown.
  for (let x = w * (tall ? 0.52 : 0.68); x < w;) {
    const width = round(3 + rand() * w * 0.019);
    const roof = water - round(horizon * (0.04 + 0.14 * rand()));
    box(x, roof, width, water - roof, near);
    box(x, roof, 1, water - roof, edge);
    for (let j = roof + 2; j < water - 1; j += 3)
      for (let i = 2; i < width; i += 3)
        if (rand() > 0.56) box(x + i, j, 1, 1, dim ? honey : "#ffcc8880");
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
      dim ? "#ffe5bc" : "#f5ac82",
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
      dim ? "#cc8779" : "#ffcb94",
    );
  }
  box(pyramidX, water - horizon * 0.28 - 3, 1, 4, honey);
  // Golden Gate. Suspension cables, vertical hangers, stepped steel piers.
  const left = round(w * (tall ? 0.13 : 0.108)),
    right = round(w * (tall ? 0.438 : 0.226));
  const deck = water - round(horizon * 0.09),
    rise = round(horizon * 0.3);
  const steel = night ? "#8a3e48" : "#b83825",
    rim = dim ? "#fa8250" : "#ff8446";
  const span = right - left;
  for (let x = 0; x < right + span; x++) {
    const t = (x - left) / span;
    const sag = t < 0 ? -t * 1.48 : t > 1 ? (t - 1) * 1.48 : 3.24 * t * (1 - t);
    const y = deck - rise + round(sag * rise);
    if (y < deck) {
      box(x, y, 1, 2, steel);
      if ((x - left) % Math.max(3, round(span / 13)) === 0)
        box(x, y, 1, deck - y, steel);
      if (dim && x % 5 === 0) box(x, y, 1, 1, honey);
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
  for (const x of [0.296, 0.5, 0.715]) jamb(w * x - 2, 5);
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
    glow(x, y + 6, 12, "#ffae4390");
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
  glow(w * 0.5, desk, w * 0.25, "#ffa46659");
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
  const lamp = w * (tall ? 0.97 : 0.93),
    bulbX = w * (tall ? 0.86 : 0.845),
    bulbY = desk - (tall ? 34 : 63);
  line(lamp, desk, lamp + 5, bulbY - 7, 4, ink);
  line(lamp + 5, bulbY - 7, bulbX, bulbY - 19, 4, ink);
  line(lamp + 6, bulbY - 6, bulbX, bulbY - 18, 1, "#e79955");
  oval(lamp + 6, bulbY - 6, 5, 5, ink);
  oval(lamp + 6, bulbY - 6, 2, 2, edge);
  oval(lamp, desk, 14, 3, ink);
  glow(bulbX, bulbY + 8, 56, "#ffb34caf");
  for (let i = 0; i < 16; i++)
    box(
      bulbX - 6 - i,
      bulbY - 16 + i,
      12 + i * 2,
      1,
      i < 3 ? "#d79752" : "#2a4140",
    );
  box(bulbX - 22, bulbY, 44, 2, "#ffcb79");
  oval(bulbX, bulbY + 2, 5, 3, "#fff2ad");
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

// Draw vertical pixel strips so the shell, switches and foot share a bowed profile.
function cabinet(room: HTMLElement, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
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
      strip(y - 2 + edge, y + 1 - edge, "#cefa96");
    }
    if (x >= 156 && x < 160) strip(y - 2, y, shade);
  }
}

export function mountRoom(room: HTMLElement) {
  const pick = <T extends HTMLElement>(selector: string) =>
    room.querySelector<T>(selector)!;
  const canvas = pick<HTMLCanvasElement>("canvas");
  const time = pick("time");
  function paint() {
    const now = new Date();
    const light = phase(now.getHours());
    room.dataset.phase = light;
    cabinet(room, pick<HTMLCanvasElement>(".cabinet"));
    time.textContent = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    draw(room, canvas, light);
  }
  const observer = new ResizeObserver(paint);
  observer.observe(room);
  paint();
  const clock = window.setInterval(paint, 30000);

  const start = pick(".start"),
    welcome = pick(".welcome"),
    demo = pick(".sequencer");
  const back = pick(".back"),
    play = pick(".play"),
    pads = pick(".pads");
  const notes = [523.25, 440, 392, 329.63, 261.63];
  const pattern = [4, 3, 2, 1, 0, 2, 1, 3];
  const keys = Array.from({ length: 40 }, (_, i) => {
    const key = document.createElement("button");
    key.setAttribute(
      "aria-label",
      ["C5", "A4", "G4", "E4", "C4"][Math.floor(i / 8)] +
        ", step " +
        ((i % 8) + 1),
    );
    key.onclick = () =>
      key.setAttribute(
        "aria-pressed",
        String(key.getAttribute("aria-pressed") !== "true"),
      );
    pads.append(key);
    return key;
  });
  function fill(clear = false) {
    keys.forEach((key, i) =>
      key.setAttribute(
        "aria-pressed",
        String(!clear && pattern[i % 8] === Math.floor(i / 8)),
      ),
    );
  }
  fill();
  pick(".clear").onclick = () => fill(true);
  pick(".reset-loop").onclick = () => fill();
  let audio: AudioContext | undefined;
  let timer: number | undefined;
  function stop() {
    clearInterval(timer);
    timer = undefined;
    keys.forEach((key) => key.classList.remove("beat"));
    play.textContent = "▶ Play";
    void audio?.close();
    audio = undefined;
  }
  play.onclick = () => {
    if (timer !== undefined) return stop();
    const ctx = (audio = new AudioContext());
    void ctx.resume();
    let step = 0;
    function tick() {
      keys.forEach((key, i) => {
        key.classList.toggle("beat", i % 8 === step);
        if (i % 8 !== step || key.getAttribute("aria-pressed") !== "true")
          return;
        const osc = ctx.createOscillator(),
          gain = ctx.createGain(),
          t = ctx.currentTime;
        osc.frequency.value = notes[Math.floor(i / 8)];
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.09, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(t + 0.7);
      });
      step = (step + 1) % 8;
    }
    play.textContent = "■ Stop";
    tick();
    timer = window.setInterval(tick, 265);
  };
  start.hidden = false;
  start.onclick = () => {
    welcome.hidden = true;
    demo.hidden = false;
    back.focus();
  };
  back.onclick = () => {
    stop();
    demo.hidden = true;
    welcome.hidden = false;
    start.focus();
  };
  return () => {
    observer.disconnect();
    clearInterval(clock);
    stop();
  };
}
