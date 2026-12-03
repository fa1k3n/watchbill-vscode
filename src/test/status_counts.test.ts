import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { buildPanel, statusBar, statusCounts } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";

// #61, the owner's decision of 2026-12-03 (PR #65): the strip of pills leaves the panel for the status bar, one item
// for each count beside the branch, a dot of the kind's colour and the count; "2 sessions running" merges into them.

const countsOf = (names: string[]) => statusCounts(buildPanel(parseStatus(together(names.map(planOf))), 0));

test("with something that needs you: each count there is, in the strip's order, with a dot of its kind's colour", () => {
  const counts = countsOf(["waiting_on_a_person", "plan_to_accept", "running", "in_the_flow", "not_read"]);
  assert.deepEqual(
    counts.map((c) => [c.key, c.text, c.dot]),
    [
      ["needs_you", "2 need you", "editorWarning.foreground"],
      ["running", "1 running", "testing.iconPassed"],
      ["not_started", "1 not started", "descriptionForeground"],
      ["not_read", "1 not read", "errorForeground"],
    ],
  );
});

test("one that needs you is said in the singular", () => {
  assert.equal(countsOf(["needs_a_person"])[0].text, "1 needs you");
});

test("with nothing that needs you: a check and nothing needs you, and a count of none is not drawn", () => {
  const counts = countsOf(["running", "in_the_flow"]);
  assert.deepEqual(
    counts.map((c) => [c.key, c.text, c.dot, c.icon]),
    [
      ["needs_you", "nothing needs you", null, "check"],
      ["running", "1 running", "testing.iconPassed", null],
      ["not_started", "1 not started", "descriptionForeground", null],
    ],
  );
});

test("each count's tooltip names its jobs; the running one also says how many sessions run", () => {
  const panel = buildPanel(parseStatus(together(["waiting_on_a_person", "plan_to_accept", "running"].map(planOf))), 0);
  const counts = statusCounts(panel);
  assert.deepEqual(statusBar(panel).reasons.sort(), ["176 answer", "184 accept"]);
  assert.equal(counts[0].tooltip, `Needs you: ${statusBar(panel).reasons.join(", ")}`);
  assert.match(counts[1].tooltip, /^Running: \S+ · 1 session running$/);
  assert.equal(countsOf([])[0].tooltip, "Nothing needs you");
});

test("the status bar draws the counts beside the branch and the pinned revision on the right, and the old single item is gone", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  assert.match(view, /statusCounts\(/);
  assert.match(view, /StatusBarAlignment\.Right/);
  assert.match(view, /\$\(circle-filled\)/);
  assert.match(view, /\$\(shield\)/);
  assert.match(view, /"watchbill\.filter"/);
  assert.doesNotMatch(view, /bar\.sessions, bar\.pinned\]/);
  assert.doesNotMatch(view, /statusBarItem\.warningBackground/);
});
