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

// Interpolate each pair of hex digits, including alpha when present.
export function mix(a: string, b: string, t: number) {
  return "#" + a.slice(1).replace(/../g, (pair, i) => {
    const start = parseInt(pair, 16);
    const end = parseInt(b.slice(i + 1, i + 3), 16);
    return Math.round(start + (end - start) * t).toString(16).padStart(2, "0");
  });
}

// Hours are local wall time in [0, 24), including fractional minutes.
export function lighting(hour: number) {
  const i = stops.findIndex(([at]) => at > hour);
  const [start, from, low] = stops[i - 1];
  const [end, to, high] = stops[i];
  const f = (hour - start) / (end - start);
  const t = f * f * (3 - 2 * f);
  const darkness = low + (high - low) * t;
  const tint = (day: string, night: string) => mix(day, night, darkness);
  const [top, mid, skyline, far, near] = skies[from].map((color, j) => mix(color, skies[to][j], t));
  const sky = { top, mid, skyline, far, near };
  const moon = hour < 6 || hour >= 18;
  const progress = ((hour + 6) % 12) / 12;
  const altitude = Math.sin(Math.PI * progress);
  return { sky, tint, darkness, moon, progress, altitude };
}

export type Lighting = ReturnType<typeof lighting>;

// The same light source tints the painted landscape and the HTML desk objects.
export function applyLighting(room: HTMLElement, light: Lighting) {
  const cast = (1 - 2 * light.progress) * Math.min(1, light.altitude * 5);
  room.style.setProperty("--cast", `${cast * (light.moon ? 2 : 7)}px`);
  room.style.setProperty("--shell", light.tint("#efc995", "#c9a78f"));
  room.style.setProperty("--shade", light.tint("#a16a51", "#745064"));
}
