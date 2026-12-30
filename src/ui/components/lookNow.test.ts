import { describe, expect, it } from "vitest";
import { dueForLook, dueWhileScrolling, FRESH_MS, holdFor, isExtra, MOST, movedOn, parseLook, placeOf, toTop, wantsTop } from "../lookNow";

describe("a picture when he says look", () => {
  const asked = "2026-12-30T17:41:05Z", then = Date.parse(asked);
  const moment = { asked, done: null as unknown, now: then + 40_000, visible: true };

  it("reads when Claude asked", () => {
    expect(parseLook(`Engine: 0.1.137\nLook: ${asked}\nYellow: a, b`)).toBe(asked);
    expect(parseLook(`Look: ${asked}\r\n`)).toBe(asked);
    expect(parseLook("Look: now")).toBe("");
    expect(parseLook("")).toBe("");
  });

  it("starts at the top only when Claude is checking", () => {
    expect(parseLook(`Look: ${asked} top\r\n`)).toBe(asked);
    expect(wantsTop(`Engine: 0.1.156\nLook: ${asked} top\nYellow: a, b`)).toBe(true);
    expect(wantsTop(`Look: ${asked}\nYellow: a, top`)).toBe(false);
    expect(wantsTop("")).toBe(false);
  });

  it("moves the page to the top and leaves small lists alone", () => {
    const page = { scrollTop: 900, clientHeight: 800 }, list = { scrollTop: 50, clientHeight: 100 };
    toTop({ querySelectorAll: () => [page, list] } as unknown as Document, 850);
    expect(page.scrollTop).toBe(0);
    expect(list.scrollTop).toBe(50);
  });

  it("takes one picture for each ask", () => {
    expect(dueForLook(moment)).toBe(true);
    expect(dueForLook({ ...moment, done: asked })).toBe(false);
    expect(dueForLook({ ...moment, done: "2026-12-30T17:00:00Z" })).toBe(true);
  });

  it("takes another one each screenful, up or down", () => {
    expect(movedOn(0, 300, 800)).toBe(false);
    expect(movedOn(0, 640, 800)).toBe(true);
    expect(movedOn(900, 200, 800)).toBe(true);
    expect(movedOn(0, 10, 0)).toBe(false);
  });

  it("takes the end of the page, even when the last bit is short", () => {
    const page = { last: 1000, place: 1200, height: 800, full: 2000, paused: false, taken: 2 };
    expect(dueWhileScrolling(page)).toBe(true);
    expect(dueWhileScrolling({ ...page, last: 1200 })).toBe(false);
    expect(dueWhileScrolling({ ...page, full: 4000 })).toBe(false);
    expect(dueWhileScrolling({ ...page, full: 4000, paused: true })).toBe(true);
    expect(dueWhileScrolling({ ...page, full: 4000, paused: true, last: 1190 })).toBe(false);
  });

  it("keeps the last picture for the bottom", () => {
    const page = { last: 0, place: 1200, height: 800, full: 9000, paused: true, taken: MOST - 1 };
    expect(dueWhileScrolling(page)).toBe(false);
    expect(dueWhileScrolling({ ...page, full: 2000 })).toBe(true);
    expect(dueWhileScrolling({ ...page, full: 2000, taken: MOST })).toBe(false);
  });

  it("drops a picture its neighbors already cover, and no other", () => {
    expect(isExtra(0, 200, 400, 800)).toBe(true);
    expect(isExtra(0, 600, 800, 800)).toBe(false);
    expect(isExtra(0, 600, 100, 800)).toBe(false);
  });

  it("doesn't count the bounce past either end", () => {
    expect(placeOf(-60, 800, 2000)).toBe(0);
    expect(placeOf(1260, 800, 2000)).toBe(1200);
    expect(placeOf(500, 800, 2000)).toBe(500);
  });

  it("never takes one late, out of sight, or without an ask", () => {
    expect(dueForLook({ ...moment, now: then + FRESH_MS + 1 })).toBe(false);
    expect(dueForLook({ ...moment, now: then - 10 * 60_000 })).toBe(false);
    expect(dueForLook({ ...moment, visible: false })).toBe(false);
    expect(dueForLook({ ...moment, asked: "" })).toBe(false);
  });
});

describe("waiting for him to start scrolling", () => {
  it("holds 10 seconds until he scrolls", () => {
    expect(holdFor(0, false)).toBe(10_000);
    expect(holdFor(9_000, false)).toBe(1_000);
    expect(holdFor(12_000, false)).toBe(0);
  });
  it("ends after a 2 second pause once he's scrolling, and never before the sync is over", () => {
    expect(holdFor(5_000, true)).toBe(2_000);
    expect(holdFor(30_000, true)).toBe(2_000);
    expect(holdFor(500, true)).toBe(3_500);
  });
});
