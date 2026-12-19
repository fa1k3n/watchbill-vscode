import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel, GROUP_KEYS, Panel, Row } from "../panel/model";
import { openPlans } from "../panel/takein";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #126: one group of plans, each plan's stage on its card, ▶ where wb names a role, the plan's name, and done plans
// behind a filter (the owner, 2026-12-14). "Plans" holds every plan wb read, sorted as before: what blocks first, then
// the longest wait. "Not read" stays a group of its own. Since #159 (the owner, 2026-12-19) Plans splits in two: an
// accepted plan with a round of the tester, the coder, the reviewer or the fixer is under In the flow, as are done plans. The stage is wb's word (STEPS and DONE in src/status.rs of
// watchbill). Every plan here is one of wb's example files at the commit test/golden/WATCHBILL names (wb 0.14.1,
// fa1k3n/watchbill#810), or made up from one where no example holds it.

const panelOf = (plans: Line[], showDone = false): Panel => buildPanel(parseStatus(together(plans)), 0, { showDone });
const rowsOf = (panel: Panel): Row[] => panel.groups.flatMap((g) => g.rows);
const rowOf = (plan: Line, showDone = false): Row => {
  const found = rowsOf(panelOf([plan], showDone)).find((r) => r.number === plan.number);
  assert.ok(found, `no row for ${plan.number}`);
  return found;
};

// The groups

test("#126, #159: the groups are Plans, In the flow, then Not read; Collapse All folds these three", () => {
  assert.deepEqual(GROUP_KEYS, ["plans", "in_the_flow", "not_read"]);
  const all = ["waiting_on_a_person", "plan_to_accept", "in_the_flow", "running", "waits", "no_file", "not_read"].map(planOf);
  assert.deepEqual(
    panelOf(all).groups.map((g) => [g.key, g.title]),
    [
      ["plans", "Plans"],
      ["in_the_flow", "In the flow"],
      ["not_read", "Not read"],
    ],
  );
});

test("#126, #159: Plans and In the flow hold every plan wb read; Not read only the plan it could not read", () => {
  const names = ["waiting_on_a_person", "needs_person_no_question", "plan_to_accept", "in_the_flow", "running", "waits", "no_next_role"];
  const panel = panelOf([...names.map(planOf), planOf("not_read")]);
  const read = panel.groups.filter((g) => g.key !== "not_read").flatMap((g) => g.rows);
  assert.equal(read.length, names.length);
  assert.deepEqual(panel.groups.find((g) => g.key === "not_read")!.rows.map((r) => r.number), ["7"]);
});

test("#126: Not read is shown only where a plan could not be read", () => {
  assert.deepEqual(panelOf([planOf("in_the_flow"), planOf("running")]).groups.map((g) => g.key), ["in_the_flow"]);
  assert.deepEqual(panelOf([planOf("not_read")]).groups.map((g) => g.key), ["not_read"]);
});

test("#126: no group is Waiting for you, Planned, Ready to start or Running", () => {
  const all = ["waiting_on_a_person", "plan_to_accept", "in_the_flow", "running", "named_by_its_job", "no_file", "stale"].map(planOf);
  const titles = panelOf(all).groups.map((g) => g.title);
  for (const gone of ["Waiting for you", "Planned", "Ready to start", "Running"]) {
    assert.ok(!titles.includes(gone), `${gone} is a group: ${titles.join(", ")}`);
  }
});

test("#126: Plans is sorted as before: what blocks first, then the longest wait, a plan with no wait last", () => {
  // Accepted plans with the planner's round alone, so under Plans since #159.
  const at = (iso: string) => [{ role: "planner", round: 1, model: null, ran: null, time: iso }];
  const accepted: Line = { ...planOf("in_the_flow"), stage: "accepted" };
  const plans: Line[] = [
    { ...accepted, number: "short", rounds: at("2026-12-14T09:00:00Z") },
    { ...accepted, number: "long", rounds: at("2026-12-13T09:00:00Z") },
    { ...accepted, number: "none", rounds: [] },
    { ...planOf("plan_to_accept"), number: "blocks", rounds: at("2026-12-14T10:00:00Z") },
  ];
  const panel = buildPanel(parseStatus(together(plans)), Date.parse("2026-12-14T12:00:00Z") / 1000);
  assert.deepEqual(panel.groups[0].rows.map((r) => r.number), ["blocks", "long", "short", "none"]);
});

