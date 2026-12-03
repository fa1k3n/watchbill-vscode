import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// #61, the owner on 2026-12-03 after the build at 19861a2: a row folded out "just floats". The row and its fold-out
// are one block; the fold-out has no box of its own, starts at the name, has a guide line, and takes the selection's
// colours. The hover fold-out stays as it was.

const html = panelHtml("n", "x:");
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};
const px = (block: string, property: string): number => Number(new RegExp(`(?:^|[ ;])${property}: (\\d+)px`).exec(block)?.[1]);

test("the fold-out in place is in the row's own element, and the row folded out says so by a class", () => {
  assert.match(html, /if \(isOpen\) row\.append\(foldOut\(r, "out inplace"\)\)/);
  assert.match(html, /el\("div", "row" \+ \(isOpen \? " open" : ""\) \+ \(selected === r\.number \? " selected" : ""\)\)/);
});

test("the fold-out in place has no box of its own: no border, no fill, no shadow, no rounding", () => {
  const out = rule(".out.inplace");
  assert.match(out, /background: none/);
  assert.match(out, /border: 0/);
  assert.match(out, /box-shadow: none/);
  assert.match(out, /border-radius: 0/);
  assert.match(out, /color: inherit/);
  // What both fold-outs share holds no box: the box is the hover's alone.
  assert.doesNotMatch(rule(".out"), /background|border|box-shadow/);
});

test("hover and selection colour the whole block, as the fold-out lies inside the row", () => {
  assert.match(rule(".row:hover"), /background: var\(--vscode-list-hoverBackground\)/);
  const selected = rule(".row.selected .out.inplace");
  assert.notEqual(selected, "");
  assert.doesNotMatch(selected, /background/);
});

test("its parts are parted by thin lines in VS Code's quiet border colour", () => {
  assert.match(rule(".out.inplace dl"), /border-top: 1px solid var\(--vscode-widget-border, var\(--vscode-sideBarSectionHeader-border, /);
});

test("its text starts at the left edge of the row's name", () => {
  const start = px(rule(".state"), "width") + Number(/gap: 0 (\d+)px/.exec(rule(".row"))?.[1]);
  assert.equal(px(rule(".out.inplace"), "margin-left"), start);
  assert.match(rule(".out.inplace .head"), /padding: \d+px 0/);
  assert.match(rule(".out.inplace dl"), /padding: \d+px 0/);
});

test("a thin guide line runs from under the row's icon down beside the fold-out, in the tree's indent guide colour", () => {
  const under = rule(".row.open .state::after");
  assert.match(under, /border-left: 1px solid var\(--vscode-tree-indentGuidesStroke/);
  assert.match(under, /top: calc\(50% \+ \d+px\)/);
  const beside = rule(".out.inplace::before");
  assert.match(beside, /border-left: 1px solid var\(--vscode-tree-indentGuidesStroke/);
  // Both at the middle of the icon: the guide beside the fold-out is that far left of its text.
  const left = Number(/left: -(\d+)px/.exec(beside)?.[1]);
  assert.equal(left, px(rule(".out.inplace"), "margin-left") - px(rule(".state"), "width") / 2);
  assert.match(under, /left: 50%/);
});

test("selected, the fold-out takes the selection's foreground, active with the focus on the list and inactive without", () => {
  assert.match(rule(".row.selected .out.inplace"), /color: var\(--vscode-list-inactiveSelectionForeground/);
  assert.match(rule(".list:focus-within .row.selected .out.inplace"), /color: var\(--vscode-list-activeSelectionForeground\)/);
  // Its labels a little dimmer.
  assert.match(rule(".out dt"), /opacity: \.\d/);
});

test("selected, nothing in the fold-out has a background of its own, and its link is in the selection's colour", () => {
  assert.match(rule(".row.selected .out.inplace code, .row.selected .out.inplace .badge"), /background: transparent/);
  assert.match(rule(".row.selected .out.inplace .next"), /color: inherit/);
});

test("the selection of a list without the focus is in the theme's inactive selection colours", () => {
  const inactive = rule(".row.selected");
  assert.match(inactive, /background: var\(--vscode-list-inactiveSelectionBackground\)/);
  assert.match(inactive, /color: var\(--vscode-list-inactiveSelectionForeground, var\(--vscode-foreground\)\)/);
  const active = rule(".list:focus-within .row.selected");
  assert.match(active, /background: var\(--vscode-list-activeSelectionBackground\)/);
  assert.match(active, /color: var\(--vscode-list-activeSelectionForeground\)/);
});

test("the hover fold-out keeps its box: the hover colours, the border, the shadow, over the rows below", () => {
  const p = rule(".out.peek");
  assert.match(p, /background: var\(--vscode-editorHoverWidget-background\)/);
  assert.match(p, /color: var\(--vscode-editorHoverWidget-foreground\)/);
  assert.match(p, /border: 1px solid var\(--vscode-editorHoverWidget-border\)/);
  assert.match(p, /box-shadow: [^;]*--vscode-widget-shadow/);
  assert.match(p, /position: absolute/);
});
