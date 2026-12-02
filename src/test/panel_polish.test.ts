import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// The answer to the owner's look at #1 (PR #42): a line between rows, groups that fold, the `**` badge drawn low.

const html = panelHtml("n", "x:");

test("a 1px line sits between the rows of a group, in the theme's colour, and none above the first row", () => {
  const rule = /\.row \+ \.row \{([^}]*)\}/.exec(html)?.[1] ?? "";
  assert.match(rule, /border-top: 1px solid var\(--vscode-panel-border, var\(--vscode-widget-border, var\(--vscode-sideBarSectionHeader-border\)\)\)/);
  assert.doesNotMatch(html, /\n {2}\.row \{[^}]*border-top/);
  assert.doesNotMatch(rule, /#[0-9a-fA-F]{3,6}\b|rgb\(/);
});

test("a group's header is a button with a chevron, a count and aria-expanded", () => {
  assert.match(html, /el\("button", "fold"\)/);
  assert.match(html, /setAttribute\("aria-expanded", String\(!folded\.has\(g\.key\)\)\)/);
  assert.match(html, /⌄/);
  assert.match(html, /›/);
  assert.match(html, /"\(" \+ rows\.length \+ "\)"|" \(" \+ rows\.length \+ "\)"/);
  assert.match(html, /\.fold:focus-visible \{[^}]*--vscode-focusBorder/);
});

test("the folded groups are kept by setState and read by getState, and nothing else is kept", () => {
  assert.match(html, /vscode\.getState\(\)/);
  assert.match(html, /vscode\.setState\(\{ folded: \[\.\.\.folded\] \}\)/);
  assert.equal((html.match(/setState/g) ?? []).length, 1);
  assert.doesNotMatch(html, /localStorage|sessionStorage/);
});

test("all groups start open, and a folded group's rows are not drawn", () => {
  assert.match(html, /const folded = new Set\(/);
  assert.match(html, /if \(folded\.has\(g\.key\)\) continue;/);
});

test("the `**` badge is drawn lower by moving its text, not by padding, and its text is not changed", () => {
  assert.doesNotMatch(html, /\.badge\.bad \{[^}]*padding-top/);
  assert.match(html, /\.badge\.bad \.glyph \{[^}]*transform: translateY\(0\.2em\)/);
  assert.match(html, /el\("span", "glyph", r\.badge\)/);
});
