import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { buildPanel, sessionRuns } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";
import { page, type Page } from "./page";

// #85: selecting a job's row brings its terminal forward, as selecting a file in the Explorer brings its editor
// forward; a Start selects the job's row; "Show session" is on the gear's menu of each job's row. The page's own
// script is run as in panel_page66.test.ts; what VS Code is given is read from package.json and the sources.

const root = join(__dirname, "..", "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const source = (path: string) => readFileSync(join(root, "src", path), "utf8");

const RUNNING = "3";
const START = "183";
const ACCEPT = "184";
const panelOf = (names: string[]) => buildPanel(parseStatus(together(names.map(planOf))), 0);

function shown(names: string[]): Page {
  const p = page();
  p.post({ state: "shown", panel: panelOf(names), watch: [] });
  return p;
}

const selects = (p: Page) => p.sent.filter((m) => m && m.type === "select");

// The page

test("#85: a click on a row tells the extension which job is selected", () => {
  const p = shown(["running", "in_the_flow"]);
  p.click(p.row(RUNNING));
  p.click(p.row(START));
  assert.deepEqual(selects(p), [
    { type: "select", number: RUNNING },
    { type: "select", number: START },
  ]);
});

test("#85: the extension's select message selects the job's row, and leaves the focus where it is", () => {
  const p = shown(["running", "in_the_flow", "plan_to_accept"]);
  p.click(p.row(ACCEPT));
  const focused = p.doc.activeElement;
  p.post({ type: "select", number: START });
  assert.ok(p.row(START).classes().includes("selected"));
  assert.ok(!p.row(ACCEPT).classes().includes("selected"));
  assert.equal(p.row(START).attrs["aria-selected"], "true");
  assert.equal(p.doc.activeElement, focused);
});

test("#85: a select message keeps the rows the page shows", () => {
  const p = shown(["running", "in_the_flow"]);
  p.post({ type: "select", number: START });
  assert.equal(p.$$(".row").length, 2);
});

// What wb says of a job

test("#85: a session of a job runs where wb status names one under running, and not otherwise", () => {
  const panel = panelOf(["running", "in_the_flow", "plan_to_accept"]);
  assert.equal(sessionRuns(panel, RUNNING), true);
  assert.equal(sessionRuns(panel, START), false);
  assert.equal(sessionRuns(panel, ACCEPT), false);
  assert.equal(sessionRuns(panel, "no-such-job"), false);
  assert.equal(sessionRuns(panel, 3), false);
});

// What VS Code is given

test("#85: Show session is a command, on the gear's menu and the right click of every job's row, not in the palette", () => {
  const command = pkg.contributes.commands.find((c: { command: string }) => c.command === "watchbill.showSession");
  assert.ok(command);
  assert.match(command.title, /^Show session$/i);
  const menu = pkg.contributes.menus["webview/context"].find((m: { command: string }) => m.command === "watchbill.showSession");
  assert.ok(menu);
  assert.equal(menu.when, "webviewId == 'watchbill.panel' && webviewSection == 'job'");
  const palette = pkg.contributes.menus.commandPalette.find((m: { command: string }) => m.command === "watchbill.showSession");
  assert.equal(palette?.when, "false");
});

test("#85: the extension registers Show session, and makes the job's terminals in the editor area", () => {
  const ext = source("extension.ts");
  assert.match(ext, /registerCommand\("watchbill\.showSession"/);
  assert.match(ext, /TerminalLocation\.Editor/);
  assert.match(ext, /onDidStartTerminalShellExecution/);
});

test("#85: Start is no VS Code Task any more: no task type is declared, and no Task's end is listened for", () => {
  assert.equal(pkg.contributes.taskDefinitions, undefined);
  const ext = source("extension.ts");
  assert.doesNotMatch(ext, /executeTask|onDidEndTaskProcess|ProcessExecution/);
});

test("#85: the panel selects the row of the job a Start starts, by a message the page reads", () => {
  assert.match(source("panel/view.ts"), /postMessage\(\{ type: "select", number/);
});
