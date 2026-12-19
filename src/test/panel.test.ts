import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel, filterRows, formatWait, Row, statusBar } from "../panel/model";
import { parseStatus } from "../wb/status";
import { example, Line, lastRoundSeconds, planOf, together } from "./golden";

// What the 0.1.0 panel shows (#1), as plain data taken from the parsed lines of `wb status --format json`.
// Every expected value is read from the example files of wb, at the commit test/golden/WATCHBILL names.

const panelOf = (text: string, now = 0) => buildPanel(parseStatus(text), now);
const rowsOf = (panel: ReturnType<typeof buildPanel>) => panel.groups.flatMap((g) => g.rows);
const row = (panel: ReturnType<typeof buildPanel>, number: string): Row => {
  const found = rowsOf(panel).find((r) => r.number === number);
  assert.ok(found, `no row for ${number}`);
  return found;
};

const all = ["in_the_flow", "needs_person_no_question", "not_read", "plan_to_accept", "running", "waiting_on_a_person", "waits"];
const allPlans = () => all.map(planOf);

test("the summary strip names four kinds, in order, and none for a resource: no field of wb holds one", () => {
  const { strip } = panelOf(example("nothing_to_do"));
  assert.deepEqual(
    strip.map((s) => [s.key, s.label, s.count]),
    [
      ["needs_you", "Needs you", 0],
      ["running", "Running", 0],
      ["not_started", "Not started", 0],
      ["not_read", "Not read", 0],
    ],
  );
});

test("a repository with no plan shows no group and no row", () => {
  const panel = panelOf(example("nothing_to_do"));
  assert.deepEqual(panel.groups, []);
});

test("the strip counts what needs the person (a question, a session that needs a person, a plan to accept), what runs, what is not started, what is not read", () => {
  const panel = panelOf(together(allPlans()));
  const counts = Object.fromEntries(panel.strip.map((s) => [s.key, s.count]));
  // 54 needs a person, 184 is to accept, 176 holds a question; 3 has a session; 183 waits for the coder; 7 is not read.
  assert.deepEqual(counts, { needs_you: 3, running: 1, not_started: 1, not_read: 1 });
});

test("the groups are Plans, In the flow, then what is not read (#159; one group Plans of #126, the four groups of #108 before)", () => {
  const panel = panelOf(together(allPlans()));
  assert.deepEqual(
    panel.groups.map((g) => [g.key, g.title]),
    [
      ["plans", "Plans"],
      ["in_the_flow", "In the flow"],
      ["not_read", "Not read"],
    ],
  );
  const numbers = (key: string) => panel.groups.find((g) => g.key === key)!.rows.map((r) => r.number).sort();
  assert.deepEqual(numbers("plans"), ["184", "56"]);
  assert.deepEqual(numbers("in_the_flow"), ["176", "183", "3", "54"]);
  // A plan wb could not read is in no other group, though its line says the person's move.
  assert.equal(planOf("not_read").move, "person");
  assert.deepEqual(numbers("not_read"), ["7"]);
});

test("a group with no plan is left out", () => {
  assert.deepEqual(panelOf(together([planOf("running")])).groups.map((g) => g.key), ["in_the_flow"]);
  assert.deepEqual(panelOf(together([planOf("plan_to_accept")])).groups.map((g) => g.key), ["plans"]);
});

test("each strip count is a filter: the rows of that kind, in the order shown", () => {
  const panel = panelOf(together(allPlans()));
  assert.deepEqual(filterRows(panel, "needs_you").map((r) => r.number).sort(), ["176", "184", "54"]);
  assert.deepEqual(filterRows(panel, "running").map((r) => r.number), ["3"]);
  assert.deepEqual(filterRows(panel, "not_started").map((r) => r.number), ["183"]);
  assert.deepEqual(filterRows(panel, "not_read").map((r) => r.number), ["7"]);
});

test("a question: the chip says what to do, and Answer is its action", () => {
  const plan = planOf("waiting_on_a_person");
  assert.equal(plan.questions.length, 1);
  const r = row(panelOf(together([plan])), plan.number);
  assert.equal(r.chip.text, "Answer 1 question");
  assert.equal(r.chip.blocks, true);
  assert.equal(r.category, "needs_you");
  assert.deepEqual(r.action, { kind: "answer" });
});

test("two questions are said in the plural", () => {
  const plan: Line = { ...planOf("waiting_on_a_person"), questions: ["176.coder.q1", "176.coder.q2"] };
  assert.equal(row(panelOf(together([plan])), plan.number).chip.text, "Answer 2 questions");
});

test("a plan to accept: the chip says Accept the plan, and Accept is its action", () => {
  const plan = planOf("plan_to_accept");
  const r = row(panelOf(together([plan])), plan.number);
  assert.equal(r.chip.text, "Accept the plan");
  assert.equal(r.chip.blocks, true);
  assert.equal(r.category, "needs_you");
  assert.deepEqual(r.action, { kind: "accept" });
});

