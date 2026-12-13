import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// #52: the filter box works as the search box of VS Code's Extensions view.

const html = panelHtml("n", "x:");
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};

test("the box says what is searched", () => {
  assert.match(html, /input\.placeholder = "Filter plans by name, branch or what they wait for";/);
});

test("the box and its two icons sit in one frame, the icons inside it on the right", () => {
  assert.match(html, /const search = el\("div", "search"\);/);
  assert.match(html, /search\.append\(input, clear, funnel\);/);
  assert.match(rule(".search"), /display: flex/);
  assert.match(rule(".search"), /border: 1px solid var\(--vscode-input-border, transparent\)/);
});

// #66: the clear icon, the funnel, its menu and its keys are tested by running the page (panel_page66.test.ts).
test("each icon has a label and a tooltip, and the icons use only the theme's colours", () => {
  assert.match(html, /b\.setAttribute\("aria-label", label\);\s*b\.title = label;/);
  assert.match(html, /icon\("Clear the filter", /);
  assert.match(html, /icon\("Filter by what each job waits for", /);
  for (const r of [rule(".search .icon"), rule(".search .icon.on"), rule(".menu")]) {
    assert.ok(r.length > 0);
    assert.doesNotMatch(r, /#[0-9a-fA-F]{3,6}\b|rgb\(/);
  }
  assert.match(rule(".search .icon.on"), /--vscode-inputOption-activeBackground/);
});

