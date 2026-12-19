import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { keepShowDone, SHOW_DONE_KEY, showDoneOf } from "../panel/last";

// #126: done plans are hidden by default, behind a filter in the view's title bar, "Show done plans", the standard VS
// Code way: two commands in the title bar swapped by a context key, as the Problems view's filter shows its funnel,
// `filter` while the view shows what it shows at first and `filter-filled` while it is filtered otherwise. The setting is
// kept between sessions of VS Code in the workspace's storage (workspaceState), and set as the context key that swaps
// the two commands.

const root = join(__dirname, "..", "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const ext = readFileSync(join(root, "src", "extension.ts"), "utf8");
const view = readFileSync(join(root, "src", "panel", "view.ts"), "utf8");

const command = (id: string) => pkg.contributes.commands.find((c: { command: string }) => c.command === id);
const titleItem = (id: string) => pkg.contributes.menus["view/title"].find((m: { command: string }) => m.command === id);

test("#126: Show done plans and Hide done plans are commands with VS Code's filter codicons", () => {
  assert.equal(command("watchbill.showDone")?.title, "Show done plans");
  assert.equal(command("watchbill.showDone")?.icon, "$(filter)");
  assert.equal(command("watchbill.hideDone")?.title, "Hide done plans");
  assert.equal(command("watchbill.hideDone")?.icon, "$(filter-filled)");
});

test("#126: the two are in the view's title bar, one at a time, swapped by the context key", () => {
  assert.equal(SHOW_DONE_KEY, "watchbill.showDone");
  const show = titleItem("watchbill.showDone");
  const hide = titleItem("watchbill.hideDone");
  assert.equal(show?.when, "view == watchbill.panel && !watchbill.showDone");
  assert.equal(hide?.when, "view == watchbill.panel && watchbill.showDone");
  assert.match(show.group, /^navigation/);
  assert.match(hide.group, /^navigation/);
});

test("#126: the setting is off where nothing is kept, and on only where true is kept", () => {
  const state = (value: unknown) => ({ get: (key: string) => (key === SHOW_DONE_KEY ? value : undefined) });
  assert.equal(showDoneOf(state(undefined)), false);
  assert.equal(showDoneOf(state("yes")), false);
  assert.equal(showDoneOf(state(false)), false);
  assert.equal(showDoneOf(state(true)), true);
});

test("#126: turning it on or off keeps it in the workspace's storage and sets the context key", async () => {
  const kept: [string, unknown][] = [];
  const keys: [string, unknown][] = [];
  await keepShowDone({ update: async (k, v) => void kept.push([k, v]) }, (k, v) => void keys.push([k, v]), true);
  await keepShowDone({ update: async (k, v) => void kept.push([k, v]) }, (k, v) => void keys.push([k, v]), false);
  assert.deepEqual(kept, [
    [SHOW_DONE_KEY, true],
    [SHOW_DONE_KEY, false],
  ]);
  assert.deepEqual(keys, [
    [SHOW_DONE_KEY, true],
    [SHOW_DONE_KEY, false],
  ]);
});

test("#126: the extension registers both commands on the panel", () => {
  assert.match(ext, /registerCommand\("watchbill\.showDone", \(\) => panel\.setShowDone\(true\)\)/);
  assert.match(ext, /registerCommand\("watchbill\.hideDone", \(\) => panel\.setShowDone\(false\)\)/);
});

test("#126: the panel reads the setting from the workspace's storage, keeps it, and builds the panel with it", () => {
  assert.match(view, /showDoneOf\(this\.state\)/);
  assert.match(view, /keepShowDone\(/);
  assert.match(view, /buildPanel\([^)]*\{ showDone: this\.showDone \}\)/);
});
