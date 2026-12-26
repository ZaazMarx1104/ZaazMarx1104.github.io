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

// The glass distortion depends on screen size. The cabinet also responds
// to power changes and the lighting outside.
export function mountCrt(room: HTMLElement, screen: HTMLElement) {
  const canvas = room.querySelector<HTMLCanvasElement>(".cabinet")!;
  const map = room.querySelector<SVGFEImageElement>("#tube-warp feImage")!;
  const warp = room.querySelector<SVGFEDisplacementMapElement>("#tube-warp feDisplacementMap")!;
  screen.style.filter = "url(#tube-warp)";
  map.setAttribute("href", glassMap());

  return {
    resize() {
      warp.setAttribute("scale", String(screen.clientHeight * 0.135));
    },
    repaint() {
      cabinet(room, canvas);
    },
  };
}
