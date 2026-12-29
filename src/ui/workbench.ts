import { MarkdownRenderChild, normalizePath, Notice, TFile, type App, type Plugin } from "obsidian";
import { claudeFolder } from "./phoneMap";
import { addAnswer, MAX_TYPED, parseQuestion, readAnswers, tidy, type Answer, type Question } from "./workbenchCore";

const FOLDER = "Workspace";
const FILE = "Workbench Answers.md";

const answersPath = (app: App) => normalizePath(`${claudeFolder(app)}/${FOLDER}/${FILE}`);

async function answerFor(app: App, id: string): Promise<Answer | undefined> {
  const file = app.vault.getAbstractFileByPath(answersPath(app));
  return file instanceof TFile ? readAnswers(await app.vault.read(file)).get(id) : undefined;
}

/** Adds the answer to its own file. It never touches the note the question is in. */
async function record(app: App, answer: Answer): Promise<void> {
  const path = answersPath(app);
  const file = app.vault.getAbstractFileByPath(path);
  if (file instanceof TFile) {
    await app.vault.process(file, text => addAnswer(text, answer));
    return;
  }
  const folder = path.slice(0, path.lastIndexOf("/"));
  if (!app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
  await app.vault.create(path, addAnswer("", answer));
}

const now = () => new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });

/** Draws one question. `save` only writes the answer down. Nothing else happens on a tap. */
export function drawQuestion(box: HTMLElement, question: Question, answer: Answer | undefined, save: (words: string, typed: boolean) => Promise<void>): void {
  box.empty();
  box.createEl("p", { cls: "gemini-helper-bench-ask", text: question.ask });
  let busy = false;
  const send = (words: string, typed: boolean, problem: HTMLElement) => {
    if (busy || !tidy(words)) return;
    busy = true;
    problem.setText("Saving...");
    save(words, typed).catch((error: unknown) => {
      busy = false;
      problem.setText("❌ That didn't save. Tap it again, and tell Claude if it keeps happening.");
      console.error("Couldn't save a workbench answer", error);
    });
  };

  const choose = () => {
    const list = box.createDiv({ cls: "gemini-helper-bench-options" });
    const problem = createDiv({ cls: "gemini-helper-bench-note" });
    for (const option of question.options) {
      const button = list.createEl("button", { cls: answer?.words === tidy(option) && !answer.typed ? "is-picked" : "" });
      button.createDiv({ text: option });
      if (option === question.pick) button.createDiv({ cls: "gemini-helper-bench-tag", text: "Claude's pick" });
      button.addEventListener("click", () => { send(option, false, problem); });
    }
    if (question.typed) {
      const row = list.createDiv({ cls: "gemini-helper-bench-typed" });
      const input = row.createEl("input", { type: "text", placeholder: question.options.length ? "Or say it your way" : "Type your answer", attr: { maxlength: String(MAX_TYPED) } });
      // The note's editor would otherwise take the keys for itself.
      for (const type of ["keydown", "keyup", "keypress", "input", "paste"] as const) input.addEventListener(type, event => { event.stopPropagation(); });
      input.addEventListener("keydown", event => { if (event.key === "Enter") send(input.value, true, problem); });
      row.createEl("button", { text: "Send" }).addEventListener("click", () => { send(input.value, true, problem); });
    }
    if (question.why) box.createDiv({ cls: "gemini-helper-bench-note", text: `${question.pick ? "Why Claude picked it" : "Claude says"}: ${question.why}` });
    box.append(problem);
  };

  if (!answer) { choose(); return; }
  const done = box.createDiv({ cls: "gemini-helper-bench-done" });
  done.createDiv({ text: `✅ ${answer.typed ? "You said" : "You picked"}: ${answer.words}` });
  done.createDiv({ cls: "gemini-helper-bench-tag", text: answer.when });
  const change = box.createEl("button", { cls: "gemini-helper-bench-change", text: "Change my answer" });
  change.addEventListener("click", () => { done.remove(); change.remove(); choose(); });
}

/** Turns each ```pick block into a question with big buttons. Works while editing a note and while reading it. */
export function registerWorkbench(plugin: Plugin): void {
  const { app } = plugin;
  plugin.registerMarkdownCodeBlockProcessor("pick", (source, el, ctx) => {
    const box = el.createDiv({ cls: "gemini-helper-bench" });
    const question = parseQuestion(source);
    if (!question) {
      box.createEl("p", { text: "This question isn't all here yet. It may still be syncing, so there's nothing to tap." });
      return;
    }
    let shown: string | undefined;
    const draw = async () => {
      let answer: Answer | undefined;
      try {
        answer = await answerFor(app, question.id);
      } catch (error) {
        console.error("Couldn't read the workbench answers", error);
      }
      // Answers to other questions change the file too. Drawing again only for this one keeps half-typed words in the box.
      const key = JSON.stringify(answer ?? null);
      if (key === shown) return;
      shown = key;
      drawQuestion(box, question, answer, async (words, typed) => {
        await record(app, { id: question.id, ask: question.ask, words, typed, when: now() });
        new Notice(`✅ Saved: ${tidy(words)}`);
        // The same answer in the same minute looks unchanged, but the buttons still have to close.
        shown = undefined;
        await draw();
      });
    };
    const child = new MarkdownRenderChild(box);
    const changed = (file: { path: string }) => { if (file.path.endsWith(`/${FOLDER}/${FILE}`)) void draw(); };
    child.registerEvent(app.vault.on("create", changed));
    child.registerEvent(app.vault.on("modify", changed));
    ctx.addChild(child);
    void draw();
  });
}
