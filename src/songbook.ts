import { mountCompanion } from "./companion.js";
import { mountPlayer } from "./player.js";
// Both ends are measured at click time, including after rotation or resizing.
function zoom(deck: HTMLElement, tape: Element, opening: boolean) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const from = tape.getBoundingClientRect();
  const to = deck.getBoundingClientRect();
  const dx = from.x + from.width / 2 - to.x - to.width / 2;
  const dy = from.y + from.height / 2 - to.y - to.height / 2;
  return deck.animate([
    { transform: `translate(${dx}px,${dy}px) scale(${from.width / to.width})`, opacity: 0.25 },
    { transform: "none", opacity: 1 },
  ], { duration: opening ? 750 : 500, direction: opening ? "normal" : "reverse",
       easing: opening ? "steps(18)" : "steps(12)" });
}

// The router owns the URL. All three dismissal controls take the same path.
export function mountRadio(room: HTMLElement, leave: () => void) {
  const dialog = room.querySelector<HTMLDialogElement>("#radio")!;
  const tape = room.querySelector<HTMLAnchorElement>(".tape")!;
  const stopPlayer = mountPlayer(room, mountCompanion(room));
  dialog.querySelector<HTMLButtonElement>(".desk-return")!.onclick = leave;
  dialog.oncancel = event => { event.preventDefault(); leave(); };
  dialog.onclick = event => { if (event.target === dialog) leave(); };

  let transition: Animation | undefined;
  return {
    // Use native modal focus management for both click and history navigation.
    show(open: boolean) {
      transition?.cancel();
      if (open && !dialog.open) dialog.showModal();
      // Tear down hidden playback and reconnect only when the dialog reopens.
      // Browsers may close on Escape by themselves, so do this before the check.
      room.dispatchEvent(new Event(open ? "radioshow" : "radiohide"));
      if (!dialog.open) return;
      transition = zoom(dialog, tape.querySelector("svg")!, open);
      if (open) return;
      // A fast Back/Forward reversal cancels the previous finish callback.
      const close = () => { dialog.close(); tape.focus({ preventScroll: true }); };
      if (transition) transition.onfinish = close;
      else close();
    },
    // Leaving the room entirely releases audio resources and any zoom in flight.
    dispose() { stopPlayer(); transition?.cancel(); dialog.close(); },
  };
}
