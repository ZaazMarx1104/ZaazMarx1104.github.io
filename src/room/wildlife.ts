import type { Scene } from "./scene.js";

// Keep only the geometry and colors needed between repaints.
function leapArea(scene: Scene) {
  const { w, h, tall, pcTop, pcWidth, water, horizon } = scene;
  const { tint } = scene.light;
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
export function mountSeaLions(canvas: HTMLCanvasElement, onLeap: (left: boolean) => void) {
  const ctx = canvas.getContext("2d")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let timer = 0;
  let frame = 0;
  let bay: ReturnType<typeof leapArea> | undefined;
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
    update(scene: Scene) {
      const next = leapArea(scene);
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
