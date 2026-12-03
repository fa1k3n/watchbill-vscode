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
  // The padding of its head and parts is shared with the hover's fold-out, so that nothing moves between the two (#67).
  assert.match(rule(".out .head"), /padding: \d+px 0/);
  assert.match(rule(".out dl"), /padding: \d+px 0/);
});

test("a guide line runs from under the row's icon down beside the fold-out, centred under the icon", () => {
  const under = rule(".row.open .state::after");
  assert.match(under, /top: calc\(50% \+ \d+px\)/);
  assert.match(under, /left: calc\(50% - 1px\)/);
  const beside = rule(".out.inplace::before");
  // Both at the middle of the icon: the guide beside the fold-out, 1 px wide, lies on the pixel just left of the middle
  // (#67), as the 2 px line did before it, so that the hover's box still has its left edge where the guide is.
  const left = Number(/left: -(\d+)px/.exec(beside)?.[1]);
  assert.equal(left, px(rule(".out.inplace"), "margin-left") - px(rule(".state"), "width") / 2 + 1);
});

// The owner, 2026-12-03, after the build of PR #68 at 05817f2 on the NUC (#67, its [target] comment): the guide line is
// grey, solid and 1 px, as the lines between the fold-out's parts, so that it and the line across the foot read as one
// "L". It brightens a little when the row is hovered or selected, as VS Code's active indent guide does. Colour is on
// the icon alone. This replaces the guide line in the icon's colour, 2 px and dashed (after the build at 37c9dc7).

const quiet = "var(--vscode-widget-border, var(--vscode-sideBarSectionHeader-border, rgba(128, 128, 128, .35)))";
const guideParts = (): string[] => [rule(".row.open .state::after"), rule(".out.inplace::before"), rule(".out.inplace::after")];

test("the guide line is grey: the colour of the lines between the fold-out's parts, never the icon's", () => {
  assert.ok(rule(".row.open").includes(`--guide: ${quiet};`), rule(".row.open"));
  assert.ok(rule(".out.inplace dl").includes(`border-top: 1px solid ${quiet};`));
  for (const part of guideParts()) {
    assert.match(part, /background: var\(--guide\);/);
    assert.doesNotMatch(part, /currentColor|color: /);
  }
  // No rule gives the guide line the colour of the icon's tone.
  assert.doesNotMatch(html, /:has\(> \.state\.(needs|unread)\)/);
});

test("the guide line brightens a little on a row hovered or selected, to VS Code's active indent guide colour", () => {
  // VS Code draws the indent guide of the active element in tree.indentGuidesStroke, brighter than the rest.
  assert.ok(rule(".row.open:hover, .row.open.selected").includes(`--guide: var(--vscode-tree-indentGuidesStroke, ${quiet});`));
});

test("the guide line is solid and 1 px, under the icon and beside the fold-out", () => {
  for (const part of [rule(".row.open .state::after"), rule(".out.inplace::before")]) {
    assert.equal(px(part, "width"), 1);
    assert.doesNotMatch(part, /gradient|background-size|dashed|border-left/);
  }
});

test("the two parts of the guide line meet with no break: the part under the icon runs on into the fold-out's top margin", () => {
  assert.match(rule(".row.open .state::after"), /bottom: -2px/);
  assert.match(rule(".out.inplace"), /margin-top: 2px/);
  assert.match(rule(".out.inplace::before"), /top: 0;/);
});

// The owner, 2026-12-03, after the build at 8f7e7db on the NUC: the small foot read as a stray mark. The guide line ends
// at a thin line across the foot of the fold-out, and the two make one large "L" that closes the block.

test("the guide line ends at a thin line across the foot of the fold-out, from the guide line to its right edge", () => {
  const foot = rule(".out.inplace::after");
  assert.match(foot, /content: ""/);
  assert.match(foot, /position: absolute/);
  assert.match(foot, /bottom: 0;/);
  assert.match(foot, /right: 0;/);
  // From the guide line's own left.
  assert.equal(/left: (-\d+)px/.exec(foot)?.[1], /left: (-\d+)px/.exec(rule(".out.inplace::before"))?.[1]);
  // The small foot has gone: no "L" of borders, no width of its own.
  assert.doesNotMatch(foot, /border-left|border-bottom|width: /);
});

test("the line across the foot is solid, 1 px, in the guide line's colour: one \"L\", grey as the lines between the parts", () => {
  const foot = rule(".out.inplace::after");
  assert.equal(px(foot, "height"), 1);
  assert.match(foot, /background: var\(--guide\);/);
  assert.doesNotMatch(foot, /currentColor|dashed|gradient/);
  // It keeps its colour on a row that needs the person or is not read: colour is on the icon alone.
  assert.equal(rule(".row.open:has(> .state.needs) .out.inplace::after"), "");
  assert.doesNotMatch(html, /\.out\.inplace::after \{ color|:has\([^)]*\) \.out\.inplace::after/);
});

test("the guide line and the line across the foot meet cleanly in one \"L\": the guide ends where the foot begins", () => {
  const beside = rule(".out.inplace::before");
  const foot = rule(".out.inplace::after");
  // The foot's line is the bottom pixel of the fold-out; the guide stops one pixel above it, so that no pixel of the
  // corner is drawn twice, which a colour with some transparency would show as a darker dot.
  assert.match(foot, /bottom: 0;/);
  assert.match(beside, /bottom: 1px;/);
  assert.equal(/left: (-\d+)px/.exec(foot)?.[1], /left: (-\d+)px/.exec(beside)?.[1]);
  assert.doesNotMatch(beside, /clip-path|background-repeat/);
});

test("a click on the empty area of the list, not on a row, a group header or a control, clears the selection", () => {
  assert.match(html, /function clearSelection\(\) \{ if \(selected === null\) return; selected = null; render\(\); \}/);
  assert.match(html, /document\.addEventListener\("click", \(e\) => \{ if \(!e\.target\.closest\("\.row, \.fold, \.out, \.search, button, input, a"\)\) clearSelection\(\); \}\)/);
  // A click below the last row lands on the page itself (body or html), which is none of these, so it clears too.
});

test("Escape with the focus in the list clears the selection, as VS Code's lists do; the arrows then start from the top", () => {
  assert.match(html, /if \(e\.key === "Escape" && selected !== null\) \{ e\.preventDefault\(\); clearSelection\(\); return; \}/);
  // With nothing selected, Down and Up both go to the first row, as VS Code's list moves its focus from none.
  assert.match(html, /const next = e\.key === "ArrowDown" \? Math\.min\(rows\.length - 1, at \+ 1\) : Math\.max\(0, at === -1 \? 0 : at - 1\)/);
  // Nothing of the selection survives a clear: the one setState holds the folded groups and the rows folded out alone.
  assert.match(html, /function keepState\(\) \{ vscode\.setState\(\{ folded: \[\.\.\.folded\], open: \[\.\.\.open\] \}\); \}/);
  assert.equal((html.match(/setState\(/g) ?? []).length, 1);
  assert.doesNotMatch(html, /saved\.selected|selected: /);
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
