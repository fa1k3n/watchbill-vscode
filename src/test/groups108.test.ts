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

// #108: four groups, named for what holds, as `wb status` names them (fa1k3n/watchbill#787). #126 (the owner,
// 2026-12-14) replaces them with one group, Plans, and Not read, with each plan's stage on its card: the tests of the
// four groups went with them (plans126*.test.ts hold the groups now). What #108 holds still is here: no group is called
// "Your move" or "Agents' move", a plan wb could not read is Not read, and the words of the panel: "Plans" for "Jobs"
// (the owner's comment on #108).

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

test("#108: no group is called Your move or Agents' move", () => {
  const all = ["waiting_on_a_person", "plan_to_accept", "needs_person_no_question", "waits", "in_the_flow", "running", "named_by_its_job", "not_read"].map(planOf);
  const titles = panelOf(all).groups.map((g) => g.title);
  assert.ok(!titles.includes("Your move"), titles.join(", "));
  assert.ok(!titles.includes("Agents' move"), titles.join(", "));
  assert.ok(!(GROUP_KEYS as string[]).includes("your_move"));
  assert.ok(!(GROUP_KEYS as string[]).includes("agents_move"));
});

// A guard: a plan that is done (no move) is in no group while done plans are hidden, as they are at first (#126).
test("#108: a plan that is done, with no stage, is in no group", () => {
  assert.deepEqual(panelOf([planOf("done")]).groups, []);
});

test("#108: a plan wb could not read is Not read, though its line says the person's move", () => {
  const plan = planOf("not_read");
  assert.equal(plan.move, "person");
  assert.equal(groupOfPlan(plan), "not_read");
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
