import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// #61, the owner's decision of 2026-12-03 (PR #65): a row folds out, in place of the hover card. The strip of pills
// goes to the status bar, and the gear is VS Code's codicon.

const html = panelHtml("n", "x:");
const root = join(__dirname, "..", "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};

// #66: what the fold-out icon does, the keys, and what is kept are tested by running the page (panel_page66.test.ts).
test("the fold-out icon's paths are the codicons' own: chevron-down and chevron-up of microsoft/vscode-codicons", () => {
  assert.match(html, /const CHEVRON_DOWN = "M3\.14598 5\.85423L7\.64598 10\.3542/);
  assert.match(html, /const CHEVRON_UP = "M3\.14603 9\.85423C3\.34103 10\.0492/);
});

test("folded out by the icon, the fold-out is in place under the row, a little narrower, and moves the rows below", () => {
  const out = rule(".out.inplace");
  assert.match(out, /flex-basis: calc\(100% - \d+px\)/);
  assert.match(out, /margin-left: \d+px/);
  assert.match(rule(".row"), /flex-wrap: wrap/);
});

test("the hover fold-out lies over the rows below, with a shadow", () => {
  const p = rule(".out.peek");
  assert.match(p, /position: absolute/);
  assert.match(p, /box-shadow: [^;]*--vscode-widget-shadow/);
  assert.match(p, /z-index/);
});

test("the fold-out holds the letters and what they say, the plan, stage, rounds, branch and commits not pushed, jobs, last session, and Next", () => {
  assert.match(html, /el\("span", "glyph", r\.badge\)/);
  assert.match(html, /el\("span", "quiet", d\.meaning\)/);
  for (const field of ["Plan", "Stage", "Rounds", "Branch", "Jobs", "Last session", "Next"]) {
    assert.match(html, new RegExp(`\\["${field}", `), field);
  }
  assert.match(html, /" not pushed"/);
  assert.doesNotMatch(html, /\["Waits for", /);
});

test("Next is text in the editor's font, in the fold-out's own colour (#106)", () => {
  assert.match(rule(".out .next"), /font-family: var\(--vscode-editor-font-family\)/);
  assert.doesNotMatch(rule(".out .next"), /color|cursor|text-decoration/);
});

test("the hover fold-out uses the theme's hover colours, and its parts are lines apart", () => {
  const out = rule(".out.peek");
  assert.match(out, /background: var\(--vscode-editorHoverWidget-background\)/);
  assert.match(out, /color: var\(--vscode-editorHoverWidget-foreground\)/);
  assert.match(out, /border: 1px solid var\(--vscode-editorHoverWidget-border\)/);
});

test("the hover card has gone: no tooltip card, no card element", () => {
  assert.doesNotMatch(html, /el\("div", "card"\)/);
  assert.doesNotMatch(html, /"tooltip"/);
  assert.doesNotMatch(html, /showCard|hideCard/);
  assert.doesNotMatch(html, /\n {2}\.card[ .{]/);
});

test("the strip of pills has gone from the panel; its kinds stay in the funnel's menu", () => {
  assert.doesNotMatch(html, /el\("div", "strip"\)/);
  assert.doesNotMatch(html, /\n {2}\.strip[ .{]/);
  assert.match(html, /for \(const s of panel\.strip\) \{\n\s*const item = el\("button"\);/);
});

test("the gear is the codicon settings-gear: filled, 16 px, in descriptionForeground", () => {
  assert.match(html, /const GEAR = "M12 9C10\.3425 9 9\.00002 10\.3425/);
  assert.match(html, /gear\.append\(codicon\(GEAR, 24\)\)/);
  const gear = rule(".gear");
  assert.match(gear, /color: var\(--vscode-descriptionForeground\)/);
  assert.match(rule(".gear svg"), /width: 16px; height: 16px/);
  assert.match(rule("svg.codicon"), /fill: currentColor; stroke: none/);
});

test("the codicons' licence is named where their paths are", () => {
  assert.match(readFileSync(join(root, "src", "panel", "html.ts"), "utf8"), /microsoft\/vscode-codicons[^\n]*CC BY 4\.0/);
  assert.match(readFileSync(join(root, "README.md"), "utf8"), /codicons[^\n]*CC BY 4\.0/);
});

test("the command a count runs is in no palette: it needs the kind", () => {
  const command = pkg.contributes.commands.find((c: { command: string }) => c.command === "watchbill.filter");
  assert.ok(command);
  const palette = pkg.contributes.menus.commandPalette.find((m: { command: string }) => m.command === "watchbill.filter");
  assert.equal(palette?.when, "false");
});
