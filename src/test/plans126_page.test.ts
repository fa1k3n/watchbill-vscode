import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel, type Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { page, type Page } from "./page";

// #126, on the page (#66: its script run against a made-up page): one header Plans, then Not read; each card's stage in
// wb's words on line 3; ▶ and its ▾ on a card to look at where wb names a role; the plan's name on line 1; a done plan
// at the bottom with the stage Done and no action, where Show done plans is on.

const panelOf = (plans: Line[], showDone = false): Panel => buildPanel(parseStatus(together(plans)), 0, { showDone });

function shown(plans: Line[], showDone = false): Page {
  const p = page();
  p.post({ state: "shown", panel: panelOf(plans, showDone), watch: [] });
  return p;
}

const heads = (p: Page) => p.$$(".fold").map((e) => e.dataset.key);

test("#126, #159: the page draws the headers Plans, In the flow, then Not read, and no other", () => {
  const p = shown(["waiting_on_a_person", "plan_to_accept", "in_the_flow", "running", "not_read"].map(planOf));
  assert.deepEqual(heads(p), ["plans", "in_the_flow", "not_read"]);
  assert.ok(p.$$(".fold")[0].textContent.includes("Plans"), p.$$(".fold")[0].textContent);
});

test("#126, #159: Collapse All folds Plans, In the flow and Not read, and Expand All opens them", () => {
  const p = shown([planOf("in_the_flow"), planOf("not_read")]);
  p.post({ type: "fold", all: "collapse" });
  assert.equal(p.$$(".row").length, 0);
  assert.deepEqual(p.states.at(-1)?.folded.sort(), ["in_the_flow", "not_read", "plans"]);
  p.post({ type: "fold", all: "expand" });
  assert.equal(p.$$(".row").length, 2);
});

test("#126: line 3 of a card says the stage in wb's words", () => {
  const p = shown([planOf("in_the_flow"), planOf("no_file")]);
  assert.ok(p.row("183").querySelector(".where")!.textContent.startsWith("Tested"), p.row("183").querySelector(".where")!.textContent);
  assert.ok(p.row("<plan>").querySelector(".where")!.textContent.startsWith("Not planned"));
});

test("#126 done when: a plan with no file shows Not planned, ▶ planner with its ▾, and its name", () => {
  const p = shown([planOf("no_file")]);
  const row = p.row("<plan>");
  assert.equal(row.querySelector(".title")!.textContent, "brakes");
  assert.ok(row.querySelector(".where")!.textContent.includes("Not planned"));
  const play = row.querySelector(".play");
  assert.ok(play, "the card has ▶");
  assert.equal(play!.attrs["aria-label"], "Start planner");
  assert.ok(row.querySelector(".roles"), "the card has the ▾ of its split button");
  p.click(play!);
  assert.deepEqual(p.sent.at(-1), { type: "act", number: "<plan>" });
});

test("#126 done when: a plan to accept shows Planned and Accept; an accepted plan whose coder is next shows its stage and ▶ coder", () => {
  const accepted: Line = { ...planOf("in_the_flow"), number: "185", stage: "accepted" };
  const p = shown([planOf("plan_to_accept"), accepted]);
  const toAccept = p.row("184");
  assert.ok(toAccept.querySelector(".where")!.textContent.startsWith("Planned"));
  assert.equal(toAccept.querySelector(".check")!.attrs["aria-label"], "Accept");
  const next = p.row("185");
  assert.ok(next.querySelector(".where")!.textContent.startsWith("Accepted"));
  assert.equal(next.querySelector(".play")!.attrs["aria-label"], "Start coder");
});

test("#126 done when: with Show done plans on, a done plan is drawn last (in In the flow since #159) with Done and no action", () => {
  const p = shown([planOf("done"), planOf("in_the_flow")], true);
  const numbers = p.$$(".row").map((r) => r.dataset.number);
  assert.deepEqual(numbers, ["183", "9"]);
  const done = p.row("9");
  assert.ok(done.querySelector(".where")!.textContent.startsWith("Done"));
  assert.equal(done.querySelector(".play"), null);
  assert.equal(done.querySelector(".check"), null);
  assert.equal(done.querySelector(".reply"), null);
  assert.equal(JSON.parse(done.dataset.vscodeContext).action, "");
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#126: with Show done plans off, a done plan is not drawn", () => {
  const p = shown([planOf("done"), planOf("in_the_flow")]);
  assert.deepEqual(p.$$(".row").map((r) => r.dataset.number), ["183"]);
});
