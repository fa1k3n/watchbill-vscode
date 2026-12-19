import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel, GROUP_KEYS, Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #159 (the owner, 2026-12-19): the one group Plans of #126 splits by how far a plan has got. Plans holds a plan not
// accepted, or accepted with no round of the tester, the coder, the reviewer or the fixer yet; In the flow holds an
// accepted plan with at least one such round, running or ended (`stage`, `rounds[].role` and `running[].role` of
// `wb status --format json`). Not read stays as it is. The order in each group stays: what blocks first, then the
// longest wait. Show done plans adds the done plans at the bottom of In the flow. Every plan here is one of wb's example
// files at the commit test/golden/WATCHBILL names, or made up from one where no example holds it.

const panelOf = (plans: Line[], showDone = false, now = 0): Panel => buildPanel(parseStatus(together(plans)), now, { showDone });
const keys = (panel: Panel): string[] => panel.groups.map((g) => g.key);
const numbersIn = (panel: Panel, key: string): string[] => panel.groups.find((g) => g.key === key)?.rows.map((r) => r.number) ?? [];

const round = (role: string, n = 1, time = "2026-12-19T08:00:00Z") => ({ role, round: n, model: null, ran: null, time, end: "unknown", started: "person" });

/** An accepted plan, not started: the tester next, no round yet. */
const accepted = (number: string, rounds: Line[] = []): Line => ({
  ...planOf("in_the_flow"),
  number,
  stage: "accepted",
  waits_for: { role: "tester", reason: null, name: null },
  rounds,
});

/** A plan tested once: wb's example in_the_flow, its coder next. */
const tested = (number: string): Line => ({ ...planOf("in_the_flow"), number });

test("#159: the groups are Plans, In the flow, then Not read; Collapse All folds these three", () => {
  assert.deepEqual(GROUP_KEYS, ["plans", "in_the_flow", "not_read"]);
  const panel = panelOf([accepted("826"), tested("820"), planOf("not_read")]);
  assert.deepEqual(
    panel.groups.map((g) => [g.key, g.title]),
    [
      ["plans", "Plans"],
      ["in_the_flow", "In the flow"],
      ["not_read", "Not read"],
    ],
  );
});

test("#159 done when: with 826 and 823 accepted and not started, and 820, 821, 822, 827 tested, Plans holds 826 and 823 and In the flow the four", () => {
  const panel = panelOf([tested("820"), tested("821"), tested("822"), accepted("823"), accepted("826"), tested("827")]);
  assert.deepEqual(keys(panel), ["plans", "in_the_flow"]);
  assert.deepEqual(numbersIn(panel, "plans").sort(), ["823", "826"]);
  assert.deepEqual(numbersIn(panel, "in_the_flow").sort(), ["820", "821", "822", "827"]);
});

// A guard: it passes before the change, as every plan wb read was under Plans; it holds what stays there.
test("#159: a plan not accepted is under Plans: one to accept, one with no file, a stale one, one with no stage", () => {
  const panel = panelOf(["plan_to_accept", "no_file", "stale", "no_next_role", "named_by_its_job"].map(planOf));
  assert.deepEqual(keys(panel), ["plans"]);
  assert.equal(numbersIn(panel, "plans").length, 5);
});

// A guard: it passes before the change, as every plan wb read was under Plans; it holds what stays there.
test("#159: a plan not accepted stays under Plans whatever rounds it has", () => {
  const planned: Line = { ...planOf("plan_to_accept"), rounds: [round("planner"), round("tester")] };
  assert.deepEqual(keys(panelOf([planned])), ["plans"]);
});

// A guard: it passes before the change, as every plan wb read was under Plans; it holds what stays there.
test("#159: an accepted plan whose only round is the planner's is under Plans", () => {
  const panel = panelOf([accepted("826", [round("planner")])]);
  assert.deepEqual(keys(panel), ["plans"]);
});

// A guard: it passes before the change, as every plan wb read was under Plans; it holds what stays there.
test("#159: an accepted plan waiting on a person with no round yet is under Plans (waits)", () => {
  assert.equal(planOf("waits").stage, "accepted");
  assert.deepEqual(keys(panelOf([planOf("waits")])), ["plans"]);
});

test("#159: a round of the tester, the coder, the reviewer or the fixer puts an accepted plan in the flow", () => {
  for (const role of ["tester", "coder", "reviewer", "fixer"]) {
    const panel = panelOf([accepted("826", [round("planner"), round(role)])]);
    assert.deepEqual(keys(panel), ["in_the_flow"], role);
  }
});

test("#159: a round that runs counts, though rounds holds no round yet", () => {
  const running: Line = {
    ...accepted("826"),
    move: "agent",
    running: [{ role: "tester", round: 1, runner: null, since: 1700000000, quiet: null, done: false }],
  };
  assert.deepEqual(keys(panelOf([running])), ["in_the_flow"]);
});

