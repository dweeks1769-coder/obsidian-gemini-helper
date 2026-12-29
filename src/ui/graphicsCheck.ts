import { MarkdownRenderChild, type Plugin } from "obsidian";
import { checkWebGL2, checkWebGPU, sentence, type Gpu } from "./graphicsCheckCore";

/** Shows a "graphics-check" block in a note: which ways of drawing 3D work here. It changes and saves nothing. */
export function registerGraphicsCheck(plugin: Plugin): void {
  plugin.registerMarkdownCodeBlockProcessor("graphics-check", async (_source, el, ctx) => {
    ctx.addChild(new MarkdownRenderChild(el));
    const box = el.createDiv();
    const waiting = box.createEl("p", { text: "Checking..." });
    const answers = [
      await checkWebGPU((navigator as unknown as { gpu?: Gpu }).gpu),
      checkWebGL2(() => createEl("canvas").getContext("webgl2")),
    ];
    waiting.remove();
    for (const answer of answers) box.createEl("p", { text: sentence(answer) });
    box.createEl("p", { text: `RPG Engine ${plugin.manifest.version}` });
  });
}
