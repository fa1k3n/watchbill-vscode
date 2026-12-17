import { Status } from "../wb/status";

/**
 * The one read that time alone asks for (#104). `done` of a running session changes when it has been quiet for longer
 * than five minutes, and no path of `watch` changes then: "A client that shows it runs `wb status` again once `quiet`
 * would pass 300 seconds" (docs/status.md of watchbill). This says only when to ask `wb`, never whether a session is done.
 */

/** The quiet, in seconds, past which `wb` may give a session as done. */
const QUIET_SECONDS = 300;

/**
 * The seconds until the first session of `status` has been quiet for longer than that; null where time alone changes
 * nothing: each is done, or past it with no commit in its view, or its quiet is not read, or `wb` gives no `done`
 * (before 0.15.0).
 */
export function secondsToWake(status: Status): number | null {
  const waits = status.plans
    .flatMap((p) => p.running ?? [])
    .flatMap((r) => (r.done === false && typeof r.quiet === "number" && r.quiet <= QUIET_SECONDS ? [QUIET_SECONDS + 1 - r.quiet] : []));
  return waits.length === 0 ? null : Math.min(...waits);
}

/** How long after a stopped read the one read more is asked for. */
const AGAIN_MS = 60_000;

/** Runs `later`'s function once after `ms`; what it gives cancels it. */
type Later = (fire: () => void, ms: number) => () => void;

const timeout: Later = (fire, ms) => {
  const t = setTimeout(fire, ms);
  return () => clearTimeout(t);
};

/**
 * At most one read waits: a complete read takes the place of the one before, and it is never asked for on an interval.
 * Where the read asked for is stopped, it is asked for once more, and not again until a complete read.
 */
export class Wake {
  private stop: (() => void) | undefined;
  /** The timer fired, and neither a complete read nor a stopped one has ended since. */
  private asked = false;

  constructor(
    private readonly read: () => void,
    private readonly later: Later = timeout,
  ) {}

  /** A complete read ended with `status`. */
  after(status: Status): void {
    this.cancel();
    const seconds = secondsToWake(status);
    if (seconds !== null) {
      this.wait(seconds * 1000, true);
    }
  }

  /**
   * A read was stopped before it was complete, with no refusal of `wb`: what is shown is the reading before it. Where
   * time had asked for a read, it is asked for once more; else the timer stays as it is.
   */
  stopped(): void {
    if (this.asked) {
      this.asked = false;
      this.wait(AGAIN_MS, false);
    }
  }

  cancel(): void {
    this.stop?.();
    this.stop = undefined;
    this.asked = false;
  }

  private wait(ms: number, asks: boolean): void {
    this.stop = this.later(() => {
      this.stop = undefined;
      this.asked = asks;
      this.read();
    }, ms);
  }
}
