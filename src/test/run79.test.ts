import { strict as assert } from "node:assert";
import { test } from "node:test";
import { doAction, Runtime } from "../panel/commands";
import { Exec, Io, reportFailure, runWb, setCommandLog, execProgram, WbRefusal } from "../wb/run";
import { JobTerminalLike, JobTerminals } from "../wb/jobterminals";
import { TerminalLike, Terminals } from "../wb/terminals";
import { planOf } from "./golden";

// #79: Start runs in the job's terminal (#85, in place of a VS Code Task), Accept as a process through the one module with the view's progress, every command
// line goes to the Output channel, a failure is an error notification with "Show Output", and the panel reads again.

class Fake implements TerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

/** The job's terminal of #85: what is typed into it. */
class JobFake implements JobTerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

const PRINTF = String.raw`printf '\033[1;34m%s\033[0m\n'`;

const trusted = { trusted: true, flatpak: false, folder: "/repo" };

test.afterEach(() => setCommandLog(undefined));

function setup(outcome: { code: number; stdout?: string; stderr?: string } | Error = { code: 0 }) {
  const made: Fake[] = [];
  const terminals = new Terminals(() => {
    const t = new Fake();
    made.push(t);
    return t;
  });
  const log: string[] = [];
  const failed: string[] = [];
  const jobsMade: JobFake[] = [];
  const calls: { program: string; args: string[]; cwd?: string }[] = [];
  const order: string[] = [];
  const exec: Exec = async (program, args, cwd) => {
    calls.push({ program, args, cwd });
    order.push("exec");
    if (outcome instanceof Error) {
      throw outcome;
    }
    return { code: outcome.code, stdout: outcome.stdout ?? "", stderr: outcome.stderr ?? "" };
  };
  const io: Io = {
    log: (line) => log.push(line),
    fail: (message) => failed.push(message),
    progress: async (task) => {
      order.push("progress start");
      try {
        return await task();
      } finally {
        order.push("progress end");
      }
    },
    exec,
    ended: () => order.push("read again"),
  };
  // Every command line `runWb` runs goes to the one sink, which is the Output channel.
  setCommandLog((line) => log.push(line));
  const jobs = new JobTerminals({
    create: () => {
      const t = new JobFake();
      jobsMade.push(t);
      return t;
    },
    location: "editor",
    folder: () => "/repo",
    now: () => new Date(2026, 11, 10, 17, 20),
    log: (line) => log.push(line),
  });
  const rt: Runtime = { terminals, jobs, io };
  return { made, rt, log, failed, jobsMade, calls, order };
}

test("Start types wb start <role> <job> into the job's terminal after its separator, each value one word (#85)", async () => {
  const { made, rt, jobsMade } = setup();
  const plan = planOf("in_the_flow");
  await doAction(rt, trusted, plan.number, { kind: "start", role: plan.waits_for.role });
  assert.equal(jobsMade.length, 1);
  assert.deepEqual(jobsMade[0].sent, [
    `${PRINTF} '── ${plan.waits_for.role} · 17:20 ──'; wb 'start' '${plan.waits_for.role}' '${plan.number}'`,
  ]);
  assert.deepEqual(made, [], "no other terminal of the extension's own is used");
});

test("Start's value with a quote, a space or a shell word is typed as one word, never run (#85)", async () => {
  const { rt, jobsMade } = setup();
  await doAction(rt, trusted, "it's $(rm -rf ~); `x`", { kind: "start", role: "coder" });
  assert.deepEqual(jobsMade[0].sent, [`${PRINTF} '── coder · 17:20 ──'; wb 'start' 'coder' 'it'\\''s $(rm -rf ~); \`x\`'`]);
});

