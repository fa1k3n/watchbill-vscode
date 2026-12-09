import { strict as assert } from "node:assert";
import { test } from "node:test";
import { taskEnded, TASK_SOURCE } from "../wb/task";

// #83: a Start's Task that ends with an exit status other than 0 is a failure, said as Accept's is: an error
// notification with "Show Output" (`fail`), and the same line in the Output channel (`log`). A Task the person ended is
// not a failure: VS Code gives it no exit code (`TaskProcessEndEvent.exitCode` is `undefined` "when the task is
// terminated"). Only that counts as ended by the person; any exit status but 0 is a failure, 130 and 143 too.

function record() {
  const logged: string[] = [];
  const failed: string[] = [];
  return { logged, failed, io: { log: (l: string) => logged.push(l), fail: (m: string) => failed.push(m) } };
}

const start = { source: TASK_SOURCE, definition: { type: "watchbill", role: "coder", job: "303-compare-from-git" } };

test("a Start's Task that ends with 1 is one failure notification, and the same line in the Output channel", () => {
  const r = record();
  taskEnded(start, 1, r.io);
  assert.deepEqual(r.failed, ["wb start coder 303-compare-from-git failed with exit status 1."]);
  assert.deepEqual(r.logged, ["wb start coder 303-compare-from-git failed with exit status 1."]);
});

test("a Start's Task that ends with 2 says 2", () => {
  const r = record();
  taskEnded({ source: TASK_SOURCE, definition: { type: "watchbill", role: "tester", job: "42" } }, 2, r.io);
  assert.deepEqual(r.failed, ["wb start tester 42 failed with exit status 2."]);
  assert.deepEqual(r.logged, ["wb start tester 42 failed with exit status 2."]);
});

test("a Start's Task that ends with 0 is no failure, and writes nothing", () => {
  const r = record();
  taskEnded(start, 0, r.io);
  assert.deepEqual(r.failed, []);
  assert.deepEqual(r.logged, []);
});

test("a Start's Task the person ended, with no exit code, is no failure, and writes nothing", () => {
  const r = record();
  taskEnded(start, undefined, r.io);
  assert.deepEqual(r.failed, []);
  assert.deepEqual(r.logged, []);
});

test("a Start's Task that ends with 130 or 143 is a failure: only a Task with no exit code counts as ended by the person", () => {
  for (const code of [130, 143]) {
    const r = record();
    taskEnded(start, code, r.io);
    assert.deepEqual(r.failed, [`wb start coder 303-compare-from-git failed with exit status ${code}.`]);
  }
});

test("a Task that is not the extension's, of another source or type, that ends with 1 says nothing", () => {
  for (const other of [
    { source: "Workspace", definition: { type: "watchbill", role: "coder", job: "1" } },
    { source: TASK_SOURCE, definition: { type: "shell", role: "coder", job: "1" } },
    { source: "npm", definition: { type: "npm", script: "test" } },
  ]) {
    const r = record();
    taskEnded(other, 1, r.io);
    assert.deepEqual(r.failed, []);
    assert.deepEqual(r.logged, []);
  }
});
