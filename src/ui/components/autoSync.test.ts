import { describe, expect, it } from "vitest";
import { dueForSync, EVERY_MS, QUIET_MS, RETURN_MS, RING_MS, type SyncMoment } from "../autoSync";

const moment = (change: Partial<SyncMoment>): SyncMoment =>
  ({ now: 100 * 60_000, lastSync: 0, lastTyped: 0, returned: false, visible: true, onCall: false, ...change });

describe("auto sync", () => {
  it("syncs on time while open, and not before", () => {
    const { now } = moment({});
    expect(dueForSync(moment({ lastSync: now - EVERY_MS }))).toBe(true);
    expect(dueForSync(moment({ lastSync: now - EVERY_MS + 1 }))).toBe(false);
  });

  it("syncs sooner after coming back, but not after a quick hop", () => {
    const { now } = moment({});
    expect(dueForSync(moment({ returned: true, lastSync: now - RETURN_MS }))).toBe(true);
    expect(dueForSync(moment({ returned: true, lastSync: now - RETURN_MS + 1 }))).toBe(false);
  });

  it("syncs as soon as the bell rings, once the last sync has had time to finish", () => {
    const { now } = moment({});
    expect(dueForSync(moment({ rung: true, lastSync: now - RING_MS }))).toBe(true);
    expect(dueForSync(moment({ rung: true, lastSync: now - RING_MS + 1 }))).toBe(false);
    expect(dueForSync(moment({ rung: true, lastSync: now - RING_MS, lastTyped: now }))).toBe(false);
  });

  it("waits for typing, a voice call or a closed screen", () => {
    const { now } = moment({});
    expect(dueForSync(moment({ lastTyped: now - QUIET_MS + 1 }))).toBe(false);
    expect(dueForSync(moment({ lastTyped: now - QUIET_MS }))).toBe(true);
    expect(dueForSync(moment({ onCall: true }))).toBe(false);
    expect(dueForSync(moment({ visible: false }))).toBe(false);
  });
});
