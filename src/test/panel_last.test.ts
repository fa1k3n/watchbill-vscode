import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";
import { buildPanel, Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";
import { NOW_SECONDS, page } from "./page";

// #64: the page shows the last reading at once with its age said quietly, and takes each new row as its line comes,
// without the list jumping: the selection, the open fold-outs, the scroll and the focus stay.
// #66: run by the shared made-up page (page.ts), as the other tests of the page.

const panelOf = (names: string[]): Panel => buildPanel(parseStatus(together(names.map(planOf))), 0);
const reading = (names: string[], readAt: number | null) => ({ state: "shown", panel: panelOf(names), watch: [], readAt });
const has = (cls: string, e: { classes(): string[] }) => e.classes().includes(cls);

test("the last reading is shown with its age, quiet, near the top", () => {
  const p = page();
  p.post(reading(["plan_to_accept"], NOW_SECONDS - 4 * 60 - 5));
  const age = p.$(".read");
  assert.equal(age.textContent, "read 4 min ago");
  assert.ok(age.dataset.at, "the age counts on the page's own clock, each minute");
  assert.ok(p.$(".top").children.includes(age), "near the top");
  assert.ok(p.row("184"), "the rows of the last reading are drawn at once");
});

test("the age is quiet: in the description colour (a style rule, so the source text)", () => {
  assert.match(panelHtml("n", "x:"), /\.read \{[^}]*color: var\(--vscode-descriptionForeground\)/);
});

test("a reading that is not the last reading has no age: it goes when the read ends", () => {
  const p = page();
  p.post(reading(["plan_to_accept"], NOW_SECONDS - 300));
  assert.equal(p.$$(".read").length, 1, "the age is drawn while the read runs");
  p.post(reading(["plan_to_accept"], null));
  assert.equal(p.$$(".read").length, 0);
});

test("as each line comes, the selection and the open fold-outs stay, and so does the scroll", () => {
  const p = page({ folded: [], open: ["3"] });
  p.post(reading(["plan_to_accept", "running"], 1));
  p.click(p.row("184"));
  p.doc.scrollingElement.scrollTop = 120;
  p.post(reading(["plan_to_accept", "running", "waiting_on_a_person"], 1));
  assert.ok(has("selected", p.row("184")));
  assert.ok(has("open", p.row("3")));
  assert.ok(p.row("176"), "the new row is added");
  assert.equal(p.doc.scrollingElement.scrollTop, 120);
});

test("as each line comes, the focus stays on the control of the row that had it", () => {
  const p = page();
  p.post(reading(["plan_to_accept", "running"], 1));
  const gear = p.row("3").querySelector(".gear")!;
  gear.focus();
  p.post(reading(["plan_to_accept", "running"], 1));
  const now = p.doc.activeElement;
  assert.notEqual(now, gear, "the row was drawn again");
  assert.ok(has("gear", now));
  assert.equal(now.closest(".row")?.dataset.number, "3");
  const accept = p.row("184").querySelector(".check")!;
  accept.focus();
  p.post(reading(["plan_to_accept", "running"], null));
  assert.ok(has("check", p.doc.activeElement));
  assert.equal(p.doc.activeElement.closest(".row")?.dataset.number, "184");
});
