import { Panel } from "./model";

/** A read that ended: the panel it shows, or that `wb` could not be read. */
type Ended = { state: "shown"; panel: Panel } | { state: "cannot-read" };

/**
 * When the one notification is given (#105): on the turn from no plan needing the person to some. It remembers which
 * plans need the person by the last word `wb` gave on each, so a plan that is not read for a while gives no second
 * notice when it is read again; it holds back no other plan's. Its loss changes nothing that is shown: the next read is
 * then a first one, which gives no notice.
 * Nothing here imports VS Code, so that it is tested as it runs.
 */
export class Notice {
  /** The numbers of the plans that need the person; `undefined` before the first read of the repository. */
  private needing: ReadonlySet<string> | undefined;
  /** Whether the last read of `wb` showed no plan that needs the person. */
  private none = false;

  /** A read ended. True where the notice is to be given; `enabled` is the setting, and the reads are followed without it. */
  ended(now: Ended, enabled: boolean): boolean {
    if (now.state !== "shown") {
      return false;
    }
    const rows = now.panel.groups.flatMap((g) => g.rows);
    const before = this.needing;
    const none = this.none;
    const yours = rows.filter((r) => r.category === "needs_you").map((r) => r.number);
    // A plan not read keeps what was known of it; one that is read and not the person's, or not listed, is forgotten.
    const kept = rows.filter((r) => r.category === "not_read" && before?.has(r.number)).map((r) => r.number);
    this.needing = new Set([...yours, ...kept]);
    this.none = yours.length === 0;
    return enabled && before !== undefined && none && yours.some((n) => !before.has(n));
  }

  /** The repository shown changed (#88): nothing of the one before is known, and the next read is a first one. */
  moved(): void {
    this.needing = undefined;
  }
}
