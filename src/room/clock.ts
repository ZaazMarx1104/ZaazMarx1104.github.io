// Clock input and wall time share one timeline. Ask the room to repaint
// whenever it changes, coalescing rapid drag events in the room's frame loop.
export function mountClock(room: HTMLElement, schedule: () => void) {
  const time = room.querySelector("time")!;
  const dial = room.querySelector<HTMLElement>(".dial")!;
  const reset = room.querySelector<HTMLElement>(".live")!;
  const hint = room.querySelector<HTMLElement>(".desk-clock span")!;
  const hourHand = room.querySelector(".hour")!;
  const minuteHand = room.querySelector(".minute")!;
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

  // Read the time once per frame so the hands, date and lighting agree.
  function paint() {
    const date = new Date((preview ?? localMinute()) * 60000);
    const h = date.getUTCHours(), m = date.getUTCMinutes();
    const minute = h * 60 + m;
    const stamp = `${dateFormat.format(date)} · ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
    time.textContent = stamp;
    time.setAttribute("datetime", date.toISOString().slice(0, 16));
    dial.setAttribute("aria-valuenow", String(minute));
    dial.setAttribute("aria-valuetext", stamp);
    hourHand.setAttribute("transform", `rotate(${minute / 2} 24 24)`);
    minuteHand.setAttribute("transform", `rotate(${m * 6} 24 24)`);
    reset.hidden = preview === undefined;
    hint.hidden = !reset.hidden;
    return minute / 60;
  }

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
    dial.focus({ preventScroll: true });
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

  // Realign with each minute boundary after delays in background tabs.
  let timer: number;
  function tick() {
    if (preview === undefined && pointer === undefined) schedule();
    timer = window.setTimeout(tick, 60000 - Date.now() % 60000);
  }
  tick();

  return {
    paint,
    dispose() {
      clearTimeout(timer);
      if (pointer !== undefined && dial.hasPointerCapture(pointer)) dial.releasePointerCapture(pointer);
      dial.onpointerdown = dial.onpointermove = dial.onlostpointercapture = null;
      dial.onkeydown = reset.onclick = null;
    },
  };
}
