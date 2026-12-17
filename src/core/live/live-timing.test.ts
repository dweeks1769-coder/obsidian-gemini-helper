import assert from "node:assert/strict";
import { test } from "vitest";
import { formatLiveTiming, LiveTimingMeter } from "./live-timing";

const near = (actual: number | null | undefined, expected: number) => assert.ok(actual != null && Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test("reports words that arrive before their sound", () => {
  const meter = new LiveTimingMeter();
  meter.text("aaaa", 1); meter.sound(1.5, 2); meter.text("bbbb", 2); meter.sound(3.5, 2);
  const report = meter.end();
  near(report?.firstLead, 0.5);
  near(report?.worstLead, 0.5);
});

test("reports the slowest words when a later part is late", () => {
  const meter = new LiveTimingMeter();
  meter.text("aaaa", 1); meter.sound(1, 2); meter.text("bbbb", 4);
  const report = meter.end()!;
  near(report.firstLead, 0);
  near(report.worstLead, -2);
  assert.match(formatLiveTiming(report), /slowest words about 2\.00s AFTER/);
});

test("handles missing text, silence and interruptions, and resets between turns", () => {
  const meter = new LiveTimingMeter();
  assert.equal(meter.end(), null);
  meter.sound(1, 1);
  assert.equal(formatLiveTiming(meter.end()!), "Turn 1: no text arrived");
  meter.text("hi", 5); meter.sound(6, 1);
  const report = meter.end(true)!;
  assert.equal(report.turn, 2); near(report.firstLead, 1); assert.equal(report.worstLead, null);
});
