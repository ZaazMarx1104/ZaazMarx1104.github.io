import { attachShelf } from "./shelf.js";

export type Answer = { q: string; a: string; words: string[] };

const FALLBACK = "I don\u2019t know that one. Try one of the questions here!";

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findAnswer(question: string, answers: Answer[]): Answer | undefined {
  return answers.find(answer =>
    answer.words.some(word => {
      if (!word) return false;
      const pattern = new RegExp(`\\b${escapeRegex(word)}\\b`, "i");
      return pattern.test(question);
    })
  );
}

export type ExhibitOptions = {
  onSelect?: (index: number, entry: HTMLElement) => void;
  onAsk?: (index: number, entry: HTMLElement) => void;
  onPickup?: (index: number, entry: HTMLElement) => void;
  onPutdown?: (index: number, entry: HTMLElement) => void;
};

// Shared controller for shelf-based exhibit dialogs (#puzzle and #camcorder).
export function mountExhibit(dialog: HTMLDialogElement, options: ExhibitOptions = {}) {
  dialog.dataset.js = "";
  const row = dialog.querySelector<HTMLElement>(".shelf-row")!;
  const buttons = [...row.querySelectorAll<HTMLButtonElement>("button")];
  const entries = [...dialog.querySelectorAll<HTMLElement>(".entry")];
  const questionsEl = dialog.querySelector<HTMLElement>(".questions")!;
  const form = dialog.querySelector<HTMLFormElement>("form.ask-item")!;
  const input = form.querySelector<HTMLInputElement>("input")!;
  if (!entries.length) return;

  const answersByEntry = entries.map(entry => JSON.parse(entry.dataset.answers || "[]") as Answer[]);
  let index = 0;

  const shelf = attachShelf(row, buttons, { getSelected: () => index });

  function renderQuestions(i: number) {
    const entry = entries[i];
    const say = entry.querySelector<HTMLElement>(".say")!;
    questionsEl.replaceChildren(
      ...answersByEntry[i].map(answer => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = answer.q;
        button.onclick = () => {
          say.textContent = `${answer.q} ${answer.a}`;
          options.onAsk?.(i, entry);
        };
        return button;
      })
    );
  }

  function select(next: number) {
    index = next;
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    entries.forEach((entry, i) => { entry.hidden = i !== index; });
    const entry = entries[index];
    const say = entry.querySelector<HTMLElement>(".say")!;
    say.textContent = entry.dataset.say || "";
    renderQuestions(index);
    shelf.reveal(index);
    options.onSelect?.(index, entry);
  }

  buttons.forEach((button, i) => {
    button.onclick = () => select(i);
  });

  form.onsubmit = event => {
    event.preventDefault();
    const raw = input.value.trim();
    if (!raw) return;
    const entry = entries[index];
    const say = entry.querySelector<HTMLElement>(".say")!;
    const match = findAnswer(raw, answersByEntry[index]);
    say.textContent = match ? match.a : FALLBACK;
    input.value = "";
    options.onAsk?.(index, entry);
  };

  dialog.addEventListener("pickup", () => options.onPickup?.(index, entries[index]));
  dialog.addEventListener("putdown", () => options.onPutdown?.(index, entries[index]));

  select(0);
  if (dialog.open) options.onPickup?.(index, entries[index]);

  return {
    entries,
    getIndex: () => index,
    disconnect: () => shelf.disconnect(),
  };
}