// The stage on each card, in wb's words

test("#126: the stage on the card is wb's word: Planned, Accepted, Tested, Built, Reviewed, Fixed", () => {
  const words: [string, string][] = [
    ["planned", "Planned"],
    ["accepted", "Accepted"],
    ["tested", "Tested"],
    ["built", "Built"],
    ["reviewed", "Reviewed"],
    ["fixed", "Fixed"],
  ];
  for (const [stage, word] of words) {
    assert.equal(rowOf({ ...planOf("in_the_flow"), stage }).stage, word, stage);
  }
});

test("#126: the stage of each example of wb, on its card", () => {
  assert.equal(rowOf(planOf("plan_to_accept")).stage, "Planned");
  assert.equal(rowOf(planOf("waits")).stage, "Accepted");
  assert.equal(rowOf(planOf("in_the_flow")).stage, "Tested");
  assert.equal(rowOf(planOf("running")).stage, "Built");
  assert.equal(rowOf(planOf("review_findings_open")).stage, "Reviewed");
  assert.equal(rowOf(planOf("named")).stage, "Tested");
  assert.equal(rowOf(planOf("stale")).stage, "Planned");
});

test("#126: an open plan with no stage is Not planned", () => {
  assert.equal(planOf("no_file").stage, null);
  assert.equal(rowOf(planOf("no_file")).stage, "Not planned");
  // Open, as its move is the agents': no role follows, and it is not done.
  assert.equal(planOf("no_next_role").move, "agent");
  assert.equal(rowOf(planOf("no_next_role")).stage, "Not planned");
  assert.equal(rowOf(planOf("named_by_its_job")).stage, "Not planned");
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#126: a plan wb could not read shows no stage, as before", () => {
  assert.equal(rowOf(planOf("not_read")).stage, null);
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#126: the chip still says the move", () => {
  assert.equal(rowOf(planOf("plan_to_accept")).chip.text, "Accept the plan");
  assert.equal(rowOf(planOf("in_the_flow")).chip.text, "Next: coder");
  assert.equal(rowOf(planOf("running")).chip.text, "reviewer round 1 running");
  assert.equal(rowOf(planOf("no_file")).chip.text, "Look at it");
});

// ▶ on a card to look at, where wb names a role

test("#126: a plan with no file offers ▶ planner, as wb names the planner (no_file)", () => {
  const plan = planOf("no_file");
  assert.equal(plan.person_move, "look");
  assert.equal(plan.waits_for.role, "planner");
  const r = rowOf(plan);
  assert.deepEqual(r.action, { kind: "start", role: "planner" });
  assert.equal(r.foldOut.next, `wb start planner ${plan.number}`);
});

test("#126: a stale plan to look at offers ▶ planner (stale)", () => {
  const plan = planOf("stale");
  assert.equal(plan.person_move, "look");
  assert.equal(plan.waits_for.role, "planner");
  assert.deepEqual(rowOf(plan).action, { kind: "start", role: "planner" });
});

test("#126 done when: the planner's next round after a needs_person shows ▶ planner", () => {
  // As wb's man page has it: waits_for the planner with the reason needs_person, move person, person_move look.
  const plan: Line = {
    ...planOf("stale"),
    waits_for: { role: "planner", reason: "needs_person", name: null },
    rounds: [{ role: "planner", round: 1, model: null, ran: null, time: "2026-12-14T09:00:00Z" }],
  };
  assert.deepEqual(rowOf(plan).action, { kind: "start", role: "planner" });
});

