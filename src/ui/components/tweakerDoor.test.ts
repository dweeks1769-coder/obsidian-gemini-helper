import { describe, expect, it } from "vitest";
import { LISTEN_MS } from "../bell";
import { download } from "../selfUpdate";
import { DOOR_QUESTION, makeDoor, parseDoor } from "../tweakerDoor";

const at = (...versions: string[]) => versions.map(version => `004c${"a".repeat(40)} refs/heads/tweaker-build/${version}\n`).join("") + "0000";

describe("the Tweaker's door", () => {
  it("finds the newest build, by number", () => {
    expect(DOOR_QUESTION).toBe("0014command=ls-refs\n00010029ref-prefix refs/heads/tweaker-build/\n0000");
    expect(parseDoor(at("0.1.99", "0.1.172", "0.1.171"))).toBe("0.1.172");
    for (const odd of ["", "0000", at("latest"), at("0.1.172-x")]) expect(parseDoor(odd)).toBe("");
  });

  it("keeps what it heard when there's no signal", async () => {
    let hear = () => Promise.resolve(at("0.1.172"));
    const door = makeDoor(() => hear());
    expect(await door(0)).toBe("0.1.172");
    hear = () => Promise.reject(new Error("no signal"));
    expect(await door(LISTEN_MS)).toBe("0.1.172");
  });

  it("gets that exact build, and nothing else", async () => {
    const asked: string[] = [];
    const get = (version: string) => (url: string) => {
      asked.push(url);
      return Promise.resolve(url.includes("manifest") ? JSON.stringify({ id: "fallout", version }) : "x".repeat(200_000));
    };
    expect((await download(get("0.1.172"), "fallout", "0.1.171", 5, "0.1.172")).files).toBeTruthy();
    expect(asked.every(url => url.includes("/download/0.1.172/"))).toBe(true);
    await expect(download(get("0.1.173"), "fallout", "0.1.171", 5, "0.1.172")).rejects.toThrow("look right");
  });
});
