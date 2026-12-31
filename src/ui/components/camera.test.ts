import { describe, expect, it } from "vitest";
import { ASK_MS, AWAY_MS, CAMERA_QUESTION, cameraFailed, cameraLight, cameraSays, cameraWhen, makeCameraListener, parseAsk, twice, whatFailed, type CameraState } from "../cameraCore";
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
  it("says Ready, or which half failed, in red", async () => {
    const states = ["ready", "working", "noTake", "noSend"] as const;
    expect(states.map(cameraSays)).toEqual(["Ready", "Ready", "Failed to take", "Failed to send"]);
    expect(states.map(cameraFailed)).toEqual([false, false, true, true]);
    expect(states.map(cameraLight)).toEqual(["🟢", "🟢", "🔴", "🔴"]);
    expect(await whatFailed([Promise.resolve(1)])).toBe("noSend");
    expect(await whatFailed([Promise.resolve(1), Promise.reject(new Error("x"))])).toBe("noTake");
  });
  it("tries a failed picture once more, and gives the second answer", async () => {
    const tries = async (...answers: CameraState[]) => {
      let count = 0;
      const end = await twice(() => Promise.resolve(answers[count++]), () => Promise.resolve());
      return [end, count];
    };
    expect(await tries("ready")).toEqual(["ready", 1]);
    expect(await tries("noTake", "ready")).toEqual(["ready", 2]);
    expect(await tries("noTake", "noSend")).toEqual(["noSend", 2]);
  });
  it("says how long ago the last picture was", () => {
    expect(cameraWhen(1000, 21_000)).toBe("last picture 20 seconds ago");
    expect(cameraWhen(undefined)).toBe("");
  });
});
