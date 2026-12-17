import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { buildPanel } from "../panel/model";
import { Notice } from "../panel/notice";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #105: a plan that comes to Your move gives one notice, however many times the view is refreshed while it stays there.
// What is known of each plan is wb's last word on it: a read in which wb could not read the plan, or read nothing,
// tells nothing of it. It is worked out by a part that does not import VS Code, so that it is tested as it runs.

const numbered = (name: string, number: string): Line => ({ ...planOf(name), number });
const yours = (number: string): Line => numbered("plan_to_accept", number);
const agents = (number: string): Line => numbered("running", number);
const notRead = (number: string): Line => numbered("not_read", number);

/** A read that ended with these plans. */
const read = (...plans: Line[]) => ({ state: "shown" as const, panel: buildPanel(parseStatus(together(plans)), 0) });
const cannotRead = { state: "cannot-read" as const };

/** Whether each read in turn gives the notice, with the setting on. */
const notices = (...reads: Parameters<Notice["ended"]>[0][]): boolean[] => {
  const notice = new Notice();
  return reads.map((r) => notice.ended(r, true));
};

test("#105: the example plans are of the kinds these tests need", () => {
  const kinds = read(yours("1"), agents("2"), notRead("3")).panel.groups.flatMap((g) => g.rows.map((r) => [r.number, r.category]));
  assert.deepEqual(kinds.sort(), [
    ["1", "needs_you"],
    ["2", "running"],
    ["3", "not_read"],
  ]);
});

test("#105: a plan that comes to Your move gives one notice, however many times the view is refreshed", () => {
  const here = read(yours("1"));
  assert.deepEqual(notices(read(agents("1")), here, here, here, here), [false, true, false, false, false]);
});

test("#105: a read in which wb could not read the plan gives no second notice", () => {
  const here = read(yours("1"));
  const reads = [read(agents("1")), here, read(notRead("1")), read(notRead("1")), here, here];
  assert.deepEqual(notices(...reads), [false, true, false, false, false, false]);
});

test("#105: a plan not read silences no other plan: another that comes gives its notice, each time it comes (PR #137, f1)", () => {
  const both = read(agents("1"), agents("2"));
  const quiet = read(notRead("1"), agents("2"));
  const second = read(notRead("1"), yours("2"));
  const reads = [both, read(yours("1"), agents("2")), quiet, second, second, quiet, second];
  assert.deepEqual(notices(...reads), [false, true, false, true, false, false, true]);
});

test("#105: a plan read again as the person's gives no notice of its own, but another that comes with it does", () => {
  const before = [read(agents("1"), agents("2")), read(yours("1"), agents("2")), read(notRead("1"), agents("2"))];
  assert.deepEqual(notices(...before, read(yours("1"), agents("2")), read(yours("1"), yours("2"))), [false, true, false, false, false]);
  assert.deepEqual(notices(...before, read(yours("1"), yours("2"))), [false, true, false, true]);
});

test("#105: a plan not read that was not the person's gives its notice when it comes to them", () => {
  assert.deepEqual(notices(read(agents("1")), read(notRead("1")), read(yours("1"))), [false, false, true]);
});

test("#105: a read that cannot read wb gives no second notice", () => {
  const here = read(yours("1"));
  assert.deepEqual(notices(read(agents("1")), here, cannotRead, here, here), [false, true, false, false, false]);
});

test("#105: a plan that comes to Your move across a read that cannot read wb gives one notice", () => {
  const here = read(yours("1"));
  assert.deepEqual(notices(read(agents("1")), cannotRead, cannotRead, here, here), [false, false, false, true, false]);
});

test("#105: a plan that leaves Your move and comes back gives a second notice", () => {
  const here = read(yours("1"));
  assert.deepEqual(notices(read(agents("1")), here, read(agents("1")), here, here), [false, true, false, true, false]);
  assert.deepEqual(notices(read(agents("1")), here, read(), here, here), [false, true, false, true, false], "no longer listed");
});

test("#105: the first read gives no notice, also after a read that cannot read wb", () => {
  const here = read(yours("1"));
  assert.deepEqual(notices(here, here), [false, false]);
  assert.deepEqual(notices(cannotRead, here, here), [false, false, false]);
});

test("#105: a move to another repository forgets the one before, and its first read gives no notice", () => {
  const notice = new Notice();
  assert.equal(notice.ended(read(agents("1")), true), false);
  notice.moved();
  assert.equal(notice.ended(read(yours("1")), true), false, "the first read there");
  notice.moved();
  assert.equal(notice.ended(read(agents("1")), true), false);
  assert.equal(notice.ended(read(yours("1")), true), true, "nothing of the one before is known");
});

test("#105: with the setting off there is no notice, and what is known still follows the reads", () => {
  const notice = new Notice();
  const here = read(yours("1"));
  assert.equal(notice.ended(read(agents("1")), true), false);
  assert.equal(notice.ended(here, false), false);
  assert.equal(notice.ended(here, true), false, "it came while the setting was off");
  assert.equal(notice.ended(read(agents("1")), false), false);
  assert.equal(notice.ended(here, true), true, "it left while the setting was off");
});

test("#105: the notice is for the turn from none needing the person to some", () => {
  const none = read(agents("1"), agents("2"));
  const one = read(yours("1"), agents("2"));
  const two = read(yours("1"), yours("2"));
  assert.deepEqual(notices(none, none, one, two, one, none), [false, false, true, false, false, false]);
});

test("#105: the panel gives the notice by it, on each read that ended, and resets it on a move", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  const body = (fn: string) => new RegExp(`\\n {2}(?:private )?(?:async )?${fn}\\(([\\s\\S]*?)\\n {2}\\}`).exec(view)?.[1] ?? "";
  assert.match(body("show"), /if \(this\.notice\.ended\(now, [^\n]*"notifyWhenNeedsYou", true\)\)\) \{\n\s*void vscode\.window\.showInformationMessage\(/);
  assert.match(body("read"), /this\.show\(loaded\)/);
  assert.match(body("moved"), /this\.notice\.moved\(\)/);
  assert.equal(view.match(/this\.notice\.ended\(/g)?.length, 1, "a read so far, or a reading shown again, is no read that ended");
});

test("#105: the notice's part does not import VS Code", () => {
  const notice = readFileSync(join(__dirname, "..", "..", "src", "panel", "notice.ts"), "utf8");
  assert.doesNotMatch(notice, /from "vscode"/);
});
