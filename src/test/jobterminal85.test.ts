import { strict as assert } from "node:assert";
import { test } from "node:test";
import { JobTerminalLike, JobTerminals, separator, stageLine } from "../wb/jobterminals";

// #85: each job has one terminal of its own, made in the editor area and named for the job. Every stage of the job runs
// in it, one after another, each as one line typed into its shell: the separator, printed in bold blue (the theme's
// accent), then `wb start <role> <job>`, each value quoted as one word. A Start types only where the job's terminal is
// idle. The separator names the role and the local time, never the round (the owner, 2026-12-10). The fakes record what
// VS Code's `createTerminal` is given, what is typed, and each `show` with its `preserveFocus`.

class Fake implements JobTerminalLike {
  sent: string[] = [];
  /** "focus" where the terminal took the focus, "kept" where the focus stayed where it was. */
  shown: ("focus" | "kept")[] = [];
  constructor(public options: { name: string; cwd?: string; location: unknown }) {}
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(preserveFocus?: boolean): void {
    this.shown.push(preserveFocus === true ? "kept" : "focus");
  }
}

const EDITOR = "editor";
const PRINTF = String.raw`printf '\033[1;34m%s\033[0m\n'`;
const at = (h: number, m: number) => new Date(2026, 11, 10, h, m);

function setup() {
  const made: Fake[] = [];
  const logged: string[] = [];
  const clock = { now: at(17, 20), folder: "/repo" as string | undefined };
  const jobs = new JobTerminals({
    create: (options) => {
      const t = new Fake(options);
      made.push(t);
      return t;
    },
    location: EDITOR,
    folder: () => clock.folder,
    now: () => clock.now,
    log: (line) => logged.push(line),
  });
  return { made, logged, clock, jobs };
}

function record() {
  const logged: string[] = [];
  const failed: string[] = [];
  let reads = 0;
  return {
    logged,
    failed,
    reads: () => reads,
    io: { log: (l: string) => logged.push(l), fail: (m: string) => failed.push(m), ended: () => (reads += 1) },
  };
}

// The separator and the line typed

test("#85: the separator names the role and the local time HH:MM, and no round", () => {
  assert.equal(separator("tester", at(17, 20)), "── tester · 17:20 ──");
  assert.equal(separator("coder", at(9, 5)), "── coder · 09:05 ──");
});

test("#85: a stage's line prints the separator in bold blue, then runs wb start <role> <job>, each value one word", () => {
  assert.equal(stageLine("tester", "42", at(17, 20)), `${PRINTF} '── tester · 17:20 ──'; wb 'start' 'tester' '42'`);
});

test("#85: a job with a quote, a space or a shell word is typed as one word, never run", () => {
  assert.equal(
    stageLine("coder", "it's $(rm -rf ~); `x`", at(17, 20)),
    `${PRINTF} '── coder · 17:20 ──'; wb 'start' 'coder' 'it'\\''s $(rm -rf ~); \`x\`'`,
  );
});

test("#85: a value with ${, a control character (C0, DEL or C1) or a backslash is refused, in the role or the job", () => {
  for (const bad of ["${env:HOME}", "a${input:x}b", "a\nb", "a\rb", "a\tb", "a\u007fb", "a\u0085b", "a\u009bb", "a\\b"]) {
    assert.throws(() => stageLine("coder", bad, at(17, 20)), Error, JSON.stringify(bad));
    assert.throws(() => stageLine(bad, "42", at(17, 20)), Error, JSON.stringify(bad));
  }
});

test("#85: a dollar sign alone, or a brace alone, is not refused", () => {
  assert.equal(stageLine("coder", "$HOME{x}", at(17, 20)), `${PRINTF} '── coder · 17:20 ──'; wb 'start' 'coder' '$HOME{x}'`);
});

// The job's terminal

test("#85: a Start makes the job's terminal in the editor area, named for the job, in the folder of the repository", () => {
  const { made, jobs } = setup();
  jobs.start("tester", "42-debounce");
  assert.equal(made.length, 1);
  assert.equal(made[0].options.location, EDITOR);
  assert.ok(made[0].options.name.includes("42-debounce"), made[0].options.name);
  assert.equal(made[0].options.cwd, "/repo");
});

