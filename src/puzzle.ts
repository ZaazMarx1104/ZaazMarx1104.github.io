import { mountExhibit } from "./exhibit.js";

const SOLVE_MS = 1000;

export function mountPuzzle(room: HTMLElement) {
  const dialog = room.querySelector<HTMLDialogElement>("#puzzle");
  if (!dialog) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const solveButton = dialog.querySelector<HTMLButtonElement>(".solve-again");
  let timer: number | undefined;
  let currentEntry: HTMLElement | undefined;

  function clearTimer() {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function solve(entry: HTMLElement) {
    currentEntry = entry;
    clearTimer();
    const board = entry.querySelector<HTMLElement>(".board");
    if (!board) return;
    if (reduced.matches) {
      board.dataset.state = "solved";
      return;
    }
    board.dataset.state = "solved";
    void board.offsetWidth;
    board.dataset.state = "solving";
    timer = window.setTimeout(() => {
      timer = undefined;
      board.dataset.state = "solved";
    }, SOLVE_MS);
  }

  const exhibit = mountExhibit(dialog, {
    onSelect: (_i, entry) => {
      currentEntry = entry;
      if (dialog.open) solve(entry);
      else {
        const board = entry.querySelector<HTMLElement>(".board");
        if (board) board.dataset.state = "solved";
      }
    },
    onPickup: (_i, entry) => solve(entry),
    onPutdown: clearTimer,
  });

  if (!exhibit) return;

  if (solveButton) {
    solveButton.onclick = () => {
      if (currentEntry) solve(currentEntry);
    };
  }
}