// #157 changes it: a card to look at where wb names no role but the person has ▶, which opens the menu of roles.
test("#126: a card to look at where wb names no role but the person has ▶ that opens the menu of roles (#157)", () => {
  const plan: Line = { ...planOf("no_file"), waits_for: { role: "person", reason: "look", name: null } };
  assert.equal(rowOf(plan).action?.kind, "roles");
  assert.equal(rowOf(planOf("not_read")).action, null);
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#126: a card to look at with ▶ still says Needs you: look at it, and counts in Needs you", () => {
  const panel = panelOf([planOf("no_file")]);
  const r = rowsOf(panel)[0];
  assert.equal(r.says, "Needs you: look at it");
  assert.equal(r.category, "needs_you");
  assert.equal(panel.strip.find((s) => s.key === "needs_you")!.count, 1);
});

// The plan's name

test("#126: the card shows the plan's name where wb gives it", () => {
  assert.equal(rowOf(planOf("no_file")).title, "brakes");
  assert.equal(rowOf(planOf("named")).title, "ring-clear");
  assert.equal(rowOf(planOf("no_file")).name, "brakes");
});

test("#126: where wb gives no name, the card shows what it showed before", () => {
  assert.equal(planOf("in_the_flow").name, null);
  assert.equal(rowOf(planOf("in_the_flow")).title, "183");
  assert.equal(rowOf(planOf("in_the_flow")).name, null);
  const hashed: Line = { ...planOf("in_the_flow"), number: "90cc52365c04f7770f958b1517e28ff2aa333770", jobs: [{ name: "brake-pad", hash: "ab12" }] };
  assert.equal(rowOf(hashed).title, "brake-pad");
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#126: commands are still built from the number, not the name", () => {
  const plan: Line = { ...planOf("named"), number: "90cc52365c04f7770f958b1517e28ff2aa333770" };
  const r = rowOf(plan);
  assert.equal(r.number, plan.number);
  assert.equal(r.foldOut.next, `wb start coder ${plan.number}`);
});

// Done plans

// A guard: it passes before the change, and holds what #126 keeps.
test("#126: a done plan is hidden by default", () => {
  assert.equal(planOf("done").move, null);
  assert.deepEqual(panelOf([planOf("done")]).groups, []);
  assert.deepEqual(rowsOf(panelOf([planOf("in_the_flow"), planOf("done")])).map((r) => r.number), ["183"]);
});

test("#126 done when: with Show done plans on, a done plan is at the bottom, of In the flow since #159, with the stage Done and no action", () => {
  const panel = panelOf([planOf("done"), planOf("plan_to_accept"), planOf("in_the_flow"), planOf("not_read")], true);
  assert.deepEqual(panel.groups.map((g) => g.key), ["plans", "in_the_flow", "not_read"]);
  assert.deepEqual(panel.groups[0].rows.map((r) => r.number), ["184"]);
  const flow = panel.groups[1].rows;
  assert.deepEqual(flow.map((r) => r.number), ["183", "9"]);
  const done = flow[1];
  assert.equal(done.stage, "Done");
  assert.equal(done.action, null);
  assert.equal(done.category, "done");
  assert.equal(done.foldOut.next, null);
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#126: a done plan counts in no kind of the strip, and changes no count", () => {
  const without = panelOf([planOf("in_the_flow")], true).strip;
  const withDone = panelOf([planOf("in_the_flow"), planOf("done")], true).strip;
  assert.deepEqual(withDone, without);
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#126: where every plan is done and they are hidden, the panel says every plan is done, as before", () => {
  assert.deepEqual(panelOf([planOf("done")]).calm, ["All quiet.", "Every plan is done. Nothing runs and nothing needs you."]);
});

test("#126: done plans stay below the open ones whatever their wait", () => {
  const old: Line = { ...planOf("done"), number: "8", rounds: [{ role: "coder", round: 1, model: null, ran: null, time: "1990-01-01T00:00:00Z" }] };
  const panel = buildPanel(parseStatus(together([old, planOf("in_the_flow")])), Date.parse("2026-12-14T12:00:00Z") / 1000, { showDone: true });
  assert.deepEqual(panel.groups[0].rows.map((r) => r.number), ["183", "8"]);
});

test("#126: a done plan shown by Show done plans is not one of the open plans a job is added to", () => {
  const panel = panelOf([planOf("in_the_flow"), planOf("done")], true);
  assert.deepEqual(openPlans(panel), ["183"]);
});