test("Start refuses a value with a line break, ${, a C1 control character or a backslash, and types nothing and writes no line (#85)", async () => {
  const { rt, jobsMade, log } = setup();
  for (const bad of ["a\nrm -rf ~", "${env:HOME}", "a\u009bb", "a\\b"]) {
    await assert.rejects(doAction(rt, trusted, bad, { kind: "start", role: "coder" }));
    await assert.rejects(doAction(rt, trusted, "a", { kind: "start", role: bad }));
  }
  await assert.rejects(doAction(rt, trusted, "a", { kind: "start", role: "coder\r" }));
  assert.deepEqual(jobsMade, []);
  assert.deepEqual(log, []);
});

test("Start while the job's terminal is busy types nothing, makes no second one, and says so (#85)", async () => {
  const { rt, jobsMade, log } = setup();
  await doAction(rt, trusted, "183", { kind: "start", role: "tester" });
  await assert.rejects(doAction(rt, trusted, "183", { kind: "start", role: "coder" }), {
    message: "183: a session runs in its terminal already.",
  });
  assert.equal(jobsMade.length, 1);
  assert.equal(jobsMade[0].sent.length, 1);
  assert.deepEqual(log, ["wb 'start' 'tester' '183'"]);
});

test("Start writes its command line to the Output channel", async () => {
  const { rt, log } = setup();
  await doAction(rt, trusted, "183", { kind: "start", role: "coder" });
  assert.deepEqual(log, ["wb 'start' 'coder' '183'"]);
});

test("Start in a workspace that is not trusted, or a Flatpak VS Code, types nothing and writes no line", async () => {
  const { rt, jobsMade, log } = setup();
  await assert.rejects(
    doAction(rt, { trusted: false, flatpak: false }, "183", { kind: "start", role: "coder" }),
    (err: WbRefusal) => err.kind === "untrusted",
  );
  await assert.rejects(
    doAction(rt, { trusted: true, flatpak: true }, "183", { kind: "start", role: "coder" }),
    (err: WbRefusal) => err.kind === "flatpak",
  );
  assert.deepEqual(jobsMade, []);
  assert.deepEqual(log, []);
});

test("Accept runs wb accept <job> as a process in the folder of the repository, with no terminal", async () => {
  const { made, rt, calls, jobsMade } = setup();
  const plan = planOf("plan_to_accept");
  await doAction(rt, trusted, plan.number, { kind: "accept" });
  assert.deepEqual(calls, [{ program: "wb", args: ["accept", plan.number], cwd: "/repo" }]);
  assert.deepEqual(made, []);
  assert.deepEqual(jobsMade, []);
});

test("Accept runs inside the view's progress, and the panel reads again after it ends", async () => {
  const { rt, order } = setup();
  await doAction(rt, trusted, "183", { kind: "accept" });
  assert.deepEqual(order, ["progress start", "exec", "progress end", "read again"]);
});

test("Accept writes its command line to the Output channel (through runWb), then what wb wrote", async () => {
  const { rt, log } = setup({ code: 0, stdout: "accepted\nplan 183\n", stderr: "note\n" });
  await doAction(rt, trusted, "183", { kind: "accept" });
  assert.equal(log[0], "wb 'accept' '183'");
  assert.ok(log.includes("accepted"));
  assert.ok(log.includes("plan 183"));
  assert.ok(log.includes("note"));
});

test("Accept with exit status 0 gives no failure", async () => {
  const { rt, failed } = setup({ code: 0 });
  await doAction(rt, trusted, "183", { kind: "accept" });
  assert.deepEqual(failed, []);
});

test("Accept that wb refuses (exit status 1) is a failure that says so and the status, and the panel reads again", async () => {
  const { rt, failed, order } = setup({ code: 1, stderr: "plan changed\n" });
  await doAction(rt, trusted, "183", { kind: "accept" });
  assert.equal(failed.length, 1);
  assert.match(failed[0], /wb accept 183/);
  assert.match(failed[0], /failed/);
  assert.match(failed[0], /exit status 1/);
  assert.equal(order[order.length - 1], "read again");
});

