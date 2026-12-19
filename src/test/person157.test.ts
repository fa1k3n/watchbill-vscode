import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { actOn, openRoles, Runtime } from "../panel/commands";
import { Action, buildPanel, Panel, Row, statusBar } from "../panel/model";
import { Exec, Io } from "../wb/run";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #157: a plan that waits for a person has ▶ on its card, with its ▾ of roles, as a card whose next is a round does.
// The person acts or looks, then starts the round they choose. The JSON holds no next role beyond `waits_for.role` and
// `needs_person.role`, and no sentence for the hover (the session's comment on #157, options a for q1 and q2):
// - needs_person: the main part starts `needs_person.role`, first in the menu and marked next.
// - look, where `waits_for.role` is a role other than person: as before (#126).
// - look, where `waits_for.role` is person and `needs_person` is set: as needs_person.
// - look, where `waits_for.role` is person and `needs_person` is null: no role is guessed; ▶ opens the menu of roles,
//   none marked next.
// The hover of ▶ says what the person is asked, from the JSON's fields alone, then the step and its command (#106).

const PLAN = "brake-controller";
const trusted = { trusted: true, flatpak: false, folder: "/work/brake" };
const WHOLE = readFileSync(join(__dirname, "..", "..", "test", "golden", "start", "whole_plan.json"), "utf8").replaceAll("<plan>", PLAN);

/** The action of a ▶ that opens the menu of roles; cast, so that this file compiles before the code of #157. */
const OPENS_MENU = { kind: "roles" } as unknown as Action;

const panelOf = (plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 0);
const rowOf = (plan: Line): Row => panelOf([plan]).groups.flatMap((g) => g.rows)[0];

/** 827-view-builds: a session needs a person, the coder's round 1 (wb's needs_person_no_question.json). */
const needsCoder = (): Line => ({ ...planOf("needs_person_no_question"), number: PLAN });
/** 822-doctor-finds-main: the same, for the tester's round 1. */
const needsTester = (): Line => ({ ...needsCoder(), needs_person: { role: "tester", round: 1 } });
/** 826-round-whose-work: a plan to look at, waiting for the person, with no needs_person. */
const lookNoRole = (): Line => ({ ...planOf("no_file"), number: PLAN, waits_for: { role: "person", reason: "look", name: null } });
/** A plan to look at, waiting for the person, whose needs_person is set. */
const lookNeeds = (): Line => ({ ...lookNoRole(), needs_person: { role: "coder", round: 2 } });

function ioOf(exec: Exec) {
  const runs: string[][] = [];
  const io: Io = {
    log: () => {},
    fail: () => {},
    progress: (task) => task(),
    exec: (program, args, cwd) => {
      runs.push(args);
      return exec(program, args, cwd);
    },
  };
  return { io, runs };
}
const gives = (code: number, stdout: string): Exec => async () => ({ code, stdout, stderr: "" });

// The card of a session that needs a person

test("#157: a card whose session needs a person offers ▶ for needs_person.role", () => {
  const r = rowOf(needsCoder());
  assert.deepEqual(r.action, { kind: "start", role: "coder" });
  assert.equal(r.foldOut.next, `wb start coder ${PLAN}`);
  assert.deepEqual(rowOf(needsTester()).action, { kind: "start", role: "tester" });
  // wb's review_findings_open.json: the reviewer's session needs a person.
  assert.deepEqual(rowOf(planOf("review_findings_open")).action, { kind: "start", role: "reviewer" });
});

// A guard: it passes before the change, and holds what #157 keeps.
test("#157: that card still says who and which round, with the person icon, and counts in Needs you", () => {
  const panel = panelOf([needsCoder()]);
  const r = panel.groups[0].rows[0];
  assert.equal(r.says, "Needs you: coder, round 1");
  assert.equal(r.icon, "person");
  assert.equal(r.category, "needs_you");
  assert.equal(r.chip.blocks, true);
  assert.equal(panel.strip.find((s) => s.key === "needs_you")!.count, 1);
  assert.deepEqual(statusBar(panel).reasons, [`${PLAN} needs you`]);
});

