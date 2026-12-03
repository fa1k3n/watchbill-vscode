import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// The answer to the owner's look at #1 (PR #42), the line between rows taken out by #46: groups that fold, the `**` badge drawn low.

const html = panelHtml("n", "x:");

test("no line sits between the rows: lines go between groups only, as in the Extensions view (#46)", () => {
  assert.doesNotMatch(html, /\.row \+ \.row \{/);
  assert.doesNotMatch(html, /\n {2}\.row \{[^}]*border-top/);
});

test("a group's header is a button with a chevron, a count in a round badge (#61) and aria-expanded", () => {
  assert.match(html, /el\("button", "fold"\)/);
  assert.match(html, /setAttribute\("aria-expanded", String\(!folded\.has\(g\.key\)\)\)/);
  assert.match(html, /⌄/);
  assert.match(html, /›/);
  // The count is a round badge, as the Extensions view's, no longer "(n)" after the name (#61).
  assert.match(html, /el\("span", "tally", String\(rows\.length\)\)/);
  assert.doesNotMatch(html, /"\(" \+ rows\.length \+ "\)"|" \(" \+ rows\.length \+ "\)"/);
  assert.match(html, /\.fold:focus-visible \{[^}]*--vscode-focusBorder/);
});

test("the folded groups and the rows folded out (#61) are kept by setState and read by getState, and nothing else is kept", () => {
  assert.match(html, /vscode\.getState\(\)/);
  assert.match(html, /vscode\.setState\(\{ folded: \[\.\.\.folded\], open: \[\.\.\.open\] \}\)/);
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
