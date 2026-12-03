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

test("line 1 of each row ends with the fold-out icon: a button with a name, the codicon chevron-down folded, chevron-up open", () => {
  assert.match(html, /const chevron = el\("button", "chevron"\)/);
  assert.match(html, /chevron\.setAttribute\("aria-label", \(isOpen \? "Fold in " : "Fold out "\) \+ r\.title\)/);
  assert.match(html, /chevron\.setAttribute\("aria-expanded", String\(isOpen\)\)/);
  assert.match(html, /codicon\(isOpen \? CHEVRON_UP : CHEVRON_DOWN\)/);
  assert.match(html, /line1\.append\(chevron\)/);
  // The paths are the codicons' own (chevron-down, chevron-up of microsoft/vscode-codicons).
  assert.match(html, /const CHEVRON_DOWN = "M3\.14598 5\.85423L7\.64598 10\.3542/);
  assert.match(html, /const CHEVRON_UP = "M3\.14603 9\.85423C3\.34103 10\.0492/);
});

test("only a click on the icon folds the row; a click on the row still selects it", () => {
  assert.match(html, /chevron\.onclick = \(e\) => \{ e\.stopPropagation\(\); toggle\(r\.number\); \}/);
  assert.match(html, /row\.onclick = \(\) => \{ selected = r\.number; render\(\); list\.focus\(\); \}/);
  assert.doesNotMatch(/row\.onclick = [^\n]*/.exec(html)?.[0] ?? "", /toggle|open\./);
});

test("Right or Enter folds the selected row out, Left folds it in; any number may be open", () => {
  assert.match(html, /\(e\.key === "ArrowRight" \|\| e\.key === "Enter"\) && selected !== null/);
  assert.match(html, /open\.add\(selected\)/);
  assert.match(html, /e\.key === "ArrowLeft" && selected !== null/);
  assert.match(html, /open\.delete\(selected\)/);
  assert.match(html, /const open = new Set\(/);
  assert.doesNotMatch(html, /open\.clear\(\)/);
});

test("the rows folded out are kept across redraws, in the one setState, as the folded groups are", () => {
  assert.match(html, /const open = new Set\(saved && Array\.isArray\(saved\.open\) \? saved\.open : \[\]\)/);
  assert.match(html, /function toggle\(number\) \{[^}]*keepState\(\);/);
  assert.equal((html.match(/setState/g) ?? []).length, 1);
});

test("folded out by the icon, the fold-out is in place under the row, a little narrower, and moves the rows below", () => {
  assert.match(html, /if \(isOpen\) row\.append\(foldOut\(r, "out inplace"\)\)/);
  const out = rule(".out.inplace");
  assert.match(out, /flex-basis: calc\(100% - \d+px\)/);
  assert.match(out, /margin-left: \d+px/);
  assert.match(rule(".row"), /flex-wrap: wrap/);
});

test("on a folded row under the pointer for half a second, the same fold-out lies over the rows below, inset, with a shadow; not on a row open", () => {
  assert.match(html, /const peek = el\("div", "out peek"\)/);
  assert.match(html, /row\.onmouseenter = \(\) => \{[^}]*if \(open\.has\(r\.number\)\) return;[^}]*setTimeout\(\(\) => showPeek\(r, row\), 500\)/);
  assert.match(html, /row\.onmouseleave = \(e\) => \{ if \(!peek\.contains\(e\.relatedTarget\)\) hidePeek\(\); \}/);
  assert.match(html, /peek\.onmouseleave = hidePeek/);
  const p = rule(".out.peek");
  assert.match(p, /position: absolute/);
  assert.match(p, /box-shadow: [^;]*--vscode-widget-shadow/);
  assert.match(p, /z-index/);
});

test("the fold-out holds the letters and what they say, the stage, rounds, branch and commits not pushed, jobs, last session, and Next", () => {
  assert.match(html, /el\("span", "glyph", r\.badge\)/);
  assert.match(html, /el\("span", "quiet", d\.meaning\)/);
  for (const field of ["Stage", "Rounds", "Branch", "Jobs", "Last session", "Next"]) {
    assert.match(html, new RegExp(`\\["${field}", `), field);
  }
  assert.match(html, /" not pushed"/);
  assert.doesNotMatch(html, /\["Waits for", /);
});

test("Next is a link that types its command, through the extension: the page sends the row's number alone", () => {
  // Its text is the command, drawn word by word so that it breaks only between words (#67).
  assert.match(html, /const next = el\("a", "next"\);\s+next\.append\(\.\.\.words\(d\.next\)\);/);
  assert.match(html, /next\.href = "#"/);
  assert.match(html, /next\.onclick = \(e\) => \{ e\.preventDefault\(\); e\.stopPropagation\(\); vscode\.postMessage\(\{ type: "act", number: r\.number \}\); \}/);
  assert.match(rule(".out .next"), /color: var\(--vscode-textLink-foreground\)/);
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

test("a count of the status bar filters the panel: the page takes the kind from the extension, again clears it", () => {
  assert.match(html, /e\.data && e\.data\.type === "filter"/);
  assert.match(html, /kind = kind === e\.data\.kind \? null : e\.data\.kind;/);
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
