import { mountRadio } from "./songbook.js";
import { mountCinema } from "./cinema.js";
// Progressive enhancement only: every page works with JavaScript off.

function setupCopyButtons(): void {
  if (!navigator.clipboard) return;

  document.querySelectorAll<HTMLButtonElement>("button.copy[data-copy]").forEach((button) => {
    button.hidden = false;
    button.setAttribute("aria-label", "Copy install command");

    button.addEventListener("click", async () => {
      const text = button.dataset.copy ?? "";
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = "Copied";
      } catch {
        button.textContent = "Press Ctrl+C";
      }
      window.setTimeout(() => {
        button.textContent = "Copy";
      }, 2000);
    });
  });
}

// YouTube: show a thumbnail link until the visitor asks for the video, then
// swap in the privacy-enhanced player. Keeps ~1 MB of player JS off page load.
function setupYouTube(): void {
  document.querySelectorAll<HTMLAnchorElement>("a.yt[data-yt]").forEach((anchor) => {
    anchor.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
      event.preventDefault();

      const id = anchor.dataset.yt ?? "";
      const iframe = document.createElement("iframe");
      iframe.className = "yt-frame";
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
      iframe.title = anchor.dataset.title ?? "Demo video";
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      iframe.allowFullscreen = true;
      anchor.replaceWith(iframe);
      iframe.focus();
    });
  });
}

// Move focus to the target of in-page links so keyboard users continue from
// where they landed.
function setupFocusOnHashLinks(): void {
  function handleHash(): void {
    const target = document.getElementById(location.hash.slice(1));
    if (!target) return;
    // Old bookmarks such as /#songbook now target a link on the homepage.
    if (target instanceof HTMLAnchorElement && target.matches(".nav a")) {
      location.replace(target.href);
      return;
    }
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }

  window.addEventListener("hashchange", handleHash);
  if (location.hash) handleHash();
}

// Highlight the table-of-contents entry for the section being read.
function setupTocHighlight(): IntersectionObserver | undefined {
  const links = new Map<string, HTMLAnchorElement>();
  document.querySelectorAll<HTMLAnchorElement>(".toc a[href^='#']").forEach((a) => {
    links.set(a.hash.slice(1), a);
  });
  if (links.size === 0 || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        links.forEach((a) => a.removeAttribute("aria-current"));
        links.get(entry.target.id)?.setAttribute("aria-current", "true");
      }
    },
    { rootMargin: "-20% 0px -70% 0px" },
  );
  links.forEach((_, id) => {
    const heading = document.getElementById(id);
    if (heading) observer.observe(heading);
  });
  return observer;
}
let toc: IntersectionObserver | undefined;

let disposeHome: (() => void) | undefined;
function enhanceContent(): void {
  disposeHome?.();
  disposeHome = mountCinema();
  const room = document.querySelector<HTMLElement>(".room");
  if (room) void import("./room.js").then(({ mountRoom }) => {
    if (room.isConnected) disposeHome = mountRoom(room);
  });
  toc?.disconnect();
  setupCopyButtons();
  setupYouTube();
  toc = setupTocHighlight();
}

interface Route {
  title: string;
  description: string;
  panel: string;
  content: string;
}