test("#157: the hover of its ▶ says what the person is asked, from the JSON, then the step and its command", () => {
  assert.equal(rowOf(needsCoder()).step, `Needs you: coder, round 1. A person acts, then starts a round. Start the coder (wb start coder ${PLAN})`);
  assert.equal(rowOf(needsTester()).step, `Needs you: tester, round 1. A person acts, then starts a round. Start the tester (wb start tester ${PLAN})`);
  const noRound = rowOf({ ...needsCoder(), needs_person: { role: "coder", round: null } });
  assert.equal(noRound.step, `Needs you: coder. A person acts, then starts a round. Start the coder (wb start coder ${PLAN})`);
});

// The card of a plan to look at

test("#157: a card to look at whose needs_person is set offers ▶ for needs_person.role, and still says look at it", () => {
  const r = rowOf(lookNeeds());
  assert.deepEqual(r.action, { kind: "start", role: "coder" });
  assert.equal(r.says, "Needs you: look at it");
  assert.equal(r.icon, "look");
  assert.equal(r.step, `Needs you: look at it, coder, round 2. A person looks, then starts a round. Start the coder (wb start coder ${PLAN})`);
});

test("#157: a card to look at where wb names no role and no needs_person offers ▶ that opens the menu of roles, with no role guessed", () => {
  const r = rowOf(lookNoRole());
  assert.deepEqual(r.action, OPENS_MENU);
  assert.equal(r.foldOut.next, null, "no command is named, as none is guessed");
  assert.equal(r.step, "Needs you: look at it. A person looks, then starts a round. Choose the role to start");
  assert.equal(r.says, "Needs you: look at it");
  assert.equal(r.category, "needs_you");
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#157: a card to look at where wb names a role other than person keeps ▶ for that role, and its hover", () => {
  const r = rowOf({ ...planOf("no_file"), number: PLAN });
  assert.deepEqual(r.action, { kind: "start", role: "planner" });
  assert.equal(r.step, `Start the planner (wb start planner ${PLAN})`);
});

// The menu of roles

test("#157: the ▾ of a card whose session needs a person lists needs_person.role first, marked next", async () => {
  const { io, runs } = ioOf(gives(1, WHOLE));
  const answer = await openRoles(panelOf([needsCoder()]), PLAN, () => trusted, io, new Set());
  assert.equal(answer?.line, null);
  assert.equal(answer?.items[0].role, "coder");
  assert.equal(answer?.items[0].next, true);
  assert.equal(answer?.items.filter((i) => i.next).length, 1);
  assert.deepEqual(runs, [["start", PLAN, "-n", "--format", "json"]]);
});

test("#157: the menu of a card to look at with no role named lists wb's roles in wb's order, none marked next", async () => {
  const { io, runs } = ioOf(gives(1, WHOLE));
  const answer = await openRoles(panelOf([lookNoRole()]), PLAN, () => trusted, io, new Set());
  assert.equal(answer?.line, null);
  assert.deepEqual(
    answer?.items.map((i) => i.role),
    WHOLE.split("\n").filter((l) => l.trim() !== "").map((l) => JSON.parse(l).role),
  );
  assert.equal(answer?.items.some((i) => i.next), false);
  assert.deepEqual(runs, [["start", PLAN, "-n", "--format", "json"]]);
});

test("#157: the action of a ▶ that opens the menu runs nothing of its own", async () => {
  const started: string[][] = [];
  const typed: string[][] = [];
  const rt = {
    jobs: { start: (role: string, job: string) => started.push([role, job]), showDone: () => {} },
    terminals: { type: (args: string[]) => typed.push(args) },
    io: ioOf(gives(0, "")).io,
  } as unknown as Runtime;
  const selected: string[] = [];
  await actOn(rt, trusted, PLAN, OPENS_MENU, (job) => selected.push(job));
  assert.equal(started.length, 0);
  assert.equal(typed.length, 0);
  assert.equal(selected.length, 0);
  // And ▶ of a needs_person card starts its role in the job's terminal, as on any other card.
  await actOn(rt, trusted, PLAN, { kind: "start", role: "coder" }, (job) => selected.push(job));
  assert.deepEqual(started, [["coder", PLAN]]);
  assert.deepEqual(selected, [PLAN]);
});
