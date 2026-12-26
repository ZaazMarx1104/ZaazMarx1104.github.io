const lines = ["Oh… hey!", "I’m Kanji.", "Aetazaz built me. I live here.", "What would you like to know?"];
// Dialogue uses a 24 fps timeline. Hold each letter for two frames.
const frameMs = 1000 / 24;

// Only one timeout is active at a time. Power and skip both cancel it.
export function playGreeting(greeting: HTMLElement, motion: MediaQueryList, finish: () => void) {
  let sequence: number;
  let line = 0;
  greeting.replaceChildren();
  function speak() {
    const text = lines[line++];
    // Lay out the whole sentence up front so words never shift as we type.
    // Screen readers announce the entire line once.
    const caption = document.createElement("span");
    caption.className = "caption";
    caption.textContent = text;
    const letters = document.createElement("span");
    letters.setAttribute("aria-hidden", "true");
    const typed = document.createTextNode("");
    const rest = document.createElement("span");
    rest.style.visibility = "hidden";
    letters.append(typed, rest);
    greeting.replaceChildren(caption, letters);
    const start = performance.now();
    let index = 0, frames = 0;
    function type() {
      index = motion.matches ? text.length : index + 1;
      typed.data = text.slice(0, index);
      rest.textContent = text.slice(index);
      if (index === text.length) {
        sequence = window.setTimeout(line === lines.length ? finish : speak, 54 * frameMs);
        return;
      }
      frames += /[.…]/.test(text[index - 1]) ? 10 : 2;
      sequence = window.setTimeout(type, start + frames * frameMs - performance.now());
    }
    type();
  }
  sequence = window.setTimeout(speak, motion.matches ? 0 : 30 * frameMs);
  return () => clearTimeout(sequence);
}