// A guard: it passes before the change, as every plan wb read was under Plans; it holds what stays there.
test("#159: a planner's round that runs does not put a plan in the flow (session_done_waiting)", () => {
  const plan = planOf("session_done_waiting");
  assert.deepEqual(keys(panelOf([plan])), ["plans"]);
  const accepting: Line = { ...accepted("826"), running: [{ role: "planner", round: 2, runner: null, since: 1700000000, quiet: null, done: false }] };
  assert.deepEqual(keys(panelOf([accepting])), ["plans"]);
});

test("#159: wb's examples further on are in the flow: tested, built and running, reviewed, waiting on a person", () => {
  const names = ["in_the_flow", "running", "review_findings_open", "waiting_on_a_person", "needs_person_no_question", "named"];
  for (const name of names) {
    assert.deepEqual(keys(panelOf([planOf(name)])), ["in_the_flow"], name);
  }
});

test("#159: a plan does not leave In the flow as the move passes to the person", () => {
  const agents = planOf("in_the_flow");
  const person: Line = { ...agents, move: "person", person_move: "question", questions: [{ id: 1, text: "Which bus?" }] };
  assert.deepEqual(keys(panelOf([agents])), ["in_the_flow"]);
  assert.deepEqual(keys(panelOf([person])), ["in_the_flow"]);
});

test("#159: In the flow is sorted as Plans is: what blocks first, then the longest wait, a plan with no wait last", () => {
  const at = (number: string, iso: string, more: Line = {}): Line => ({ ...tested(number), rounds: [round("tester", 1, iso)], ...more });
  const plans: Line[] = [
    at("short", "2026-12-19T09:00:00Z"),
    at("long", "2026-12-18T09:00:00Z"),
    // A round that runs with no since has no wait known (#103).
    { ...tested("none"), running: [{ role: "coder", round: 1, runner: null, since: null, quiet: null, done: false }] },
    at("blocks", "2026-12-19T10:00:00Z", { move: "person", person_move: "question", questions: [{ id: 1, text: "?" }] }),
  ];
  const panel = panelOf(plans, false, Date.parse("2026-12-19T12:00:00Z") / 1000);
  assert.deepEqual(numbersIn(panel, "in_the_flow"), ["blocks", "long", "short", "none"]);
});

// A guard: it passes before the change, as every plan wb read was under Plans; it holds what stays there.
test("#159: Plans is sorted as before: what blocks first, then the longest wait", () => {
  const panel = panelOf([accepted("826"), planOf("plan_to_accept")]);
  assert.deepEqual(numbersIn(panel, "plans"), ["184", "826"]);
});

test("#159: Show done plans adds the done plans at the bottom of In the flow", () => {
  const old: Line = { ...planOf("done"), number: "8", rounds: [round("coder", 1, "1990-01-01T00:00:00Z")] };
  const panel = panelOf([old, tested("820"), accepted("826"), planOf("not_read")], true, Date.parse("2026-12-19T12:00:00Z") / 1000);
  assert.deepEqual(keys(panel), ["plans", "in_the_flow", "not_read"]);
  assert.deepEqual(numbersIn(panel, "plans"), ["826"]);
  assert.deepEqual(numbersIn(panel, "in_the_flow"), ["820", "8"]);
});

test("#159: a done plan with no round is at the bottom of In the flow too, not under Plans", () => {
  const done: Line = { ...planOf("done"), rounds: [] };
  const panel = panelOf([done, accepted("826")], true);
  assert.deepEqual(numbersIn(panel, "plans"), ["826"]);
  assert.deepEqual(numbersIn(panel, "in_the_flow"), ["9"]);
});

// A guard: it passes before the change, as every plan wb read was under Plans; it holds what stays there.
test("#159: with done plans hidden, In the flow is not shown where only done plans would be in it", () => {
  assert.deepEqual(keys(panelOf([planOf("done"), accepted("826")])), ["plans"]);
});

// A guard: it passes before the change, and holds what #159 keeps.
test("#159: Not read holds only the plan wb could not read, as before", () => {
  const unread: Line = { ...planOf("not_read"), rounds: [round("tester")] };
  const panel = panelOf([unread, tested("820")]);
  assert.deepEqual(numbersIn(panel, "not_read"), ["7"]);
  assert.ok(!numbersIn(panel, "in_the_flow").includes("7"));
});

// A guard: it passes before the change, and holds what #159 keeps.
test("#159: the strip counts as before, whatever the group", () => {
  const panel = panelOf([tested("820"), accepted("826"), planOf("plan_to_accept")]);
  assert.deepEqual(
    panel.strip.map((s) => [s.key, s.count]),
    [
      ["needs_you", 1],
      ["running", 0],
      ["not_started", 2],
      ["not_read", 0],
    ],
  );
});
