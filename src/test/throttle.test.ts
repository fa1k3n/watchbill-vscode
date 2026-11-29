import { strict as assert } from "node:assert";
import { test } from "node:test";
import { Throttle } from "../wb/throttle";

test("refreshes asked for within the limit run once now and once at its end", () => {
  let now = 0;
  const timers: { at: number; fn: () => void }[] = [];
  let runs = 0;
  const t = new Throttle(
    5000,
    () => runs++,
    () => now,
    (fn, ms) => {
      timers.push({ at: now + ms, fn });
    },
  );
  t.ask();
  t.ask();
  t.ask();
  assert.equal(runs, 1);
  now = 5000;
  timers.splice(0).forEach((x) => x.fn());
  assert.equal(runs, 2);
});

test("a refresh asked for after the limit runs at once", () => {
  let now = 0;
  let runs = 0;
  const t = new Throttle(
    5000,
    () => runs++,
    () => now,
    () => {},
  );
  t.ask();
  now = 6000;
  t.ask();
  assert.equal(runs, 2);
});
