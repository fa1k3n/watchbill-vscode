import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { actOn, revealJob, Runtime } from "../panel/commands";
import { buildPanel, Panel, terminalName } from "../panel/model";
import { JobTerminalLike, JobTerminals } from "../wb/jobterminals";
import { parseStatus } from "../wb/status";
import { Terminals, TerminalLike } from "../wb/terminals";
import { Line, planOf, together } from "./golden";

// #126: the job's terminal a start opens is titled with the plan's name where wb gives it (the owner, 2026-12-14: the
// tab of `wb start tester` read 90cc52365c04f7770f958b1517e28ff2aa333770). Where wb gives no name, it is titled with the
// number, as before. The command typed is still built from the number.

const HASH = "90cc52365c04f7770f958b1517e28ff2aa333770";
const trusted = { trusted: true, flatpak: false, folder: "/work/brake" };

class JobFake implements JobTerminalLike {
  sent: string[] = [];
  constructor(public options: { name: string }) {}
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

class Fake implements TerminalLike {
  sendText(): void {}
  show(): void {}
}

/** The plan of brake-controller, named by wb, its tester next. */
const named = (): Line => ({ ...planOf("named"), number: HASH, name: "brakes", waits_for: { role: "tester", reason: null, name: null } });
const unnamed = (): Line => ({ ...planOf("in_the_flow"), number: HASH, jobs: [] });

const panelOf = (plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 0);

function setup(panel: () => Panel | undefined) {
  const made: JobFake[] = [];
  const jobs = new JobTerminals({
    create: (options) => {
      const t = new JobFake(options);
      made.push(t);
      return t;
    },
    location: "editor",
    folder: () => "/work/brake",
    now: () => new Date(2026, 11, 14, 10, 5),
    log: () => {},
    title: (job) => terminalName(panel(), job),
  });
  const io = { log: () => {}, fail: () => {}, progress: <T>(task: () => Promise<T>) => task(), exec: async () => ({ code: 0, stdout: "", stderr: "" }) };
  const rt: Runtime = { terminals: new Terminals(() => new Fake()), jobs, io };
  return { rt, made, jobs };
}

test("#126: the title of a job's terminal is the plan's name where wb gives it, else the number", () => {
  assert.equal(terminalName(panelOf([named()]), HASH), "brakes");
  assert.equal(terminalName(panelOf([unnamed()]), HASH), HASH);
  assert.equal(terminalName(undefined, HASH), HASH);
  assert.equal(terminalName(panelOf([named()]), "not-shown"), "not-shown");
});

test("#126: a start opens the job's terminal titled with the plan's name, and types the command with the number", async () => {
  const panel = panelOf([named()]);
  const { rt, made } = setup(() => panel);
  await actOn(rt, trusted, HASH, { kind: "start", role: "tester" }, () => {});
  assert.equal(made.length, 1);
  assert.equal(made[0].options.name, "brakes");
  assert.ok(made[0].sent[0].endsWith(`wb 'start' 'tester' '${HASH}'`), made[0].sent[0]);
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#126: a start of a plan wb gives no name opens the terminal titled with the number, as before", async () => {
  const panel = panelOf([unnamed()]);
  const { rt, made } = setup(() => panel);
  await actOn(rt, trusted, HASH, { kind: "start", role: "coder" }, () => {});
  assert.equal(made[0].options.name, HASH);
});

// A guard: it passes before the change, and holds what #126 keeps.
test("#126: with no title given, the job's terminal is titled with the job, as before", () => {
  const made: JobFake[] = [];
  const jobs = new JobTerminals({
    create: (options) => {
      const t = new JobFake(options);
      made.push(t);
      return t;
    },
    location: "editor",
    folder: () => "/work/brake",
    now: () => new Date(2026, 11, 14, 10, 5),
    log: () => {},
  });
  jobs.start("tester", HASH);
  assert.equal(made[0].options.name, HASH);
});

test("#126: a job's terminal made again on select, after the person closed it, has the plan's name too", async () => {
  const panel = panelOf([{ ...named(), running: [{ role: "tester", round: 1, runner: null, since: 1, quiet: null }] }]);
  const { rt, made, jobs } = setup(() => panel);
  await actOn(rt, trusted, HASH, { kind: "start", role: "tester" }, () => {});
  jobs.closed(made[0]);
  revealJob(jobs, panel, HASH, "list");
  assert.equal(made.length, 2);
  assert.equal(made[1].options.name, "brakes");
});

test("#126: the extension titles each job's terminal from the reading shown", () => {
  const ext = readFileSync(join(__dirname, "..", "..", "src", "extension.ts"), "utf8");
  assert.match(ext, /title: \(job\) => terminalName\(panel\.shownPanel\(\), job\)/);
});
