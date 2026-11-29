/**
 * Refreshing runs `wb status`, which may ask the tracker, so it runs at most once in `ms`: a refresh asked for
 * within the limit runs once at its end.
 */
export class Throttle {
  private last = Number.NEGATIVE_INFINITY;
  private pending = false;

  constructor(
    private readonly ms: number,
    private readonly fn: () => void,
    private readonly now: () => number = Date.now,
    private readonly later: (fn: () => void, ms: number) => void = (fn, ms) => {
      setTimeout(fn, ms);
    },
  ) {}

  ask(): void {
    const t = this.now();
    if (t - this.last >= this.ms) {
      this.last = t;
      this.fn();
      return;
    }
    if (!this.pending) {
      this.pending = true;
      this.later(
        () => {
          this.pending = false;
          this.last = this.now();
          this.fn();
        },
        this.ms - (t - this.last),
      );
    }
  }
}
