import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { panelHtml } from "../panel/html";
import { GROUP_KEYS } from "../panel/model";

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
  assert.match(view, /postMessage\(\{ type: "fold", all \}\)/);
  assert.match(html, /e\.data\.type === "fold"/);
  assert.match(html, /if \(e\.data\.all === "collapse"\) \{ for \(const key of GROUP_KEYS\) folded\.add\(key\); \} else if \(e\.data\.all === "expand"\) \{ folded\.clear\(\); \}/);
});

test("the webview folds the groups model.ts has, taken from it, not written twice", () => {
  assert.deepEqual(GROUP_KEYS, ["your_move", "agents_move", "not_read"]);
  assert.ok(html.includes(`const GROUP_KEYS = ${JSON.stringify(GROUP_KEYS)};`));
});

const ext = readFileSync(join(__dirname, "..", "..", "src", "extension.ts"), "utf8");
const handler = (command: string) =>
  new RegExp(`registerCommand\\("${command.replace(".", "\\.")}"([\\s\\S]*?)\\}\\),`).exec(ext)?.[1] ?? "";

// #56: a command that only reads answers in VS Code's own way; one the person asks a terminal for still gets it.
test("Show wb Version opens no terminal, and shows the version in an information notification", () => {
  const body = handler("watchbill.showVersion");
  assert.ok(body, "the command is registered");
  assert.doesNotMatch(body, /terminals\./);
  assert.match(body, /await versionLine\(where\(\)\)/);
  assert.match(body, /vscode\.window\.showInformationMessage\(/);
  assert.match(body, /say\(err\)/);
});

test("Open wb status in a Terminal still types wb status into a terminal of its own", () => {
  assert.match(handler("watchbill.status"), /terminals\.type\(\["status"\]\)/);
});

test("Collapse All and Expand All are in the palette only while the panel is shown", () => {
  const palette: { command: string; when: string }[] = pkg.contributes.menus.commandPalette;
  for (const command of ["watchbill.collapseAll", "watchbill.expandAll"]) {
    assert.equal(palette.find((m) => m.command === command)?.when, "view.watchbill.panel.visible");
  }
});
