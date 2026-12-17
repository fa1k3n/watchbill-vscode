import { strict as assert } from "node:assert";
import { mock, test, TestContext } from "node:test";
import * as run from "../wb/run";
import { Terminals } from "../wb/terminals";
import { Line, planOf, together } from "./golden";
import { install } from "./vscode_stub";

// #104: the read that time alone asks for, held on the view itself (the review of PR #138, f2 and f3): the real
// `PanelView` runs with a stub of `vscode`, a `wb` that answers what the test says, and a clock the test moves.

install();

/** What `wb status` does when it is run: prints, refuses (exit status 2), or is stopped, which no refusal says. */
type Answer = { prints: Line[] } | "refuses" | "is stopped";

const running = (quiet: number, done = false): Answer => ({
  prints: [{ ...planOf("running"), running: [{ ...planOf("running").running[0], quiet, done }] }],
});

/** Lets every promise that can settle do so; `setImmediate` is not one of the clock's. */
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

async function setup(t: TestContext) {
  const { PanelView } = await import("../panel/view");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const answers: (Answer | Promise<Answer>)[] = [];
  const said: unknown[] = [];
  let reads = 0;
  const exec: run.Exec = async (_program, args) => {
    if (args[0] === "--version") {
      return { code: 0, stdout: "wb 0.15.0\n", stderr: "" };
    }
    reads += 1;
    const next = answers.shift();
    assert.ok(next, "a read of wb the test does not expect");
    const answer = await next;
    if (answer === "is stopped") {
      throw new Error("wb was stopped by SIGKILL before it ended, so nothing of this run is read.");
    }
    return answer === "refuses"
      ? { code: 2, stdout: "", stderr: "wb status: it cannot be read\n" }
      : { code: 0, stdout: together(answer.prints), stderr: "" };
  };
  mock.method(run, "execProgram", exec);
  const view = new PanelView(
    () => ({ trusted: true, flatpak: false, folder: "/work/brake" }),
    new Terminals(() => ({ sendText: () => {}, show: () => {} })),
    (err) => said.push(err),
    { get: () => undefined, update: async () => {}, keys: () => [] } as never,
  );
  return {
    view,
    said,
    reads: () => reads,
    /** `wb` answers this, read after read. */
    wb: (...next: (Answer | Promise<Answer>)[]) => void answers.push(...next),
    pass: async (seconds: number) => {
      t.mock.timers.tick(seconds * 1000);
      await settle();
    },
    category: () => view.shownPanel()?.groups[0]?.rows[0]?.category,
  };
}

const DAY = 24 * 60 * 60;

test("#104: the view reads once more when the quiet passes 300 seconds, and shows the plan as yours by wb's word", async (t) => {
  const s = await setup(t);
  s.wb(running(290), running(301, true));
  await s.view.refresh();
  assert.equal(s.category(), "running");
  await s.pass(10);
  assert.equal(s.reads(), 1);
  await s.pass(1);
  assert.equal(s.reads(), 2);
  assert.equal(s.category(), "needs_you");
  await s.pass(DAY);
  assert.equal(s.reads(), 2);
});

test("#104: a read that wb refuses leaves no read waiting", async (t) => {
  const s = await setup(t);
  s.wb(running(290), "refuses");
  await s.view.refresh();
  await s.view.refresh();
  await s.pass(DAY);
  assert.equal(s.reads(), 2);
});

test("#104: a move to another repository leaves no read of the one before waiting", async (t) => {
  const s = await setup(t);
  s.wb(running(290), "is stopped");
  await s.view.refresh();
  await s.view.moved();
  await s.pass(DAY);
  assert.equal(s.reads(), 2);
});

test("#104: the view's end leaves no read waiting", async (t) => {
  const s = await setup(t);
  s.wb(running(290));
  await s.view.refresh();
  s.view.dispose();
  await s.pass(DAY);
  assert.equal(s.reads(), 1);
});

test("#104: where the read that time asked for is stopped, the view asks once more after a minute, and then no more", async (t) => {
  const s = await setup(t);
  s.wb(running(290), "is stopped", "is stopped");
  await s.view.refresh();
  await s.pass(11);
  assert.equal(s.reads(), 2);
  assert.equal(s.category(), "running");
  await s.pass(59);
  assert.equal(s.reads(), 2);
  await s.pass(1);
  assert.equal(s.reads(), 3);
  await s.pass(DAY);
  assert.equal(s.reads(), 3);
  assert.equal(s.said.length, 2, "each failure is said");
});

test("#104: a stopped read that time did not ask for leaves the read that waits as it is", async (t) => {
  const s = await setup(t);
  s.wb(running(290), "is stopped", running(301, true));
  await s.view.refresh();
  await s.view.refresh();
  assert.equal(s.reads(), 2);
  await s.pass(11);
  assert.equal(s.reads(), 3);
  assert.equal(s.category(), "needs_you");
  await s.pass(DAY);
  assert.equal(s.reads(), 3);
});

test("#104: where time asks while a read runs, and that read and the one after it are stopped, one more is asked for", async (t) => {
  const s = await setup(t);
  let stop: (a: Answer) => void = () => {};
  s.wb(running(290), new Promise<Answer>((resolve) => (stop = resolve)), "is stopped", running(400, true));
  await s.view.refresh();
  void s.view.refresh();
  await settle();
  await s.pass(11);
  assert.equal(s.reads(), 2, "one read at a time");
  stop("is stopped");
  await settle();
  assert.equal(s.reads(), 3);
  await s.pass(60);
  assert.equal(s.reads(), 4);
  assert.equal(s.category(), "needs_you");
  await s.pass(DAY);
  assert.equal(s.reads(), 4);
});
