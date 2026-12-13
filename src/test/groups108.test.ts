import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { buildPanel, GROUP_KEYS, Panel } from "../panel/model";
import { panelHtml } from "../panel/html";
import { viewTitle } from "../wb/where";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { page } from "./page";

// #108: four groups, named for what holds, as `wb status` names them (fa1k3n/watchbill#787): Waiting for you, Planned,
// Ready to start, Running, then Not read. "Your move" and "Agents' move" go. Each is worked out from the fields the JSON
// gives today, with no new field (the owner, 2026-12-13): not_read first; a question, a needs_person, or a reason of
// waiting the extension does not know is Waiting for you; a session of the plan that runs is Running; the stage
// `planned`, or no stage while the plan is open (no file yet), is Planned; any other move of the person is Waiting for
// you; the agents' move, no session running, is Ready to start. The words of the panel change with it: "Plans" for
// "Jobs" (the owner's comment on #108).

const panelOf = (plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 0);
const groupOfRow = (panel: Panel, number: string) => panel.groups.find((g) => g.rows.some((r) => r.number === number))?.key;
const groupOfPlan = (plan: Line) => groupOfRow(panelOf([plan]), plan.number);

/** A made-up plan of brake-controller, from wb's example file of an agent's move, with the fields given. */
const brake = (patch: Line): Line => ({
  ...planOf("in_the_flow"),
  number: "brake-controller",
  branch: "issue-brake-controller",
  ...patch,
});

/** The plan of brake-controller just accepted: the tester is next, and no session runs. */
const accepted = (): Line =>
  brake({
    stage: "accepted",
    move: "agent",
    person_move: null,
    waits_for: { role: "tester", reason: null, name: null },
    rounds: [{ role: "planner", round: 1, model: null, ran: null, time: "2026-12-13T09:00:00Z" }],
    running: [],
  });

/** The same plan while the tester's session runs, as wb writes it then (WB-STATUS-371). */
const testerRuns = (): Line => ({
  ...accepted(),
  waits_for: { role: "tester", reason: null, name: null },
  running: [{ role: "tester", round: 1, runner: "claude", since: 1_765_616_400, quiet: null }],
});

// The groups and their order

test("#108: the groups are Waiting for you, Planned, Ready to start, Running and Not read, in that order", () => {
  assert.deepEqual(GROUP_KEYS, ["waiting", "planned", "ready", "running", "not_read"]);
  const all = ["waiting_on_a_person", "plan_to_accept", "in_the_flow", "running", "not_read"].map(planOf);
  assert.deepEqual(
    panelOf(all).groups.map((g) => [g.key, g.title]),
    [
      ["waiting", "Waiting for you"],
      ["planned", "Planned"],
      ["ready", "Ready to start"],
      ["running", "Running"],
      ["not_read", "Not read"],
    ],
  );
});

test("#108: no group is called Your move or Agents' move", () => {
  const all = ["waiting_on_a_person", "plan_to_accept", "needs_person_no_question", "waits", "in_the_flow", "running", "named_by_its_job", "not_read"].map(planOf);
  const titles = panelOf(all).groups.map((g) => g.title);
  assert.ok(!titles.includes("Your move"), titles.join(", "));
  assert.ok(!titles.includes("Agents' move"), titles.join(", "));
  assert.ok(!(GROUP_KEYS as string[]).includes("your_move"));
  assert.ok(!(GROUP_KEYS as string[]).includes("agents_move"));
});

test("#108: a group with no plan is left out, and the order holds for those shown", () => {
  assert.deepEqual(panelOf([planOf("running")]).groups.map((g) => g.key), ["running"]);
  assert.deepEqual(panelOf([planOf("running"), planOf("waits")]).groups.map((g) => g.key), ["waiting", "running"]);
  assert.deepEqual(panelOf([planOf("in_the_flow"), planOf("plan_to_accept")]).groups.map((g) => g.key), ["planned", "ready"]);
});

// Each of wb's example files, in its group

test("#108: a question open is Waiting for you", () => {
  assert.equal(planOf("waiting_on_a_person").person_move, "question");
  assert.equal(groupOfPlan(planOf("waiting_on_a_person")), "waiting");
});

