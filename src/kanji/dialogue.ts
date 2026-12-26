// Keep the authored chat and its history alive when the CRT goes to sleep.
export function mountDialogue(room: HTMLElement, activity: () => void) {
  const welcome = room.querySelector<HTMLElement>(".welcome")!;
  const conversation = room.querySelector<HTMLElement>(".conversation")!;
  const messages = room.querySelector<HTMLElement>(".messages")!;
  const form = room.querySelector<HTMLFormElement>(".ask")!;
  const input = room.querySelector<HTMLInputElement>(".ask input")!;
  const suggestions = room.querySelector<HTMLElement>(".suggestions")!;

  // Local UI preview with authored answers.
  function showTurn(question: string, example?: string) {
    welcome.hidden = suggestions.hidden = true;
    conversation.hidden = false;
    const turn = document.createElement("div");
    const prompt = document.createElement("strong");
    prompt.textContent = question;
    const answer = document.createElement("div");
    const aboutKanji = /\b(?:are you|is kanji|you.re|you are) (?:an? )?(?:ai|artificial intelligence|bot|robot)\b/i.test(question);
    answer.textContent = aboutKanji ? "Technically. But I’m also pretty good at spotting sea lions." : example ??
      "Live answers are coming soon. You can read my résumé in the meantime.";
    const source = document.createElement("a");
    source.href = "resume.pdf";
    source.textContent = "Résumé";
    source.target = "_blank";
    source.rel = "noopener";
    turn.append(prompt, answer);
    if (!aboutKanji) turn.append(source);
    messages.append(turn);
    input.value = "";
    input.placeholder = "Ask a follow-up…";
    messages.scrollTop = turn.offsetTop;
    messages.focus({ preventScroll: true });
  }

  form.hidden = false;
  form.onsubmit = event => {
    event.preventDefault();
    const question = input.value.trim();
    if (question) showTurn(question);
    else input.focus();
  };
  const buttons = suggestions.querySelectorAll("button");
  for (const button of buttons) {
    button.hidden = false;
    button.onclick = () => showTurn(button.value, button.dataset.answer);
  }
  const back = room.querySelector<HTMLElement>(".back")!;
  back.onclick = () => {
    messages.replaceChildren();
    input.value = "";
    input.placeholder = "Ask about my work…";
    welcome.hidden = suggestions.hidden = false;
    conversation.hidden = true;
    activity();
    input.focus({ preventScroll: true });
  };

  return {
    welcome,
    conversation,
    focus: () => input.focus({ preventScroll: true }),
    dispose() {
      form.onsubmit = back.onclick = null;
      for (const button of buttons) button.onclick = null;
    },
  };
}
