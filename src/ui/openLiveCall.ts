type Listener = () => void;
const listeners = new Set<Listener>();

/** Lets the floating voice button ask the chat to open its call screen. Returns a function that stops listening. */
export function onOpenLiveCall(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function requestLiveCall(): void {
  for (const listener of [...listeners]) listener();
}
