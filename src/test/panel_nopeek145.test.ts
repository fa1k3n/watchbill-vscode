import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";
import * as model from "../panel/model";
import { buildPanel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";
import { type El, page, type Page } from "./page";

// #145, the owner on 2026-12-18: the details that opened when the pointer rested on a card (#73) floated over the cards
// below and hid them. Resting the pointer on a card opens nothing; the chevron opens the same details in place. The
// tooltip of a name cut short, the tooltips of the buttons and a row's actions on hover (#140) stay.

const html = panelHtml("n", "x:");
const plan = { ...planOf("plan_to_accept"), number: "42-debounce", branch: "issue-42-debounce" };
const panel = buildPanel(parseStatus(together([plan])), 0);
const NUMBER = "42-debounce";
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};
const count = (e: El): number => 1 + e.children.reduce((n, c) => n + count(c), 0);

function shown(): Page {
  const p = page();
  p.post({ state: "shown", panel, watch: [] });
  assert.ok(p.row(NUMBER), "the row is drawn");
  return p;
}

test("resting the pointer on a card opens nothing, however long it rests", () => {
  const p = shown();
  const root: El = p.doc;
  const before = count(root);
  const sent = p.sent.length;
  p.hover(p.row(NUMBER));
  p.advance(500);
  p.advance(5000);
  assert.equal(p.$$(".peek").length, 0, "no popup of details");
  assert.equal(p.$$(".out").length, 0, "no details, in place or laid over the rows");
  assert.ok(!p.row(NUMBER).classes().includes("open"), "the row is not folded out");
  assert.equal(count(root), before, "nothing new is drawn");
  assert.equal(p.sent.length, sent, "nothing is asked of the extension");
  p.leave(p.row(NUMBER));
  assert.equal(count(root), before, "nor when the pointer leaves");
});

test("the chevron still opens the card's details in place, and the pointer resting on it adds nothing", () => {
  const p = shown();
  p.click(p.row(NUMBER).querySelector(".chevron")!);
  const out = p.row(NUMBER).querySelector(".out.inplace");
  assert.ok(out, "the details are in the row");
  assert.match(out.textContent, /accept/i);
  p.hover(p.row(NUMBER));
  p.advance(1000);
  assert.equal(p.$$(".out").length, 1, "only the details in place");
  assert.equal(p.$$(".peek").length, 0);
});

test("the page holds no hover fold-out: no element, no style, no timer of the pointer, no placing", () => {
  // The matches alone are compared, so that a failure names them and not the whole page.
  assert.deepEqual(html.match(/\w*peek\w*/gi) ?? [], [], "no peek, PEEK_* or peekTop");
  assert.deepEqual(html.match(/hoverTimer/g) ?? [], [], "no timer of the pointer");
  assert.deepEqual(html.match(/row\.onmouse\w+/g) ?? [], [], "no handler of the pointer on a row");
  assert.equal(rule(".out.peek"), "");
  assert.ok(!("peekTop" in model), "model.ts gives no placing of a hover");
  // What stays: a row's actions under the pointer (#140), as VS Code's lists show them, and the tooltip of a cut name.
  assert.notEqual(rule(".row:hover .tab, .row.selected .tab, .row:focus-within .tab"), "");
  assert.ok(html.includes('e.onmouseenter = () => { e.title = e.scrollWidth > e.clientWidth ? whole : ""; };'), "the tooltip of a cut name");
});