test("Accept used wrongly or in a repository not set up (exit status 2) is a failure with its status, and the whole output is in the Output channel before it", async () => {
  const { rt, failed, log } = setup({ code: 2, stdout: "out one\n", stderr: "not a repository\nsecond line\n" });
  await doAction(rt, trusted, "183", { kind: "accept" });
  assert.equal(failed.length, 1);
  assert.match(failed[0], /exit status 2/);
  for (const l of ["out one", "not a repository", "second line"]) {
    assert.ok(log.includes(l), l);
  }
});

test("a failed Accept's output is logged before the notification is raised", async () => {
  const order: string[] = [];
  const io: Io = {
    log: (l) => order.push(`log ${l}`),
    fail: () => order.push("fail"),
    progress: (t) => t(),
    exec: async () => ({ code: 1, stdout: "", stderr: "why\n" }),
  };
  const jobs = new JobTerminals({
    create: () => new JobFake(),
    location: "editor",
    folder: () => "/repo",
    now: () => new Date(),
    log: () => {},
  });
  await doAction({ terminals: new Terminals(() => new Fake()), jobs, io }, trusted, "183", { kind: "accept" });
  assert.deepEqual(order, ["log why", "fail"]);
});

test("every command line runWb runs is written to the log, reads included, and a refused one writes none", async () => {
  const lines: string[] = [];
  setCommandLog((l) => lines.push(l));
  const exec: Exec = async () => ({ code: 0, stdout: "", stderr: "" });
  await runWb(["status", "--format", "json"], trusted, exec);
  await runWb(["--version"], trusted, exec);
  assert.deepEqual(lines, ["wb 'status' '--format' 'json'", "wb '--version'"]);
  await assert.rejects(runWb(["status"], { trusted: false, flatpak: false }, exec));
  assert.equal(lines.length, 2);
});

test("a process gets no standard input: a program that reads it ends at once instead of waiting", async () => {
  const outcome = await execProgram("cat", []);
  assert.equal(outcome.code, 0);
  assert.equal(outcome.stdout, "");
});

test("Accept where wb is not on PATH is a failure, and the panel reads again", async () => {
  const gone = Object.assign(new Error("spawn wb ENOENT"), { code: "ENOENT" });
  const { rt, failed, order, log } = setup(gone);
  await doAction(rt, trusted, "183", { kind: "accept" });
  assert.equal(failed.length, 1);
  assert.match(failed[0], /PATH/);
  assert.ok(log.some((l) => /PATH/.test(l)));
  assert.equal(order[order.length - 1], "read again");
});

test("Accept in a workspace that is not trusted runs nothing, writes no line and does not read again", async () => {
  const { rt, calls, log, order } = setup();
  await assert.rejects(
    doAction(rt, { trusted: false, flatpak: false }, "183", { kind: "accept" }),
    (err: WbRefusal) => err.kind === "untrusted",
  );
  assert.deepEqual(calls, []);
  assert.deepEqual(log, []);
  assert.deepEqual(order, []);
});

test("Answer is still typed into a terminal as wb answer <job> --show", async () => {
  const { made, rt, calls, jobsMade } = setup();
  await doAction(rt, trusted, "183", { kind: "answer" });
  assert.deepEqual(made.flatMap((t) => t.sent), [`wb 'answer' '183' '--show'`]);
  assert.deepEqual(calls, []);
  assert.deepEqual(jobsMade, []);
});

test("a failure is an error notification with a Show Output button, which shows the Output channel", async () => {
  const shown: { message: string; buttons: string[] }[] = [];
  let output = 0;
  await reportFailure("wb accept 183 failed with exit status 1.", {
    error: async (message, ...buttons) => {
      shown.push({ message, buttons });
      return "Show Output";
    },
    showOutput: () => {
      output += 1;
    },
  });
  assert.deepEqual(shown, [{ message: "wb accept 183 failed with exit status 1.", buttons: ["Show Output"] }]);
  assert.equal(output, 1);
});

test("a failure dismissed without the button does not show the Output channel", async () => {
  let output = 0;
  await reportFailure("x", { error: async () => undefined, showOutput: () => (output += 1) });
  assert.equal(output, 0);
});
