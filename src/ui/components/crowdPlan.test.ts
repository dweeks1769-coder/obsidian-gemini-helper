import { describe, expect, it } from "vitest";
import { allLine, crowdLine, CrowdRun, junkAt, LIMIT_MS, marcherAt, MAX_STEPS, STEP } from "../../rooms/crowdPlan";
import { ROOM } from "../../rooms/roomPlan";

/** Plays a phone that shows `speed(guards)` pictures a second. */
function play(speed: (guards: number) => number, ready = () => true): CrowdRun {
  const run = new CrowdRun();
  let owed = 1;
  for (let now = 1000; now < 200_000; now += 1000 / 60) {
    owed += speed(run.guards) / 60;
    const drew = owed >= 0.999;
    if (drew) owed = Math.min(owed - 1, 1);
    if (run.tick(now, drew, ready()) === "done") break;
  }
  return run;
}

describe("the crowd test", () => {
  it("finds where a phone slows down, then stops by itself", () => {
    const run = play(guards => guards < 40 ? 60 : guards < 80 ? 45 : 20);
    expect(run.ending).toBe("choppy");
    expect(run.rows.find(row => row.rate < 55)?.guards).toBe(40);
    expect(run.rows.find(row => row.rate < 30)?.guards).toBe(80);
    expect(crowdLine("Any", run, "nothing")).toMatch(/^- Any crowd test: Fell below 55 at 40 guards and 20 junk \(4\d a second\)\. Fell below 30 at 80 guards and 40 junk/);
  });

  it("never runs longer than its limit, or past the biggest crowd", () => {
    const run = play(() => 60);
    expect(["time", "full"]).toContain(run.ending);
    expect(run.seconds).toBeLessThanOrEqual(LIMIT_MS / 1000 + 0.1);
    expect(run.guards).toBeLessThanOrEqual(MAX_STEPS * STEP.guards);
    expect(crowdLine("Any", run, "nothing")).toContain("Never fell below 55");
  });

  it("forgives one hiccup", () => {
    let hits = 0;
    const run = play(guards => guards === 24 && hits++ < 90 ? 40 : 60);
    expect(run.rows.find(row => row.guards === 24)?.rate).toBeGreaterThan(55);
  });

  it("stops when a group never arrives, when pictures stop, and when the phone was slow already", () => {
    let calls = 0;
    expect(play(() => 60, () => calls++ < 200).ending).toBe("stuck");
    expect(play(guards => guards < 16 ? 60 : 0).ending).toBe("gone");
    const slow = play(() => 30);
    expect(slow.ending).toBe("slow start");
    expect(crowdLine("Any", slow, "nothing")).toContain("doesn't count");
  });

  it("keeps everyone inside the room, in the same place every time", () => {
    for (let i = 0; i < MAX_STEPS * STEP.guards; i++) for (const seconds of [0, 1.3, 47]) {
      const { x, z } = marcherAt(i, seconds);
      expect(Math.abs(x)).toBeLessThan(ROOM.width / 2);
      expect(Math.abs(z)).toBeLessThan(ROOM.length / 2);
    }
    expect(marcherAt(7, 3)).toEqual(marcherAt(7, 3));
    expect(junkAt(0).look).not.toBe(junkAt(1).look);
  });

  it("tells Claude in one line how a whole Test all went", () => {
    expect(allLine("0.2.0", ["three.js", "LittleJS", "Babylon Lite"], 3)).toBe("- TEST ALL, RPG Engine 0.2.0: ✅ finished, 3 of 3. Tested: three.js, LittleJS, Babylon Lite");
    expect(allLine("0.2.0", [], 3, "because the room was left during LittleJS")).toBe("- TEST ALL, RPG Engine 0.2.0: ⚠️ stopped early, because the room was left during LittleJS. Tested: none");
  });
});
