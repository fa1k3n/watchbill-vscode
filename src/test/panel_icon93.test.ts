import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// #93: a job's state icon is centred on its two lines of text, the name and the state, as VS Code's own lists place an
// item's icon beside its name and description, the actions apart. It no longer stretches over the gear's line. The
// guide line of an open row starts from the icon's new centre, and the count badge keeps its place on the icon.
//
// The made-up page of node:vm lays nothing out, so these tests read the page's own rules and do the arithmetic, as #61
// and #67 did. The two lines are as high as the font they hold (PR #94, f3): each length is worked out at VS Code's
// font size, 13 px, where nothing moves from what was built before, and at larger sizes, where nothing is cropped.

const html = panelHtml("n", "x:");
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};
/** A property of a rule, or "" where the rule has none. */
const prop = (block: string, property: string): string =>
  new RegExp(`(?:^|[ ;])${property}: ([^;]+);`).exec(block)?.[1]?.trim() ?? "";

/** VS Code's font size in the webview, and larger ones a person may set (or a CJK font may need). */
const SIZES = [13, 16, 20];

/**
 * A length as the page gives it, in px, at a font size: "12px", "-2px", "calc(50% + 14px)", "var(--line)", or a calc of
 * these with + - * / and brackets. `var(--vscode-font-size)` is the font size; `var(--line)` is the row's own `--line`;
 * a % is of `whole`. NaN where it is anything else, so that each test that needs it fails alone.
 */
const length = (value: string, font: number, whole = 0): number => {
  let text = value;
  for (let i = 0; i < 5 && /var\(/.test(text); i++) {
    text = text
      .replace(/var\(--vscode-font-size(?:, *[^)]*)?\)/g, `${font}px`)
      .replace(/var\(--line\)/g, `(${prop(rule(".row"), "--line") || "x"})`);
  }
  const tokens = text.replace(/calc\(/g, "(").match(/\d+(?:\.\d+)?(?:px|%)?|[-+*/()]|\S/g) ?? [];
  let at = 0;
  const peek = (): string | undefined => tokens[at];
  const atom = (): number => {
    const t = tokens[at++];
    if (t === "(") {
      const v = sum();
      return tokens[at++] === ")" ? v : Number.NaN;
    }
    if (t === "-") return -atom();
    const m = t === undefined ? null : /^(\d+(?:\.\d+)?)(px|%)?$/.exec(t);
    if (!m) return Number.NaN;
    return m[2] === "%" ? (Number(m[1]) / 100) * whole : Number(m[1]);
  };
  const product = (): number => {
    let v = atom();
    while (peek() === "*" || peek() === "/") v = tokens[at++] === "*" ? v * atom() : v / atom();
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (peek() === "+" || peek() === "-") v = tokens[at++] === "+" ? v + product() : v - product();
    return v;
  };
  const v = sum();
  return at === tokens.length && tokens.length > 0 ? v : Number.NaN;
};
/** Equal, and a number: a length the page does not give must fail. */
const same = (actual: number, expected: number, what: string): void => {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected), `${what}: ${actual} and ${expected} are numbers`);
  assert.ok(Math.abs(actual - expected) < 1e-9, `${what}: ${actual}, expected ${expected}`);
};

// The row's lines and its icon's box, at a font size.
const state = rule(".state");
const bodyGap = (font: number): number => length(prop(rule(".row .body"), "gap"), font);
const line1 = (font: number): number => length(prop(rule(".line1"), "height"), font);
const line2 = (font: number): number => length(prop(rule(".says"), "line-height"), font);
const stateHeight = (font: number): number => length(prop(state, "height"), font);
const stateWidth = (font: number): number => length(prop(state, "width"), font);
const svgHeight = (font: number): number => length(prop(rule(".state svg"), "height"), font);
/** Where line 3, the gear's line, starts: below line 1, line 2 and a gap after each. It is laid out by its content. */
const line3Top = (font: number): number => line1(font) + bodyGap(font) + line2(font) + bodyGap(font);

