import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { secondsToWake, Wake } from "../panel/wake";
import { parseStatus, Status } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #104: `done` of a running session changes with time alone, and with none of the paths of `watch`: "A client that shows
// it runs `wb status` again once `quiet` would pass 300 seconds" (docs/status.md of watchbill). So a complete read asks
// for one read more at that time, and no other. Whether the session is done then is wb's to say.

const plan = (...sessions: Line[]): Line => ({
  ...planOf("running"),
  running: sessions.map((s) => ({ ...planOf("running").running[0], ...s })),
});
const status = (...plans: Line[]): Status => parseStatus(together(plans));

test("#104: the read is for the moment a session's quiet passes 300 seconds", () => {
  assert.equal(secondsToWake(status(plan({ done: false, quiet: 0 }))), 301);
  assert.equal(secondsToWake(status(plan({ done: false, quiet: 290 }))), 11);
  assert.equal(secondsToWake(status(plan({ done: false, quiet: 300 }))), 1);
});

test("#104: the soonest of every session of every plan is taken", () => {
  const s = status(plan({ done: false, quiet: 10 }, { done: false, quiet: 200 }), plan({ done: false, quiet: 100 }));
  assert.equal(secondsToWake(s), 101);
});

test("#104: no read is asked for where time alone changes nothing", () => {
  assert.equal(secondsToWake(status(plan({ done: false, quiet: 301 }))), null, "past it and not done: no commit in its view");
  assert.equal(secondsToWake(status(plan({ done: true, quiet: 600 }))), null, "done already");
  assert.equal(secondsToWake(status(plan({ done: false, quiet: null }))), null, "quiet is not read");
  assert.equal(secondsToWake(status(plan({ done: undefined, quiet: 10 }))), null, "a wb before 0.15.0");
  assert.equal(secondsToWake(status({ ...plan(), running: null })), null, "no state folder is known");
  assert.equal(secondsToWake(status()), null);
});

function setup() {
  const timers: { ms: number; fire: () => void; cancelled: boolean }[] = [];
  let reads = 0;
  const wake = new Wake(
    () => (reads += 1),
    (fire, ms) => {
      const t = { ms, fire, cancelled: false };
      timers.push(t);
      return () => void (t.cancelled = true);
    },
  );
  return { wake, timers, reads: () => reads, live: () => timers.filter((t) => !t.cancelled) };
}

test("#104: one read is asked for, once, and none after it until the next complete read", () => {
  const { wake, timers, reads } = setup();
  wake.after(status(plan({ done: false, quiet: 290 })));
  assert.deepEqual(timers.map((t) => t.ms), [11000]);
  timers[0].fire();
  assert.equal(reads(), 1);
  // Its session is not done, as it has no commit: nothing more is asked for.
  wake.after(status(plan({ done: false, quiet: 301 })));
  assert.equal(timers.length, 1);
});

test("#104: each complete read takes the place of the one before, and cancelling leaves none", () => {
  const { wake, timers, live } = setup();
  wake.after(status(plan({ done: false, quiet: 100 })));
  wake.after(status(plan({ done: false, quiet: 5 })));
  assert.deepEqual(timers.map((t) => t.cancelled), [true, false]);
  wake.after(status());
  assert.equal(live().length, 0);
  wake.after(status(plan({ done: false, quiet: 5 })));
  wake.cancel();
  assert.equal(live().length, 0);
});

test("#104: the view asks for it after a complete read, and cancels it where wb cannot be read, on a move and at its end", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  const body = (head: string): string => {
    const at = view.indexOf(head);
    assert.ok(at >= 0, head);
    return view.slice(at, view.indexOf("\n  }\n", at));
  };
  assert.match(view, /new Wake\(\(\) => void this\.refresh\(\)\)/);
  const show = body("private show(before");
  assert.match(show, /this\.wake\.after\(now\.status\)/);
  assert.match(show, /this\.wake\.cancel\(\)/);
  assert.match(body("moved(): Promise<void>"), /this\.wake\.cancel\(\)/);
  assert.match(body("dispose(): void"), /this\.wake\.cancel\(\)/);
});
