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
function setupTocHighlight(): void {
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
}

setupCopyButtons();
setupYouTube();
setupFocusOnHashLinks();
setupTocHighlight();