test("#85: a Start types its stage's line into the job's terminal, and brings the tab forward with the focus", () => {
  const { made, jobs } = setup();
  const t = jobs.start("tester", "42");
  assert.equal(t, made[0]);
  assert.deepEqual(made[0].sent, [`${PRINTF} '── tester · 17:20 ──'; wb 'start' 'tester' '42'`]);
  assert.deepEqual(made[0].shown, ["focus"]);
});

test("#85: a Start writes the command line of wb to the Output channel, not the separator", () => {
  const { logged, jobs } = setup();
  jobs.start("tester", "42");
  assert.deepEqual(logged, ["wb 'start' 'tester' '42'"]);
});

test("#85: the second stage of the same job runs in the same tab, after its own separator line", () => {
  const { made, clock, jobs } = setup();
  const r = record();
  const t = jobs.start("tester", "42");
  jobs.started(t);
  assert.equal(jobs.ended(t, 0, r.io), true);
  clock.now = at(17, 45);
  assert.equal(jobs.start("coder", "42"), t);
  assert.equal(made.length, 1);
  assert.deepEqual(made[0].sent, [
    `${PRINTF} '── tester · 17:20 ──'; wb 'start' 'tester' '42'`,
    `${PRINTF} '── coder · 17:45 ──'; wb 'start' 'coder' '42'`,
  ]);
});

test("#85: each job has a terminal of its own", () => {
  const { made, jobs } = setup();
  jobs.start("tester", "42");
  jobs.start("tester", "43");
  assert.equal(made.length, 2);
  assert.ok(made[1].options.name.includes("43"));
});

test("#85: the same job in another repository has a terminal of its own, made in that folder", () => {
  const { made, clock, jobs } = setup();
  const r = record();
  const t = jobs.start("tester", "42");
  jobs.ended(t, 0, r.io);
  clock.folder = "/other";
  jobs.start("tester", "42");
  assert.equal(made.length, 2);
  assert.equal(made[1].options.cwd, "/other");
});

test("#85: a Start while the job's tab is busy opens no second one, types nothing, brings the tab forward and says so", () => {
  const { made, logged, jobs } = setup();
  jobs.start("tester", "42");
  assert.throws(() => jobs.start("coder", "42"), { message: "42: a session runs in its terminal already." });
  assert.equal(made.length, 1);
  assert.equal(made[0].sent.length, 1);
  assert.deepEqual(made[0].shown, ["focus", "focus"]);
  assert.deepEqual(logged, ["wb 'start' 'tester' '42'"]);
});

test("#85: without shell integration the job's tab stays busy: no end, no second stage", () => {
  const { made, jobs } = setup();
  jobs.start("tester", "42");
  assert.throws(() => jobs.start("tester", "42"), /a session runs in its terminal already/);
  assert.throws(() => jobs.start("tester", "42"), /a session runs in its terminal already/);
  assert.equal(made[0].sent.length, 1);
});

test("#85: a command the person runs in the job's tab makes it busy until it ends, and its end is no failure", () => {
  const { made, jobs } = setup();
  const r = record();
  const t = jobs.start("tester", "42");
  jobs.ended(t, 0, r.io);
  jobs.started(t);
  assert.throws(() => jobs.start("coder", "42"), /a session runs in its terminal already/);
  const mine = record();
  jobs.ended(t, 1, mine.io);
  assert.deepEqual(mine.failed, []);
  jobs.start("coder", "42");
  assert.equal(made[0].sent.length, 2);
});

test("#85: a value that is refused makes no terminal, types nothing and writes no line", () => {
  const { made, logged, jobs } = setup();
  for (const bad of ["${env:HOME}", "a\nb", "a\u009bb", "a\\b"]) {
    assert.throws(() => jobs.start("coder", bad));
    assert.throws(() => jobs.start(bad, "42"));
  }
  assert.deepEqual(made, []);
  assert.deepEqual(logged, []);
});

test("#85: a tab the person closed is made again by the next Start, and the closed one is never typed into", () => {
  const { made, jobs } = setup();
  const t = jobs.start("tester", "42");
  jobs.closed(t);
  jobs.start("tester", "42");
  assert.equal(made.length, 2);
  assert.equal(made[0].sent.length, 1);
  assert.equal(made[1].sent.length, 1);
});

// The end of a stage (#83's rule, moved from the Task to the line)

