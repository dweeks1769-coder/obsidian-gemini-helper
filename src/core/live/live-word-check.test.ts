import assert from "node:assert/strict";
import { test } from "vitest";
import { formatLiveSlip, LiveWordCheck, parseStopWords, redoInstruction } from "./live-word-check";

test("reads a list of words and phrases, whatever the spacing or case", () => {
  assert.deepEqual(parseStopWords(" Banana, space  magic\nbanana,, "), ["banana", "space magic"]);
  assert.deepEqual(parseStopWords("  "), []);
});

test("catches a word split across two pieces and says how long was left", () => {
  const check = new LiveWordCheck(["banana"]);
  assert.equal(check.add("The door opens. He holds a ban", 11.5, 10), null);
  assert.equal(check.add("ana", 12, 10.5), null); // could still turn into a longer word
  const slip = check.add(" and grins", 12.5, 10.75)!;
  assert.equal(slip.word, "banana"); assert.equal(slip.sentence, "He holds a banana and grins");
  assert.equal(slip.spare, 0.75); assert.equal(slip.strike, 1); assert.equal(slip.outcome, "redo");
});

test("does not mistake part of a longer word for the word itself", () => {
  const check = new LiveWordCheck(["cap"]);
  assert.equal(check.add("The cap", 11, 10), null);
  assert.equal(check.add("tain escapes. Capable.", 11, 10), null);
  assert.equal(check.end(10), null);
});

test("catches plurals, possessives, capitals and hyphenated phrases", () => {
  for (const [word, said] of [["cap", "Ten Caps, please"], ["vault", "the Vault\u2019s door"], ["box", "two boxes here"], ["space magic", "it is Space-Magic, he says"]]) {
    assert.equal(new LiveWordCheck([word]).add(said, 11, 10)?.word, word, said);
  }
});

test("a word at the very end is caught once she has finished", () => {
  const check = new LiveWordCheck(["banana"]);
  assert.equal(check.add("It was a banana", 11.5, 10), null);
  assert.equal(check.end(10)?.word, "banana");
});

test("the third slip in a row goes to the player; a clean reply or the player speaking clears the count", () => {
  const check = new LiveWordCheck(["banana"]);
  const slip = () => check.add("A banana here", 11, 10)!;
  assert.deepEqual([slip(), slip(), slip()].map(item => item.outcome), ["redo", "redo", "stopped"]);
  check.forgive(); assert.equal(slip().strike, 1);
  check.end(10); assert.equal(slip().strike, 2); // the cut-off reply ending is not a clean reply
  check.add("All fine.", 11, 10); check.end(10); assert.equal(slip().strike, 1);
});

test("an empty list checks nothing", () => {
  const check = new LiveWordCheck();
  assert.equal(check.enabled, false); assert.equal(check.add("banana split", 11, 10), null); assert.equal(check.end(10), null);
});

test("the report says plainly whether it was caught in time", () => {
  const slip = { word: "banana", sentence: "A banana.", strike: 1, spare: 1.25, outcome: "redo" as const, sentenceAt: 11, opensReply: true };
  assert.match(formatLiveSlip(slip), /CAUGHT 1\.25s before/); assert.match(formatLiveSlip({ ...slip, spare: -0.5 }), /LATE by 0\.50s/);
  assert.match(formatLiveSlip({ ...slip, cut: "restart" }), /start twice/);
  assert.match(redoInstruction(slip), /"A banana\."/);
});

test("says when the bad sentence starts, even in the middle of a piece", () => {
  const check = new LiveWordCheck(["banana"]);
  check.add("He sat down. ", 11, 10); check.add("Yes. He ate", 12, 10);
  const slip = check.add(" a banana now", 13.1, 10)!;
  assert.equal(slip.opensReply, false); assert.ok(Math.abs(slip.sentenceAt - 12.5) < 1e-9);
  assert.equal(new LiveWordCheck(["banana"]).add("A banana now", 11, 10)?.opensReply, true);
});
