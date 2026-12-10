import { strict as assert } from "node:assert";
import { test } from "node:test";
import { TerminalLike, Terminals } from "../wb/terminals";

// #79: what is typed into a terminal of the extension's own is written to the Output channel. The tests of Start as a
// VS Code Task went with #85: Start types into the job's terminal (jobterminal85.test.ts, run79.test.ts).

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
