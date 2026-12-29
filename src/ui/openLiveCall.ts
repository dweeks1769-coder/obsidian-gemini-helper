type Listener = (start: boolean) => void;
const listeners = new Set<Listener>();

/** Lets the floating voice button ask the chat to open its call screen. Returns a function that stops listening. */
export function onOpenLiveCall(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** With start, the call begins right away with the choices left on the call screen. */
export function requestLiveCall(start = false): void {
  for (const listener of [...listeners]) listener(start);
}
