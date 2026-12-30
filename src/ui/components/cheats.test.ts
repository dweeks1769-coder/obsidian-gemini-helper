import { describe, expect, it } from "vitest";
import { readCheats } from "../todayCore";

describe("Darren's cheat sheet", () => {
  it("reads his lines whole and in order", () => {
    expect(readCheats('Engine: 0.1.132\r\nCheat: To begin a conversation, say "start here."\r\nCheat: To end or change a chat, say "make a waypoint."\nCheat:\nToday: Wednesday')).toEqual([
      'To begin a conversation, say "start here."', 'To end or change a chat, say "make a waypoint."',
    ]);
    expect(readCheats("")).toEqual([]);
  });
});
