import { strict as assert } from "node:assert";
import { test } from "node:test";
import { activeJob, actOn, revealJob, Runtime } from "../panel/commands";
import { buildPanel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { JobTerminalLike, JobTerminals } from "../wb/jobterminals";
import { TerminalLike, Terminals } from "../wb/terminals";
import { planOf, together } from "./golden";

// #85, the first review of PR #101. f1: a tab is made again on select only for a job whose terminal this window made
// and the person closed, never for a session started elsewhere (by a queue, a shell or ssh). f3: a Start selects its
// row, and selecting a row or "Show session" brings the tab forward, as behaviour, not as a pattern of the source.
// f5: bringing a job's tab forward selects its row, as the Explorer selects the file of the active editor.

class Fake implements JobTerminalLike {
  sent: string[] = [];
  shown: ("focus" | "kept")[] = [];
  constructor(public options: { name: string; cwd?: string; location: unknown }) {}
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(preserveFocus?: boolean): void {
    this.shown.push(preserveFocus === true ? "kept" : "focus");
  }
}

class Plain implements TerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

function setup() {
  const made: Fake[] = [];
  const at = { folder: "/repo" as string | undefined };
  const jobs = new JobTerminals<Fake>({
    create: (options) => {
      const t = new Fake(options);
      made.push(t);
      return t;
    },
    location: "editor",
    folder: () => at.folder,
    now: () => new Date(2026, 11, 10, 17, 20),
    log: () => {},
  });
  return { made, at, jobs };
}

const RUNNING = "3";
const START = "183";
const panel = buildPanel(parseStatus(together(["running", "in_the_flow", "plan_to_accept"].map(planOf))), 0);
const trusted = { trusted: true, flatpak: false };

// f1: never a tab for a session this window did not start

test("#85 f1: selecting the row of a running job whose terminal this window never made makes nothing", () => {
  const { made, jobs } = setup();
  assert.equal(jobs.select("42", true), undefined);
  assert.deepEqual(made, []);
});

test("#85 f1: Show session of a running job whose terminal this window never made makes nothing, and says it runs outside this window", () => {
  const { made, jobs } = setup();
  assert.throws(() => jobs.showSession("42", true), (err: Error) => err.message.includes("42") && /outside this window/.test(err.message));
  assert.deepEqual(made, []);
});

test("#85 f1: a tab closed in one repository is not made again for the same job in another", () => {
  const { made, at, jobs } = setup();
  jobs.closed(jobs.start("tester", "42"));
  at.folder = "/other";
  assert.equal(jobs.select("42", true), undefined);
  assert.equal(made.length, 1);
});

test("#85 f1: a tab made again and closed again is made again on the next select, while a session runs", () => {
  const { made, jobs } = setup();
  jobs.closed(jobs.start("tester", "42"));
  const again = jobs.select("42", true)!;
  jobs.closed(again);
  assert.equal(jobs.select("42", true), made[2]);
  assert.equal(made.length, 3);
});

// f3: what the panel does with a Start, a select and Show session

function runtime(jobs: JobTerminals<Fake>) {
  const plain: Plain[] = [];
  const terminals = new Terminals(() => {
    const t = new Plain();
    plain.push(t);
    return t;
  });
  const io = { log: () => {}, fail: () => {}, progress: <T>(task: () => Promise<T>) => task() };
  const rt: Runtime = { terminals, jobs: jobs as unknown as JobTerminals, io };
  return { rt, plain };
}

test("#85 f3: a Start selects its job's row once its stage is typed", async () => {
  const { made, jobs } = setup();
  const { rt } = runtime(jobs);
  const selected: { job: string; typed: number }[] = [];
  await actOn(rt, trusted, START, { kind: "start", role: "tester" }, (job) => selected.push({ job, typed: made[0]?.sent.length ?? 0 }));
  assert.deepEqual(selected, [{ job: START, typed: 1 }]);
});

test("#85 f3: a Start refused, while the tab is busy or where the workspace is not trusted, selects no row", async () => {
  const { jobs } = setup();
  const { rt } = runtime(jobs);
  const selected: string[] = [];
  await actOn(rt, trusted, START, { kind: "start", role: "tester" }, () => {});
  await assert.rejects(actOn(rt, trusted, START, { kind: "start", role: "coder" }, (job) => selected.push(job)));
  await assert.rejects(actOn(rt, { trusted: false, flatpak: false }, "184", { kind: "start", role: "coder" }, (job) => selected.push(job)));
  assert.deepEqual(selected, []);
});

test("#85 f3: Answer selects no row", async () => {
  const { jobs } = setup();
  const { rt, plain } = runtime(jobs);
  const selected: string[] = [];
  await actOn(rt, trusted, START, { kind: "answer" }, (job) => selected.push(job));
  assert.equal(plain.length, 1);
  assert.deepEqual(selected, []);
});

test("#85 f3: selecting a row brings its tab forward, the focus kept; Show session with the focus in the tab", () => {
  const { made, jobs } = setup();
  jobs.start("tester", START);
  revealJob(jobs, panel, START, "list");
  revealJob(jobs, panel, START, "tab");
  assert.deepEqual(made[0].shown, ["focus", "kept", "focus"]);
});

test("#85 f3: a closed tab is made again where the reading names a session under running, and not otherwise", () => {
  const { made, jobs } = setup();
  jobs.closed(jobs.start("tester", RUNNING));
  jobs.closed(jobs.start("tester", START));
  revealJob(jobs, panel, START, "list");
  assert.equal(made.length, 2, "no session of 183 runs: nothing is made");
  revealJob(jobs, panel, RUNNING, "list");
  assert.equal(made.length, 3);
  assert.equal(made[2].options.name, RUNNING);
});

test("#85 f3: a job the reading does not name, or no reading, brings nothing forward and says nothing", () => {
  const { made, jobs } = setup();
  jobs.start("tester", "999");
  revealJob(jobs, panel, "999", "tab");
  revealJob(jobs, undefined, "999", "tab");
  revealJob(jobs, panel, 3, "tab");
  assert.deepEqual(made[0].shown, ["focus"]);
});

test("#85 f3: Show session where there is nothing to show says so", () => {
  const { jobs } = setup();
  assert.throws(() => revealJob(jobs, panel, START, "tab"), /no session/);
});

// f5: the active tab selects its row

test("#85 f5: the job's tab made active names its job, where the reading has its row", () => {
  const { jobs } = setup();
  const t = jobs.start("tester", START);
  assert.equal(activeJob(jobs, panel, t), START);
});

test("#85 f5: a terminal that is no job's, a closed one, one of another repository, or a job the reading does not name, names none", () => {
  const { at, jobs } = setup();
  assert.equal(activeJob(jobs, panel, undefined), undefined);
  assert.equal(activeJob(jobs, panel, new Fake({ name: "bash", location: "panel" })), undefined);
  const closed = jobs.start("tester", RUNNING);
  jobs.closed(closed);
  assert.equal(activeJob(jobs, panel, closed), undefined);
  const other = jobs.start("tester", "999");
  assert.equal(activeJob(jobs, panel, other), undefined);
  const here = jobs.start("tester", START);
  assert.equal(activeJob(jobs, undefined, here), undefined);
  at.folder = "/other";
  assert.equal(activeJob(jobs, panel, here), undefined);
});
