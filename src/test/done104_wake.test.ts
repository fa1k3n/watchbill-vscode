import { strict as assert } from "node:assert";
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

test("#104: where the read asked for is stopped, one more is asked for after a minute, and no other until a complete read", () => {
  const { wake, timers, reads } = setup();
  wake.after(status(plan({ done: false, quiet: 290 })));
  timers[0].fire();
  wake.stopped();
  assert.deepEqual(timers.map((t) => t.ms), [11000, 60000]);
  wake.stopped();
  timers[1].fire();
  assert.equal(reads(), 2);
  wake.stopped();
  assert.equal(timers.length, 2);
  // A complete read begins again.
  wake.after(status(plan({ done: false, quiet: 290 })));
  timers[2].fire();
  wake.stopped();
  assert.deepEqual(timers.map((t) => t.ms), [11000, 60000, 11000, 60000]);
});

test("#104: a stopped read that was not asked for leaves the timer as it is, and sets none", () => {
  const { wake, timers, live } = setup();
  wake.stopped();
  assert.equal(timers.length, 0);
  wake.after(status(plan({ done: false, quiet: 290 })));
  wake.stopped();
  assert.deepEqual([timers.length, live().length], [1, 1]);
});

test("#104: the one read more is cancelled as the timer is: by a complete read, and by cancelling, also before it is set", () => {
  const { wake, timers, live } = setup();
  const asked = () => {
    wake.after(status(plan({ done: false, quiet: 290 })));
    timers[timers.length - 1].fire();
    timers[timers.length - 1].cancelled = true;
  };
  asked();
  wake.stopped();
  wake.after(status());
  assert.equal(live().length, 0);
  asked();
  wake.stopped();
  wake.cancel();
  assert.equal(live().length, 0);
  asked();
  wake.cancel();
  wake.stopped();
  assert.equal(live().length, 0);
});
