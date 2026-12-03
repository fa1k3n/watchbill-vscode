import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { typeStatus } from "../panel/commands";
import { panelHtml } from "../panel/html";
import { WbRefusal } from "../wb/run";
import { TerminalLike, Terminals } from "../wb/terminals";
import { planOf } from "./golden";

// #61: the page draws a job's row as a row of the Extensions view, and the gear's menu types wb status <plan>.

const html = panelHtml("n", "x:");
const root = join(__dirname, "..", "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};
const allRules = (): [string, string][] =>
  [...html.matchAll(/\n {2}([^\n{@]+?) \{([^}]*)\}/g)].map((m) => [m[1], m[2]]);

test("a row has three lines: the name and how long, what it waits for, the stage and the branch", () => {
  assert.match(html, /el\("div", "line1"\)/);
  assert.match(html, /el\("span", "title", r\.title\)/);
  assert.match(html, /el\("div", "says", r\.says\)/);
  assert.match(html, /el\("div", "line3"\)/);
  assert.match(html, /r\.stage/);
  assert.match(html, /r\.subtitle/);
});

test("how long is on the right of line 1, quiet, with a clock, and still counts on the page's clock", () => {
  assert.match(html, /el\("span", "waited", r\.waited\)/);
  assert.match(rule(".age"), /opacity/);
  assert.match(html, /svgOf\(CLOCK/);
});

test("line 2 is cut with an ellipsis, on one line", () => {
  const says = rule(".says");
  assert.match(says, /white-space: nowrap/);
  assert.match(says, /text-overflow: ellipsis/);
});

test("on the left an icon for the state, and no badge of letters and no chip on the row", () => {
  assert.match(html, /el\("span", "state"/);
  assert.match(html, /ICONS\[r\.icon\]/);
  assert.doesNotMatch(html, /el\("span", "chip"/);
  assert.doesNotMatch(html, /pulse/);
  assert.doesNotMatch(html, /row\.append\(badge\)/);
});

test("the letters of wb status -s are in the row's accessible name", () => {
  assert.match(html, /row\.setAttribute\("aria-label", [^\n]*r\.foldOut\.letters/);
});

test("colour is on the icon alone: amber for what needs the person, red for what is not read", () => {
  assert.match(rule(".state.needs"), /color: var\(--vscode-editorWarning-foreground\)/);
  assert.match(rule(".state.unread"), /color: var\(--vscode-errorForeground\)/);
  const coloured = allRules()
    .filter(([, body]) => /editorWarning-foreground|errorForeground/.test(body))
    .map(([selector]) => selector.trim());
  // The `**` of the fold-out is not on the row; the strip of pills has gone to the status bar (#61). The guide line of a
  // row folded out takes its icon's colour (the owner, 2026-12-03, after the build at 37c9dc7); the line across the
  // fold-out's foot that closes it stays quiet (after the build at 8f7e7db).
  assert.deepEqual(coloured.sort(), [
    ".badge.bad",
    ".row.open:has(> .state.needs) .out.inplace::before",
    ".row.open:has(> .state.unread) .out.inplace::before",
    ".state.needs",
    ".state.unread",
  ]);
});

test("a group's header has its count in a round badge, on the right", () => {
  assert.match(html, /el\("span", "tally", String\(rows\.length\)\)/);
  const tally = rule(".fold .tally");
  assert.match(tally, /margin-left: auto/);
  assert.match(tally, /border-radius: 9px/);
});

test("the count of a group is a quiet badge: a light grey of VS Code's own label chips, its text the quiet foreground", () => {
  // The owner, 2026-12-03, after the build at 8f7e7db: colour is only on what needs the person, so the bright badge goes.
  const tally = rule(".fold .tally");
  assert.match(tally, /background: var\(--vscode-keybindingLabel-background, rgba\(128, 128, 128, \.17\)\)/);
  assert.match(tally, /color: var\(--vscode-descriptionForeground\)/);
  assert.doesNotMatch(tally, /--vscode-badge-/);
});

test("the gear opens VS Code's own menu of the row: the row names its job in data-vscode-context, the gear raises a contextmenu", () => {
  assert.match(html, /row\.dataset\.vscodeContext = JSON\.stringify\(\{ webviewSection: "job", job: r\.number, preventDefaultContextMenuItems: true \}\)/);
  assert.match(html, /const gear = el\("button", "gear"\)/);
  assert.match(html, /gear\.setAttribute\("aria-label", "Manage " \+ r\.title\)/);
  assert.match(html, /new MouseEvent\("contextmenu", \{ bubbles: true/);
});

test("the person's action is a pill on line 3: Answer… and Accept; Start is no pill of the row", () => {
  assert.match(html, /"Answer…"/);
  assert.match(html, /"Accept"/);
  assert.doesNotMatch(html, /"Start " \+ r\.action\.role/);
  assert.match(html, /r\.action && r\.action\.kind !== "start"/);
  assert.match(html, /vscode\.postMessage\(\{ type: "act", number: r\.number \}\)/);
});

test("the filter also reads what each job waits for, as line 2 says it", () => {
  assert.match(html, /\[r\.number, r\.title, r\.subtitle, r\.says, r\.chip\.text\]/);
});

test("the gear's menu holds Open wb status for this job in a Terminal, on the rows of this view only, and not in the palette", () => {
  const command = pkg.contributes.commands.find((c: { command: string }) => c.command === "watchbill.jobStatus");
  assert.equal(command?.title, "Open wb status for this job in a Terminal");
  const menu = pkg.contributes.menus["webview/context"].find((m: { command: string }) => m.command === "watchbill.jobStatus");
  assert.equal(menu?.when, "webviewId == 'watchbill.panel' && webviewSection == 'job'");
  const palette = pkg.contributes.menus.commandPalette.find((m: { command: string }) => m.command === "watchbill.jobStatus");
  assert.equal(palette?.when, "false");
});

test("the command takes the job from the row's context, and the panel looks it up in what wb printed", () => {
  const ext = readFileSync(join(root, "src", "extension.ts"), "utf8");
  assert.match(ext, /registerCommand\("watchbill\.jobStatus", \(context\?: \{ job\?: unknown \}\) => panel\.jobStatus\(context\?\.job\)\)/);
  const view = readFileSync(join(root, "src", "panel", "view.ts"), "utf8");
  assert.match(view, /jobStatus\(job: unknown\): void \{/);
  assert.match(view, /typeStatus\(this\.terminals, this\.where\(\), row\.number\)/);
});

class Fake implements TerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}
const setup = () => {
  const made: Fake[] = [];
  const terminals = new Terminals(() => {
    const t = new Fake();
    made.push(t);
    return t;
  });
  return { made, sent: () => made.flatMap((t) => t.sent), terminals };
};

test("Open wb status for this job types wb status <plan>, quoted, into a terminal of the extension's own", () => {
  const { sent, terminals } = setup();
  const plan = planOf("running");
  typeStatus(terminals, { trusted: true, flatpak: false }, plan.number);
  assert.deepEqual(sent(), [`wb 'status' '${plan.number}'`]);
});

test("Open wb status for this job types nothing where the workspace is not trusted, or for a name with a line break", () => {
  const { made, sent, terminals } = setup();
  assert.throws(() => typeStatus(terminals, { trusted: false, flatpak: false }, "3"), (err: WbRefusal) => err.kind === "untrusted");
  assert.throws(() => typeStatus(terminals, { trusted: true, flatpak: false }, "3\nrm -rf ~"));
  assert.deepEqual(sent(), []);
  assert.equal(made.length, 0);
});
