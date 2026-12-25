import type { Selection } from "./player.js";

// These lines describe the demo art, never the artist's real recordings.
const covers = [
  "That’s the Golden Gate! I tried to fit the whole sunset on one tiny tape.",
  "See those pines? I’d sit right there and count the ripples.",
  "Look at all those lit windows! I wonder who else is awake on the bay.",
];

// Keep the prototype local. Each tape gets a separate scrollback and draft.
export function mountCompanion(room: HTMLElement) {
  const tube = room.querySelector<HTMLElement>("#radio .tube")!;
  const chat = tube.querySelector<HTMLElement>("#radio-chat")!;
  const log = chat.querySelector<HTMLElement>(".tape-log")!;
  const input = chat.querySelector("input")!;
  const toggle = tube.querySelector<HTMLButtonElement>(".host button")!;
  tube.querySelector(".mascot")!.append(room.querySelector(".crt .buddy")!.cloneNode(true));
  const threads = new Map<number, { title: string; lines: string[]; draft: string }>();
  let tape: Selection;

  // Use plain text so pasted markup and filenames stay inert.
  function render() {
    const thread = threads.get(tape.index)!;
    log.replaceChildren();
    thread.lines.forEach((line, i) => {
      const entry = document.createElement("div");
      entry.textContent = i % 2 ? "You · " + line : line;
      log.append(entry);
    });
    log.scrollTop = log.scrollHeight;
    input.value = thread.draft;
  }

  // Use only the supplied credits. Demo tempos do not describe real releases.
  function aboutSong() {
    if (tape.song.id === "apollo-11") return "That’s Apollo 11! Try the orange key to play the moonwalk right here.";
    return tape.title + " is by " + tape.song.artist + ". Tap " + tape.provider + " to listen!";
  }

  // Canned answers let us test context switching before connecting retrieval.
  function ask(question: string) {
    if (!question.trim()) return;
    const thread = threads.get(tape.index)!;
    const tempo = /tempo|beat|bpm|dance|speed/i.test(question);
    const art = /cover|artwork/i.test(question);
    let answer = tape.local ? "Press play to hear the file you picked." : aboutSong();
    if (tape.song.id === "apollo-11") answer = "The dial changes volume. Use the slider to skip through the mission!";
    else if (art) answer = "That’s my illustrated sleeve for the radio! " + covers[tape.preset];
    if (tempo) answer = tape.local
      ? "My " + tape.feel + " preset is set to " + tape.bpm + " BPM."
      : "I don’t know the tempo for this one yet.";
    thread.lines.push(question.trim(), answer);
    if (thread.lines.length > 21) thread.lines.splice(1, 2);
    thread.draft = "";
    render();
  }

  chat.querySelector("form")!.onsubmit = event => {
    event.preventDefault();
    ask(input.value);
  };
  for (const button of chat.querySelectorAll<HTMLButtonElement>(".prompts button")) {
    button.onclick = () => ask(button.textContent!);
  }
  // Collapse the chat without clearing its scrollback or draft.
  toggle.onclick = () => {
    chat.hidden = !chat.hidden;
    toggle.setAttribute("aria-expanded", String(!chat.hidden));
    toggle.textContent = chat.hidden ? "Show chat" : "Hide chat";
    if (!chat.hidden) render();
  };
  // Keep an unfinished question with the selected tape.
  input.oninput = () => { threads.get(tape.index)!.draft = input.value; };

  // A replacement file starts a fresh conversation in the same tape slot.
  return (selection: Selection) => {
    tape = selection;
    if (threads.get(tape.index)?.title !== tape.title) {
      const line = tape.local ? "Your file stays here on this device. I’ll dance to the tape’s preset tempo!" : aboutSong();
      threads.set(tape.index, { title: tape.title, lines: [line], draft: "" });
    }
    render();
  };
}
