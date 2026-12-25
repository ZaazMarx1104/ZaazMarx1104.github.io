// Small original pixel sleeves for the prototype. All shapes snap to the 96px grid.
export function paintSleeve(canvas: HTMLCanvasElement, index: number) {
  const c = canvas.getContext("2d")!;
  const [sky, glow, water, hill, ink] = [
    ["#472d69", "#ff9a69", "#935070", "#743950", "#291e40"],
    ["#16475b", "#f0c481", "#46747a", "#345559", "#152d3c"],
    ["#201c49", "#c47096", "#5b426f", "#41366c", "#18172f"],
  ][index];
  const gradient = c.createLinearGradient(0, 0, 0, 65);
  gradient.addColorStop(0, sky);
  gradient.addColorStop(1, glow);
  c.fillStyle = gradient;
  c.fillRect(0, 0, 96, 96);
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), w, h);
  };
  // A repeatable sky keeps the artwork identical when the same tape returns.
  for (let i = 1; i < 45; i++) box(i * 47 % 96, i * i * 7 % 47, 1, 1, "#ffe3b5a8");
  const sun = [65, 39, 74][index];
  for (let i = -13; i <= 13; i++) {
    const radius = Math.round(Math.sqrt(175 - i * i));
    box(sun - radius, 34 + i, radius * 2, 1, "#ffe3ac");
  }
  for (let i = 0; i < 16; i++) box(i * 31 % 96, 29 + i * 13 % 21, 12, 1, glow + "aa");
  for (let x = 0; x < 96; x++) {
    const y = 49 + 6 * Math.sin(x / 16) + 2 * Math.cos(x / 4);
    box(x, y, 1, 20, hill);
  }
  box(0, 61, 96, 35, water);
  for (let i = 0; i < 60; i++) {
    box(i * 29 % 96, 61 + i * 7 % 35, 6, 1, sky + "77");
    box(sun + Math.sin(i * 4) * 7, 61 + i * 5 % 33, 2 + i % 6, 1, "#ffcb8775");
  }
  if (index === 0) {
    // Golden Gate suspension cables.
    for (let x = 0; x < 96; x++) {
      const y = Math.min(59, 27 + Math.abs(x - 24) * .85 - (x - 24) ** 2 * .005);
      box(x, y, 1, x % 5 ? 1 : Math.round(60 - y), ink);
    }
    box(0, 59, 96, 3, ink);
    for (const x of [18, 28]) box(x, 24, 3, 49, ink);
    for (const y of [26, 37, 48, 57, 70]) box(17, y, 15, 3, ink);
  } else if (index === 1) {
    // Pine silhouettes along the shore.
    for (const x of [2, 12, 23, 71, 82, 94]) {
      const top = 13 + x * 7 % 40;
      box(x, top, 2, 96, ink);
      for (let i = 1; i < 55; i++) {
        const r = Math.floor(i / 6 + i % 10 / 2);
        box(x - r, top + i, 2 * r + 1, 1, ink);
      }
    }
  } else {
    // Apartment windows, with the occasional light still on.
    for (let x = 0; x < 96; x += 9) {
      const y = 37 + x * 13 % 29;
      box(x, y, 9, 35, ink);
      for (let j = y + 3; j < 67; j += 5) box(x + (j % 3) * 2, j, 2, 2, j % 2 ? glow : hill);
    }
  }
  for (let x = 0; x < 96; x++) box(x, 90 + 4 * Math.sin(x / 10), 1, 12, ink);
}
