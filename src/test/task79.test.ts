import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { makeTask, Kit } from "../wb/task";
import { taskSpec } from "../wb/run";
import { TerminalLike, Terminals } from "../wb/terminals";

// #79, the review of PR #80: the Task runs `wb` with no shell, each value an argument of its own, and each Start has its
// own definition, so that two Starts are two tasks. The fakes record what VS Code's constructors are given.

interface FakeTask {
  definition: unknown;
  name: string;
  source: string;
  execution: unknown;
  presentationOptions?: { reveal: string; focus: boolean; panel: string; clear: boolean };
}

const kit: Kit<FakeTask, { process: string; args: string[]; options: { cwd?: string } }, string, string> = {
  process: (process, args, options) => ({ process, args, options }),
  task: (definition, name, source, execution) => ({ definition, name, source, execution }),
  reveal: "always",
  panel: "new",
};
const where = { trusted: true, flatpak: false, folder: "/repo" };

test("the Task's execution is a process of wb with the values as separate, unchanged arguments, and no shell", () => {
  const hostile = "it's $(rm -rf ~); `x` \"y\"";
  const task = makeTask(kit, taskSpec(["start", "coder", hostile], where, { role: "coder", job: hostile }));
  assert.deepEqual(task.execution, { process: "wb", args: ["start", "coder", hostile], options: { cwd: "/repo" } });
});

test("the Task's definition holds the type, the role and the job, so two Starts of different jobs or roles differ", () => {
  const one = makeTask(kit, taskSpec(["start", "coder", "1"], where, { role: "coder", job: "1" }));
  const two = makeTask(kit, taskSpec(["start", "coder", "2"], where, { role: "coder", job: "2" }));
  const three = makeTask(kit, taskSpec(["start", "tester", "1"], where, { role: "tester", job: "1" }));
  assert.deepEqual(one.definition, { type: "watchbill", role: "coder", job: "1" });
  assert.notDeepEqual(one.definition, two.definition);
  assert.notDeepEqual(one.definition, three.definition);
  assert.equal(one.source, "Watchbill");
  assert.equal(one.name, "wb start coder 1");
});

test("the Task is shown and focused in a terminal panel of its own", () => {
  const task = makeTask(kit, taskSpec(["start", "coder", "1"], where, { role: "coder", job: "1" }));
  assert.deepEqual(task.presentationOptions, { reveal: "always", focus: true, panel: "new", clear: false });
});

test("a value with a control character makes no Task", () => {
  assert.throws(() => taskSpec(["start", "coder", "a\nb"], where, { role: "coder", job: "a\nb" }));
});

test("package.json declares the watchbill task type with the required role and job", () => {
  const pkg = JSON.parse(readFileSync(join(__dirname, "..", "..", "package.json"), "utf8"));
  const def = pkg.contributes.taskDefinitions.find((d: { type: string }) => d.type === "watchbill");
  assert.ok(def);
  assert.deepEqual([...def.required].sort(), ["job", "role"]);
  assert.equal(def.properties.role.type, "string");
  assert.equal(def.properties.job.type, "string");
});

test("a command typed into a terminal is written to the log", () => {
  class T implements TerminalLike {
    sendText(): void {}
    show(): void {}
  }
  const lines: string[] = [];
  const pool = new Terminals(() => new T(), (l) => lines.push(l));
  pool.type(["status", "42"]);
  pool.type(["answer", "it's", "--show"]);
  assert.deepEqual(lines, ["wb 'status' '42'", "wb 'answer' 'it'\\''s' '--show'"]);
});

test("a value that cannot be quoted writes no line", () => {
  class T implements TerminalLike {
    sendText(): void {}
    show(): void {}
  }
  const lines: string[] = [];
  const pool = new Terminals(() => new T(), (l) => lines.push(l));
  assert.throws(() => pool.type(["status", "a\nb"]));
  assert.deepEqual(lines, []);
});

test("a value with ${ makes no Task and writes no line: VS Code would replace it before wb starts", async () => {
  const { doAction } = await import("../panel/commands");
  const lines: string[] = [];
  const made: unknown[] = [];
  const rt = {
    terminals: new Terminals(() => ({ sendText() {}, show() {} })),
    task: (s: unknown) => made.push(s),
    io: { log: (l: string) => lines.push(l), fail: () => {}, progress: <T>(t: () => Promise<T>) => t() },
  };
  for (const value of ["${command:some.id}", "${env:HOME}", "a${input:x}b", "${workspaceFolder}"]) {
    assert.throws(() => taskSpec(["start", "coder", value], where, { role: "coder", job: value }));
    await assert.rejects(doAction(rt, where, value, { kind: "start", role: "coder" }));
    await assert.rejects(doAction(rt, where, "1", { kind: "start", role: value }));
  }
  assert.deepEqual(made, []);
  assert.deepEqual(lines, []);
});

test("a value with a dollar sign alone, or a brace alone, is a Task as before", () => {
  assert.doesNotThrow(() => taskSpec(["start", "coder", "$HOME{x}"], where, { role: "coder", job: "$HOME{x}" }));
});
