// Five columns per glyph, low bit at the top. Draw at native resolution so
// the lettering and the moving horizon share the same pixel grid.
const glyphs: Record<string, number[]> = {
  A:[126,9,9,9,126], B:[127,73,73,73,54], C:[62,65,65,65,34],
  D:[127,65,65,34,28], E:[127,73,73,73,65], G:[62,65,73,73,122],
  H:[127,8,8,8,127], I:[65,65,127,65,65], J:[32,64,65,63,1],
  K:[127,8,20,34,65], L:[127,64,64,64,64], M:[127,2,12,2,127],
  N:[127,4,8,16,127], O:[62,65,65,65,62], R:[127,9,25,41,70],
  S:[38,73,73,73,50], T:[1,1,127,1,1], U:[63,64,64,64,63],
  Y:[3,4,120,4,3], "'":[0,0,3,0,0], ".":[0,96,96,0,0],
};

function frame(ctx: CanvasRenderingContext2D, seconds: number) {
  ctx.fillStyle = "#231b32";
  ctx.fillRect(0, 0, 160, 90);
  const colors = ["#372740","#523451","#79405d","#b75e62","#ed996d",
    "#c56164","#954467","#66355b","#412948","#30203b","#1b162c"];
  const center = 130 - 13 * seconds;
  for (let x = 0; x < 160; x++) {
    const y = Math.round(61 + (x - center) ** 2 / 600 + 3 * Math.sin(seconds));
    colors.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y + i * 2 - 8, 1, i === colors.length - 1 ? 30 : 2);
    });
  }
  const second = seconds >= 4;
  const lines = second ? ["IT SHOULD", "BRING JOY."] : ["TECH SHOULDN'T", "JUST MAKE SENSE."];
  ctx.globalAlpha = Math.min(1, Math.abs(seconds - 4) * 3, (8 - seconds) * 3);
  lines.forEach((line, row) => {
    ctx.fillStyle = second && row ? "#ffcc87" : "#ffe9cc";
    const start = 80 - line.length * 3;
    [...line].forEach((letter, index) => {
      glyphs[letter]?.forEach((column, x) => {
        for (let y = 0; y < 7; y++) {
          if (column & (1 << y)) ctx.fillRect(start + index * 6 + x, 21 + row * 13 + y, 1, 1);
        }
      });
    });
  });
  ctx.globalAlpha = 1;
}

export function mountCinema() {
  const screen = document.querySelector<HTMLElement>(".projection");
  const ctx = screen?.querySelector("canvas")?.getContext("2d");
  if (!screen || !ctx) return;
  const transport = screen.querySelector<HTMLElement>(".transport")!;
  const credits = screen.querySelector<HTMLElement>(".credits")!;
  const pause = screen.querySelector<HTMLButtonElement>(".pause")!;
  const replay = screen.querySelector<HTMLButtonElement>(".replay")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let elapsed = 0;
  let started = 0;
  let timer: number | undefined;

  function stop() {
    clearInterval(timer);
    timer = undefined;
  }

  function finish() {
    stop();
    const focused = transport.contains(document.activeElement);
    transport.hidden = true;
    credits.hidden = false;
    frame(ctx!, 8);
    if (focused) credits.querySelector("a")?.focus({preventScroll:true});
  }

  function play() {
    credits.hidden = true;
    transport.hidden = false;
    pause.setAttribute("aria-label", "Pause film");
    started = performance.now() - elapsed;
    frame(ctx!, elapsed / 1000);
    timer = window.setInterval(() => {
      elapsed = performance.now() - started;
      if (elapsed >= 8000) finish();
      else frame(ctx!, elapsed / 1000);
    }, 1000 / 24);
  }

  pause.onclick = () => {
    if (timer === undefined) return play();
    stop();
    pause.setAttribute("aria-label", "Play film");
  };
  screen.querySelector<HTMLButtonElement>(".skip")!.onclick = finish;
  replay.hidden = false;
  replay.onclick = () => {
    elapsed = 0;
    play();
    pause.focus({preventScroll:true});
  };
  motion.addEventListener("change", finish);
  if (motion.matches) finish();
  else play();
  return () => {
    stop();
    motion.removeEventListener("change", finish);
  };
}
