import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// #46: the rows work as the list of VS Code's Extensions view (the owner, 2026-12-03).

const html = panelHtml("n", "x:");
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};

// The owner, 2026-12-17: "let's remove the hover highlighting in VS Code, it is really annoying." (#143)
test("the pointer over a row changes neither its background nor its guide line, by any rule (#143)", () => {
  const style = /<style[^>]*>([\s\S]*?)<\/style>/.exec(html)![1].replace(/\/\*[\s\S]*?\*\//g, "");
  // Every selector, one by one out of its comma list, where the row, or what the row lies in, is under the pointer. A
  // button inside the row (".row .gear:hover") is not one: its own hover stays.
  const hovered = [...style.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, block]) =>
    selectors
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /:hover.*\.row(?![\w-])|\.row(?![\w-])[^\s>+~]*:hover/.test(s))
      .map((selector) => ({ selector, block })),
  );
  // The one that stays shows the row's actions, so the search is known to find such rules.
  assert.ok(hovered.some((r) => r.selector === ".row:hover .tab"));
  for (const { selector, block } of hovered) assert.doesNotMatch(block, /(?:^|[;\s])(?:background[\w-]*|--guide)\s*:/, selector);
});

test("the focus outline of the selected row and each button's own hover stay (#143)", () => {
  assert.match(rule(".list:focus .row.selected"), /outline: 1px solid var\(--vscode-list-focusOutline, var\(--vscode-focusBorder\)\)/);
  const buttons = rule(".gear:hover, .question:hover, .play:hover, .check:hover, .terminal:hover, .chevron:hover");
  assert.match(buttons, /background: var\(--vscode-toolbar-hoverBackground\)/);
});

test("the row selected is solid, in the theme's selection colours", () => {
  const selected = rule(".list:focus-within .row.selected");
  assert.match(selected, /background: var\(--vscode-list-activeSelectionBackground\)/);
  assert.match(selected, /color: var\(--vscode-list-activeSelectionForeground\)/);
});

test("a row that blocks has no fill and no coloured edge: a fill means the selection alone", () => {
  assert.doesNotMatch(rule(".row.blocks"), /background|border-left-color/);
});

test("a line sits above each group's header but the first, in the theme's colour", () => {
  assert.match(rule(".fold ~ .fold"), /border-top: 1px solid var\(--vscode-sideBarSectionHeader-border, var\(--vscode-panel-border\)\)/);
});