test("#85: a stage that ends with 1 is one failure notification, the same line in the Output channel, and a read", () => {
  const { jobs } = setup();
  const r = record();
  const t = jobs.start("coder", "303-compare-from-git");
  assert.equal(jobs.ended(t, 1, r.io), true);
  assert.deepEqual(r.failed, ["wb start coder 303-compare-from-git failed with exit status 1."]);
  assert.deepEqual(r.logged, ["wb start coder 303-compare-from-git failed with exit status 1."]);
  assert.equal(r.reads(), 1);
});

test("#85: a stage that ends with 2, 130 or 143 is a failure: only no exit code is no failure", () => {
  for (const code of [2, 130, 143]) {
    const { jobs } = setup();
    const r = record();
    const t = jobs.start("tester", "42");
    jobs.ended(t, code, r.io);
    assert.deepEqual(r.failed, [`wb start tester 42 failed with exit status ${code}.`]);
  }
});

test("#85: a stage that ends with 0 is no failure, writes nothing, and the panel reads again", () => {
  const { jobs } = setup();
  const r = record();
  const t = jobs.start("tester", "42");
  jobs.ended(t, 0, r.io);
  assert.deepEqual(r.failed, []);
  assert.deepEqual(r.logged, []);
  assert.equal(r.reads(), 1);
});

test("#85: a stage that ends with no exit code is no failure, writes nothing, and the panel reads again", () => {
  const { jobs } = setup();
  const r = record();
  const t = jobs.start("tester", "42");
  jobs.ended(t, undefined, r.io);
  assert.deepEqual(r.failed, []);
  assert.deepEqual(r.logged, []);
  assert.equal(r.reads(), 1);
});

test("#85: the end of a command in a terminal that is no job's says nothing and reads nothing", () => {
  const { jobs } = setup();
  const r = record();
  assert.equal(jobs.ended(new Fake({ name: "bash", location: "panel" }), 1, r.io), false);
  assert.deepEqual(r.failed, []);
  assert.deepEqual(r.logged, []);
  assert.equal(r.reads(), 0);
});

// Selecting the row, and "Show session"

test("#85: selecting the row brings the job's open tab forward, and the focus stays in the list", () => {
  const { made, jobs } = setup();
  const t = jobs.start("tester", "42");
  assert.equal(jobs.select("42", true), t);
  assert.equal(jobs.select("42", false), t, "an open tab is brought forward whatever wb says");
  assert.deepEqual(made[0].shown, ["focus", "kept", "kept"]);
  assert.equal(made.length, 1);
  assert.equal(made[0].sent.length, 1, "nothing more is typed");
});

test("#85: selecting the row of a job whose tab was closed makes it again, empty, where wb says a session runs", () => {
  const { made, jobs } = setup();
  jobs.closed(jobs.start("tester", "42"));
  const again = jobs.select("42", true);
  assert.equal(made.length, 2);
  assert.equal(again, made[1]);
  assert.equal(made[1].options.location, EDITOR);
  assert.ok(made[1].options.name.includes("42"));
  assert.deepEqual(made[1].sent, []);
  assert.deepEqual(made[1].shown, ["kept"]);
});

test("#85: selecting the row of a job with no tab, where no session runs, makes nothing", () => {
  const { made, jobs } = setup();
  assert.equal(jobs.select("42", false), undefined);
  jobs.closed(jobs.start("tester", "42"));
  assert.equal(jobs.select("42", false), undefined);
  assert.equal(made.length, 1);
});

test("#85: a tab made again on select is the job's: the next Start of the job types into it once it is idle", () => {
  const { made, jobs } = setup();
  jobs.closed(jobs.start("tester", "42"));
  jobs.select("42", true);
  jobs.start("coder", "42");
  assert.equal(made.length, 2);
  assert.equal(made[1].sent.length, 1);
});

test("#85: Show session does what selecting does, with the focus in the tab", () => {
  const { made, jobs } = setup();
  const t = jobs.start("tester", "42");
  assert.equal(jobs.showSession("42", false), t);
  jobs.closed(t);
  const again = jobs.showSession("42", true);
  assert.equal(again, made[1]);
  assert.deepEqual(made[0].shown, ["focus", "focus"]);
  assert.deepEqual(made[1].shown, ["focus"]);
  assert.deepEqual(made[1].sent, []);
});

test("#85: Show session with no tab, where no session runs, makes nothing and says so", () => {
  const { made, jobs } = setup();
  assert.throws(() => jobs.showSession("42", false), (err: Error) => err.message.includes("42") && /no session/.test(err.message));
  assert.deepEqual(made, []);
});