test("a session that needs a person: the chip says who and which round, and ▶ opens the menu of roles (#157)", () => {
  const plan = planOf("needs_person_no_question");
  assert.deepEqual(plan.needs_person, { role: "coder", round: 1 });
  const r = row(panelOf(together([plan])), plan.number);
  assert.equal(r.chip.text, "Needs you: coder round 1");
  assert.equal(r.chip.blocks, true);
  assert.equal(r.category, "needs_you");
  assert.deepEqual(r.action, { kind: "roles" });
});

test("a plan that waits for an answer is the person's move but does not block, and says what it waits for", () => {
  const plan = planOf("waits");
  assert.equal(plan.waits_for.reason, "answer");
  const panel = panelOf(together([plan]));
  const r = row(panel, plan.number);
  // #158: its answer is in (`answered` holds the question); the card names the question and offers ▷ for the next round.
  assert.equal(r.chip.text, "Your answer to q3 is in");
  assert.equal(r.chip.blocks, false);
  assert.equal(r.category, "other");
  assert.deepEqual(r.action, { kind: "roles" });
  assert.equal(panel.strip.find((s) => s.key === "needs_you")!.count, 0);
  assert.equal(panel.groups[0].key, "plans");
});

test("a plan the person is to look at does not block, and is counted in Needs you (#46)", () => {
  const plan = planOf("named_by_its_job");
  assert.equal(plan.person_move, "look");
  const panel = panelOf(together([plan]));
  const r = row(panel, plan.number);
  assert.equal(panel.strip.find((s) => s.key === "needs_you")!.count, 1);
  assert.deepEqual(statusBar(panel).reasons, [`${plan.number} look at it`]);
  assert.equal(r.chip.text, "Look at it");
  assert.equal(r.chip.blocks, false);
  // From wb 0.14.1 wb names the planner for a plan with no file, and the card offers ▶ planner (#126).
  assert.deepEqual(r.action, { kind: "start", role: "planner" });
});

test("a plan of the person's move with a word the extension does not know is counted in no pill (#46)", () => {
  const plan: Line = { ...planOf("named_by_its_job"), person_move: "a_new_word" };
  const panel = panelOf(together([plan]));
  assert.equal(row(panel, plan.number).category, "other");
  assert.equal(panel.strip.find((s) => s.key === "needs_you")!.count, 0);
});

test("a plan that waits for an agent's role, with none running: a quiet chip, and Start <role> as its action", () => {
  const plan = planOf("in_the_flow");
  assert.equal(plan.waits_for.role, "coder");
  const r = row(panelOf(together([plan])), plan.number);
  assert.equal(r.chip.text, "Next: coder");
  assert.equal(r.chip.blocks, false);
  assert.equal(r.category, "not_started");
  assert.deepEqual(r.action, { kind: "start", role: "coder" });
});

test("a plan with a session running: the chip says which round of which role runs, and no Start is offered", () => {
  const plan = planOf("running");
  const [session] = plan.running;
  assert.equal(plan.waits_for.role, "reviewer");
  const r = row(panelOf(together([plan])), plan.number);
  assert.equal(r.chip.text, `${session.role} round ${session.round} running`);
  assert.equal(r.chip.blocks, false);
  assert.equal(r.category, "running");
  assert.equal(r.action, null);
});

test("a plan wb could not read: the chip is Not read, and the reason is wb's own words", () => {
  const plan = planOf("not_read");
  const r = row(panelOf(together([plan])), plan.number);
  assert.equal(r.chip.text, "Not read");
  assert.equal(r.detail, plan.not_read);
  assert.equal(r.category, "not_read");
  assert.equal(r.action, null);
});

test("how long a plan has waited is counted from the time of its last round", () => {
  const plan = planOf("in_the_flow");
  const now = lastRoundSeconds(plan) + 3 * 3600 + 5 * 60;
  assert.equal(row(panelOf(together([plan]), now), plan.number).waited, "3h 5m");
});

test("how long a running session has run is counted from its since", () => {
  const plan = planOf("running");
  const now = plan.running[0].since + 17 * 60 + 30;
  assert.equal(row(panelOf(together([plan]), now), plan.number).waited, "17m");
});

test("no wait is shown where no round has a time: a plan to accept has none, and nothing is made up", () => {
  const plan = planOf("plan_to_accept");
  assert.deepEqual(plan.rounds, []);
  assert.equal(row(panelOf(together([plan]), 1e9), plan.number).waited, null);
});

test("a wait is said in minutes, then hours and minutes, then days and hours", () => {
  assert.equal(formatWait(0), "<1m");
  assert.equal(formatWait(59), "<1m");
  assert.equal(formatWait(60), "1m");
  assert.equal(formatWait(59 * 60 + 59), "59m");
  assert.equal(formatWait(3600), "1h 0m");
  assert.equal(formatWait(3 * 3600 + 5 * 60), "3h 5m");
  assert.equal(formatWait(24 * 3600), "1d 0h");
  assert.equal(formatWait(2 * 86400 + 7 * 3600 + 59 * 60), "2d 7h");
  assert.equal(formatWait(-5), "<1m");
});

