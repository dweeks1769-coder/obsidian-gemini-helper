import assert from "node:assert/strict";
import { test } from "vitest";
import { DEFAULT_LIVE_HOLD, LiveHold, parseLiveHold } from "./live-hold";

test("holds the opening of a turn, then plays the rest without gaps", () => {
  const hold = new LiveHold(1.5);
  assert.equal(hold.schedule(10, 0.5), 11.5);
  assert.equal(hold.schedule(10.75, 0.5), 12); // late, but the queue covers it: no gap
  assert.equal(hold.schedule(11, 0.5), 12.5);
});

test("a new turn gets its own full hold without overlapping queued sound", () => {
  const hold = new LiveHold(1.5);
  hold.schedule(10, 0.5); hold.endTurn();
  assert.equal(hold.schedule(11.75, 1), 13.25);
  hold.endTurn();
  assert.equal(hold.schedule(12, 1), 14.25);
});

test("holds again after the queue runs dry or is thrown away", () => {
  const hold = new LiveHold(1);
  hold.schedule(10, 0.5);
  assert.equal(hold.schedule(20, 0.5), 21);
  hold.clear();
  assert.equal(hold.schedule(20.5, 0.5), 21.5);
});

test("a cut keeps what is before it, and the next reply waits its turn", () => {
  const hold = new LiveHold(1.5);
  hold.schedule(10, 5); hold.cut(14);
  assert.equal(hold.schedule(11, 1), 14);
  hold.cut(12); assert.equal(hold.schedule(11.75, 1), 13.25);
});

test("reports silence only when the queue ran dry in the middle of speech", () => {
  const hold = new LiveHold(1.5);
  hold.schedule(10, 1); assert.equal(hold.gap, 0);
  hold.schedule(12, 1); assert.equal(hold.gap, 0);
  hold.schedule(14, 1); assert.equal(hold.gap, 2);
  hold.endTurn(); hold.schedule(20, 1); assert.equal(hold.gap, 0);
});

test("zero seconds keeps the original immediate playback", () => {
  const hold = new LiveHold();
  assert.equal(hold.schedule(10, 0.5), 10);
  assert.equal(hold.schedule(10.25, 0.5), 10.5);
  assert.equal(hold.schedule(12, 0.5), 12);
});

test("saved choices are restored and anything else falls back to the default", () => {
  assert.equal(parseLiveHold("2"), 2); assert.equal(parseLiveHold("0"), 0); assert.equal(parseLiveHold(0.5), 0.5);
  for (const bad of [null, undefined, "", " ", "abc", "99", "-1", NaN, {}]) assert.equal(parseLiveHold(bad), DEFAULT_LIVE_HOLD);
});
