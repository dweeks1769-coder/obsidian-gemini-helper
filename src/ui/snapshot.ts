import { scrub } from "./phoneMapCore";

/**
 * A picture of the page he's on, made by drawing the page again. A phone doesn't let an app press its screenshot buttons.
 * What the phone or Obsidian draws outside the page (the clock, some of the bars) isn't in it.
 */
const LOOKS = ["display", "position", "top", "right", "bottom", "left", "z-index", "float", "box-sizing", "width", "height", "min-width", "min-height", "max-width", "max-height",
  "margin-top", "margin-right", "margin-bottom", "margin-left", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "border-top-width", "border-right-width", "border-bottom-width", "border-left-width", "border-top-style", "border-right-style", "border-bottom-style", "border-left-style",
  "border-top-color", "border-right-color", "border-bottom-color", "border-left-color", "border-top-left-radius", "border-top-right-radius", "border-bottom-left-radius", "border-bottom-right-radius", "border-collapse", "border-spacing",
  "flex-direction", "flex-wrap", "flex-grow", "flex-shrink", "flex-basis", "align-items", "align-self", "align-content", "justify-content", "order", "row-gap", "column-gap", "grid-template-columns", "grid-template-rows", "grid-column-start", "grid-column-end", "grid-row-start", "grid-row-end",
  "background-color", "background-image", "background-size", "background-position", "background-repeat", "background-clip", "color", "opacity", "visibility", "overflow-x", "overflow-y", "box-shadow", "transform", "transform-origin", "clip-path", "filter",
  "font-family", "font-size", "font-weight", "font-style", "font-variant", "line-height", "letter-spacing", "text-align", "text-decoration-line", "text-decoration-color", "text-decoration-style", "text-transform", "text-indent", "text-overflow", "text-shadow", "white-space", "word-break", "overflow-wrap", "vertical-align", "direction",
  "list-style-type", "list-style-position", "object-fit", "object-position", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "-webkit-line-clamp", "-webkit-box-orient", "-webkit-text-fill-color"];
const SKIP = new Set(["SCRIPT", "STYLE", "LINK", "NOSCRIPT", "TEMPLATE", "IFRAME", "VIDEO", "AUDIO", "HEAD"]);
const DOTS = "•".repeat(24);

/** Words in a typing box. A key or a password never gets into a picture, even with the eye open. */
export function boxWords(type: string, value: string): string {
  if (!value) return "";
  return type === "password" || scrub(value, Infinity) !== value.replace(/\s+/g, " ").trim() ? DOTS : value;
}

/** Characters that aren't allowed in the kind of file the page is drawn from. One of them would spoil the whole picture. */
export const plain = (text: string): string => Array.from(text).filter(letter => {
  const code = letter.codePointAt(0) ?? 0;
  return code === 9 || code === 10 || code === 13 || code >= 32 && !(code >= 0xd800 && code <= 0xdfff) && code !== 0xfffe && code !== 0xffff;
}).join("");

