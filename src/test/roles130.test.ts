import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { askRoles, openRoles } from "../panel/commands";
import { buildPanel, Panel } from "../panel/model";
import { Exec, Io } from "../wb/run";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #130, the extension's side: what the page is told when a ▾ opens. Every ask ends with the roles or with one line that
// says why there are none, so that the menu, open since the click, never stays at "Asking wb…".

const PLAN = "brake-controller";
const trusted = { trusted: true, flatpak: false, folder: "/work/brake" };
const WHOLE = readFileSync(join(__dirname, "..", "..", "test", "golden", "start", "whole_plan.json"), "utf8").replaceAll("<plan>", PLAN);

/** The plan of the issue: tested, with the coder next and no session. */
const tested = (): Line => ({
  ...planOf("in_the_flow"),
  number: PLAN,
  stage: "tested",
  waits_for: { role: "coder", reason: null, name: null },
});
const panelOf = (plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 0);

function ioOf(exec: Exec) {
  const failed: string[] = [];
  const runs: string[][] = [];
  const io: Io = {
    log: () => {},
    fail: (m) => failed.push(m),
    progress: (task) => task(),
    exec: (program, args, cwd) => {
      runs.push(args);
      return exec(program, args, cwd);
    },
  };
  return { io, failed, runs };
}
const gives = (code: number, stdout: string, stderr = ""): Exec => async () => ({ code, stdout, stderr });

test("#130: a dry run that fails gives one line for the menu with wb's words, beside the error notification", async () => {
  const said = "wb: the organisation's file cannot be read";
  const { io, failed } = ioOf(gives(1, "", `${said}\nmore\n`));
  const { items, line } = await askRoles(PLAN, "coder", trusted, io);
  assert.deepEqual(items, []);
  assert.ok(line?.startsWith("wb start -n failed"), String(line));
  assert.ok(line?.includes(said), String(line));
  assert.ok(!line?.includes("\n"));
  assert.equal(failed.length, 1);
});

test("#130: exit status 2, wb not on PATH, a wb that was stopped and a workspace not trusted each give a line", async () => {
  const missing: Exec = async () => {
    throw Object.assign(new Error("spawn wb ENOENT"), { code: "ENOENT" });
  };
  const stopped: Exec = async () => {
    throw new Error("wb was stopped by SIGKILL\nbefore it ended");
  };
  for (const [exec, where] of [
    [gives(2, "", "wb start: no plan\n"), trusted],
    [missing, trusted],
    [stopped, trusted],
    [gives(0, WHOLE), { ...trusted, trusted: false }],
  ] as const) {
    const { items, line } = await askRoles(PLAN, "coder", where, ioOf(exec).io);
    assert.deepEqual(items, []);
    assert.ok(line && !line.includes("\n"), String(line));
  }
});

test("#130: a dry run that ends well and gives no role says so in a line, and is no failure", async () => {
  const { io, failed } = ioOf(gives(0, ""));
  assert.deepEqual(await askRoles(PLAN, "coder", trusted, io), { items: [], line: "wb gave no role for this plan." });
  assert.deepEqual(failed, []);
});

test("#130: opening the ▾ of a tested plan gives its roles, the coder first", async () => {
  const { io, runs } = ioOf(gives(1, WHOLE));
  const answer = await openRoles(panelOf([tested()]), PLAN, () => trusted, io, new Set());
  assert.equal(answer?.number, PLAN);
  assert.equal(answer?.line, null);
  assert.equal(answer?.items[0].role, "coder");
  assert.deepEqual(runs, [["start", PLAN, "-n", "--format", "json"]]);
});

test("#130: where the extension cannot ask, the page is told so in a line, and nothing is run", async () => {
  const { io, runs } = ioOf(gives(1, WHOLE));
  const panel = panelOf([tested(), planOf("plan_to_accept")]);
  for (const [p, number, i] of [
    [panel, PLAN, undefined],
    [undefined, PLAN, io],
    [panel, "184", io],
    [panel, "gone", io],
  ] as const) {
    const answer = await openRoles(p, number, () => trusted, i, new Set());
    assert.equal(answer?.number, number);
    assert.deepEqual(answer?.items, []);
    assert.ok(answer?.line, `no line for ${number}`);
  }
  assert.equal(await openRoles(panel, 7, () => trusted, io, new Set()), undefined, "no plan is named: there is no menu to tell");
  assert.deepEqual(runs, []);
});

test("#130: a ▾ closed and opened again while wb is asked waits for the same dry run, and a later open asks again", async () => {
  let end: () => void = () => {};
  const slow: Exec = () => new Promise((resolve) => (end = () => resolve({ code: 1, stdout: WHOLE, stderr: "" })));
  const { io, runs } = ioOf(slow);
  const asking = new Set<string>();
  const panel = panelOf([tested()]);
  const first = openRoles(panel, PLAN, () => trusted, io, asking);
  assert.equal(await openRoles(panel, PLAN, () => trusted, io, asking), undefined);
  assert.equal(runs.length, 1);
  end();
  assert.equal((await first)?.items[0].role, "coder");
  const again = openRoles(panel, PLAN, () => trusted, io, asking);
  assert.equal(runs.length, 2);
  end();
  await again;
});

test("#130: the view posts the line with the items", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  assert.match(view, /openRoles\(/);
  assert.match(view, /type: "roles", \.\.\.answer/);
});

test("#130 f3: an answer asked in a folder no longer shown is dropped, and one asked again in the new folder is given", async () => {
  const ends: (() => void)[] = [];
  const cwds: (string | undefined)[] = [];
  const { io } = ioOf((_program, _args, cwd) => {
    cwds.push(cwd);
    return new Promise((resolve) => ends.push(() => resolve({ code: 1, stdout: WHOLE, stderr: "" })));
  });
  let folder = "/work/brake";
  const where = () => ({ ...trusted, folder });
  const asking = new Set<string>();
  const panel = panelOf([tested()]);
  const old = openRoles(panel, PLAN, where, io, asking);
  folder = "/work/other";
  const now = openRoles(panel, PLAN, where, io, asking);
  assert.deepEqual(cwds, ["/work/brake", "/work/other"]);
  ends[0]();
  assert.equal(await old, undefined, "the first repository's roles are not given");
  ends[1]();
  assert.equal((await now)?.items[0].role, "coder");
});

test("#130 f3: a move forgets the roles listed before it", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  assert.match(/ {2}moved\(\): Promise<void> \{[\s\S]*?\n {2}\}/.exec(view)![0], /this\.listed\.clear\(\)/);
});
