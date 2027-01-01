import { describe, expect, it } from "vitest";
import { answering, isSave, saveJobs, ago, backlog, filled, going, lanes, lists, moving, projectPercent, openCount, questions, readHidden, readJobs, readSaved, readTops, rolling, rows, sendToTop, sentence, status, summary, testing, WORK_JOBS, working } from "../metersCore";

const lines = (count: number) => Array.from({ length: count }, (_, i) => `Now: ${i % 3} of 2, Job ${i}`).join("\n");

describe("what a vault leaves off its front page", () => {
  it("hides only what the line names, and nothing without one", () => {
    expect([...readHidden("Vaults: X = Y\nHide: Q&A, Test and Launch, Queue\n")]).toEqual(["q&a", "test and launch", "queue"]);
    for (const none of ["", "Hide:", "Now: 1 of 2, Hide: it"]) expect(readHidden(none).size).toBe(0);
  });
});

describe("the progress bar", () => {
  it("says when a job waits for his yes, not just on hold", () => {
    const [job] = readJobs("Now: 2 of 4 yes, Update 0.1.134");
    expect(job.wait).toBe("yes");
    expect(status(job)).toBe("? Needs your yes");
    expect(working([job])).toBeUndefined();
  });
  it("reads every job, however many there are", () => {
    for (const count of [0, 1, 6, 12]) expect(readJobs(`Engine: 0.1.89\n${lines(count)}\nVaults: Fallout`)).toHaveLength(count);
    expect(readJobs("Now: 9 of 5, Too far")[0]).toEqual({ name: "Too far", step: 5, steps: 5 });
    for (const odd of ["", "Now: soon", "Now: 1 of 0, Nothing", "Now: 1 of 2,"]) expect(readJobs(odd)).toEqual([]);
  });
  it("fills each piece by its own steps, and sums them all up", () => {
    const jobs = readJobs("Now: 4 of 4, A\nNow: 1 of 4, B\nNow: 0 of 3, C");
    expect(jobs.map(filled)).toEqual([100, 25, 0]);
    expect(summary(jobs)).toEqual({ left: "3 jobs going", right: "42%" });
    expect(summary(jobs.slice(1, 2))).toEqual({ left: "B", right: "25%" });
  });
  it("says what's moving and what's waiting", () => {
    const jobs = readJobs("Now: 1 of 4, A\nNow: 3 of 4 needs attention, B\nNow: 2 of 4 hold, C\nNow: 4 of 4 needs attention, D");
    expect(jobs.map(status)).toEqual(["🛠️ In progress", "🛑 Needs attention", "🛠️ On hold", "✅ Completed"]);
    expect(jobs.map(({ name }) => name)).toEqual(["A", "B", "C", "D"]);
    expect(summary(jobs).left).toBe("2 going, 2 waiting");
  });
  it("shows a wrench on what's built and needs him, and a hammer and wrench on Claude's own", () => {
    const jobs = readJobs("Now: 3 of 4 hold, A\nNow: 0 of 4 hold, B\nNow: 1 of 4, C\nNow: 3 of 4 yes, D\nNow: 3 of 4 needs attention, E");
    expect(jobs.map(job => status(job).split(" ")[0])).toEqual(["🔧", "🛠️", "🛠️", "?", "🛑"]);
    expect(jobs.map(moving)).toEqual([false, false, true, false, false]);
  });
  it("picks out the one being worked on right now", () => {
    expect(working(readJobs("Now: 4 of 4, A\nNow: 1 of 4 hold, B\nNow: 2 of 4, C\nNow: 1 of 4, D"))?.name).toBe("C");
    expect(working(readJobs("Now: 1 of 4 hold, A\nNow: 4 of 4, B"))).toBeUndefined();
  });
  it("flashes only what's moving", () => {
    expect(readJobs("Now: 1 of 4, A\nNow: 0 of 4, B\nNow: 1 of 4 hold, C\nNow: 2 of 4 yes, D\nNow: 2 of 4 needs attention, E\nNow: 4 of 4, F").map(moving)).toEqual([true, true, false, false, false, false]);
  });
  it("puts the jobs that don't touch in the bundle, and the one that does on the single track", () => {
    const shown = (note: string) => going(readJobs(note)).map(({ label, jobs }) => [label, ...jobs.map(({ name }) => name)]);
    expect(shown("")).toEqual([]);
    expect(shown("Now: 3 of 4 hold, A\nNow: 0 of 4 yes, B")).toEqual([["", "A"]]);
    expect(shown("Now: 3 of 4 hold, A\nNow: 1 of 4, C")).toEqual([["Single", "C"]]);
    expect(shown("Now: 1 of 4, A\nNow: 1 of 4, B\nNow: 0 of 4, C")).toEqual([["Lanes", "A"], ["Lanes", "B"], ["Lanes", "C"]]);
    expect(shown("Single: B\nNow: 1 of 4, A\nNow: 1 of 4, B\nNow: 0 of 4, C\nNow: 0 of 4, D\nNow: 0 of 4, E")).toEqual([["Lanes", "A"], ["Lanes", "C"], ["Lanes", "D"], ["Single", "B"]]);
    expect(going(readJobs("Now: 1 of 4, A\nNow: 3 of 4, B")).map(({ jobs }) => summary(jobs).right)).toEqual(["25%", "75%"]);
  });
  it("turns a bar red by itself after seven minutes, and keeps it on the bars", () => {
    const start = Date.parse("2026-12-31T14:28:01Z"), note = "Moved: 2026-12-31T14:28:01Z, A, with a comma\nMoved: 2026-12-31T14:28:01Z, C\nNow: 0 of 4, A, with a comma\nNow: 0 of 4, B\nNow: 0 of 4 hold, C";
    const waits = (minutes: number) => readJobs(note, start + minutes * 60_000).map(({ wait }) => wait);
    expect(waits(6.9)).toEqual([undefined, undefined, "hold"]);
    expect(waits(7.1)).toEqual(["needs attention", undefined, "hold"]);
    expect(going(readJobs(note, start + 8 * 60_000)).map(({ jobs }) => jobs[0].name)).toEqual(["A, with a comma", "B"]);
  });
  it("says each job in one line, with a time only when there is one", () => {
    const start = Date.parse("2026-12-31T16:00:00Z");
    const said = (note: string, seconds: number) => readJobs(note, start + seconds * 1000).map(job => Object.values(sentence(job, start + seconds * 1000)).filter(Boolean).join(", "));
    const note = "Moved: 2026-12-31T16:00:00Z, Car test\nNow: 1 of 4, Car test";
    expect(said(note, 30)).toEqual(["Car test, in progress, updated 30 seconds ago"]);
    expect(said(note, 8 * 60)).toEqual(["Car test, needs attention, updated 8 minutes ago"]);
    expect(said("Moved: 2026-12-31T16:00:00Z, A\nNow: 3 of 4 hold, A\nNow: 0 of 4 yes, B\nNow: 0 of 4, C", 30)).toEqual(["A, on hold", "B, needs your yes", "C, in progress"]);
    expect([0, 1, 59, 60, 3599, 3600, 90000, -5].map(seconds => ago(start, start + seconds * 1000))).toEqual(["updated 0 seconds ago", "updated 1 second ago", "updated 59 seconds ago", "updated 1 minute ago", "updated 59 minutes ago", "updated 1 hour ago", "updated 1 day ago", "updated 0 seconds ago"]);
    expect([ago(undefined), ago(Number.NaN)]).toEqual(["", ""]);
  });
  it("shows four lanes by name, with only what's being worked on", () => {
    const shown = (note: string, now?: number) => rows(readJobs(note, now)).map(({ label, jobs }) => [label, ...jobs.map(({ name }) => name)]);
    const none = [["Claude"], ["B-Gemma"], ["L-Gemma"], ["Groq"]];
    expect(shown("")).toEqual(none);
    expect(shown("Now: 4 of 4, A\nNow: 0 of 4 hold, B\nNow: 0 of 4 yes, C\nNow: 3 of 4 hold, D")).toEqual(none);
    expect(shown("Single: S\nLane: B-Gemma, B, with a comma\nLane: Groq, C\nLane: Nobody, D\nNow: 1 of 4, S\nNow: 1 of 4, B, with a comma\nNow: 0 of 4 hold, C\nNow: 0 of 4, D")).toEqual([["Claude", "S", "D"], ["B-Gemma", "B, with a comma"], ["L-Gemma"], ["Groq"]]);
    const start = Date.parse("2026-12-31T16:00:00Z");
    expect(shown("Lane: L-Gemma, S\nMoved: 2026-12-31T16:00:00Z, S\nNow: 1 of 4, S", start + 8 * 60_000)).toEqual([["Claude"], ["B-Gemma"], ["L-Gemma", "S"], ["Groq"]]);
  });
  it("says each AI's work job, and nothing from a game", () => {
    expect(rows([]).map(({ label }) => WORK_JOBS[label])).toEqual([undefined, "Co-pilot", "Steward", "Handyman"]);
  });
  it("turns the Rolling Save lane red when it stops, and rests it after the waypoint", () => {
    const at = Date.parse("2026-12-31T17:11:58Z"), top = "# ROLLING SAVE\n\nSaved: 2026-12-31T17:11:58Z\n- WAYPOINT MADE, x\n- a line\n";
    const said = (note: string, seconds: number) => Object.values(rolling(readSaved(note), at + seconds * 1000)).slice(0, 2);
    for (const odd of ["", "Saved: never", "Saved:"]) expect(Object.values(rolling(readSaved(odd)))).toEqual(["resting", "", ""]);
    expect(said(top, 40)).toEqual(["working", "saved 40 seconds ago"]);
    expect(said(top, 420)).toEqual(["stopped", "saved 7 minutes ago"]);
    expect(said(top.replace("Z\n", "Z\nFailed: yellow: no answer\n"), 40)[0]).toBe("stopped");
    expect(said(`${top}- WAYPOINT MADE, y\n`, 7200)).toEqual(["resting", "saved 2 hours ago"]);
  });
  it("says the Q&A track is ready only while a call is saving", () => {
    const at = Date.parse("2026-12-31T21:07:00Z"), said = (note: string) => Object.values(answering(readSaved(note), at));
    expect(said("Saved: 2026-12-31T21:06:00Z\n- a\n")).toEqual(["🟢", "Ready"]);
    for (const quiet of ["", "Saved: 2026-12-31T20:06:00Z\n- a\n", "Saved: 2026-12-31T21:06:00Z\n- WAYPOINT MADE, x\n"]) expect(said(quiet)).toEqual(["🟡", ""]);
  });
  it("gives every question a bar of its own, and never one of the builds' places", () => {
    const at = Date.parse("2027-01-01T16:50:00Z");
    const saved = (end = "") => readSaved(`Saved: 2027-01-01T16:49:00Z\nQuestion: 2027-01-01T16:48:00Z, Why, and how?\nQuestion: 2027-01-01T16:40:00Z, Old one?\nQuestion: soon, Bad\n- a\n${end}`);
    const jobs = readJobs("Lane: Q&A, Ask them\nLane: Q&A, Later\nNow: 0 of 4, Ask them\nNow: 0 of 4 hold, Later\nNow: 1 of 4, A\nNow: 1 of 4, B\nNow: 1 of 4, C\nNow: 1 of 4, D", at);
    const said = (end?: string) => questions(jobs, saved(end), at).map(({ name, wait }) => [name, wait]);
    expect(said()).toEqual([["Why, and how?", undefined], ["Old one?", "needs attention"], ["Ask them", undefined]]);
    expect(said("- WAYPOINT MADE, x\n").map(([, wait]) => wait)).toEqual(["hold", "hold", undefined]);
    expect(going(jobs).map(({ jobs: [job] }) => job.name)).toEqual(["A", "B", "C", "D"]);
    expect(lists(jobs).map(({ label, jobs: some }) => [label, some.length])).toEqual([["Q&A", 2], ["Claude", 4], ["Your QE", 0]]);
    expect(questions([], undefined, at)).toEqual([]);
  });
  it("puts the question he sent up on top, whoever moved it, and the newest wins", () => {
    const at = Date.parse("2027-01-01T16:50:00Z");
    const note = "Saved: 2027-01-01T16:49:00Z\nQuestion: 2027-01-01T16:48:00Z, One?\nQuestion: 2027-01-01T16:48:00Z, Two, or not?\nQuestion: 2027-01-01T16:48:00Z, Three?\n- a\n";
    const jobs = readJobs("Lane: Q&A, Ask them\nNow: 0 of 4, Ask them", at);
    const names = (order = "", own = note) => questions(jobs, readSaved(own, order), at).map(({ name }) => name);
    expect(names()).toEqual(["One?", "Two, or not?", "Three?", "Ask them"]);
    const one = sendToTop("", "Three?", names(), at);
    expect(names(one)).toEqual(["Three?", "One?", "Two, or not?", "Ask them"]);
    // A second tap in the same moment still goes over the first, and a question that takes work can go up too.
    const two = sendToTop(one, "Ask them", names(one), at);
    expect(names(two)).toEqual(["Ask them", "Three?", "One?", "Two, or not?"]);
    // Claude's script writes the same line in its own note.
    expect(names(two, `Top: 2027-01-01T17:00:00Z, Two, or not?\n${note}`)).toEqual(["Two, or not?", "Ask them", "Three?", "One?"]);
    // An answered one drops out of the order note, and a broken line is left alone.
    expect([...readTops(sendToTop(two, "One?", ["One?", "Three?"], at)).keys()]).toEqual(["One?", "Three?"]);
    expect(readTops("Top: soon, One?\nTop: 2027-01-01T17:00:00Z,").size).toBe(0);
    expect([0, 1, 3].map(openCount)).toEqual(["", "1 open", "3 open"]);
  });
  it("lights the testing track green, red, brown or yellow", () => {
    const at = Date.parse("2026-12-31T21:07:00Z"), note = (line: string, end = "") => `Saved: 2026-12-31T21:06:00Z\n${line}\n- a\n${end}`;
    const said = (text: string) => { const { light, name } = testing(readSaved(text), at); return [light, name]; };
    expect(said(note("Testing: 2026-12-31T21:05:00Z, A, b"))).toEqual(["🟢", "A, b"]);
    expect(said(note("Testing: 2026-12-31T21:05:00Z broke, A"))).toEqual(["🔴", "A"]);
    expect(testing(readSaved(note("Testing: 2026-12-31T21:05:00Z launching, A")), at)).toMatchObject({ light: "🟢", name: "A", state: "launching" });
    expect(said(note("Testing: 2026-12-31T20:55:00Z, A"))).toEqual(["🔴", "A"]);
    expect(said(note("Testing: 2026-12-31T21:05:00Z, Nothing to test"))).toEqual(["🟤", ""]);
    expect(said(note("Testing: 2026-12-31T21:05:00Z, A", "- WAYPOINT MADE, x\n"))).toEqual(["🟡", ""]);
    expect(said("")).toEqual(["🟡", ""]);
  });
  it("turns yellow at 30 minutes and red at 45, and never after a call that closed in time", () => {
    const at = Date.parse("2026-12-31T18:00:00Z");
    const late = (timer: string, end: string, seconds: number) => { const { state, late } = rolling(readSaved(`Saved: 2026-12-31T18:00:00Z\nTimer: ${timer}\n- a line\n${end}`), at + seconds * 1000); return [state, late]; };
    expect(late("2026-12-31T18:01:00Z", "", 59)).toEqual(["working", ""]);
    expect(late("2026-12-31T18:01:00Z", "", 60)).toEqual(["working", "yellow"]);
    expect(late("2026-12-31T17:46:00Z", "", 60)).toEqual(["working", "red"]);
    expect(late("2026-12-31T18:01:00Z", "- WAYPOINT MADE, x\n", 7200)).toEqual(["resting", ""]);
    expect(late("2026-12-31T17:50:00Z", "- WAYPOINT MADE, x\n", 7200)).toEqual(["resting", ""]);
    expect(late("2026-12-31T17:45:00Z", "- WAYPOINT MADE, x\n", 5)).toEqual(["resting", "red"]);
    expect(late("never", "", 60)).toEqual(["working", ""]);
  });
  it("puts parked jobs under QUEUE, by AI, and gives Darren a list of his own", () => {
    const shown = (note: string) => lists(readJobs(note)).map(({ label, jobs }) => [label, ...jobs.map(({ name }) => name)]);
    expect(shown("Lane: Groq, C\nSingle: B\nNow: 1 of 4, A\nNow: 1 of 4, B\nNow: 0 of 4 hold, C\nNow: 3 of 4 hold, D\nNow: 2 of 4 yes, E\nNow: 0 of 4 needs attention, F\nNow: 4 of 4, G")).toEqual([["Claude", "A", "B", "G"], ["Groq", "C"], ["Your QE", "D", "E", "F"]]);
    expect(shown("Now: 0 of 4 yes, B")).toEqual([["Claude"], ["Your QE", "B"]]);
  });
  it("shows what each AI is on, the single track first, and its own backlog in a box", () => {
    const note = "Doing: B-Gemma, Checks every save\nBox: Groq, H: fixes\nBox: Nobody, E\nSingle: S\nSingle: T\nNow: 1 of 4, A\nNow: 1 of 4, S\nNow: 0 of 4 hold, T\nNow: 0 of 4 hold, E\nNow: 4 of 4, D";
    const said = lanes(note, "Next: 2 of 4 yes, H: fixes").map(({ ai, doing, tracks, backed }) => [ai, doing, tracks.map(({ label, job }) => `${label} ${job.name}`), backed.map(({ label, jobs }) => `${label} ${jobs.map(({ name }) => name).join("+")}`)]);
    expect(said).toEqual([
      ["Claude", "", ["Single track S", "Track 1 A"], []],
      ["B-Gemma", "Checks every save", [], []], ["L-Gemma", "", [], []], ["Groq", "", [], ["Backed up H: fixes"]],
    ]);
    expect(lanes("Now: 1 of 4, A")[0].tracks.map(({ label }) => label)).toEqual(["Single track"]);
    expect(lanes("").every(({ tracks, backed }) => !tracks.length && !backed.length)).toBe(true);
  });
  it("counts the backlog off both lists, each job once, with the tracks and what's backed up", () => {
    const note = "Now: 1 of 4, A\nNow: 3 of 4 hold, B\nNow: 0 of 4 yes, C\nNow: 4 of 4, D\nNow: 0 of 4 hold, E";
    const short = "# SHORT\nNext: 3 of 4 hold, F\nNext: 2 of 4 yes, G\nNext: 3 of 4 hold, B\nNext: 4 of 4, H";
    const all = backlog(note, short);
    expect(all?.count).toBe("6: 2 to test, 2 need your yes, 2 to build");
    expect(all?.tracks).toEqual([{ label: "Single track", name: "A" }]);
    expect(all?.waiting.map(({ label, names }) => [label, ...[...names].sort()])).toEqual([["Backed up, to build", "E"], ["Backed up, needs your yes", "C", "G"], ["Backed up, to test", "B", "F"]]);
    expect(backlog(`Single: A\n${note}\nNow: 1 of 4, I\nNow: 3 of 4, J`, "")?.tracks).toEqual([{ label: "Track 1", name: "I" }, { label: "Track 2", name: "J" }, { label: "Single track", name: "A" }]);
    expect(backlog("Now: 0 of 4 yes, C", "")).toEqual({ count: "1: 0 to test, 1 needs your yes, 0 to build", tracks: [], waiting: [{ label: "Backed up, needs your yes", names: ["C"] }] });
    expect(backlog("", "")).toEqual({ count: "0: 0 to test, 0 need your yes, 0 to build", tracks: [], waiting: [] });
    expect(backlog(note, undefined)).toBeUndefined();
  });
  it("keeps save jobs under Rolling Save and out of the regular queue, and never loses one", () => {
    const note = "Now: 1 of 4, A\nNow: 1 of 4, Rolling Save keeps its mark\nNow: 3 of 4 hold, The full save is quick\nNow: 4 of 4, Rolling Save is red", short = "Next: 0 of 4 yes, Rolling Save: next one\nNext: 0 of 4 hold, B";
    const saves = saveJobs(note, short).map(({ name }) => name);
    expect(saves.sort()).toEqual(["Rolling Save keeps its mark", "Rolling Save: next one", "The full save is quick"]);
    expect(isSave({ name: "The librarian saves", step: 0, steps: 4 })).toBe(false);
    const elsewhere = JSON.stringify([lists(readJobs(note)), lanes(note, short), rows(readJobs(note)), backlog(note, short)]);
    for (const name of saves) expect(elsewhere).not.toContain(name);
    expect(lanes(note, short)[0].tracks.map(({ job }) => job.name)).toEqual(["A"]);
    expect(backlog(note, short)?.count).toBe("2: 0 to test, 0 need your yes, 2 to build");
  });
  it("reads the whole project's number off the Roadmap", () => {
    expect(projectPercent("**BIG PICTURE: about 20%** (3 of the 13 main jobs)\n\n**SMALL AND MEDIUM JOBS: about 60%** (12 of 20)")).toBe("20%");
    expect(projectPercent("# THE ROADMAP")).toBe("");
  });
});
