// Shared keyboard browsing and scrolling helper for horizontal/vertical shelves.
export type ShelfOptions = {
  earlier?: HTMLButtonElement | null;
  later?: HTMLButtonElement | null;
  getSelected?: () => number;
};

export function attachShelf(row: HTMLElement, buttons: HTMLButtonElement[], options: ShelfOptions = {}) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const { earlier, later, getSelected } = options;
  // Someone looking further along the shelf keeps their place when it resizes.
  let browsing = false;

  function bringIntoView(index: number) {
    const button = buttons[index];
    if (!button || !buttons.length) return;
    if (row.scrollWidth > row.clientWidth + 1) {
      const left = button.offsetLeft - buttons[0].offsetLeft;
      const right = left + button.offsetWidth;
      if (left < row.scrollLeft - 1) row.scrollLeft = left;
      else if (right > row.scrollLeft + row.clientWidth + 1) row.scrollLeft = right - row.clientWidth;
    }
    if (row.scrollHeight > row.clientHeight + 1) {
      const top = button.offsetTop - buttons[0].offsetTop;
      const bottom = top + button.offsetHeight;
      if (top < row.scrollTop - 1) row.scrollTop = top;
      else if (bottom > row.scrollTop + row.clientHeight + 1) row.scrollTop = bottom - row.clientHeight;
    }
  }

  function reveal(index: number) {
    browsing = false;
    bringIntoView(index);
  }

  function updateEdges() {
    if (earlier) earlier.disabled = row.scrollLeft <= 1;
    if (later) later.disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
  }

  function browse(direction: number) {
    browsing = true;
    row.scrollBy({ left: direction * row.clientWidth, behavior: reduced.matches ? "instant" : "smooth" });
  }

  if (earlier) earlier.onclick = () => browse(-1);
  if (later) later.onclick = () => browse(1);
  row.onscroll = updateEdges;
  for (const type of ["wheel", "touchmove", "pointerdown"]) {
    row.addEventListener(type, () => { browsing = true; }, { passive: true });
  }

  // Arrow/Home/End move focus without choosing; Enter or Space activate the button.
  row.onkeydown = event => {
    const i = buttons.indexOf(event.target as HTMLButtonElement);
    if (i === -1) return;
    const destinations: Record<string, number> = {
      ArrowLeft: i - 1,
      ArrowRight: i + 1,
      Home: 0,
      End: buttons.length - 1,
    };
    const next = destinations[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (!buttons[next]) return;
    buttons[next].focus({ preventScroll: true });
    browsing = true;
    bringIntoView(next);
  };

  const resize = new ResizeObserver(() => {
    if (getSelected && !browsing) bringIntoView(getSelected());
    updateEdges();
  });
  resize.observe(row);

  return {
    reveal,
    updateEdges,
    disconnect: () => resize.disconnect(),
  };
}
