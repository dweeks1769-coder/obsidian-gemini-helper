import { clamped, inside, middle, scrollTo, settled, spread, TAP, under, type Point } from "./cardZoomCore";

export interface Zoom { /** Back to normal size. */ reset: () => void; /** Keeps the size when the card's words are drawn again. */ redrawn: () => void }

/** A tap on one of these does its own job, so it never zooms. */
const BUSY = "a, button, input, textarea, select, label, summary, audio, video, [role='button'], [contenteditable='true']";

/** Two fingers make a card's words and pictures bigger, and so does a tap on a picture. Another tap puts it back (Darren, Dec 30, 2026). While it's bigger, one finger slides it around, since the card simply scrolls. */
export function zoomable(body: HTMLElement, { off, used }: { /** True while the card can't zoom, such as when it's being carried. */ off: () => boolean; /** Two fingers just let go, so that wasn't a tap. */ used: () => void }): Zoom {
  let zoom = 1;
  let pinch: { spot: Point; from: number; wide: number } | undefined;
  const content = () => body.firstElementChild as HTMLElement | null;
  const show = () => {
    content()?.setCssStyles({ transform: zoom === 1 ? "" : `scale(${zoom})`, transformOrigin: "0 0" });
    body.toggleClass("is-zoomed", zoom !== 1);
  };
  /** A finger's place on the card, and where the words start. */
  const local = ({ x, y }: Point): Point => {
    const { left, top } = body.getBoundingClientRect();
    return { x: x - left, y: y - top };
  };
  const origin = (): Point => {
    const box = content()?.getBoundingClientRect(), at = box ? local({ x: box.left, y: box.top }) : { x: 0, y: 0 };
    return { x: at.x + body.scrollLeft, y: at.y + body.scrollTop };
  };
  const spotAt = (finger: Point) => under(finger, { x: body.scrollLeft, y: body.scrollTop }, origin(), zoom);
  const put = (spot: Point, finger: Point, to: number) => {
    const start = origin();
    zoom = to;
    show();
    const { x, y } = scrollTo(spot, finger, start, zoom);
    body.scrollLeft = x;
    body.scrollTop = y;
  };
  const fingers = ({ touches }: TouchEvent): [Point, Point] => [{ x: touches[0].clientX, y: touches[0].clientY }, { x: touches[1].clientX, y: touches[1].clientY }];

  body.addEventListener("touchstart", event => {
    if (event.touches.length !== 2 || off() || !content()) return;
    if (event.cancelable) event.preventDefault();
    const [a, b] = fingers(event);
    pinch = { spot: spotAt(local(middle(a, b))), from: zoom, wide: spread(a, b) };
    // Stops a scroll the first finger may have started.
    body.addClass("is-pinching");
  }, { passive: false });
  body.addEventListener("touchmove", event => {
    if (!pinch || event.touches.length < 2) return;
    if (event.cancelable) event.preventDefault();
    const [a, b] = fingers(event);
    put(pinch.spot, local(middle(a, b)), clamped(pinch.from * spread(a, b) / pinch.wide));
  }, { passive: false });
  for (const type of ["touchend", "touchcancel"] as const) {
    body.addEventListener(type, event => {
      if (!pinch || event.touches.length > 1) return;
      if (event.cancelable) event.preventDefault();
      pinch = undefined;
      body.removeClass("is-pinching");
      zoom = settled(zoom);
      show();
      used();
    }, { passive: false });
  }
  body.addEventListener("click", event => {
    if (off() || (event.target as Element).closest(BUSY)) return;
    const at = { x: event.clientX, y: event.clientY };
    // Pictures let taps through to the card, so the one under the finger is found by its place.
    if (!Array.from(body.querySelectorAll("img")).some(picture => !picture.closest(BUSY) && inside(at, picture.getBoundingClientRect()))) return;
    const finger = local(at);
    put(spotAt(finger), finger, zoom === 1 ? TAP : 1);
  });
  return { reset: () => { if (zoom === 1) return; zoom = 1; show(); body.scrollLeft = 0; }, redrawn: show };
}
