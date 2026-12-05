import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// The answer to the owner's look at #1 (PR #42), the line between rows taken out by #46: groups that fold, the `**` badge drawn low.

const html = panelHtml("n", "x:");

test("no line sits between the rows: lines go between groups only, as in the Extensions view (#46)", () => {
  assert.doesNotMatch(html, /\.row \+ \.row \{/);
  assert.doesNotMatch(html, /\n {2}\.row \{[^}]*border-top/);
});

test("a group's header has the theme's focus outline (what it draws is tested in panel_page66.test.ts)", () => {
  assert.match(html, /\.fold:focus-visible \{[^}]*--vscode-focusBorder/);
});

// #66: what is kept with setState and read with getState, and that groups start open, are tested by running the page
// (panel_page66.test.ts). The page keeps nothing in the browser's storage.
test("the page keeps nothing in the browser's storage, only what setState holds", () => {
  assert.doesNotMatch(html, /localStorage|sessionStorage/);
});

test("the `**` badge is drawn lower by moving its text, not by padding, and its text is not changed", () => {
  assert.doesNotMatch(html, /\.badge\.bad \{[^}]*padding-top/);
  assert.match(html, /\.badge\.bad \.glyph \{[^}]*transform: translateY\(0\.2em\)/);
  assert.match(html, /el\("span", "glyph", r\.badge\)/);
});
