/** What the last test said about one key. The tail ties it to that key, so a new key never wears the old one's mark. */
export interface Health { tail: string; state: "works" | "bad" | "unsure"; why: string; when: string }
export type HealthBook = Record<string, Health>;

const tailOf = (key: string) => key.trim().slice(-4);

export function readBook(value: unknown): HealthBook {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value as Record<string, Partial<Health> | null>)
    .filter(([, one]) => !!one && [one.tail, one.why, one.when].every(words => typeof words === "string") && ["works", "bad", "unsure"].includes(one.state ?? ""))) as HealthBook;
}

/** Only a clear no from the company counts against a key. A weak signal or a busy day doesn't. */
export function judge(key: string, status: number | undefined, why: string, when: string): Health {
  return { tail: tailOf(key), state: status === 200 ? "works" : status === 401 ? "bad" : "unsure", why, when };
}

/** One line for every key box: what's in it, and whether it works. */
export function keyLine(key: string, health?: Health): string {
  const trimmed = key.trim();
  if (!trimmed) return "⬜ Empty. No key in here.";
  if (trimmed.length < 30) return "⚠️ A key is in here, but it looks cut short.";
  const start = `A key is in here. It ends in ${tailOf(trimmed)}.`;
  if (health?.tail !== tailOf(trimmed)) return `✅ ${start} Not tested yet.`;
  if (health.state === "works") return `✅ ${start} It works (checked ${health.when}).`;
  if (health.state === "bad") return `❌ ${start} It needs a new key (checked ${health.when}).`;
  return `⚠️ ${start} Couldn't tell if it works: ${health.why} (checked ${health.when}).`;
}
