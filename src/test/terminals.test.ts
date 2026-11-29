import { strict as assert } from "node:assert";
import { test } from "node:test";
import { TerminalLike, Terminals } from "../wb/terminals";

class Fake implements TerminalLike {
  sent: string[] = [];
  constructor(public name: string) {}
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

test("a command is typed into a terminal of the extension's own, made when there is none", () => {
  const made: Fake[] = [];
  const pool = new Terminals(() => {
    const t = new Fake(`wb ${made.length + 1}`);
    made.push(t);
    return t;
  });
  pool.type(["status", "42"]);
  assert.equal(made.length, 1);
  assert.deepEqual(made[0].sent, ["wb 'status' '42'"]);
});

test("an idle terminal of the extension's own is used again", () => {
  const made: Fake[] = [];
  const pool = new Terminals(() => {
    const t = new Fake("wb");
    made.push(t);
    return t;
  });
  pool.type(["status"]);
  pool.ended(made[0]);
  pool.type(["doctor"]);
  assert.equal(made.length, 1);
  assert.equal(made[0].sent.length, 2);
});

test("a terminal where a command runs is never typed into: a new one is made", () => {
  const made: Fake[] = [];
  const pool = new Terminals(() => {
    const t = new Fake("wb");
    made.push(t);
    return t;
  });
  pool.type(["start", "tester", "42"]);
  pool.type(["status", "42"]);
  assert.equal(made.length, 2);
  assert.deepEqual(made[0].sent, ["wb 'start' 'tester' '42'"]);
  assert.deepEqual(made[1].sent, ["wb 'status' '42'"]);
});

test("a terminal the person closed is never typed into again", () => {
  const made: Fake[] = [];
  const pool = new Terminals(() => {
    const t = new Fake("wb");
    made.push(t);
    return t;
  });
  pool.type(["status"]);
  pool.ended(made[0]);
  pool.closed(made[0]);
  pool.type(["status"]);
  assert.equal(made.length, 2);
});

test("a value that cannot be typed safely types nothing", () => {
  const made: Fake[] = [];
  const pool = new Terminals(() => {
    const t = new Fake("wb");
    made.push(t);
    return t;
  });
  assert.throws(() => pool.type(["answer", "42", "one\ntwo"]));
  assert.equal(made.length, 0);
});
