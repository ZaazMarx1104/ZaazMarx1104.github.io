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

// The address is either the desk or the radio picked up from it.
export function mountRadio(room: HTMLElement) {
  const dialog = room.querySelector<HTMLDialogElement>("#radio")!;
  const tape = room.querySelector<HTMLAnchorElement>(".tape")!;
  const desk = dialog.querySelector<HTMLAnchorElement>(".desk-return")!;
  const root = new URL(room.dataset.root!, location.href);
  // Relative addresses must survive the path changing underneath them.
  for (const link of [tape, desk, document.querySelector<HTMLLinkElement>('link[rel="icon"]')!]) link.href = link.href;
  mountPlayer(room, mountCompanion(room));

  const atRadio = () => location.pathname.replace(/index\.html$/, "") === tape.pathname;
  let shown = false;
  let transition: Animation | undefined;

  // Match the screen to the address, whoever changed it.
  function show(animate = true) {
    const open = atRadio();
    const title = (open ? dialog : room).dataset.title!;
    document.title = title;
    document.querySelector<HTMLMetaElement>('meta[property="og:title"]')!.content = title;
    if (open === shown) return;
    shown = open;
    transition?.cancel();
    transition = undefined;
    // The page can arrive with the radio open. Make it modal before painting.
    if (open && !dialog.matches(":modal")) {
      dialog.close();
      dialog.showModal();
    }
    room.dispatchEvent(new Event(open ? "radioshow" : "radiohide"));
    // Browsers may close on Escape by themselves.
    if (animate && dialog.open) transition = zoom(dialog, tape.querySelector("svg")!, open);
    if (open) return;
    // A fast Back/Forward reversal cancels the previous finish callback.
    const close = () => { dialog.close(); tape.focus({ preventScroll: true }); };
    if (transition) transition.onfinish = close;
    else close();
  }

  function leave() {
    if (history.state?.fromDesk) history.back();
    else {
      history.replaceState(null, "", root);
      show();
    }
  }
  const plain = (event: MouseEvent) => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
  tape.onclick = event => {
    if (!plain(event)) return;
    event.preventDefault();
    if (!atRadio()) history.pushState({ fromDesk: true }, "", tape.href);
    show();
  };
  desk.onclick = event => {
    if (!plain(event)) return;
    event.preventDefault();
    leave();
  };
  dialog.oncancel = event => { event.preventDefault(); leave(); };
  dialog.onclose = () => { if (shown && !dialog.open) leave(); };
  dialog.onclick = event => { if (event.target === dialog) leave(); };
  addEventListener("popstate", () => show());

  // Links to retired pages end up on the desk, with a matching address.
  if (!atRadio() && location.pathname !== root.pathname) history.replaceState(null, "", root);
  show(false);
}
