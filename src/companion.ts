import type { Song } from "./player.js";

// Keep the prototype local. Each tape gets a separate scrollback and draft.
export function mountCompanion(room: HTMLElement) {
  const tube = room.querySelector<HTMLElement>("#radio .tube")!;
  const chat = tube.querySelector<HTMLElement>("#radio-chat")!;
  const log = chat.querySelector<HTMLElement>(".tape-log")!;
  const input = chat.querySelector("input")!;
  const toggle = tube.querySelector<HTMLButtonElement>(".host button")!;
  tube.querySelector(".mascot")!.append(room.querySelector(".crt .buddy")!.cloneNode(true));
  const threads = new Map<string, { lines: string[]; draft: string }>();
  let tape: Song;

  // Use plain text so pasted markup stays inert.
  function render() {
    const thread = threads.get(tape.id)!;
    log.replaceChildren();
    thread.lines.forEach((line, i) => {
      const entry = document.createElement("div");
      entry.textContent = i % 2 ? "You · " + line : line;
      log.append(entry);
    });
    log.scrollTop = log.scrollHeight;
    input.value = thread.draft;
  }

  // Use only the supplied credits.
  function aboutSong() {
    if (tape.id === "apollo-11") return "That’s Apollo 11! Try the orange key to play the moonwalk right here.";
    return tape.title + " is by " + tape.artist + ". Hit the orange key to play it!";
  }

  // Canned answers let us test context switching before connecting retrieval.
  function ask(question: string) {
    if (!question.trim()) return;
    const thread = threads.get(tape.id)!;
    const tempo = /tempo|beat|bpm|dance|speed/i.test(question);
    const art = /cover|artwork/i.test(question);
    let answer = aboutSong();
    if (tape.id === "apollo-11") answer = "The dial changes volume. Use the slider to skip through the mission!";
    else if (art) answer = "No sleeve for this one. The video’s right up on the screen!";
    if (tempo) answer = "I don’t know the tempo for this one yet.";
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
  input.oninput = () => { threads.get(tape.id)!.draft = input.value; };

  return (song: Song) => {
    tape = song;
    if (!threads.has(song.id)) threads.set(song.id, { lines: [aboutSong()], draft: "" });
    render();
  };
}
