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
  assert.match(html, /input\.placeholder = "Filter jobs by name, branch or what they wait for";/);
});

test("the box and its two icons sit in one frame, the icons inside it on the right", () => {
  assert.match(html, /const search = el\("div", "search"\);/);
  assert.match(html, /search\.append\(input, clear, funnel\);/);
  assert.match(rule(".search"), /display: flex/);
  assert.match(rule(".search"), /border: 1px solid var\(--vscode-input-border, transparent\)/);
});

test("the clear icon is disabled while the box is empty; a click or Escape empties it and keeps the focus there", () => {
  assert.match(html, /clear\.disabled = text === "";/);
  assert.match(html, /function clearText\(\) \{ input\.value = ""; text = ""; render\(\); input\.focus\(\); \}/);
  assert.match(html, /clear\.onclick = clearText;/);
  assert.match(html, /e\.key === "Escape"/);
});

test("the funnel opens a menu of the strip's kinds with their counts; picking one filters as its pill does, again clears it", () => {
  assert.match(html, /funnel\.onclick = /);
  assert.match(html, /const menu = el\("div", "menu"\);/);
  assert.match(html, /role", "menu"/);
  assert.match(html, /role", "menuitemcheckbox"/);
  assert.match(html, /kind = kind === s\.key \? null : s\.key;/);
  assert.match(html, /funnel\.classList\.toggle\("on", kind !== null\)/);
});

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

test("a new status while the focus is in the menu keeps the focus on the same item", () => {
  assert.match(html, /item\.dataset\.key = s\.key;/);
  assert.match(html, /if \(s\.key === focusKey\) item\.focus\(\);/);
});

test("the menu is driven by keys as VS Code's: the first item takes the focus, Up and Down move it, Tab closes it", () => {
  assert.match(html, /menu\.onkeydown = /);
  assert.match(html, /"ArrowDown"/);
  assert.match(html, /e\.key === "Tab"/);
  assert.match(html, /focusKey = [^;]*data\.panel\.strip\[0\]\.key/);
});

test("Escape in the box closes an open menu first, and clears the text only when no menu is open", () => {
  assert.match(html, /if \(menuOpen\) \{ closeMenu\(\); return; \}/);
});

test("the menu is closed when the box is hidden, and it has a name; the tick is not read", () => {
  assert.match(html, /if \(search\.hidden\) menuOpen = false;/);
  assert.match(html, /menu\.setAttribute\("aria-label", "Filter by what each job waits for"\)/);
  assert.match(html, /tick\.setAttribute\("aria-hidden", "true"\)/);
});
