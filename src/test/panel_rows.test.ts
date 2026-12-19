import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel, Row } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #61: a job's row as a row of the Extensions view, as the data the page draws. Three lines, an icon for the state,
// colour on the icon alone, and a fold-out. Every value is read from the example files of wb.

// The fold-out says a time as the person's clock has it; the tests read it on UTC's.
process.env.TZ = "UTC";

const rowOf = (plan: Line, now = 0): Row => {
  const panel = buildPanel(parseStatus(together([plan])), now);
  const found = panel.groups.flatMap((g) => g.rows).find((r) => r.number === plan.number);
  assert.ok(found, `no row for ${plan.number}`);
  return found;
};

test("line 2 says what the job waits for, in plain words", () => {
  assert.equal(rowOf(planOf("waiting_on_a_person")).says, "Needs you");
  assert.equal(rowOf({ ...planOf("waiting_on_a_person"), questions: ["a", "b"] }).says, "Needs you");
  assert.equal(rowOf(planOf("plan_to_accept")).says, "Needs you: accept the plan");
  assert.equal(rowOf(planOf("needs_person_no_question")).says, "Needs you: coder, round 1");
  assert.equal(rowOf({ ...planOf("needs_person_no_question"), needs_person: { role: "coder", round: null } }).says, "Needs you: coder");
  assert.equal(rowOf(planOf("running")).says, "Running: reviewer round 1 · since 11-14 22:13");
  assert.equal(rowOf(planOf("in_the_flow")).says, "Next: coder, not started");
  // #158: its answer is in (`answered` holds 56.coder.q3), and the question is named in people's words.
  assert.equal(rowOf(planOf("waits")).says, "Your answer to q3 is in");
  assert.equal(rowOf(planOf("named_by_its_job")).says, "Needs you: look at it");
  // #108: the words of move go (the owner, fa1k3n/watchbill#787): a card with no next role and no session says what holds.
  assert.equal(rowOf({ ...planOf("in_the_flow"), waits_for: null }).says, "No next role");
  assert.equal(rowOf({ ...planOf("in_the_flow"), waits_for: null }).chip.text, "No next role");
});

test("line 2 of a plan not read is Not read, then wb's own words", () => {
  const plan = planOf("not_read");
  assert.equal(rowOf(plan).says, `Not read: ${plan.not_read}`);
});

test("line 3 is the stage in wb's words (#126) alone (#155); the row keeps the branch for the filter; a plan not read has none", () => {
  const plan = planOf("running");
  const r = rowOf(plan);
  assert.equal(r.stage, "Built");
  assert.equal(r.branch, plan.branch);
  assert.ok(!("subtitle" in r), "no line under the name holds the branch");
  assert.equal(rowOf(planOf("not_read")).stage, null);
});

test("each state has its icon, in place of the badge of letters", () => {
  const icons: [string, string][] = [
    ["waiting_on_a_person", "question"],
    ["plan_to_accept", "accept"],
    ["needs_person_no_question", "person"],
    ["named_by_its_job", "look"],
    ["running", "running"],
    ["in_the_flow", "ready"],
    ["waits", "waits"],
    ["not_read", "unread"],
  ];
  for (const [name, icon] of icons) {
    assert.equal(rowOf(planOf(name)).icon, icon, name);
  }
  // A role next before the plan is accepted is not started, and not green (#150).
  assert.equal(rowOf({ ...planOf("in_the_flow"), stage: "planned" }).icon, "next");
});

test("colour is only for what needs the person (amber), what is not read (red) and an accepted plan ready to go on (green, #150)", () => {
  for (const name of ["waiting_on_a_person", "plan_to_accept", "needs_person_no_question", "named_by_its_job"]) {
    assert.equal(rowOf(planOf(name)).tone, "needs", name);
  }
  assert.equal(rowOf(planOf("not_read")).tone, "unread");
  assert.equal(rowOf(planOf("in_the_flow")).tone, "ready");
  for (const name of ["running", "waits"]) {
    assert.equal(rowOf(planOf(name)).tone, null, name);
  }
});

