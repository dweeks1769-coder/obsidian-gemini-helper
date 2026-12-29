export interface Answer { name: string; yes: boolean; detail: string }

interface Device { destroy?: () => void }
interface Adapter { requestDevice: () => Promise<Device> }
export interface Gpu { requestAdapter: () => Promise<Adapter | null> }
interface Gl { getExtension: (name: string) => { loseContext?: () => void } | null }

const why = (error: unknown) => error instanceof Error ? error.message : String(error);

/** Gives up after a while, so a phone that never answers doesn't leave the note hanging. */
function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("it took too long to answer")), ms); });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** Having the name isn't enough: this gets a real device, then lets it go. */
export async function checkWebGPU(gpu: Gpu | undefined, ms = 8000): Promise<Answer> {
  const name = "WebGPU";
  if (!gpu) return { name, yes: false, detail: "Obsidian doesn't offer it on this phone" };
  try {
    const adapter = await within(gpu.requestAdapter(), ms);
    if (!adapter) return { name, yes: false, detail: "it's there, but it found no graphics chip to use" };
    const device = await within(adapter.requestDevice(), ms);
    device.destroy?.();
    return { name, yes: true, detail: "it started and closed cleanly" };
  } catch (error) {
    return { name, yes: false, detail: why(error) };
  }
}

export function checkWebGL2(open: () => Gl | null): Answer {
  const name = "WebGL 2";
  try {
    const gl = open();
    if (!gl) return { name, yes: false, detail: "Obsidian doesn't offer it on this phone" };
    gl.getExtension("WEBGL_lose_context")?.loseContext?.();
    return { name, yes: true, detail: "it started and closed cleanly" };
  } catch (error) {
    return { name, yes: false, detail: why(error) };
  }
}

export const sentence = ({ name, yes, detail }: Answer) => `${name}: ${yes ? "YES" : "NO"} (${detail})`;
