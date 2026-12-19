import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { buildPanel, Panel, planToCopy, Row } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { El, page, Page } from "./page";

// #103, the owner on 2026-12-12: while a round runs its card shows it as running, once, and "Last session" names only a
// round that has ended; the copy button gives the plan, and a job's hash is only in a hover. On 2026-12-17 (q1 and q2 of
// the issue): the Jobs line is the count, with the hashes in its hover, and a done round has ended. `wb` stamps a round
// as it starts, so `rounds[]` holds the running round too; its `end` is "unknown" for many an ended round as well, so
// only `running[]` says that a round runs. The plans are made up from wb's example files.

/** A time on the person's own clock, so that the tests hold in every time zone. */
const at = (day: number, hour: number, minute: number): Date => new Date(2026, 11, day, hour, minute);
const seconds = (d: Date): number => d.getTime() / 1000;
const NOW = at(12, 8, 10);

const PLAN = "edf57dd3fb0c4be1a2d3c4b5a6978877665544ff";
const JOB = "3f9a1c2b7e01aa55aa55aa55aa55aa55aa55aa55";
const round = (role: string, n: number, time: Date, model: string | null = "claude-opus-5-5"): Line => ({
  role,
  round: n,
  model,
  ran: null,
  time: time.toISOString(),
  end: "unknown",
  started: "person",
});
const session = (role: string, n: number, since: Date): Line => ({ role, round: n, runner: null, since: seconds(since), quiet: 4 });
const plan = (more: Line): Line => ({ ...planOf("running"), number: PLAN, name: "can-log", branch: "issue-51-can-log", jobs: [{ name: "can-log", hash: JOB }], rounds: [], running: [], ...more });

const FIRST = plan({ rounds: [round("planner", 1, at(12, 8, 7))], running: [session("planner", 1, at(12, 8, 7))] });
const SECOND = plan({
  rounds: [round("planner", 1, at(12, 7, 1)), round("tester", 1, at(12, 8, 7), "claude-sonnet-5")],
  running: [session("tester", 1, at(12, 8, 7))],
});

const panelOf = (line: Line, now = NOW): Panel => buildPanel(parseStatus(together([line])), seconds(now));
const rowOf = (line: Line, now = NOW): Row => panelOf(line, now).groups[0]!.rows[0]!;

/** The page with the plan's row folded out. */
function opened(line: Line): Page {
  const p = page({ folded: [], open: [line.number] });
  p.post({ state: "shown", panel: panelOf(line), watch: [] });
  return p;
}
const labels = (p: Page): string[] => p.$$(".inplace dt").map((e) => e.textContent);
/** The value beside a label of the fold-out. */
function fact(p: Page, label: string): El {
  const i = labels(p).indexOf(label);
  assert.notEqual(i, -1, `the fold-out has no ${label}`);
  return p.$$(".inplace dd")[i]!;
}

// The running round, on line 2

test("#103: a running card's line 2 says the role and round, the model and since when, as the owner wrote it", () => {
  assert.equal(rowOf(FIRST).says, "Running: planner round 1 · claude-opus-5-5 · since 08:07");
  assert.equal(rowOf(FIRST).said, rowOf(FIRST).says);
  assert.equal(rowOf(FIRST).chip.text, "planner round 1 running");
});

test("#103: the model is that of the running round's own entry of rounds[], left out where there is none", () => {
  assert.equal(rowOf(SECOND).says, "Running: tester round 1 · claude-sonnet-5 · since 08:07");
  const unstamped = { ...SECOND, rounds: [SECOND.rounds[0]] };
  assert.equal(rowOf(unstamped).says, "Running: tester round 1 · since 08:07");
  const next = { ...FIRST, running: [session("planner", 2, at(12, 8, 7))] };
  assert.equal(rowOf(next).says, "Running: planner round 2 · since 08:07");
  const noModel = { ...FIRST, rounds: [round("planner", 1, at(12, 8, 7), null)] };
  assert.equal(rowOf(noModel).says, "Running: planner round 1 · since 08:07");
});

test("#103: a round running since another day says the day too, by the person's clock", () => {
  assert.match(rowOf(FIRST, at(13, 0, 1)).says, / · since 12-12 08:07$/);
  assert.match(rowOf(FIRST, at(12, 23, 59)).says, / · since 08:07$/);
  // The same day of another month is another day.
  assert.match(buildPanel(parseStatus(together([FIRST])), seconds(new Date(2027, 0, 12, 8, 10))).groups[0]!.rows[0]!.says, / · since 12-12 08:07$/);
});

test("#103: line 2, cut with an ellipsis in a narrow panel, shows whole on hover; where it fits it has no tooltip", () => {
  const p = opened(FIRST);
  const says = p.$(".says");
  says.scrollWidth = 300;
  says.clientWidth = 150;
  p.hover(says);
  assert.equal(says.title, "Running: planner round 1 · claude-opus-5-5 · since 08:07");
  says.scrollWidth = 150;
  p.hover(says);
  assert.equal(says.title, "");
});

