import assert from "node:assert/strict";
import { test } from "node:test";
import { approvedCues, formatTimestamp, parseCues, parseTimestamp, resolveCue } from "../lib/cues";

test("parseTimestamp accepts whole-second MM:SS and HH:MM:SS fields", () => {
  assert.equal(parseTimestamp("00:00"), 0);
  assert.equal(parseTimestamp("\t00:42 "), 42);
  assert.equal(parseTimestamp("59:59"), 3599);
  assert.equal(parseTimestamp("02:03:04"), 7384);
  assert.equal(parseTimestamp("100:00:00"), 360_000);
});

test("parseTimestamp rejects malformed or out-of-range fields", () => {
  for (const input of [
    "", "42", "1:02", "00:7", "00:60", "60:00", "01:60:00", "01:00:60", "00:-01",
    "00:00.5", "00: 04", "00:42-00:48", "999999999999999:00:00",
  ]) {
    assert.equal(parseTimestamp(input), null, JSON.stringify(input));
  }
});

test("formatTimestamp pads fields and includes hours only when needed", () => {
  assert.equal(formatTimestamp(0), "00:00");
  assert.equal(formatTimestamp(3599), "59:59");
  assert.equal(formatTimestamp(3600), "01:00:00");
  assert.equal(formatTimestamp(360_062), "100:01:02");
  assert.equal(parseTimestamp(formatTimestamp(Number.MAX_SAFE_INTEGER)), Number.MAX_SAFE_INTEGER);

  for (const value of [-1, 0.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => formatTimestamp(value), RangeError);
  }
});

test("parseCues keeps source order, physical line IDs, and substantive cue text", () => {
  const raw = [
    " ",
    " 00:42 - 00:48  |  The radio reads tomorrow’s weather forecast.  ",
    "\t",
    "00:11-00:14 | Call  twice | then wait.",
  ].join("\r\n");

  assert.deepEqual(parseCues(raw), {
    cues: [
      { id: "cue-2", start: 42, end: 48, text: "The radio reads tomorrow’s weather forecast." },
      { id: "cue-4", start: 11, end: 14, text: "Call  twice | then wait." },
    ],
    errors: [],
  });
  assert.deepEqual(parseCues("\n \t\n"), { cues: [], errors: [] });
});

test("parseCues reports line-specific errors without discarding valid lines", () => {
  const { cues, errors } = parseCues([
    "no pipe",
    "",
    "00:61-01:02 | Bad start",
    "00:03-00:60 | Bad end",
    "00:03-00:03 | Equal endpoints",
    "00:06-00:03 | Reversed endpoints",
    "00:00-00:03 | \t",
    "00:00-00:03-00:04 | Extra delimiter",
    "00:00-00:03 | Keep me.",
  ].join("\n"));

  assert.deepEqual(cues, [{ id: "cue-9", start: 0, end: 3, text: "Keep me." }]);
  assert.equal(errors.length, 7);
  assert.match(errors[0], /^Line 1: .*START-END/);
  assert.match(errors[1], /^Line 3: .*start time/);
  assert.match(errors[2], /^Line 4: .*end time/);
  assert.match(errors[3], /^Line 5: .*must be after/);
  assert.match(errors[4], /^Line 6: .*must be after/);
  assert.match(errors[5], /^Line 7: .*add cue text/);
  assert.match(errors[6], /^Line 8: .*START-END/);
});

test("approvedCues excludes straddlers and keeps cues ending exactly at the cutoff", () => {
  const cues = Object.freeze(parseCues([
    "00:42-00:48 | On the cutoff",
    "00:45-00:50 | Straddles the cutoff",
    "00:10-00:12 | Before the cutoff",
    "00:49-00:55 | Beyond the cutoff",
  ].join("\n")).cues);

  assert.deepEqual(approvedCues(cues, 48), [cues[0], cues[2]]);
  assert.deepEqual(approvedCues(cues, 0), []);
  const all = approvedCues(cues, null);
  assert.deepEqual(all, cues);
  assert.notEqual(all, cues);
});

test("resolveCue requires an exact ID in the supplied cue list", () => {
  const { cues } = parseCues("00:42-00:48 | A radio plays.\n\n00:50-00:52 | A bell rings.");

  assert.equal(resolveCue(cues, "cue-3"), cues[1]);
  for (const id of [null, undefined, "", "cue-2", "Cue-3", " cue-3 "]) {
    assert.equal(resolveCue(cues, id), null);
  }
});
