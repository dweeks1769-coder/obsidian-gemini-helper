/** The little of a button this needs, so it can be tested without a page. */
export interface Tappable { textContent: string | null; addEventListener: (type: "click", action: () => void) => void }

/** The first tap only asks. The second one does it, and after a few seconds the button goes back to asking. */
export function tapTwice(button: Tappable, action: () => void, wait = 5000, ask = "Tap again to undo"): void {
  const text = button.textContent;
  let timer: ReturnType<typeof setTimeout> | undefined;
  button.addEventListener("click", () => {
    if (timer === undefined) {
      button.textContent = ask;
      timer = setTimeout(() => { timer = undefined; button.textContent = text; }, wait);
      return;
    }
    clearTimeout(timer);
    timer = undefined;
    button.textContent = text;
    action();
  });
}