// The first look at PR #139, f2: wb writes `since` null where the session's start holds no time.

test("#103: a session with no since leaves it out of line 2, and the card has no age, not one from 1970", () => {
  const line = { ...SECOND, running: [{ ...SECOND.running[0], since: null }] };
  const row = rowOf(line);
  assert.equal(row.says, "Running: tester round 1 · claude-sonnet-5");
  // Nor the time of a round in `rounds[]`, which is when that round was stamped.
  assert.deepEqual([row.since, row.waited, row.waitSeconds], [null, null, null]);
  assert.equal(opened(line).$$(".age").length, 0);
});

test("#103: of two sessions, the age is of the one whose since is known", () => {
  const line = { ...SECOND, running: [{ ...session("coder", 1, NOW), since: null }, session("tester", 1, at(12, 8, 7))] };
  assert.equal(rowOf(line).waited, "3m");
});

test("#103: a card with no known since comes after those with one, not first as the longest wait", () => {
  // Both in the flow (#159): each has a tester's round that runs.
  const unknown = { ...SECOND, number: "39-watchdog", name: null, running: [{ ...SECOND.running[0], since: null }] };
  const panel = buildPanel(parseStatus(together([unknown, SECOND])), seconds(NOW));
  assert.deepEqual(panel.groups[0]!.rows.map((r) => r.number), [PLAN, "39-watchdog"]);
});

// Last session

test("#103: Last session is never a round that runs; it is left out where no round has ended", () => {
  assert.equal(rowOf(FIRST).foldOut.last, null);
  const p = opened(FIRST);
  assert.ok(!labels(p).includes("Last session"));
  // Rounds stays as it is, and the running round is named nowhere else in the fold-out.
  assert.equal(fact(p, "Rounds").textContent, "planner 1");
  assert.doesNotMatch(p.$(".inplace").textContent, /planner round 1/);
});

test("#103: while a round runs, Last session is the last round before it", () => {
  assert.deepEqual(rowOf(SECOND).foldOut.last, ["planner round 1", "claude-opus-5-5", "12-12 07:01"]);
  const both = { ...SECOND, running: [session("tester", 1, at(12, 8, 7)), session("planner", 1, at(12, 7, 1))] };
  assert.equal(rowOf(both).foldOut.last, null);
});

// A guard: it passes before the change, and holds that `end` is not read.
test("#103: an ended round whose end is unknown is still the last session: only running[] says that a round runs", () => {
  assert.equal(SECOND.rounds[1].end, "unknown");
  assert.deepEqual(rowOf({ ...SECOND, running: [] }).foldOut.last, ["tester round 1", "claude-sonnet-5", "12-12 08:07"]);
});

// The copy button gives the plan

test("#103: the fold-out's first fact is Plan, a hash by its first 12 digits, with the one copy button", () => {
  const p = opened(FIRST);
  assert.equal(labels(p)[0], "Plan");
  assert.equal(fact(p, "Plan").textContent, PLAN.slice(0, 12));
  const copies = p.$$(".inplace .copy");
  assert.equal(copies.length, 1);
  assert.ok(fact(p, "Plan").contains(copies[0]));
  assert.equal(copies[0]!.attrs["aria-label"], "Copy plan");
  assert.equal(copies[0]!.title, "Copy plan");
  assert.equal(copies[0]!.attrs.role, "button");
  assert.equal(copies[0]!.tabIndex, 0);
});

test("#103: a plan not named by a hash shows whole on the Plan line", () => {
  const p = opened(plan({ number: "42-debounce-of-the-brake" }));
  assert.equal(fact(p, "Plan").textContent, "42-debounce-of-the-brake");
});

test("#103: a click, Enter or Space on the copy button posts the row and what was shown, never the whole hash or a job", () => {
  const p = opened(FIRST);
  const copy = p.$(".inplace .copy");
  const want = { type: "copy", number: PLAN, shown: PLAN.slice(0, 12) };
  const ev = p.click(copy);
  assert.equal(ev.stopped, true, "the click does not also select the row");
  assert.deepEqual(p.sent.at(-1), want);
  const before = p.sent.length;
  p.key(copy, "a");
  assert.equal(p.sent.length, before);
  p.key(copy, "Enter");
  p.key(copy, " ");
  assert.deepEqual(p.sent.slice(before), [want, want]);
});

test("#103: what is copied is the plan's whole number in the last reading, only where it starts with what was shown", () => {
  const panel = panelOf(FIRST);
  assert.equal(planToCopy(panel, PLAN, PLAN.slice(0, 12)), PLAN);
  assert.equal(planToCopy(panel, PLAN, JOB.slice(0, 12)), null);
  assert.equal(planToCopy(panel, "43-other", "43-other"), null);
  for (const bad of [undefined, null, "", 3, [PLAN]]) {
    assert.equal(planToCopy(panel, PLAN, bad), null, String(bad));
    assert.equal(planToCopy(panel, bad, PLAN.slice(0, 12)), null, String(bad));
  }
});