function setupNavigation(): void {
  if (!/^https?:$/.test(location.protocol)) return;
  const root = new URL(document.querySelector<HTMLAnchorElement>(".brand")!.href);
  const nav = document.querySelectorAll<HTMLAnchorElement>(".nav a");
  // Persistent links must keep resolving from the original directory after pushState.
  for (const link of nav) link.href = link.href;
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')!;
  icon.href = icon.href;

  const panel = document.getElementById("panel")!;
  const content = document.getElementById("content")!;
  const jump = document.querySelector<HTMLAnchorElement>(".scroll-link")!;
  const currentPath = () => location.pathname.replace(/\/index\.html$/, "/");
  let rendered = currentPath();
  let pending = 0;
  let routes: Map<string, Route> | undefined;
  let loading: Promise<void> | undefined;

  // Desk and Songbook share one live scene. Resolve links before changing paths.
  const songPath = new URL("songbook/", root).pathname;
  let radio: ReturnType<typeof mountRadio> | undefined;
  function connectRadio() {
    const room = panel.querySelector<HTMLElement>(".room");
    if (!room?.querySelector("#radio")) return;
    for (const link of room.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      link.href = new URL(link.getAttribute("href")!, root).href;
    }
    return mountRadio(room, () => {
      if (currentPath() !== songPath) return;
      if (history.state?.fromDesk) history.back();
      else {
        history.replaceState(null, "", root);
        show(routes!.get(root.pathname)!);
      }
    });
  }
  radio = connectRadio();

  // Fetch the build's HTML fragments once, on intent to navigate.
  function preload(): Promise<void> {
    return loading ??= fetch(new URL("routes.json", root), {
      mode: "same-origin",
      signal: AbortSignal.timeout?.(6000),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Routes unavailable");
        const data: Record<string, Route> = await response.json();
        const pages = new Map<string, Route>();
        for (const [path, route] of Object.entries(data)) {
          if (typeof route.panel !== "string" || typeof route.content !== "string" ||
              typeof route.title !== "string" || typeof route.description !== "string") continue;
          pages.set(new URL(path, root).pathname, route);
        }
        routes = pages;
      })
      .catch(() => { loading = undefined; });
  }

  function show(route: Route): void {
    rendered = currentPath();
    document.title = route.title;
    document.querySelector<HTMLMetaElement>('meta[name="description"]')!.content = route.description;
    document.querySelector<HTMLMetaElement>('meta[property="og:title"]')!.content = route.title;
    document.querySelector<HTMLMetaElement>('meta[property="og:description"]')!.content = route.description;
    for (const link of nav) {
      link.removeAttribute("aria-current");
      link.removeAttribute("id");
      if (link.pathname === rendered) link.setAttribute("aria-current", "page");
      else if (link.pathname === root.pathname + "work/" && rendered.startsWith(root.pathname + "projects/")) {
        link.setAttribute("aria-current", "true");
      }
      if (rendered === root.pathname && link.pathname !== rendered) {
        link.id = link.pathname.slice(root.pathname.length, -1);
      }
    }

    const atRadio = rendered === songPath;
    if (radio && (atRadio || rendered === root.pathname)) {
      radio.show(atRadio);
      return;
    }
    radio?.dispose();
    radio = undefined;
    // Direct visits and links from other pages start with the desk underneath.
    if (atRadio && routes?.get(root.pathname)?.panel.includes('id="radio"')) {
      route = routes.get(root.pathname)!;
    }
    // Only insert markup generated by build.py. Relative links now use the new URL.
    panel.innerHTML = route.panel;
    content.innerHTML = route.content;
    jump.hidden = !route.content;
    enhanceContent();
    radio = connectRadio();
    if (atRadio && radio) {
      radio.show(true);
      return;
    }
    const heading = panel.querySelector("h1")!;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      panel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease-out" });
    }
  }

  function destination(event: Event): URL | undefined {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!link || link.target || link.hasAttribute("download") || link.relList.contains("external")) return;
    const url = new URL(link.href);
    if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) ||
        !url.pathname.endsWith("/") || url.hash || url.search) return;
    return url;
  }

  for (const type of ["pointerover", "focusin", "pointerdown"]) {
    document.addEventListener(type, (event) => {
      if (!loading && destination(event)) void preload();
    });
  }

  document.addEventListener("click", async (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey) return;
    const id = ++pending;
    const url = destination(event);
    if (!url) return;
    event.preventDefault();
    if (!routes) await preload();
    if (id !== pending) return;
    const route = routes?.get(url.pathname);
    if (!route) {
      location.assign(url.href);
      return;
    }
    if (url.href !== location.href) {
      const fromDesk = rendered === root.pathname && url.pathname === songPath;
      history.pushState({ fromDesk }, "", url);
    }
    if (rendered !== url.pathname) show(route);
    window.scrollTo({ top: 0, behavior: "instant" });
  });

  // Preserve the static Songbook fallback if JavaScript or preload fails.
  if (rendered === songPath) void preload().then(() => {
    const route = routes?.get(songPath);
    if (route && currentPath() === songPath) show(route);
  });

  // Synchronous swaps let the browser restore the history entry's scroll position.
  window.addEventListener("popstate", () => {
    pending++;
    if (currentPath() === rendered) return;
    const route = routes?.get(currentPath());
    if (route) show(route);
    else location.reload();
  });
}

enhanceContent();
setupFocusOnHashLinks();
setupNavigation();
