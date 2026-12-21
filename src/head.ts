// Runs in <head> before the first paint (build.py inlines the compiled file),
// so neither the theme nor the sky flashes. Two jobs:
//
// 1. Day or night. Follows the system unless the visitor has pressed the
//    toggle, which is remembered. Sets html[data-theme] to "day" or "night";
//    build.py makes every dark-mode rule in styles.css honour it.
// 2. The hero sky. Day mode shows afternoon gold or golden hour, night mode
//    dusk or night, picked by the visitor's clock. Switching walks the sky
//    through every time of day in between (night, blue hour, afternoon,
//    golden hour...), a few calm seconds; instantly under reduced motion.
//
// Without JavaScript: no toggle, the system theme applies, and the sky is
// golden hour (dusk at night).

(() => {
  type Theme = "day" | "night";
  type Sky = "afternoon" | "golden" | "dusk" | "blue" | "night";

  const root = document.documentElement;
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  const KEY = "theme";
  const THEME_COLOR: Record<Theme, string> = { day: "#f6e7d2", night: "#151020" };

  function saved(): Theme | null {
    try {
      const value = localStorage.getItem(KEY);
      return value === "day" || value === "night" ? value : null;
    } catch {
      return null;
    }
  }

  let chosen: Theme | null = saved();
  const system = (): Theme => (systemDark.matches ? "night" : "day");
  const theme = (): Theme => chosen ?? system();

  // ---------------------------------------------------------- sky
  const skyNames: Record<Sky, string> = {
    afternoon: "Afternoon gold",
    golden: "Golden hour",
    dusk: "Dusk",
    blue: "Blue hour",
    night: "Night",
  };

  function skyForHour(hour: number): Sky {
    if (hour >= 5 && hour < 16) return "afternoon";
    if (hour >= 16 && hour < 19) return "golden";
    if (hour >= 19 && hour < 21) return "dusk";
    return "night";
  }

  // Day mode always shows a day sky: afternoon gold until four, golden hour
  // after. Night mode always shows an evening one: night late, dusk before.
  function skyFor(t: Theme, byClock: Sky): Sky {
    if (t === "day") return byClock === "afternoon" ? "afternoon" : "golden";
    return byClock === "night" ? "night" : "dusk";
  }

  // The skies in the order a day passes through them. The blue hour sits on
  // both sides of night: the sun sinks behind the hills before the moon comes
  // up, and the moon sets before the sun rises.
  const RING: Sky[] = ["afternoon", "golden", "dusk", "blue", "night", "blue"];
  const STEP_MS = 2400; // matches the .sky transition in styles.css
  let at = -1; // where on the ring the sky is now
  let walking = 0;

  const still = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function showSky(index: number): void {
    at = index;
    root.dataset.sky = RING[index];
  }

  // Move the sky to `target` one time of day at a time, the shorter way
  // round the ring (forward through the day when it's a tie).
  function walkSky(target: Sky, animate: boolean): void {
    window.clearTimeout(walking);
    if (at < 0 || !animate || still()) {
      showSky(RING[at] === target ? at : RING.indexOf(target));
      return;
    }
    const n = RING.length;
    const ahead = (i: number): number => (i - at + n) % n;
    const forward = Math.min(...RING.map((s, i) => (s === target ? ahead(i) : n)));
    const back = Math.min(...RING.map((s, i) => (s === target ? (at - i + n) % n : n)));
    const dir = back < forward ? -1 : 1;
    const step = (): void => {
      if (RING[at] === target) return;
      showSky((at + dir + n) % n);
      walking = window.setTimeout(step, STEP_MS);
    };
    step();
  }

  function apply(animate = false): void {
    const t = theme();
    root.dataset.theme = t;
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
      m.content = THEME_COLOR[t];
    });

    const byClock = skyForHour(new Date().getHours());
    const sky = skyFor(t, byClock);
    walkSky(sky, animate);

    const label = document.querySelector<HTMLElement>("[data-sky-label]");
    if (label) label.textContent = sky === byClock ? `${skyNames[sky]}, by your clock` : skyNames[sky];

    const toggle = document.querySelector<HTMLButtonElement>(".theme-toggle");
    if (toggle) toggle.setAttribute("aria-pressed", String(t === "night"));
  }

  // ---------------------------------------------------------- toggle
  function toggle(): void {
    const next: Theme = theme() === "night" ? "day" : "night";
    // Matching the system again means "follow the system" from now on.
    chosen = next === system() ? null : next;
    try {
      if (chosen) localStorage.setItem(KEY, chosen);
      else localStorage.removeItem(KEY);
    } catch {
      /* storage blocked: the choice lasts for this page only */
    }
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (!still() && doc.startViewTransition) doc.startViewTransition(() => apply(true));
    else apply(true);
  }

  function setUpToggle(): void {
    const button = document.querySelector<HTMLButtonElement>(".theme-toggle");
    if (!button) return;
    button.hidden = false;
    button.addEventListener("click", toggle);
    apply();
  }

  apply();
  document.addEventListener("DOMContentLoaded", setUpToggle);
  systemDark.addEventListener("change", () => apply(true));
  window.setInterval(() => apply(true), 5 * 60 * 1000);
})();
