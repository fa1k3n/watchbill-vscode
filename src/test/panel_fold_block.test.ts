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
  // Both at the middle of the icon: the guide beside the fold-out, 2 px wide, is centred that far left of its text.
  const left = Number(/left: -(\d+)px/.exec(beside)?.[1]);
  assert.equal(left, px(rule(".out.inplace"), "margin-left") - px(rule(".state"), "width") / 2 + 1);
});

// The owner, 2026-12-03, after the build at 37c9dc7 on the NUC: the guide line takes the icon's colour, is 2 px and
// dashed, and has a stop at its end.

const dashed = /background-image: linear-gradient\(to bottom, currentColor 50%, transparent 50%\); background-size: 2px 6px;/;

test("the guide line is in the colour of the row's icon: the state's colour, amber where it needs the person, red where not read", () => {
  // Under the icon it lies in the icon's own element, so it takes the icon's colour, its tone class and all.
  assert.match(rule(".row.open .state::after"), dashed);
  assert.doesNotMatch(rule(".row.open .state::after"), /color|indentGuidesStroke/);
  // Beside the fold-out it takes the colour of the icon's tone class, the same variable.
  const needs = /color: ([^;]+);/.exec(rule(".state.needs"))?.[1];
  const unread = /color: ([^;]+);/.exec(rule(".state.unread"))?.[1];
  assert.equal(needs, "var(--vscode-editorWarning-foreground)");
  assert.equal(unread, "var(--vscode-errorForeground)");
  assert.equal(/color: ([^;]+);/.exec(rule(".row.open:has(> .state.needs) .out.inplace::before"))?.[1], needs);
  assert.equal(/color: ([^;]+);/.exec(rule(".row.open:has(> .state.unread) .out.inplace::before"))?.[1], unread);
  // Otherwise the icon's usual colour: the row's, which the fold-out takes.
  assert.match(rule(".out.inplace::before"), dashed);
  assert.doesNotMatch(rule(".out.inplace::before"), /color: |indentGuidesStroke/);
});

test("the guide line is 2 px and dashed, 3 px dash and 3 px gap, with no break where its two parts meet", () => {
  for (const part of [rule(".row.open .state::after"), rule(".out.inplace::before")]) {
    assert.equal(px(part, "width"), 2);
    assert.match(part, dashed);
    assert.doesNotMatch(part, /border-left/);
  }
  // The part under the icon is laid from its foot, the part beside the fold-out from its top: the dashes run on.
  assert.match(rule(".row.open .state::after"), /background-position: left bottom/);
  assert.match(rule(".row.open .state::after"), /bottom: -2px/);
  assert.match(rule(".out.inplace"), /margin-top: 2px/);
  assert.match(rule(".out.inplace::before"), /background-position: left top/);
});

// The owner, 2026-12-03, after the build at 8f7e7db on the NUC: the small foot read as a stray mark. The guide line ends
// at a thin line across the foot of the fold-out, and the two make one large "L" that closes the block.

const quiet = "var(--vscode-widget-border, var(--vscode-sideBarSectionHeader-border, rgba(128, 128, 128, .35)))";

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

test("the line across the foot is solid, 1 px, in the quiet border colour of the lines between the fold-out's parts", () => {
  const foot = rule(".out.inplace::after");
  assert.equal(px(foot, "height"), 1);
  assert.ok(foot.includes(`background: ${quiet};`), foot);
  assert.ok(rule(".out.inplace dl").includes(`border-top: 1px solid ${quiet};`));
  assert.doesNotMatch(foot, /currentColor|dashed|gradient/);
  // It keeps its quiet colour on a row that needs the person or is not read: only the guide line takes the icon's.
  assert.equal(rule(".row.open:has(> .state.needs) .out.inplace::after"), "");
  assert.doesNotMatch(html, /\.out\.inplace::after \{ color|:has\([^)]*\) \.out\.inplace::after/);
});

test("the dashed guide line reaches the line across the foot exactly: its dashes are fitted to its length, a dash last", () => {
  const beside = rule(".out.inplace::before");
  // The dashes are fitted to a whole number down the line (round), so the last 3 px are a gap; the line runs 2 px past
  // the foot's top edge, so that gap lies under the foot and the last dash ends on the line across the foot.
  assert.match(beside, /background-repeat: repeat round;/);
  assert.match(beside, /bottom: -2px;/);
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
