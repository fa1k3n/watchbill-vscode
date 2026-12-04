import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { doAction, Runtime } from "../panel/commands";
import { Exec, Io, reportFailure, TaskSpec, WbRefusal } from "../wb/run";
import { TerminalLike, Terminals } from "../wb/terminals";
import { planOf } from "./golden";

// #79: Start runs as a VS Code Task, Accept as a process through the one module with the view's progress, every command
// line goes to the Output channel, a failure is an error notification with "Show Output", and the panel reads again.

class Fake implements TerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

const trusted = { trusted: true, flatpak: false, folder: "/repo" };

function setup(outcome: { code: number; stdout?: string; stderr?: string } | Error = { code: 0 }) {
  const made: Fake[] = [];
  const terminals = new Terminals(() => {
    const t = new Fake();
    made.push(t);
    return t;
  });
  const log: string[] = [];
  const failed: string[] = [];
  const specs: TaskSpec[] = [];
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
  const rt: Runtime = { terminals, task: (spec) => specs.push(spec), io };
  return { made, rt, log, failed, specs, calls, order };
}

test("Start makes a Task: wb start <role> <job>, each value one word, in a terminal of its own, shown and focused", async () => {
  const { made, rt, specs } = setup();
  const plan = planOf("in_the_flow");
  await doAction(rt, trusted, plan.number, { kind: "start", role: plan.waits_for.role });
  assert.equal(specs.length, 1);
  assert.equal(specs[0].command, "wb");
  assert.deepEqual(specs[0].args, [
    { value: "start", quoting: "strong" },
    { value: plan.waits_for.role, quoting: "strong" },
    { value: plan.number, quoting: "strong" },
  ]);
  assert.equal(specs[0].cwd, "/repo");
  assert.equal(specs[0].panel, "new");
  assert.equal(specs[0].focus, true);
  assert.equal(specs[0].reveal, "always");
  assert.deepEqual(made, [], "no terminal of the extension's own is used");
});

test("Start's value with a quote, a space or a shell word stays one word of the Task, never run", async () => {
  const { rt, specs } = setup();
  await doAction(rt, trusted, "it's $(rm -rf ~); `x`", { kind: "start", role: "coder" });
  assert.deepEqual(specs[0].args[2], { value: "it's $(rm -rf ~); `x`", quoting: "strong" });
});

test("Start refuses a value with a line break, and makes no Task and writes no line", async () => {
  const { rt, specs, log } = setup();
  await assert.rejects(doAction(rt, trusted, "a\nrm -rf ~", { kind: "start", role: "coder" }));
  await assert.rejects(doAction(rt, trusted, "a", { kind: "start", role: "coder\r" }));
  assert.deepEqual(specs, []);
  assert.deepEqual(log, []);
});

test("Start writes its command line to the Output channel", async () => {
  const { rt, log } = setup();
  await doAction(rt, trusted, "183", { kind: "start", role: "coder" });
  assert.deepEqual(log, ["wb 'start' 'coder' '183'"]);
});

test("Start in a workspace that is not trusted, or a Flatpak VS Code, makes no Task and writes no line", async () => {
  const { rt, specs, log } = setup();
  await assert.rejects(
    doAction(rt, { trusted: false, flatpak: false }, "183", { kind: "start", role: "coder" }),
    (err: WbRefusal) => err.kind === "untrusted",
  );
  await assert.rejects(
    doAction(rt, { trusted: true, flatpak: true }, "183", { kind: "start", role: "coder" }),
    (err: WbRefusal) => err.kind === "flatpak",
  );
  assert.deepEqual(specs, []);
  assert.deepEqual(log, []);
});

test("Accept runs wb accept <job> as a process in the folder of the repository, with no terminal and no Task", async () => {
  const { made, rt, calls, specs } = setup();
  const plan = planOf("plan_to_accept");
  await doAction(rt, trusted, plan.number, { kind: "accept" });
  assert.deepEqual(calls, [{ program: "wb", args: ["accept", plan.number], cwd: "/repo" }]);
  assert.deepEqual(made, []);
  assert.deepEqual(specs, []);
});

test("Accept runs inside the view's progress, and the panel reads again after it ends", async () => {
  const { rt, order } = setup();
  await doAction(rt, trusted, "183", { kind: "accept" });
  assert.deepEqual(order, ["progress start", "exec", "progress end", "read again"]);
});

test("Accept writes its command line to the Output channel, then what wb wrote", async () => {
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

test("Accept used wrongly or in a repository not set up (exit status 2) is a failure with its status", async () => {
  const { rt, failed } = setup({ code: 2, stderr: "not a repository\n" });
  await doAction(rt, trusted, "183", { kind: "accept" });
  assert.equal(failed.length, 1);
  assert.match(failed[0], /exit status 2/);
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
  const { made, rt, calls, specs } = setup();
  await doAction(rt, trusted, "183", { kind: "answer" });
  assert.deepEqual(made.flatMap((t) => t.sent), [`wb 'answer' '183' '--show'`]);
  assert.deepEqual(calls, []);
  assert.deepEqual(specs, []);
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

test("the extension joins the parts: the Task runs from a ShellExecution of quoted words, and a Task's end reads again", () => {
  const ext = readFileSync(join(__dirname, "..", "..", "src", "extension.ts"), "utf8");
  assert.match(ext, /tasks\.executeTask/);
  assert.match(ext, /ShellQuoting\.Strong/);
  assert.match(ext, /onDidEndTaskProcess/);
  assert.match(ext, /reportFailure/);
});
