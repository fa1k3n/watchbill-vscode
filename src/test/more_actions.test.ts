import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// #54: the view's "…" (More Actions) menu, as VS Code's own views have it.

const pkg = JSON.parse(readFileSync(join(__dirname, "..", "..", "package.json"), "utf8"));
const commands: { command: string; title: string }[] = pkg.contributes.commands;
const title: { command: string; when: string; group: string }[] = pkg.contributes.menus["view/title"];
const html = panelHtml("n", "x:");

const entries: [string, string, string][] = [
  ["watchbill.status", "Open wb status in a Terminal", "1_wb@1"],
  ["watchbill.showVersion", "Show wb Version", "1_wb@2"],
  ["watchbill.collapseAll", "Collapse All", "2_view@1"],
  ["watchbill.expandAll", "Expand All", "2_view@2"],
];

test("each entry of the … menu is declared with VS Code's short title", () => {
  for (const [command, name] of entries) {
    assert.equal(commands.find((c) => c.command === command)?.title, name, command);
  }
});

test("each entry is in the view's title bar, in a group that is not navigation, so VS Code puts it under …", () => {
  for (const [command, , group] of entries) {
    const m = title.find((t) => t.command === command);
    assert.ok(m, command);
    assert.equal(m.when, "view == watchbill.panel");
    assert.equal(m.group, group);
    assert.notEqual(m.group, "navigation");
  }
});

test("Collapse All and Expand All post a message the webview reads, and it folds or opens every group and keeps that", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  assert.match(view, /postMessage\(\{ type: "fold", all: (collapse|all) \}\)|postMessage\(\{ type: "fold", all \}\)/);
  assert.match(html, /e\.data\.type === "fold"/);
  assert.match(html, /for \(const key of GROUP_KEYS\) folded\.add\(key\);/);
  assert.match(html, /folded\.clear\(\);/);
  assert.match(html, /const GROUP_KEYS = \["your_move", "agents_move", "not_read"\];/);
});
