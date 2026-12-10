import { strict as assert } from "node:assert";
import { test } from "node:test";
import { JobTerminalLike, JobTerminals, typeWhenReady } from "../wb/jobterminals";

// #85, found on a real VS Code (web build, 2026-12-10): a line typed into a terminal just made, before its shell reads,
// is echoed by the terminal and then drawn again by the shell, and the separator lands at the end of the echoed line.
// So the line is typed once VS Code says the terminal's shell integration is active, or after a short wait where it
// never is (a shell without it), and only once.

class T implements JobTerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

function shell(activeNow: T[] = []) {
  const listeners = new Set<(t: T) => void>();
  const timers: { ms: number; f: () => void }[] = [];
  return {
    timers,
    activate: (t: T) => [...listeners].forEach((l) => l(t)),
    listening: () => listeners.size,
    kit: {
      active: (t: T) => activeNow.includes(t),
      onActive: (l: (t: T) => void) => {
        listeners.add(l);
        return { dispose: () => listeners.delete(l) };
      },
      after: (ms: number, f: () => void) => timers.push({ ms, f }),
    },
  };
}

test("#85: a line is typed at once into a terminal whose shell integration is active", () => {
  const t = new T();
  const s = shell([t]);
  typeWhenReady(t, "line", s.kit);
  assert.deepEqual(t.sent, ["line"]);
  assert.equal(s.listening(), 0);
});

test("#85: a line for a terminal just made waits until its own shell integration is active, and is typed once", () => {
  const t = new T();
  const other = new T();
  const s = shell();
  typeWhenReady(t, "line", s.kit);
  assert.deepEqual(t.sent, []);
  s.activate(other);
  assert.deepEqual(t.sent, [], "another terminal's shell says nothing of this one");
  s.activate(t);
  assert.deepEqual(t.sent, ["line"]);
  s.timers.forEach((x) => x.f());
  s.activate(t);
  assert.deepEqual(t.sent, ["line"]);
  assert.equal(s.listening(), 0);
});

test("#85: where the shell integration never comes, the line is typed after a few seconds, and once", () => {
  const t = new T();
  const s = shell();
  typeWhenReady(t, "line", s.kit);
  assert.equal(s.timers.length, 1);
  assert.ok(s.timers[0].ms >= 1000 && s.timers[0].ms <= 5000, String(s.timers[0].ms));
  s.timers[0].f();
  assert.deepEqual(t.sent, ["line"]);
  s.activate(t);
  assert.deepEqual(t.sent, ["line"]);
  assert.equal(s.listening(), 0);
});

test("#85: the job's terminals type each stage's line through the kit's type, where it is given", () => {
  const typed: [T, string][] = [];
  const jobs = new JobTerminals({
    create: () => new T(),
    location: "editor",
    folder: () => "/repo",
    now: () => new Date(2026, 11, 10, 17, 20),
    log: () => {},
    type: (t: T, line: string) => typed.push([t, line]),
  });
  const t = jobs.start("tester", "42");
  assert.deepEqual(t.sent, []);
  assert.equal(typed.length, 1);
  assert.equal(typed[0][0], t);
  assert.match(typed[0][1], /wb 'start' 'tester' '42'$/);
});