function looks(style: CSSStyleDeclaration): string {
  return LOOKS.map(name => {
    let value = style.getPropertyValue(name);
    // A picture can't fetch anything, so only colors and gradients come along.
    if (name === "background-image" && /url\((?!["']?data:)/.test(value)) value = "none";
    // A phone hides its scroll bars, and a drawing would show them.
    if (name.startsWith("overflow-") && /auto|scroll/.test(value)) value = "hidden";
    return value ? `${name}:${value}` : "";
  }).filter(Boolean).join(";");
}

/** An image or a 3D view as plain data, or nothing when the page isn't allowed to read it. */
function still(doc: Document, from: HTMLImageElement | HTMLCanvasElement): string {
  try {
    const { width, height } = from.getBoundingClientRect();
    const canvas = doc.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * 2));
    canvas.height = Math.max(1, Math.round(height * 2));
    canvas.getContext("2d")?.drawImage(from, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(from.tagName === "CANVAS" ? "image/png" : "image/webp", 0.8);
  } catch { return ""; }
}

/** Words that fit on one line on his screen. A drawing measures letters a hair wider, and the last word would drop onto the line below. */
function oneLine(doc: Document, from: Element): boolean {
  if (from.childNodes.length !== 1 || from.firstChild?.nodeType !== 3 || !from.textContent?.trim()) return false;
  const words = doc.createRange();
  words.selectNodeContents(from);
  return new Set(Array.from(words.getClientRects(), ({ top }) => Math.round(top))).size === 1;
}

/** The page as one piece of text that can be drawn on its own. */
export function copyPage(doc: Document, width: number, height: number): string {
  const win = doc.defaultView ?? window;
  const rules: string[] = [];
  let count = 0;

  const copy = (from: Element): Element | null => {
    if (SKIP.has(from.tagName.toUpperCase())) return null;
    // The engine's own word about the pictures would cover the top of the next one.
    if (from.classList.contains("notice") && from.querySelector(".gemini-helper-look-words")) return null;
    const style = win.getComputedStyle(from);
    if (style.display === "none") return null;
    const canvas = from.tagName === "CANVAS";
    const to = canvas ? doc.createElement("img") : from.cloneNode(false) as Element;
    for (const { name } of Array.from(to.attributes)) if (/^on|^(id|srcset|src|href|xlink:href|loading|popover|autofocus|data-.*)$/i.test(name)) to.removeAttribute(name);
    let css = looks(style);
    const box = from.getBoundingClientRect();
    const away = box.width > 0 && box.height > 0 && (box.bottom < 0 || box.top > height || box.right < 0 || box.left > width);
    if (from.tagName === "IMG" || canvas) {
      const data = away ? "" : still(doc, from as HTMLImageElement);
      if (data) to.setAttribute("src", data);
      else css += ";background-color:#555";
    } else if (from.tagName === "INPUT" || from.tagName === "TEXTAREA") {
      const field = from as HTMLInputElement;
      const words = plain(boxWords(field.type, field.value));
      if (from.tagName === "TEXTAREA") to.textContent = words;
      else if (!/^(checkbox|radio|range|color|file)$/.test(field.type)) { to.setAttribute("type", "text"); to.setAttribute("value", words); }
      else if (field.checked) to.setAttribute("checked", "checked");
    } else if (from.tagName === "SELECT") {
      const list = from as HTMLSelectElement;
      const option = doc.createElement("option");
      option.textContent = plain(list.selectedOptions[0]?.textContent ?? "");
      to.append(option);
    } else if (!away || style.display.startsWith("inline")) {
      if (style.whiteSpace === "normal" && oneLine(doc, from)) css += ";white-space:nowrap";
      const { scrollLeft, scrollTop } = from;
      for (const child of Array.from(from.childNodes)) {
        if (child.nodeType === 3) {
          const words = plain(child.textContent ?? "");
          to.append(scrub(words, Infinity) === words.replace(/\s+/g, " ").trim() ? words : ` ${scrub(words, Infinity)} `);
        } else if (child.nodeType === 1) {
          const inside = copy(child as Element);
          if (!inside) continue;
          // A page that's scrolled down is drawn from the top, so its insides are slid up by hand.
          if (scrollLeft || scrollTop) {
            const own = win.getComputedStyle(child as Element);
            if (own.position !== "fixed" && own.position !== "sticky") inside.setAttribute("style", `${inside.getAttribute("style") ?? ""};transform:translate(${-scrollLeft}px,${-scrollTop}px)${own.transform === "none" ? "" : ` ${own.transform}`}`);
          }
          to.append(inside);
        }
      }
    }
    for (const side of ["before", "after"]) {
      const extra = win.getComputedStyle(from, `::${side}`);
      const content = extra.getPropertyValue("content");
      if (!content || /^(none|normal)$/.test(content) || content.includes("url(") || extra.display === "none") continue;
      const name = `snap${++count}`;
      to.classList.add(name);
      rules.push(`.${name}::${side}{content:${content};${looks(extra)}}`);
    }
    // Nothing should be caught halfway through a move.
    to.setAttribute("style", `${css};transition:none;animation:none`);
    return to;
  };

  const page = copy(doc.body);
  if (!page) throw new Error("there's nothing on the page");
  const paper = [doc.body, doc.documentElement].map(element => win.getComputedStyle(element).backgroundColor).find(color => color && !/^rgba\(.*, 0\)$|^transparent$/.test(color)) ?? "#1e1e1e";
  const frame = doc.createElement("div");
  frame.setAttribute("style", `position:relative;width:${width}px;height:${height}px;overflow:hidden;background:${paper}`);
  const sheet = doc.createElement("style");
  sheet.textContent = plain(rules.join("\n"));
  frame.append(sheet, page);
  const text = new XMLSerializer().serializeToString(frame);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject x="0" y="0" width="100%" height="100%">${text}</foreignObject></svg>`;
}

const pause = (ms: number) => new Promise<void>(resolve => { window.setTimeout(resolve, ms); });

/** The page he's on, as a JPEG. */
export async function snapshot(doc: Document): Promise<ArrayBuffer> {
  const win = doc.defaultView ?? window;
  const width = doc.documentElement.clientWidth || win.innerWidth, height = win.innerHeight;
  const text = copyPage(doc, width, height);
  const picture = doc.createElement("img");
  await new Promise<void>((resolve, reject) => {
    picture.onload = () => { resolve(); };
    picture.onerror = () => { reject(new Error("the phone couldn't draw this page")); };
    picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  });
  const canvas = doc.createElement("canvas"), by = 2;
  canvas.width = Math.round(width * by);
  canvas.height = Math.round(height * by);
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("the phone has no room to draw");
  // iPhones can leave the pictures inside blank the first time, so it's drawn twice.
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  await pause(250);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>(resolve => { canvas.toBlob(resolve, "image/jpeg", 0.85); });
  if (!blob) throw new Error("the snapshot came out empty");
  return blob.arrayBuffer();
}
