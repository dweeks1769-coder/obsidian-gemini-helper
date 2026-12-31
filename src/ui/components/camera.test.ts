import { describe, expect, it } from "vitest";
import { ASK_MS, AWAY_MS, CAMERA_QUESTION, cameraSays, cameraWhen, makeCameraListener, parseAsk } from "../cameraCore";
import { parseBell } from "../bell";

const A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40);

describe("the Camera lane", () => {
  it("has a branch of its own, and never mixes it up with the bell", () => {
    expect(CAMERA_QUESTION).toContain("ref-prefix refs/heads/camera-ask\n");
    expect(parseAsk(`0043${A} refs/heads/camera-ask\n0000`)).toBe(A);
    expect(parseAsk(`003d${A} refs/heads/bell\n0000`)).toBe("");
    expect(parseAsk(`0043${A} refs/heads/camera-ask-old\n0000`)).toBe("");
    expect(parseBell(`0043${A} refs/heads/camera-ask\n0000`)).toBe("");
  });
  it("takes one picture for each ask, and never for the first mark it sees", async () => {
    let mark = A;
    const heard = makeCameraListener(() => Promise.resolve(mark));
    expect(await heard(0)).toBe(false);
    mark = B;
    expect(await heard(ASK_MS)).toBe(true);
    expect(await heard(ASK_MS * 2)).toBe(false);
  });
  it("never takes a surprise picture after he's been away", async () => {
    let mark = A;
    const heard = makeCameraListener(() => Promise.resolve(mark));
    await heard(0);
    mark = B;
    const back = AWAY_MS + 1;
    expect(await heard(back)).toBe(false);
    mark = C;
    expect(await heard(back + ASK_MS)).toBe(true);
  });
  it("says Done for a minute after a picture, then Ready, and stopped only when one failed", () => {
    expect(cameraSays("ready", undefined)).toBe("Ready");
    expect(cameraSays("ready", 1000, 2000)).toBe("Done");
    expect(cameraSays("ready", 1000, 61_000)).toBe("Ready");
    expect(cameraSays("working", 1000, 2000)).toBe("Ready");
    expect(cameraSays("stopped", 1000, 2000)).toBe("stopped");
  });
  it("says how long ago the last picture was", () => {
    expect(cameraWhen(1000, 21_000)).toBe("last picture 20 seconds ago");
    expect(cameraWhen(undefined)).toBe("");
  });
});
