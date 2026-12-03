import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel, Row } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #61: a job's row as a row of the Extensions view, as the data the page draws. Three lines, an icon for the state,
// colour on the icon alone, and a hover card. Every value is read from the example files of wb.

// The hover card says a time as the person's clock has it; the tests read it on UTC's.
process.env.TZ = "UTC";

const rowOf = (plan: Line, now = 0): Row => {
  const panel = buildPanel(parseStatus(together([plan])), now);
  const found = panel.groups.flatMap((g) => g.rows).find((r) => r.number === plan.number);
  assert.ok(found, `no row for ${plan.number}`);
  return found;
};

test("line 2 says what the job waits for, in plain words", () => {
  assert.equal(rowOf(planOf("waiting_on_a_person")).says, "Needs you: answer 1 question");
  assert.equal(rowOf({ ...planOf("waiting_on_a_person"), questions: ["a", "b"] }).says, "Needs you: answer 2 questions");
  assert.equal(rowOf(planOf("plan_to_accept")).says, "Needs you: accept the plan");
  assert.equal(rowOf(planOf("needs_a_person")).says, "Needs you: coder, round 1");
  assert.equal(rowOf({ ...planOf("needs_a_person"), needs_person: { role: "coder", round: null } }).says, "Needs you: coder");
  assert.equal(rowOf(planOf("running")).says, "Running: reviewer, round 1");
  assert.equal(rowOf(planOf("in_the_flow")).says, "Next: coder, not started");
  assert.equal(rowOf(planOf("waits")).says, "Waits for answer 56.coder.q3");
  assert.equal(rowOf(planOf("named_by_its_job")).says, "Needs you: look at it");
  assert.equal(rowOf({ ...planOf("in_the_flow"), waits_for: null }).says, "Agents' move");
});

test("line 2 of a plan not read is Not read, then wb's own words", () => {
  const plan = planOf("not_read");
  assert.equal(rowOf(plan).says, `Not read: ${plan.not_read}`);
});

test("line 3 is the stage as wb names it, and the branch; a plan with no stage has none", () => {
  const plan = planOf("running");
  const r = rowOf(plan);
  assert.equal(r.stage, "built");
  assert.equal(r.subtitle, plan.branch);
  assert.equal(rowOf(planOf("not_read")).stage, null);
});

test("each state has its icon, in place of the badge of letters", () => {
  const icons: [string, string][] = [
    ["waiting_on_a_person", "question"],
    ["plan_to_accept", "accept"],
    ["needs_a_person", "person"],
    ["named_by_its_job", "look"],
    ["running", "running"],
    ["in_the_flow", "next"],
    ["waits", "waits"],
    ["not_read", "unread"],
  ];
  for (const [name, icon] of icons) {
    assert.equal(rowOf(planOf(name)).icon, icon, name);
  }
});

test("colour is only for what needs the person (amber) and what is not read (red)", () => {
  for (const name of ["waiting_on_a_person", "plan_to_accept", "needs_a_person", "named_by_its_job"]) {
    assert.equal(rowOf(planOf(name)).tone, "needs", name);
  }
  assert.equal(rowOf(planOf("not_read")).tone, "unread");
  for (const name of ["running", "in_the_flow", "waits"]) {
    assert.equal(rowOf(planOf(name)).tone, null, name);
  }
});

test("the letters of wb status -s stay with the row, for its hover card and its accessible name", () => {
  assert.equal(rowOf(planOf("plan_to_accept")).card.letters, "PP");
  assert.equal(rowOf(planOf("waiting_on_a_person")).card.letters, "BQ");
  assert.equal(rowOf(planOf("not_read")).card.letters, "**");
});

test("the hover card: the branch and the commits not pushed", () => {
  const plan: Line = { ...planOf("running"), unpushed: 2 };
  const { card } = rowOf(plan);
  assert.equal(card.branch, plan.branch);
  assert.equal(card.unpushed, 2);
});

test("the hover card: the jobs, each with its name and its hash as wb gives them", () => {
  const plan = planOf("named_by_its_job");
  assert.deepEqual(rowOf(plan).card.jobs, [{ name: "brakes", hash: plan.jobs[0].hash }]);
  assert.deepEqual(rowOf(planOf("running")).card.jobs, []);
});

test("the hover card: the rounds by role, each role's last round, in the order the roles first came", () => {
  const plan = planOf("running");
  assert.equal(rowOf(plan).card.rounds, "tester 1 · coder 1");
  const more = {
    ...plan,
    rounds: [...plan.rounds, { role: "reviewer", round: 1, model: null, ran: null, time: "2000-01-02T00:00:00Z" }, { role: "coder", round: 2, model: null, ran: null, time: "2000-01-03T00:00:00Z" }],
  };
  assert.equal(rowOf(more).card.rounds, "tester 1 · coder 2 · reviewer 1");
  assert.equal(rowOf(planOf("plan_to_accept")).card.rounds, null);
});

test("the hover card: the last session, its role, round, model and time; a model wb does not give is left out", () => {
  const plan = planOf("needs_a_person");
  assert.equal(rowOf(plan).card.last, "coder round 1 · 01-01 00:00");
  const withModel = { ...plan, rounds: [{ ...plan.rounds[0], model: "claude-opus-5-5", time: "2026-11-27T10:37:00Z" }] };
  assert.equal(rowOf(withModel).card.last, "coder round 1 · claude-opus-5-5 · 11-27 10:37");
  assert.equal(rowOf(planOf("plan_to_accept")).card.last, null);
});

test("the hover card: what it waits for is line 2, whole", () => {
  const plan = planOf("not_read");
  assert.equal(rowOf(plan).card.waits, `Not read: ${plan.not_read}`);
});

test("the hover card: the command of the next step is the one the row's action types; none where there is no action", () => {
  assert.equal(rowOf(planOf("plan_to_accept")).card.next, "wb accept 184");
  assert.equal(rowOf(planOf("waiting_on_a_person")).card.next, "wb answer 176 --show");
  assert.equal(rowOf(planOf("in_the_flow")).card.next, "wb start coder 183");
  assert.equal(rowOf(planOf("running")).card.next, null);
});
