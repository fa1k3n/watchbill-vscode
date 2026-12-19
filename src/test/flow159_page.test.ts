import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel, type Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { page, type Page } from "./page";

// #159, on the page (#66: its script run against a made-up page): the headers Plans, In the flow, then Not read, each
// with its name and the count; Collapse All folds the three; a done plan is drawn last, at the bottom of In the flow.

const panelOf = (plans: Line[], showDone = false): Panel => buildPanel(parseStatus(together(plans)), 0, { showDone });

function shown(plans: Line[], showDone = false): Page {
  const p = page();
  p.post({ state: "shown", panel: panelOf(plans, showDone), watch: [] });
  return p;
}

const heads = (p: Page) => p.$$(".fold").map((e) => e.dataset.key);

const accepted = (number: string): Line => ({
  ...planOf("in_the_flow"),
  number,
  stage: "accepted",
  waits_for: { role: "tester", reason: null, name: null },
  rounds: [],
});
const tested = (number: string): Line => ({ ...planOf("in_the_flow"), number });

test("#159: the page draws the headers Plans, In the flow, then Not read, each with its count", () => {
  const p = shown([tested("820"), tested("821"), accepted("826"), planOf("not_read")]);
  assert.deepEqual(heads(p), ["plans", "in_the_flow", "not_read"]);
  const flow = p.$$(".fold")[1];
  assert.ok(flow.textContent.includes("In the flow"), flow.textContent);
  assert.equal(flow.querySelector(".tally")!.textContent, "2");
  assert.equal(p.$$(".fold")[0].querySelector(".tally")!.textContent, "1");
});

test("#159 done when: Plans draws 826 and 823, In the flow 820, 821, 822 and 827", () => {
  const p = shown([tested("820"), tested("821"), tested("822"), accepted("823"), accepted("826"), tested("827")]);
  assert.deepEqual(heads(p), ["plans", "in_the_flow"]);
  const numbers = p.$$(".row").map((r) => r.dataset.number);
  assert.deepEqual(numbers.slice(0, 2).sort(), ["823", "826"]);
  assert.deepEqual(numbers.slice(2).sort(), ["820", "821", "822", "827"]);
});

test("#159: Collapse All folds Plans, In the flow and Not read, and Expand All opens them", () => {
  const p = shown([accepted("826"), tested("820"), planOf("not_read")]);
  p.post({ type: "fold", all: "collapse" });
  assert.equal(p.$$(".row").length, 0);
  assert.deepEqual(p.states.at(-1)?.folded.sort(), ["in_the_flow", "not_read", "plans"]);
  p.post({ type: "fold", all: "expand" });
  assert.equal(p.$$(".row").length, 3);
});

test("#159: In the flow folds alone, and Plans stays open", () => {
  const p = shown([accepted("826"), tested("820")]);
  p.click(p.$$(".fold")[1]);
  assert.deepEqual(p.$$(".row").map((r) => r.dataset.number), ["826"]);
});

test("#159: with Show done plans on, a done plan is drawn last, under In the flow", () => {
  const p = shown([planOf("done"), accepted("826"), tested("820")], true);
  assert.deepEqual(heads(p), ["plans", "in_the_flow"]);
  assert.deepEqual(p.$$(".row").map((r) => r.dataset.number), ["826", "820", "9"]);
});