test("#103: the extension copies by the row's number and what was shown, and no message names a job's place", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  assert.match(view, /this\.copy\(m\.number, m\.shown\)/);
  assert.match(view, /planToCopy\(this\.loaded\.panel, number, shown\)/);
  assert.match(view, /vscode\.env\.clipboard\.writeText\(plan\)/);
});

// The jobs

test("#103: the Jobs line is the count, with the jobs' short hashes in its hover, on wb's own examples", () => {
  const want: [string, string, string][] = [
    ["named", "1 job", "568fb5ac1d29"],
    ["no_file", "2 jobs", "6890264c5344, c39520cb0050"],
    ["stale", "2 jobs", "6890264c5344, c39520cb0050"],
  ];
  for (const [name, count, hashes] of want) {
    const p = opened(planOf(name));
    const jobs = fact(p, "Jobs");
    assert.equal(jobs.textContent, count, name);
    assert.deepEqual(jobs.querySelectorAll(".part").map((e) => e.title), [hashes], name);
    assert.equal(jobs.querySelectorAll(".copy").length, 0, name);
    assert.doesNotMatch(p.$(".inplace").textContent, /no name/, name);
  }
});

test("#103: a job's name, where wb would give one, does not change the Jobs line", () => {
  const p = opened(plan({ jobs: [{ name: "debounce", hash: JOB }, { name: null, hash: "a41f3c07be92aa55" }] }));
  const [jobs] = fact(p, "Jobs").querySelectorAll(".part");
  assert.equal(jobs!.textContent, "2 jobs");
  assert.equal(jobs!.title, "3f9a1c2b7e01, a41f3c07be92");
});

// A guard: it passes before the change.
test("#103: a plan for which wb gives no jobs has no Jobs line", () => {
  assert.ok(!labels(opened(planOf("in_the_flow"))).includes("Jobs"));
  assert.ok(!labels(opened(plan({ jobs: null }))).includes("Jobs"));
});

// A guard: it passes before the change, and holds what #126 gave the issue's second bullet.
test("#103: the card's title is the plan's name, not its hash, where wb gives it", () => {
  assert.equal(opened(plan({ name: "brakes" })).$(".title").textContent, "brakes");
});

// With main's #104 and #106: what neither side's tests held. They pass on the merge of the two.

const isDone = (line: Line): Line => ({ ...line, running: line.running.map((r: Line) => ({ ...r, quiet: 600, done: true })) });

test("#103, #104: a done session with no since has no age; its card comes after those with one that need you, before one that runs", () => {
  // All three in the flow (#159): each has a tester's round, done or running.
  const unknown: Line = { ...isDone(SECOND), number: "39-watchdog", name: null };
  unknown.running = [{ ...unknown.running[0], since: null }];
  const known = { ...isDone(SECOND), number: "42-debounce", name: null };
  const rows = buildPanel(parseStatus(together([SECOND, unknown, known])), seconds(NOW)).groups[0]!.rows;
  assert.deepEqual(rows.map((r) => r.number), ["42-debounce", "39-watchdog", PLAN]);
  assert.equal(rows[1]!.says, "Done: exit the session to bring its work back");
  assert.deepEqual([rows[1]!.since, rows[1]!.waited], [null, null]);
});

test("#103, #106: the plan and the command each have their copy icon, and each sends its own message; a done card has the plan's alone", () => {
  const p = opened({ ...planOf("in_the_flow"), number: PLAN });
  const copies = p.$$(".inplace .copy");
  assert.deepEqual(copies.map((c) => c.title), ["Copy plan", "Copy command"]);
  const before = p.sent.length;
  copies.forEach((c) => p.click(c));
  assert.deepEqual(p.sent.slice(before), [
    { type: "copy", number: PLAN, shown: PLAN.slice(0, 12) },
    { type: "copyCommand", number: PLAN, shown: `wb start coder ${PLAN}` },
  ]);
  assert.deepEqual(opened(isDone(FIRST)).$$(".inplace .copy").map((c) => c.title), ["Copy plan"]);
});

test("#103, #104: the round of a session that is done is the Last session; one that runs never is", () => {
  assert.deepEqual(rowOf(isDone(FIRST)).foldOut.last, ["planner round 1", "claude-opus-5-5", "12-12 08:07"]);
  assert.deepEqual(rowOf(isDone(SECOND)).foldOut.last, ["tester round 1", "claude-sonnet-5", "12-12 08:07"]);
  assert.match(fact(opened(isDone(SECOND)), "Last session").textContent, /^tester round 1/);
  const running = [session("tester", 1, at(12, 8, 7)), { ...session("planner", 1, at(12, 7, 1)), quiet: 600, done: true }];
  assert.deepEqual(rowOf({ ...SECOND, running }).foldOut.last, ["planner round 1", "claude-opus-5-5", "12-12 07:01"]);
  assert.equal(rowOf({ ...FIRST, running: [{ ...FIRST.running[0], done: false }] }).foldOut.last, null);
});
