import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// #93: a job's state icon is centred on its two lines of text, the name and the state, as VS Code's own lists place an
// item's icon beside its name and description, the actions apart. It no longer stretches over the gear's line. The
// guide line of an open row starts from the icon's new centre, and the count badge keeps its place on the icon.
//
// The made-up page of node:vm lays nothing out, so these tests read the page's own rules and do the arithmetic, as #61
// and #67 did: the icon's box is as high as line 1, the gap between the lines and line 2, each a fixed number of px.

const html = panelHtml("n", "x:");
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};
/** A property of a rule, or "" where the rule has none. */
const prop = (block: string, property: string): string => new RegExp(`(?:^|[ ;])${property}: ([^;]+);`).exec(block)?.[1]?.trim() ?? "";
/** A length in px, or NaN where it is not one, so that each test that needs it fails alone. */
const px = (value: string): number => {
  const m = /^(-?\d+(?:\.\d+)?)px$/.exec(value);
  return m ? Number(m[1]) : Number.NaN;
};
/**
 * A length as the page gives it, in px: "12px", "-2px", or "calc(50% + 14px)" with terms in px and in % of `whole`.
 * NaN where it is none of these.
 */
const length = (value: string, whole: number): number => {
  const inner = /^calc\((.*)\)$/.exec(value)?.[1] ?? value;
  const terms = inner.replace(/\s+([+-])\s+/g, " $1").trim().split(" ");
  let sum = 0;
  for (const t of terms) {
    const m = /^([+-]?\d+(?:\.\d+)?)(px|%)$/.exec(t);
    if (!m) return Number.NaN;
    sum += m[2] === "%" ? (Number(m[1]) / 100) * whole : Number(m[1]);
  }
  return terms.length > 0 ? sum : Number.NaN;
};
/** The height a line of the row is given: its `height`, or else its `line-height`, in px. */
const lineHeight = (block: string): number => {
  const h = px(prop(block, "height"));
  return Number.isNaN(h) ? px(prop(block, "line-height")) : h;
};
const gapOf = (block: string): number => px(prop(block, "gap"));
/** Equal, and a number: NaN is equal to NaN for strictEqual, and a length the page does not give must fail. */
const same = (actual: number, expected: number, what: string): void => {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected), `${what}: ${actual} and ${expected} are numbers`);
  assert.equal(actual, expected, what);
};

// The row's two lines of text and the gap between them; the icon's box and the icon in it.
const line1 = lineHeight(rule(".line1"));
const line2 = lineHeight(rule(".says"));
const bodyGap = gapOf(rule(".row .body"));
const state = rule(".state");
const stateHeight = px(prop(state, "height"));
const stateWidth = px(prop(state, "width"));
const svgHeight = px(prop(rule(".state svg"), "height"));

test("the icon's box no longer stretches over the whole row: it is placed at the row's top, in every theme and open", () => {
  assert.equal(prop(state, "align-self"), "flex-start");
  assert.doesNotMatch(state, /stretch/);
  // An open row keeps the box as it is: its own rule only places the guide line.
  assert.doesNotMatch(rule(".row.open .state"), /align-self|height/);
  // No theme moves it: the light, the dark and the high-contrast themes share the one rule.
  assert.doesNotMatch(html, /vscode-(?:light|dark|high-contrast)[^{]*\.state/);
});

test("the icon's box is as high as the two lines of text: line 1, the gap between the lines, line 2", () => {
  // Each line is given a height in px, so that the box can be the height of the two together.
  assert.ok(line1 > 0, `line 1 has a height in px: ${rule(".line1")}`);
  assert.ok(line2 > 0, `line 2 has a height in px: ${rule(".says")}`);
  assert.equal(bodyGap, 2);
  same(stateHeight, line1 + bodyGap + line2, "the box's height");
});

test("in a row with the gear line, the icon's centre is midway between the name and the state line", () => {
  // The box starts where the text starts (both at the row's top), so its centre is half its height down from there.
  assert.equal(prop(rule(".row"), "align-items"), "flex-start");
  assert.doesNotMatch(state, /margin|padding/);
  const centre = stateHeight / 2;
  // Between the foot of line 1 and the top of line 2: the icon is centred on the two lines, not beside either alone.
  assert.ok(centre >= line1 && centre <= line1 + bodyGap, `centre ${centre}, line 1 ends ${line1}, line 2 starts ${line1 + bodyGap}`);
  // Line 3 plays no part: the box's height holds no part of it.
  assert.ok(stateHeight < line1 + bodyGap + line2 + bodyGap + lineHeightOf3(), "the box ends above line 3");
});

/** The height of line 3, the gear's line: its `height`, or else its `min-height`, in px. */
function lineHeightOf3(): number {
  const block = rule(".line3");
  const h = px(prop(block, "height"));
  return Number.isNaN(h) ? px(prop(block, "min-height")) : h;
}

test("a row with no third line looks as it does now: the icon centred in a box as high as its two lines, as wide as before", () => {
  // Stretched over a row of two lines, the box was line 1, the gap and line 2 high: it is that high still.
  same(stateHeight, line1 + bodyGap + line2, "the box's height");
  // The icon fits its box, and is centred in it, across and down, as before.
  assert.ok(stateHeight >= svgHeight, `box ${stateHeight}px, icon ${svgHeight}px`);
  assert.equal(svgHeight, 22);
  assert.equal(stateWidth, 32);
  assert.equal(prop(state, "display"), "inline-flex");
  assert.equal(prop(state, "align-items"), "center");
  assert.equal(prop(state, "justify-content"), "center");
});

test("the guide line of an open row starts from the icon's new centre, as far below it as before", () => {
  const under = rule(".row.open .state::after");
  // Before, it started 14 px below the icon's centre: half the 22 px icon and 3 px of room.
  const top = length(prop(under, "top"), stateHeight);
  same(top, stateHeight / 2 + svgHeight / 2 + 3, "the guide line's top");
  // It stays centred across under the icon.
  same(length(prop(under, "left"), stateWidth), stateWidth / 2 - 1, "the guide line's left");
});

test("the guide line of an open row still runs down past the gear line, to the fold-out's guide line, with no break", () => {
  const under = rule(".row.open .state::after");
  // The box now ends at the foot of line 2; the line goes on past the gap, line 3 and the fold-out's top margin.
  const marginTop = px(prop(rule(".out.inplace"), "margin-top"));
  const foldOutTop = line1 + bodyGap + line2 + bodyGap + lineHeightOf3() + marginTop;
  const end = stateHeight - length(prop(under, "bottom"), stateHeight);
  same(end, foldOutTop, "where the guide line under the icon ends");
  // And the fold-out's guide line starts at its own top.
  assert.match(rule(".out.inplace::before"), /top: 0;/);
});

test("the count badge keeps its place on the icon: 17 px above its centre and 2 px right of it", () => {
  const count = rule(".state .count");
  assert.equal(prop(count, "position"), "absolute");
  same(length(prop(count, "top"), stateHeight) - stateHeight / 2, -17, "the badge's top from the icon's centre");
  same(length(prop(count, "left"), stateWidth) - stateWidth / 2, 2, "the badge's left from the icon's centre");
});
