import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { buildPanel, statusBar, statusCounts, statusItemName } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";

// #61, the owner's decision of 2026-12-03 (PR #65): the strip of pills leaves the panel for the status bar, one item
// for each count beside the branch, a codicon and the count; "2 sessions running" merges into them.

const countsOf = (names: string[]) => statusCounts(buildPanel(parseStatus(together(names.map(planOf))), 0));

// The owner, 2026-12-03, after the build at 8f7e7db: each count is one item, a codicon and the text, with no dot and no
// gap; tinted as a whole only where it needs the person (amber) or is not read (red), and only when it counts one or more.

test("with something that needs you: each count there is, in the strip's order, a codicon and its text, tinted only where it needs the person or is not read", () => {
  const counts = countsOf(["waiting_on_a_person", "plan_to_accept", "running", "in_the_flow", "not_read"]);
  assert.deepEqual(
    counts.map((c) => [c.key, c.icon, c.text, c.tint]),
    [
      ["needs_you", "person", "2 need you", "editorWarning.foreground"],
      ["running", "sync", "1 running", null],
      ["not_started", "circle-outline", "1 not started", null],
      ["not_read", "error", "1 not read", "errorForeground"],
    ],
  );
  assert.ok(counts.every((c) => !("dot" in c)));
});

test("one that needs you is said in the singular", () => {
  assert.equal(countsOf(["needs_person_no_question"])[0].text, "1 needs you");
});

test("with nothing that needs you: a check and nothing needs you, plain, and a count of none is not drawn", () => {
  const counts = countsOf(["running", "in_the_flow"]);
  assert.deepEqual(
    counts.map((c) => [c.key, c.icon, c.text, c.tint]),
    [
      ["needs_you", "check", "nothing needs you", null],
      ["running", "sync", "1 running", null],
      ["not_started", "circle-outline", "1 not started", null],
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
  assert.match(view, /\$\(shield\)/);
  assert.match(view, /"watchbill\.filter"/);
  assert.doesNotMatch(view, /bar\.sessions, bar\.pinned\]/);
  assert.doesNotMatch(view, /statusBarItem\.warningBackground/);
});

test("each count is one status-bar item, its codicon before its text, tinted by a theme colour as a whole", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  // One item for each kind, no dot item beside it.
  assert.doesNotMatch(view, /\$\(circle-filled\)/);
  assert.doesNotMatch(view, /\.dot\b/);
  assert.match(view, /`\$\(\$\{count\.icon\}\) \$\{count\.text\}`/);
  // The tint is a foreground of the item, a theme colour, gone when the count needs none.
  assert.match(view, /item\.color = count\.tint \? new vscode\.ThemeColor\(count\.tint\) : undefined/);
  assert.doesNotMatch(view, /backgroundColor/);
  // Clicking still filters, and the tooltip is still the count's.
  assert.match(view, /item\.tooltip = count\.tooltip/);
  assert.match(view, /command: "watchbill\.filter", arguments: \[key\]/);
});

test("each count's item has a name of its own, as Git names its items apart, for the status bar's menu that hides them", () => {
  assert.deepEqual(
    (["needs_you", "running", "not_started", "not_read"] as const).map(statusItemName),
    ["Watchbill: Needs you", "Watchbill: Running", "Watchbill: Not started", "Watchbill: Not read"],
  );
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  assert.match(view, /item\.name = statusItemName\(key\)/);
  assert.doesNotMatch(view, /item\.name = "Watchbill"/);
});
