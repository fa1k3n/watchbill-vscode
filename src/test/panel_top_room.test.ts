import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";

// #71, the owner on 2026-12-04: whatever comes first in the panel has about 6 px of room above it, under VS Code's
// progress bar: the read line, the filter box, or the "Reading wb status." text. The room is the panel's, not the read line's.

const html = panelHtml("n", "x:");
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};
/** The four sides of a padding or margin: "4px 0 8px" is top 4, right 0, bottom 8, left 0. */
const sides = (block: string, prop: string): number[] => {
  const v = (new RegExp(`(?:^|[ ;])${prop}: ([^;]+);`).exec(block)?.[1] ?? "").split(" ").map((s) => Number(s.replace("px", "")));
  const [t, r = t, b = t, l = r] = v;
  return [t, r, b, l];
};

test("the panel has about 6 px of room at its top", () => {
  assert.deepEqual(sides(rule("body"), "padding"), [6, 8, 12, 8]);
});

test("the read line has no room of its own above it, and keeps its 4 px below", () => {
  assert.deepEqual(sides(rule(".read"), "margin"), [0, 0, 4, 0]);
});

test("the filter box has no room of its own above it", () => {
  assert.doesNotMatch(rule(".search"), /margin(-top)?: [1-9]/);
});

test("a line that comes first, as \"Reading wb status.\" or a refusal, has no room of its own above it", () => {
  assert.match(html, /const top = el\("div", "top"\);/);
  assert.match(rule(".top > .line"), /(?:^|[ ;])margin-top: 0;/);
});
