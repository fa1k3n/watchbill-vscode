import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { actOn, openRoles, Runtime } from "../panel/commands";
import { Action, buildPanel, Panel, Row, statusBar } from "../panel/model";
import { Exec, Io } from "../wb/run";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #157: a plan that waits for a person has a ▶ that opens the menu of roles. The person acts or looks, then starts the
// round they choose. The JSON names no role `wb` would start after a person acts: `needs_person.role` is the role whose
// session needed a person, and in 822 `wb status` names the coder where it is the tester (the first look at PR #160, f1).
// So no role is guessed (fa1k3n/watchbill#900 asks for the field):
// - needs_person, and look where `waits_for.role` is person: one ▶ that opens the menu of roles, in wb's order, none
//   marked next. It starts nothing itself.
// - look, where `waits_for.role` is a role other than person: as before (#126).
// - look with no role at all: no action, as before.
// The hover of ▶ says only what the JSON gives, in the card's words, then "Choose the role to start"; the sentence
// `wb status` prints waits for fa1k3n/watchbill#900 (f3).

const PLAN = "brake-controller";
const trusted = { trusted: true, flatpak: false, folder: "/work/brake" };
const WHOLE = readFileSync(join(__dirname, "..", "..", "test", "golden", "start", "whole_plan.json"), "utf8").replaceAll("<plan>", PLAN);

/** The action of a ▶ that opens the menu of roles. */
const OPENS_MENU: Action = { kind: "roles" };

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

test("#157: a card whose session needs a person offers ▶ that opens the menu of roles, and names no role (f1)", () => {
  for (const plan of [needsCoder(), needsTester(), planOf("review_findings_open"), { ...needsCoder(), needs_person: null }]) {
    const r = rowOf(plan);
    assert.deepEqual(r.action, OPENS_MENU, plan.number);
    assert.equal(r.foldOut.next, null, "no command is named, as none is guessed");
  }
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

test("#157: the hover of its ▶ says only what the JSON gives, then Choose the role to start (f3)", () => {
  assert.equal(rowOf(needsCoder()).step, "Needs you: coder, round 1. Choose the role to start");
  assert.equal(rowOf(needsTester()).step, "Needs you: tester, round 1. Choose the role to start");
  assert.equal(rowOf({ ...needsCoder(), needs_person: { role: "coder", round: null } }).step, "Needs you: coder. Choose the role to start");
});

// The card of a plan to look at

test("#157: a card to look at waiting for the person offers ▶ that opens the menu, with needs_person's role and round in its hover where set", () => {
  const r = rowOf(lookNeeds());
  assert.deepEqual(r.action, OPENS_MENU);
  assert.equal(r.says, "Needs you: look at it");
  assert.equal(r.icon, "look");
  assert.equal(r.step, "Needs you: look at it, coder, round 2. Choose the role to start");
  const none = rowOf(lookNoRole());
  assert.deepEqual(none.action, OPENS_MENU);
  assert.equal(none.foldOut.next, null);
  assert.equal(none.step, "Needs you: look at it. Choose the role to start");
  assert.equal(none.category, "needs_you");
});

test("#157: a card to look at whose waits_for names no role, or is null, has no action (f4)", () => {
  for (const waits_for of [null, { role: null, reason: "look", name: null }, { role: "", reason: "look", name: null }]) {
    assert.equal(rowOf({ ...lookNoRole(), waits_for }).action, null, JSON.stringify(waits_for));
  }
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#157: a card to look at where wb names a role other than person keeps ▶ for that role, and its hover", () => {
  const r = rowOf({ ...planOf("no_file"), number: PLAN });
  assert.deepEqual(r.action, { kind: "start", role: "planner" });
  assert.equal(r.step, `Start the planner (wb start planner ${PLAN})`);
});

// The menu of roles

const ROLES = WHOLE.split("\n").filter((l) => l.trim() !== "").map((l) => JSON.parse(l).role);

test("#157: the menu of a card whose session needs a person lists wb's roles in wb's order, none marked next (f1)", async () => {
  for (const plan of [needsCoder(), needsTester()]) {
    const { io, runs } = ioOf(gives(1, WHOLE));
    const answer = await openRoles(panelOf([plan]), PLAN, () => trusted, io, new Set());
    assert.equal(answer?.line, null);
    assert.deepEqual(answer?.items.map((i) => i.role), ROLES);
    assert.equal(answer?.items.some((i) => i.next), false);
    assert.deepEqual(runs, [["start", PLAN, "-n", "--format", "json"]]);
  }
});

test("#157: the menu of a card to look at with no role named lists wb's roles in wb's order, none marked next", async () => {
  const { io, runs } = ioOf(gives(1, WHOLE));
  const answer = await openRoles(panelOf([lookNoRole()]), PLAN, () => trusted, io, new Set());
  assert.equal(answer?.line, null);
  assert.deepEqual(answer?.items.map((i) => i.role), ROLES);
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
});
