/** What the camera button asks: a screenshot of this screen, or a photo. Darren picked this one off the mock-up on the Workbench (Dec 29, 2026). */
export interface Choice { icon: string; words: string; label: string; act: (doc: Document) => void }

/** Beside the button on whichever side has the room. */
export function opensRight(buttonLeft: number, panelWidth: number, gap = 12): boolean { return buttonLeft < panelWidth + gap; }

type AddButton = (parent: HTMLElement, icon: string, label: string, tap: () => void) => HTMLElement;

/** Lives inside the house's own column, so it sits over settings and pop-ups without closing them. */
export function addChoices(column: HTMLElement, choices: Choice[], add: AddButton, fold: () => void): { toggle: (button: HTMLElement) => void; hide: () => void } {
  const doc = column.ownerDocument;
  const panel = doc.createElement("div");
  panel.className = "gemini-helper-home-choices";
  column.appendChild(panel);
  for (const { icon, words, label, act } of choices) {
    // Folded away first, so the screenshot never has this in it.
    const made = add(panel, icon, label, () => { fold(); act(doc); });
    made.classList.add("is-choice");
    const text = doc.createElement("span");
    text.textContent = words;
    made.appendChild(text);
  }
  const hide = () => { panel.classList.remove("is-open"); };
  return {
    hide,
    toggle: button => {
      if (panel.classList.contains("is-open")) { hide(); return; }
      panel.classList.add("is-open");
      panel.style.top = `${button.offsetTop}px`;
      panel.classList.toggle("is-right", opensRight(button.getBoundingClientRect().left, panel.offsetWidth));
    },
  };
}
