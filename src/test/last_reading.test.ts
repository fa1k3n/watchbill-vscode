import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { agoOf, fromKept, KEY, merged, Showing } from "../panel/last";
import { parseStatus, Status } from "../wb/status";
import { planOf, together } from "./golden";

// #64, the owner on 2026-12-03: on opening, the panel shows its last reading at once, with its age said quietly, while
// a new read runs; the rows of the new read take their places as their lines come. The last reading is a cache: its
// loss changes nothing shown after the next read.

const linesOf = (text: string): string[] => text.split("\n").filter((l) => l !== "");
const two = together([planOf("plan_to_accept"), planOf("running")]);
const numbers = (s: Status): string[] => s.plans.map((p) => p.number);

test("a kept reading of a wb the extension reads, in a format it reads, is shown again with the second it was read", () => {
  const back = fromKept({ version: "0.13.0", at: 1000, lines: linesOf(two) });
  assert.ok(back);
  assert.equal(back.at, 1000);
  assert.deepEqual(numbers(back.status), ["184", "3"]);
});

test("a kept reading in a format the extension does not know is not shown, and nothing is said", () => {
  const future = linesOf(two).map((l) => l.replace('"format":1', '"format":2'));
  assert.equal(fromKept({ version: "0.13.0", at: 1000, lines: future }), null);
});

test("a kept reading of a wb the extension does not know, or one too old, is not shown", () => {
  assert.equal(fromKept({ version: "x", at: 1000, lines: linesOf(two) }), null);
  assert.equal(fromKept({ version: "0.12.1", at: 1000, lines: linesOf(two) }), null);
});

test("nothing kept, or something that is not a reading, shows nothing", () => {
  for (const v of [undefined, null, 3, "x", {}, { version: "0.13.0" }, { version: "0.13.0", at: "1", lines: [] }, { version: "0.13.0", at: 1, lines: [3] }]) {
    assert.equal(fromKept(v), null, JSON.stringify(v));
  }
  assert.equal(fromKept({ version: "0.13.0", at: 1, lines: ["not json"] }), null);
});

test("it is kept in the extension's storage for this workspace, under one key, and only after a complete read", () => {
  assert.equal(KEY, "watchbill.lastReading");
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  assert.match(view, /this\.state\.update\(KEY, /);
  assert.doesNotMatch(view, /globalState/);
  const ext = readFileSync(join(__dirname, "..", "..", "src", "extension.ts"), "utf8");
  assert.match(ext, /new PanelView\(where, terminals, say, context\.workspaceState\)/);
});

test("while a read runs, the rows it has named take their places, and the last reading's other rows stay", () => {
  const last = parseStatus(two);
  const updated = { ...planOf("running"), person_move: "question", move: "person" };
  const now = parseStatus(together([updated]));
  const shown = merged(last, now, false);
  assert.deepEqual(numbers(shown).sort(), ["184", "3"]);
  assert.equal(shown.plans.find((p) => p.number === "3")?.person_move, "question");
});

test("when the read ends, the rows of the last reading it did not name go", () => {
  const last = parseStatus(two);
  const now = parseStatus(together([planOf("running"), planOf("waiting_on_a_person")]));
  assert.deepEqual(numbers(merged(last, now, true)), ["3", "176"]);
  assert.deepEqual(numbers(merged(null, now, false)), ["3", "176"]);
});

test("the age is said quietly, in minutes, then hours, then days", () => {
  assert.equal(agoOf(10), "read just now");
  assert.equal(agoOf(60), "read 1 min ago");
  assert.equal(agoOf(4 * 60 + 30), "read 4 min ago");
  assert.equal(agoOf(2 * 3600 + 5), "read 2 h ago");
  assert.equal(agoOf(3 * 86400), "read 3 days ago");
  assert.equal(agoOf(86400), "read 1 day ago");
  assert.equal(agoOf(-5), "read just now");
});

test("the last reading keeps its age while a read runs, and the age goes when the read ends", () => {
  const showing = new Showing();
  showing.shown(parseStatus(two), 1000);
  const partial = showing.line(parseStatus(together([planOf("running")])));
  assert.deepEqual(numbers(partial).sort(), ["184", "3"]);
  assert.equal(showing.readAt, 1000, "the age stays while the read runs");
  showing.end(parseStatus(together([planOf("running")])));
  assert.equal(showing.readAt, null, "the age goes when the read ends");
  assert.deepEqual(numbers(showing.base!), ["3"]);
});

test("a read that fails keeps the reading shown before it, with its age", () => {
  const showing = new Showing();
  showing.shown(parseStatus(two), 1000);
  showing.line(parseStatus(together([planOf("running")])));
  showing.end(null);
  assert.equal(showing.readAt, 1000);
  assert.deepEqual(numbers(showing.base!), ["184", "3"]);
});

// The owner, 2026-12-04 (#64): an action on a row acts at once, also while a new read runs; `wb` refuses what no longer
// holds. Copying a hash is at once too.
test("Answer, Start, Accept, the gear's menu and copy act at once, also while a read runs: nothing waits for the read", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  for (const fn of ["act", "copy", "copyCommand", "jobStatus"]) {
    const body = new RegExp(`\\n  (?:private )?(?:async )?${fn}\\(([\\s\\S]*?)\\n  \\}`).exec(view)?.[1] ?? "";
    assert.ok(body.includes("this.loaded"), fn);
    assert.doesNotMatch(body, /await|settled|whenFresh/, fn);
  }
  const last = readFileSync(join(__dirname, "..", "..", "src", "panel", "last.ts"), "utf8");
  assert.doesNotMatch(last, /whenFresh|isStale/);
});

// The review of PR #69, findings 1 and 4: a read that fails, other than by a refusal (a wb stopped by a signal or the
// cap among them), keeps nothing, and the panel shows again what it showed before the read, with its age, never a mix
// of new rows under the old age.
test("a read that fails shows again what was shown before it, and keeps nothing as the last reading", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  const read = /\n {2}private async read\(([\s\S]*?)\n {2}\}/.exec(view)?.[1] ?? "";
  const failed = /catch \(err\) \{([\s\S]*?)\n {4}\}/.exec(read)?.[1] ?? "";
  assert.match(read, /const shownBefore = this\.loaded;/);
  assert.match(failed, /this\.showing\.end\(null\)/);
  assert.match(failed, /this\.restore\(shownBefore\)/);
  assert.match(failed, /throw err/);
  assert.doesNotMatch(failed, /state\.update/);
});

test("the status bar's counts come from the last reading at once, then follow each line, then the end of the read", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  const ctor = /\n {2}constructor\(([\s\S]*?)\n {2}\}/.exec(view)?.[1] ?? "";
  assert.match(ctor, /fromKept\(this\.state\.get\(KEY\)\)/);
  assert.match(ctor, /this\.display\(/);
  const partly = /\n {2}private partly\(([\s\S]*?)\n {2}\}/.exec(view)?.[1] ?? "";
  assert.match(partly, /this\.display\(/);
  const display = /\n {2}private display\(([\s\S]*?)\n {2}\}/.exec(view)?.[1] ?? "";
  assert.match(display, /this\.showCounts\(/);
  assert.match(display, /this\.post\(\)/);
});