test("the icon's box no longer stretches over the whole row: it is placed at the row's top, in every theme and open", () => {
  assert.equal(prop(state, "align-self"), "flex-start");
  assert.doesNotMatch(state, /stretch/);
  // An open row keeps the box as it is: its own rule only places the guide line.
  assert.doesNotMatch(rule(".row.open .state"), /align-self|height/);
  // No theme moves it: the light, the dark and the high-contrast themes share the one rule.
  assert.doesNotMatch(html, /vscode-(?:light|dark|high-contrast)[^{]*\.state/);
});

test("the icon's box is as high as the two lines of text: line 1, the gap between the lines, line 2, at every font size", () => {
  for (const f of SIZES) {
    assert.equal(bodyGap(f), 2);
    same(stateHeight(f), line1(f) + bodyGap(f) + line2(f), `the box's height at ${f}px`);
  }
});

test("each of the two lines is the font size and 5 px high: at VS Code's 13 px nothing moves, 18 px and 18 px", () => {
  for (const f of SIZES) {
    same(line1(f), f + 5, `line 1 at ${f}px`);
    same(line2(f), f + 5, `line 2 at ${f}px`);
  }
  // As built before at 13 px: the lines 18 px each, the box 38 px, so that rows stay 72 px high.
  same(line1(13), 18, "line 1 at 13px");
  same(line2(13), 18, "line 2 at 13px");
  same(stateHeight(13), 38, "the box at 13px");
});

test("the text of each line is laid out in the line's own height, so that a larger font is not cropped", () => {
  // The name is one line as high as line 1; line 2 is one line of its own height. The age, in its smaller font, keeps
  // its own line and is centred on line 1.
  for (const f of SIZES) {
    same(length(prop(rule(".title"), "line-height"), f), line1(f), `the name's line height at ${f}px`);
  }
  // Neither the name nor line 2 is given a fixed height that the font would not move.
  assert.doesNotMatch(rule(".title"), /(?:^|[ ;])height:/);
  assert.doesNotMatch(rule(".says"), /(?:^|[ ;])height:/);
});

test("in a row with the gear line, the icon's centre is midway between the name and the state line", () => {
  // The box starts where the text starts (both at the row's top), so its centre is half its height down from there.
  assert.equal(prop(rule(".row"), "align-items"), "flex-start");
  assert.doesNotMatch(state, /margin|padding/);
  for (const f of SIZES) {
    const centre = stateHeight(f) / 2;
    // Between the foot of line 1 and the top of line 2: the icon is centred on the two lines, not beside either alone.
    assert.ok(centre >= line1(f) && centre <= line1(f) + bodyGap(f), `at ${f}px: centre ${centre}, line 1 ends ${line1(f)}`);
    // Line 3 plays no part: the box ends above it.
    assert.ok(stateHeight(f) < line3Top(f), `at ${f}px: the box ends above line 3`);
  }
});

// The issue's "a row with no third line looks as it does now": every job row draws line 3 (the gear is always there),
// so no such row is drawn. What this test keeps is what a row of two lines showed before: the icon at its size, in a
// box as wide as before, centred in it across and down (PR #94, f5).
test("the icon keeps its size and its box's width, and is centred in the box across and down, at every font size", () => {
  for (const f of SIZES) assert.ok(stateHeight(f) >= svgHeight(f), `at ${f}px: box ${stateHeight(f)}px, icon ${svgHeight(f)}px`);
  assert.equal(svgHeight(13), 22);
  assert.equal(stateWidth(13), 32);
  assert.equal(prop(state, "display"), "inline-flex");
  assert.equal(prop(state, "align-items"), "center");
  assert.equal(prop(state, "justify-content"), "center");
});

test("the guide line of an open row starts from the icon's new centre, as far below it as before", () => {
  const under = rule(".row.open .state::after");
  for (const f of SIZES) {
    // Before, it started 14 px below the icon's centre: half the 22 px icon and 3 px of room.
    same(length(prop(under, "top"), f, stateHeight(f)), stateHeight(f) / 2 + svgHeight(f) / 2 + 3, `its top at ${f}px`);
    // It stays centred across under the icon.
    same(length(prop(under, "left"), f, stateWidth(f)), stateWidth(f) / 2 - 1, `its left at ${f}px`);
  }
});

test("the guide line under the icon ends where line 3 starts, and holds no part of line 3's height", () => {
  const under = rule(".row.open .state::after");
  for (const f of SIZES) {
    const end = stateHeight(f) - length(prop(under, "bottom"), f, stateHeight(f));
    same(end, line3Top(f), `where the line under the icon ends at ${f}px`);
  }
});

// PR #94, f4: beside line 3 the guide line is drawn on the row's body, whose foot is line 3's foot. So it reaches the
// fold-out's guide line whatever height line 3 takes; no length of line 3 is written into it.
test("beside line 3 the guide line is drawn on the body, from line 3's top to the fold-out's top, whatever line 3's height", () => {
  assert.match(rule(".row.open .body"), /position: relative;/);
  const beside3 = rule(".row.open .body::before");
  assert.match(beside3, /content: "";/);
  assert.match(beside3, /position: absolute;/);
  // It starts where the line under the icon ends.
  for (const f of SIZES) same(length(prop(beside3, "top"), f), line3Top(f), `its top at ${f}px`);
  // It ends at the body's foot plus the fold-out's top margin: at the fold-out's top, where its own guide line starts.
  const marginTop = length(prop(rule(".out.inplace"), "margin-top"), 13);
  same(length(prop(beside3, "bottom"), 13), -marginTop, "its bottom");
  assert.match(rule(".out.inplace::before"), /top: 0;/);
  // The body ends at line 3's foot: nothing pads it, and line 3 is the last thing put in it.
  assert.doesNotMatch(rule(".row .body"), /padding|margin|height/);
  assert.match(html, /body\.append\(line3\);\n {8}row\.append\(body\);/);
  // On the same pixel as the rest of the guide line, 1 px and in its colour.
  same(length(prop(beside3, "left"), 13), length(prop(rule(".out.inplace::before"), "left"), 13), "its left, as the fold-out's guide line");
  same(length(prop(beside3, "width"), 13), 1, "its width");
  assert.match(beside3, /background: var\(--guide\);/);
});

test("the count badge keeps its place on the icon: 17 px above its centre and 2 px right of it", () => {
  const count = rule(".state .count");
  assert.equal(prop(count, "position"), "absolute");
  for (const f of SIZES) {
    same(length(prop(count, "top"), f, stateHeight(f)) - stateHeight(f) / 2, -17, `the badge's top from the centre at ${f}px`);
    same(length(prop(count, "left"), f, stateWidth(f)) - stateWidth(f) / 2, 2, `the badge's left from the centre at ${f}px`);
  }
});