test("#108: a session that needs a person is Waiting for you", () => {
  assert.equal(planOf("needs_person_no_question").person_move, "needs_person");
  assert.equal(groupOfPlan(planOf("needs_person_no_question")), "waiting");
});

test("#108: an answer that waits for a person is Waiting for you", () => {
  assert.equal(planOf("waits").person_move, "waits");
  assert.equal(groupOfPlan(planOf("waits")), "waiting");
});

// The owner, 2026-12-13 (the [session] Deviation on #108): a plan with no plan's file yet, its stage null while it is
// open, stands under Planned, as `wb status` puts "no file yet" there (fa1k3n/watchbill#787). Its card keeps what the
// fields give today: "Look at it".
test("#108: a plan with no file yet, to look at with no stage, is Planned, and its card still says look at it", () => {
  const plan = planOf("named_by_its_job");
  assert.equal(plan.person_move, "look");
  assert.equal(plan.stage, null);
  const panel = panelOf([plan]);
  assert.equal(groupOfRow(panel, plan.number), "planned");
  assert.equal(panel.groups[0].rows[0].says, "Needs you: look at it");
});

test("#108: an open plan with no stage and no next role is Planned", () => {
  const plan = planOf("no_next_role");
  assert.equal(plan.stage, null);
  assert.equal(plan.move, "agent");
  assert.equal(plan.waits_for, null);
  assert.equal(groupOfPlan(plan), "planned");
});

// A guard: it passes before the change, and keeps a plan that is done (no move) out of Planned, though its stage is null.
test("#108: a plan that is done, with no stage, is in no group", () => {
  assert.deepEqual(panelOf([planOf("done")]).groups, []);
});

test("#108: a plan whose stage is planned, to accept, is Planned, with its Accept", () => {
  const plan = planOf("plan_to_accept");
  assert.equal(plan.stage, "planned");
  assert.equal(plan.person_move, "accept");
  const panel = panelOf([plan]);
  assert.equal(groupOfRow(panel, plan.number), "planned");
  assert.deepEqual(panel.groups[0].rows[0].action, { kind: "accept" });
});

test("#108: the agents' move with no session running is Ready to start, with its start of waits_for.role", () => {
  const plan = planOf("in_the_flow");
  assert.equal(plan.move, "agent");
  assert.deepEqual(plan.running, []);
  const panel = panelOf([plan]);
  assert.equal(groupOfRow(panel, plan.number), "ready");
  assert.deepEqual(panel.groups[0].rows[0].action, { kind: "start", role: plan.waits_for.role });
});

test("#108: a plan with a session running is Running", () => {
  const plan = planOf("running");
  assert.equal(plan.running.length, 1);
  assert.equal(groupOfPlan(plan), "running");
});

test("#108: a plan wb could not read is Not read, though its line says the person's move", () => {
  const plan = planOf("not_read");
  assert.equal(plan.move, "person");
  assert.equal(groupOfPlan(plan), "not_read");
});

test("#108: a person's move for a reason the extension does not know is Waiting for you (#91)", () => {
  const plan: Line = { ...planOf("named_by_its_job"), number: "91", waits_for: { role: "person", reason: "a_reason_not_known", name: null } };
  assert.equal(groupOfPlan(plan), "waiting");
});

// The order of the rules, where two fields would say two groups

test("#108: a planned plan with a question open is Waiting for you, not Planned", () => {
  const plan = brake({
    stage: "planned",
    move: "person",
    person_move: "question",
    waits_for: { role: "person", reason: "question", name: "brake-controller.planner.q1" },
    questions: ["brake-controller.planner.q1"],
  });
  assert.equal(groupOfPlan(plan), "waiting");
});

test("#108: a planned plan whose planner needs a person is Waiting for you, not Planned", () => {
  const plan = brake({
    stage: "planned",
    move: "person",
    person_move: "needs_person",
    waits_for: { role: "person", reason: "needs_person", name: null },
    needs_person: { role: "planner", round: 1 },
  });
  assert.equal(groupOfPlan(plan), "waiting");
});

test("#108: a planned plan whose planner runs is Running, not Planned", () => {
  const plan = brake({
    stage: "planned",
    move: "agent",
    person_move: null,
    waits_for: { role: "planner", reason: null, name: null },
    running: [{ role: "planner", round: 2, runner: "claude", since: 1_765_616_400, quiet: null }],
  });
  assert.equal(groupOfPlan(plan), "running");
});

