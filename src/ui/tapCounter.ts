/** Tells one tap from two. A single tap waits a moment to be sure a second one isn't coming. */
export function tapCounter(once: () => void, twice: () => void, timers: {
  set: (fn: () => void, ms: number) => number;
  clear: (id: number) => void;
}, wait = 300): () => void {
  let waiting: number | undefined;
  return () => {
    if (waiting !== undefined) {
      timers.clear(waiting);
      waiting = undefined;
      twice();
      return;
    }
    waiting = timers.set(() => {
      waiting = undefined;
      once();
    }, wait);
  };
}

/** The house: every tap acts right away, and a second one soon after goes home. Nothing waits, so a slow tap can't go home by mistake. */
export function houseTaps(toggle: () => void, home: () => void, now: () => number, wait = 400): () => void {
  let last = -Infinity;
  return () => {
    const time = now();
    if (time - last < wait) {
      last = -Infinity;
      home();
      return;
    }
    last = time;
    toggle();
  };
}