test("the letters of wb status -s stay with the row, for its fold-out and its accessible name", () => {
  assert.equal(rowOf(planOf("plan_to_accept")).foldOut.letters, "PP");
  assert.equal(rowOf(planOf("waiting_on_a_person")).foldOut.letters, "BQ");
  assert.equal(rowOf(planOf("not_read")).foldOut.letters, "**");
});

test("the fold-out: the branch and the commits not pushed", () => {
  const plan: Line = { ...planOf("running"), unpushed: 2 };
  const { foldOut } = rowOf(plan);
  assert.equal(foldOut.branch, plan.branch);
  assert.equal(foldOut.unpushed, 2);
});

test("the fold-out: the jobs, each by the first 12 digits of its hash, whether or not it has a name (#103)", () => {
  const plan = planOf("named_by_its_job");
  assert.deepEqual(rowOf(plan).foldOut.jobs, ["568fb5ac1d29"]);
  assert.deepEqual(rowOf({ ...plan, jobs: [{ name: "brakes", hash: plan.jobs[0].hash }] }).foldOut.jobs, ["568fb5ac1d29"]);
  assert.deepEqual(rowOf(planOf("no_file")).foldOut.jobs, ["6890264c5344", "c39520cb0050"]);
  assert.deepEqual(rowOf(planOf("running")).foldOut.jobs, []);
});

test("the fold-out: the rounds by role, each role's last round, in the order the roles first came, as a list of parts (#67)", () => {
  const plan = planOf("running");
  assert.deepEqual(rowOf(plan).foldOut.rounds, ["tester 1", "coder 1"]);
  const more = {
    ...plan,
    rounds: [...plan.rounds, { role: "reviewer", round: 1, model: null, ran: null, time: "2000-01-02T00:00:00Z" }, { role: "coder", round: 2, model: null, ran: null, time: "2000-01-03T00:00:00Z" }],
  };
  assert.deepEqual(rowOf(more).foldOut.rounds, ["tester 1", "coder 2", "reviewer 1"]);
  assert.equal(rowOf(planOf("plan_to_accept")).foldOut.rounds, null);
});

test("the fold-out: the last session, its role, round, model and time, as a list of parts; a model wb does not give is left out (#67)", () => {
  const plan = planOf("needs_person_no_question");
  assert.deepEqual(rowOf(plan).foldOut.last, ["coder round 1", "01-01 00:00"]);
  const withModel = { ...plan, rounds: [{ ...plan.rounds[0], model: "claude-opus-5-5", time: "2026-11-27T10:37:00Z" }] };
  assert.deepEqual(rowOf(withModel).foldOut.last, ["coder round 1", "claude-opus-5-5", "11-27 10:37"]);
  assert.equal(rowOf(planOf("plan_to_accept")).foldOut.last, null);
});

test("the fold-out: the command of the next step is the one the row's action types; none where there is no action", () => {
  assert.equal(rowOf(planOf("plan_to_accept")).foldOut.next, "wb accept 184");
  assert.equal(rowOf(planOf("waiting_on_a_person")).foldOut.next, "wb answer 176");
  assert.equal(rowOf(planOf("in_the_flow")).foldOut.next, "wb start coder 183");
  assert.equal(rowOf(planOf("running")).foldOut.next, null);
});

test("the fold-out: the stage, and what the letters of wb status -s say, as wb's README says them", () => {
  const says = (plan: Line) => rowOf(plan).foldOut.meaning;
  assert.equal(says(planOf("waiting_on_a_person")), "built, waits for your answer");
  assert.equal(says(planOf("plan_to_accept")), "planned, waits for your acceptance");
  assert.equal(says(planOf("needs_person_no_question")), "built, a session needs a person");
  assert.equal(says(planOf("named_by_its_job")), "a person must look at it");
  // #108: the words of move go: a role next is ready to start, a session runs, or no role is next.
  assert.equal(says(planOf("in_the_flow")), "tested, ready to start");
  assert.equal(says({ ...planOf("in_the_flow"), waits_for: null }), "tested, no next role");
  assert.equal(says(planOf("running")), "built, running");
  assert.equal(says(planOf("waits")), "accepted, an answer waits for a person");
  assert.equal(says(planOf("not_read")), "not read");
  assert.equal(rowOf(planOf("running")).foldOut.stage, "Built");
  assert.equal(rowOf(planOf("not_read")).foldOut.stage, null);
});
