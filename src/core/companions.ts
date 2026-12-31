/**
 * The AIs that play companions. Each sits behind its own door, and when one is busy, used up or gone, the next one answers.
 * No Obsidian imports here, so every rule can be tested without a phone or a key.
 */
export interface Door {
  id: string;
  name: string;
  url: string;
  /** Tried in order. A model can be retired without warning, so there's always a spare. */
  models: string[];
  /** Extra settings this company needs, so a thinking model answers quickly and keeps its thinking to itself. */
  extra: Record<string, unknown>;
  /** The key this door opens with. Two doors can share one. */
  secretId: string;
  /** This company lets its free ones in without a key. */
  keyless?: true;
}

export const COMPANION_SECRETS = [
  { id: "rpg-engine-groq-key", name: "Groq", start: "gsk_" },
  { id: "rpg-engine-openrouter-key", name: "OpenRouter", start: "sk-or-" },
] as const;

const OPENROUTER = "https://openrouter.ai/api/v1/chat/completions";
export const KILO = "https://ai-gateway.kilo.ai/api/v1/chat/completions";

export const DOORS: Door[] = [
  {
    id: "groq",
    name: "Groq",
    url: "https://api.groq.com/openai/v1/chat/completions",
    models: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
    extra: { reasoning_effort: "low", include_reasoning: false },
    secretId: COMPANION_SECRETS[0].id,
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    url: OPENROUTER,
    models: ["nvidia/nemotron-3.5-super-vl:free", "particle-ai/particle-1:free", "openrouter/free"],
    extra: { reasoning: { exclude: true } },
    secretId: COMPANION_SECRETS[1].id,
  },
  {
    id: "muse",
    name: "Muse",
    url: OPENROUTER,
    models: ["meta/muse-ember-1.1:free"],
    extra: { reasoning: { exclude: true } },
    secretId: COMPANION_SECRETS[1].id,
  },
];

/** OpenRouter and Kilo also sell paid models. Nothing here may ever spend money, so only their free ones get through. */
export function costsNothing(door: Pick<Door, "url">, model: string): boolean {
  if (door.url === KILO) return model.endsWith(":free");
  return door.url !== OPENROUTER || model.endsWith(":free") || model === "openrouter/free";
}

export interface Line { role: "system" | "user" | "assistant"; content: string }
export interface Reply { status: number; text: string }
export type Post = (url: string, headers: Record<string, string>, body: string) => Promise<Reply>;
export interface Answer { door: string; model: string; text: string }
export interface Miss { door: string; why: string; /** What the company answered, when it did. */ status?: number }

/** What went wrong, in plain words. The key itself is never repeated. */
export function explain(status: number): string {
  if (status === 401) return "it didn't accept the key (error 401)";
  if (status === 403) return "it turned us away, and that may not be the key's fault (error 403)";
  if (status === 402) return "it wants money, so it was skipped";
  if (status === 404 || status === 400) return "that AI isn't there right now";
  if (status === 429) return "it's busy, or today's free turns are used up";
  if (status >= 500) return "it's having trouble on its end";
  return `it answered with error ${status}`;
}

/** Pulls the words out of a reply, without any thinking a model left in. Gemma puts hers in "thought" tags. */
export function readAnswer(text: string): string {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return "";
  }
  const { choices } = (data ?? {}) as { choices?: { message?: { content?: unknown } }[] };
  const content = Array.isArray(choices) ? choices[0]?.message?.content : undefined;
  return typeof content === "string" ? content.replace(/<(think|thought)>[\s\S]*?(<\/\1>|$)/gi, "").trim() : "";
}

/** Asks one door, moving through its models until one answers. */
export async function askDoor(door: Door, key: string, lines: Line[], post: Post): Promise<Answer | Miss> {
  if (!door.keyless && !key.trim()) return { door: door.name, why: "there's no key for it yet" };
  let why = "no AI was picked for it";
  let status: number | undefined;
  for (const model of door.models) {
    if (!costsNothing(door, model)) {
      why = "that one costs money, so it was skipped";
      continue;
    }
    let reply: Reply;
    try {
      reply = await post(
        door.url,
        { ...(!door.keyless && { "Authorization": `Bearer ${key.trim()}` }), "Content-Type": "application/json" },
        JSON.stringify({ model, messages: lines, max_tokens: 1000, ...door.extra }),
      );
    } catch {
      return { door: door.name, why: "the phone couldn't reach it" };
    }
    if (reply.status === 200) {
      const text = readAnswer(reply.text);
      if (text) return { door: door.name, model, text };
      why = "it answered, but with no words";
      continue;
    }
    why = explain(reply.status);
    status = reply.status;
    // A bad key is bad for every model behind the same door.
    if (reply.status === 401 || reply.status === 403) break;
  }
  return { door: door.name, why, ...(status !== undefined && { status }) };
}

export const answered = (result: Answer | Miss): result is Answer => "text" in result;

/** Tries each door in order until one answers. The same lines go to each, so the character stays the same. */
export async function askInOrder(doors: Door[], keyFor: (secretId: string) => string, lines: Line[], post: Post): Promise<{ answer?: Answer; misses: Miss[] }> {
  const misses: Miss[] = [];
  for (const door of doors) {
    const result = await askDoor(door, keyFor(door.secretId), lines, post);
    if (answered(result)) return { answer: result, misses };
    misses.push(result);
  }
  return { misses };
}

/** Catches a key pasted in the wrong box, or cut short. */
export function keyProblem(key: string, start: string): string | undefined {
  const trimmed = key.trim();
  if (!trimmed) return undefined;
  if (!trimmed.startsWith(start)) return `This doesn't look right. That key should start with ${start}`;
  if (trimmed.length < 30 || /\s/.test(trimmed)) return "Part of the key looks like it's missing. Copy the whole thing again.";
  return undefined;
}

/** Says whether the key that just came in is really a different one. */
export function savedWords(name: string, before: string, after: string): string {
  if (before.trim() === after.trim()) return `That's the same ${name} key that was already in here`;
  return before.trim() ? `New ${name} key saved. The old one is gone` : `${name} key saved`;
}
