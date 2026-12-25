// The router. An address is either the desk or one item picked up from it.

// Both ends are measured at click time, including after rotation or resizing.
function zoom(item: HTMLElement, source: Element, opening: boolean) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const from = source.getBoundingClientRect();
  const to = item.getBoundingClientRect();
  const dx = from.x + from.width / 2 - to.x - to.width / 2;
  const dy = from.y + from.height / 2 - to.y - to.height / 2;
  return item.animate([
    { transform: `translate(${dx}px,${dy}px) scale(${from.width / to.width})`, opacity: 0.25 },
    { transform: "none", opacity: 1 },
  ], { duration: opening ? 750 : 500, direction: opening ? "normal" : "reverse",
       easing: opening ? "steps(18)" : "steps(12)" });
}

export function mountDesk(room: HTMLElement) {
  const root = new URL(room.dataset.root!, location.href);
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')!;
  icon.href = icon.href;
  // Relative addresses must survive the path changing underneath them.
  for (const link of room.querySelectorAll<HTMLAnchorElement>("a[href]")) link.href = link.href;
  const here = () => location.pathname.replace(/index\.html$/, "");
  // Each item is a dialog, opened by the desk link with the same address.
  const items = [...room.querySelectorAll<HTMLDialogElement>("dialog[data-view]")].map(dialog => {
    const link = room.querySelector<HTMLAnchorElement>(`.objects a[href$="${dialog.dataset.view}"]`)!;
    const back = dialog.querySelector<HTMLAnchorElement>(".desk-return")!;
    return { dialog, link, back };
  });
  type Item = (typeof items)[number];
  let current: Item | undefined;
  let transition: Animation | undefined;
  let settle: (() => void) | undefined;
  let asking = false;

  // Match the screen to the address, whoever changed it.
  function show(animate = true) {
    const next = items.find(item => item.link.pathname === here());
    const title = (next?.dialog ?? room).dataset.title!;
    document.title = title;
    document.querySelector<HTMLMetaElement>('meta[property="og:title"]')!.content = title;
    if (next === current) return;
    const previous = current;
    current = next;
    transition?.cancel();
    transition = undefined;
    // Reopening an item halfway through closing keeps it on screen.
    if (!next || !next.dialog.open) settle?.();
    settle = undefined;

    if (previous) {
      previous.dialog.dispatchEvent(new Event("putdown"));
      const close = () => {
        settle = undefined;
        previous.dialog.close();
        if (!current) {
          previous.link.focus({ preventScroll: true });
          if (asking) room.dispatchEvent(new Event("askkanji"));
        }
        asking = false;
      };
      // Browsers may close on Escape by themselves.
      if (animate && !next && previous.dialog.open) {
        transition = zoom(previous.dialog, previous.link.querySelector("svg")!, false);
      }
      if (transition) {
        settle = close;
        transition.onfinish = close;
      } else close();
    }
    if (!next) return;
    // The page can arrive with an item open. Make it modal before painting.
    if (!next.dialog.matches(":modal")) {
      next.dialog.close();
      next.dialog.showModal();
    }
    next.dialog.dispatchEvent(new Event("pickup"));
    if (animate) transition = zoom(next.dialog, next.link.querySelector("svg")!, true);
  }

  function leave() {
    // One item can lead to another, so the desk may be several steps back.
    if (history.state?.desk) history.go(-history.state.desk);
    else {
      history.replaceState(null, "", root);
      show();
    }
  }
  function visit(item: Item) {
    if (here() !== item.link.pathname) {
      // Count from the desk, unless the visitor arrived somewhere else.
      const steps = current ? history.state?.desk && history.state.desk + 1 : 1;
      history.pushState({ desk: steps }, "", item.link.href);
    }
    show();
  }
  const plain = (event: MouseEvent) => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
  for (const item of items) {
    const { dialog, link, back } = item;
    link.onclick = event => {
      if (!plain(event)) return;
      event.preventDefault();
      visit(item);
    };
    back.onclick = event => {
      if (!plain(event)) return;
      event.preventDefault();
      leave();
    };
    for (const inner of dialog.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      const target = items.find(other => other !== item && other.link.href === inner.href);
      if (!target && !("ask" in inner.dataset)) continue;
      inner.onclick = event => {
        if (!plain(event)) return;
        event.preventDefault();
        if (target) return visit(target);
        asking = true;
        leave();
      };
    }
    dialog.oncancel = event => { event.preventDefault(); leave(); };
    dialog.onclose = () => { if (current === item && !dialog.open) leave(); };
    dialog.onclick = event => { if (event.target === dialog) leave(); };
  }
  addEventListener("popstate", () => show());

  // Links to retired pages end up on the desk, with a matching address.
  if (here() !== root.pathname && !items.some(item => item.link.pathname === here())) {
    history.replaceState(null, "", root);
  }
  show(false);
}
