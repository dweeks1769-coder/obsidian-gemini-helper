import { describe, expect, it } from "vitest";
import { BODY, guardAt, PATROL, reportLine, ROOM, START, walk } from "src/rooms/roomPlan";

const nobody = { x: 50, z: 50 };

describe("test room", () => {
  it("keeps the player inside the walls, from every direction", () => {
    for (let angle = 0; angle < 360; angle += 7) {
      let at = { x: START.x, z: START.z };
      for (let i = 0; i < 1500; i++) at = walk(at, Math.cos(angle) * 0.05, Math.sin(angle) * 0.05, nobody);
      expect(Math.abs(at.x)).toBeLessThanOrEqual(ROOM.width / 2 - BODY + 0.001);
      expect(Math.abs(at.z)).toBeLessThanOrEqual(ROOM.length / 2 - BODY + 0.001);
    }
  });

  it("slides along a wall, and lets go of the guard", () => {
    const wall = { x: 5.6, z: 6 };
    expect(walk(wall, 0.2, 0.1, nobody)).toEqual({ x: 5.6, z: 6.1 });
    const dutch = { x: 0, z: 0 };
    expect(walk({ x: 0, z: 0.9 }, 0, -0.3, dutch).z).toBe(0.9);
    expect(walk({ x: 0, z: 0.5 }, 0, 0.1, dutch).z).toBeCloseTo(0.6);
  });

  it("walks Dutch back and forth without a jump", () => {
    let before = guardAt(0);
    for (let t = 0; t < 40; t += 0.05) {
      const now = guardAt(t);
      expect(Math.hypot(now.x - before.x, now.z - before.z)).toBeLessThan(0.1);
      expect(now.x).toBeGreaterThanOrEqual(PATROL.from.x);
      expect(now.x).toBeLessThanOrEqual(PATROL.to.x);
      const spin = Math.abs(Math.atan2(Math.sin(now.turn - before.turn), Math.cos(now.turn - before.turn)));
      expect(spin).toBeLessThan(0.2);
      before = now;
    }
  });

  it("writes a plain report", () => {
    expect(reportLine({ engine: "three.js", seconds: 10, frames: 600, slowest: 33.4, left: "nothing" })).toContain("60 pictures a second");
    expect(reportLine({ engine: "x", seconds: 0, frames: 0, slowest: 0, left: "" })).toContain("0 pictures");
  });
});
