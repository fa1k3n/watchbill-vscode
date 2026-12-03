import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// #46: the rows work as the list of VS Code's Extensions view (the owner, 2026-12-03).

const html = panelHtml("n", "x:");
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};
const renderBody = (): string => /function render\(\) \{([\s\S]*?)\n {2}\}\n/.exec(html)?.[1] ?? "";

test("the filter box is made once, outside render, and render keeps it rather than making a new one", () => {
  assert.match(html, /const input = el\("input"\);/);
  assert.doesNotMatch(renderBody(), /el\("input"\)/);
  assert.doesNotMatch(renderBody(), /root\.replaceChildren/);
});

test("a highlight follows the pointer, in the theme's list hover colour", () => {
  assert.match(rule(".row:hover"), /background: var\(--vscode-list-hoverBackground\)/);
});

test("the row selected is solid, in the theme's selection colours", () => {
  const selected = rule(".list:focus-within .row.selected");
  assert.match(selected, /background: var\(--vscode-list-activeSelectionBackground\)/);
  assert.match(selected, /color: var\(--vscode-list-activeSelectionForeground\)/);
});

test("a row that blocks has no fill and no coloured edge: a fill means the selection alone", () => {
  assert.doesNotMatch(rule(".row.blocks"), /background|border-left-color/);
});

test("a click selects that row alone, and the arrow keys move the selection", () => {
  assert.match(html, /let selected = null/);
  assert.match(html, /selected = r\.number/);
  assert.match(html, /"ArrowDown"/);
  assert.match(html, /"ArrowUp"/);
});

test("a line sits above each group's header but the first, in the theme's colour", () => {
  assert.match(rule(".fold ~ .fold"), /border-top: 1px solid var\(--vscode-sideBarSectionHeader-border, var\(--vscode-panel-border\)\)/);
});

test("the arrow keys act only with the focus on the list itself, and keep the selected row in view", () => {
  assert.match(html, /e\.target !== list/);
  assert.match(html, /scrollIntoView\(\{ block: "nearest" \}\)/);
});