test("in a group the jobs that block come first, then the longest wait; a plan with no known wait comes last of its kind", () => {
  const now = 1_000_000_000;
  const at = (plan: Line, secondsAgo: number) => ({
    ...plan,
    rounds: [{ ...plan.rounds[0], time: new Date((now - secondsAgo) * 1000).toISOString().replace(".000Z", "Z") }],
  });
  const question = at(planOf("waiting_on_a_person"), 600); // 176, 10 minutes
  const needs = at(planOf("needs_person_no_question"), 3 * 3600); // 54, 3 hours
  // A plan to accept stands under Planned since #108: a session that needs a person, with no round, has no wait known.
  const accept = { ...planOf("needs_person_no_question"), number: "55", rounds: [] }; // 55, no wait known
  const waits = { ...at(planOf("in_the_flow"), 0), number: "56", move: "person", person_move: "waits", waits_for: planOf("waits").waits_for };
  const later = at(planOf("waiting_on_a_person"), 0); // 176 again, as a second question
  const panel = panelOf(together([waits, accept, question, needs, { ...later, number: "177" }]), now);
  // 55, accepted with no round yet, is under Plans since #159; the others are in the flow.
  const numbers = (key: string) => panel.groups.find((g) => g.key === key)!.rows.map((r) => r.number);
  assert.deepEqual(numbers("in_the_flow"), ["54", "176", "177", "56"]);
  assert.deepEqual(numbers("plans"), ["55"]);
});

test("a plan named for itself shows its name, and keeps its branch for the filter and the details (#155)", () => {
  const plan = planOf("in_the_flow");
  const r = row(panelOf(together([plan])), plan.number);
  assert.equal(r.title, "183");
  assert.equal(r.branch, plan.branch);
});

test("a plan named by its hash (7 or more hex digits alone) shows its first job's name", () => {
  // The example file scrubs the plan's name to <plan>; the name is put back as a hash, which wb plan refuses as a name.
  // Since fa1k3n/watchbill 10b1871 the example's job has no name, so one is given here.
  const base = planOf("named_by_its_job");
  const plan: Line = { ...base, number: "568fb5a", jobs: [{ name: "brakes", hash: base.jobs[0].hash }] };
  assert.equal(row(panelOf(together([plan])), plan.number).title, "brakes");
});

test("a plan named by its hash whose first job has no name, or that lists no job, shows the hash it is named by", () => {
  const base = planOf("named_by_its_job");
  const noName = { ...base, number: "568fb5ac1d29", jobs: [{ name: null, hash: base.jobs[0].hash }] };
  assert.equal(row(panelOf(together([noName])), noName.number).title, "568fb5ac1d29");
  const noJob = { ...base, number: "568fb5ac1d29", jobs: [] };
  assert.equal(row(panelOf(together([noJob])), noJob.number).title, "568fb5ac1d29");
});

test("a name that is not a hash is kept though its plan lists jobs: a name given at wb plan, a short number, a word", () => {
  const base = planOf("named_by_its_job");
  for (const number of ["brakes", "183", "abc123", "plan-1234567"]) {
    const plan = { ...base, number };
    assert.equal(row(panelOf(together([plan])), number).title, number);
  }
});

test("the first job's name is the first one in the plan's order, not the first with a name", () => {
  const base = planOf("named_by_its_job");
  const plan = { ...base, number: "568fb5a", jobs: [{ name: null, hash: "a".repeat(40) }, ...base.jobs] };
  assert.equal(row(panelOf(together([plan])), plan.number).title, "568fb5a");
});

test("the line of a job's ref wb cannot read is not a row of this panel", () => {
  // job_not_planned.json went from wb's example files with wb add (fa1k3n/watchbill#655).
  for (const name of ["job_ref_not_read"]) {
    const panel = panelOf(example(name));
    assert.deepEqual(panel.groups, [], name);
    assert.deepEqual(
      panel.strip.map((s) => s.count),
      [0, 0, 0, 0],
      name,
    );
  }
});

test("the status bar says how many need the person, with the reasons beside it, in the order of the panel", () => {
  const now = 1_000_000_000;
  const question = { ...planOf("waiting_on_a_person"), rounds: [{ role: "coder", round: 1, model: null, ran: null, time: new Date((now - 60) * 1000).toISOString().replace(".000Z", "Z") }] };
  const accept = planOf("plan_to_accept");
  const bar = statusBar(panelOf(together([accept, question]), now));
  assert.equal(bar.text, "wb: 2 need you");
  // The plan to accept is under Plans, above the plan in the flow that waits for an answer (#159).
  assert.deepEqual(bar.reasons, ["184 accept", "176 answer"]);
  assert.equal(bar.attention, true);
});

test("the status bar names the reason of a session that needs a person", () => {
  const bar = statusBar(panelOf(together([planOf("needs_person_no_question")])));
  assert.equal(bar.text, "wb: 1 needs you");
  assert.deepEqual(bar.reasons, ["54 needs you"]);
});

test("the status bar, with nothing that needs the person, says so and asks for nothing", () => {
  for (const plans of [[], [planOf("running"), planOf("in_the_flow")]]) {
    const bar = statusBar(panelOf(together(plans)));
    assert.equal(bar.text, "wb: nothing needs you");
    assert.deepEqual(bar.reasons, []);
    assert.equal(bar.attention, false);
  }
});