test("#108: a planned plan whose next step is the planner, no session running, is Planned, not Ready to start", () => {
  const plan = brake({
    stage: "planned",
    move: "agent",
    person_move: null,
    waits_for: { role: "planner", reason: null, name: null },
    running: [],
  });
  const panel = panelOf([plan]);
  assert.equal(groupOfRow(panel, plan.number), "planned");
  assert.deepEqual(panel.groups[0].rows[0].action, { kind: "start", role: "planner" });
});

test("#108: a plan written and stale, to look at with the stage planned, is Planned", () => {
  const plan = brake({
    stage: "planned",
    move: "person",
    person_move: "look",
    waits_for: { role: "person", reason: "look", name: null },
  });
  assert.equal(groupOfPlan(plan), "planned");
});

test("#108: a session that runs comes before a stage that is not planned: built, the reviewer running, is Running", () => {
  assert.equal(planOf("running").stage, "built");
  assert.equal(planOf("running").move, "agent");
  assert.equal(groupOfPlan(planOf("running")), "running");
});

// Done when

test("#108 done when: after an acceptance the card stands under Ready to start with its start", () => {
  const panel = panelOf([accepted()]);
  assert.equal(groupOfRow(panel, "brake-controller"), "ready");
  const group = panel.groups.find((g) => g.key === "ready")!;
  assert.equal(group.title, "Ready to start");
  assert.deepEqual(group.rows[0].action, { kind: "start", role: "tester" });
});

test("#108 done when: while the session runs, the card stands under Running", () => {
  const panel = panelOf([testerRuns()]);
  assert.equal(groupOfRow(panel, "brake-controller"), "running");
  assert.equal(panel.groups.find((g) => g.key === "running")!.title, "Running");
});

test("#108 done when, on the page: the card is drawn under the header Ready to start, then under Running", () => {
  const p = page();
  const headOf = (number: string): string => {
    let head = "";
    for (const e of p.$$(".fold, .row")) {
      if (e.classes().includes("fold")) head = e.dataset.key;
      else if (e.dataset.number === number) return head;
    }
    return "";
  };
  p.post({ state: "shown", panel: panelOf([accepted()]), watch: [] });
  assert.equal(headOf("brake-controller"), "ready");
  assert.equal(p.$(".fold").textContent.includes("Ready to start"), true, p.$(".fold").textContent);
  p.post({ state: "shown", panel: panelOf([testerRuns()]), watch: [] });
  assert.equal(headOf("brake-controller"), "running");
  assert.equal(p.$(".fold").textContent.includes("Running"), true, p.$(".fold").textContent);
});

// The words of the panel

const root = join(__dirname, "..", "..");

test("#108: the view is named Plans, so VS Code titles it Watchbill: Plans", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const view = pkg.contributes.views.watchbill.find((v: { id: string }) => v.id === "watchbill.panel");
  assert.equal(view.name, "Plans");
});

test("#108: the view's title is Plans, and names the repository shown where more than one is found (#88)", () => {
  assert.equal(viewTitle(["/w/brake-controller"], "/w/brake-controller"), "Plans");
  assert.equal(viewTitle([], undefined), "Plans");
  assert.equal(viewTitle(["/w/brake-controller", "/w/other"], "/w/brake-controller"), "Plans · brake-controller");
});

test("#108: the panel's own title, before a repository is known, is Plans", () => {
  const view = readFileSync(join(root, "src", "panel", "view.ts"), "utf8");
  assert.match(view, /private title = "Plans";/);
  assert.doesNotMatch(view, /private title = "Jobs";/);
});

test("#108: the filter box says Filter plans by name, branch or what they wait for", () => {
  const p = page();
  p.post({ state: "shown", panel: panelOf([accepted()]), watch: [] });
  const input = p.$("input");
  assert.equal((input as unknown as { placeholder: string }).placeholder, "Filter plans by name, branch or what they wait for");
  assert.equal(input.attrs["aria-label"], "Filter plans by name, branch or what they wait for");
  assert.doesNotMatch(panelHtml("n", "x:"), /Filter jobs by name/);
});
