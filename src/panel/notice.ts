import { Panel } from "./model";

/** A read that ended: the panel it shows, or that `wb` could not be read. */
type Ended = { state: "shown"; panel: Panel } | { state: "cannot-read" };

/**
 * When the one notification is given (#105): on the turn from no plan needing the person to some. It remembers which
 * plans need the person by the last word `wb` gave on each, so a read that says nothing of a plan changes nothing that
 * is known of it. Its loss changes nothing that is shown: the next read is then a first one, which gives no notice.
 * Nothing here imports VS Code, so that it is tested as it runs.
 */
export class Notice {
  /** The numbers of the plans that need the person; `undefined` before the first read of the repository. */
  private needing: ReadonlySet<string> | undefined;

  /** A read ended. True where the notice is to be given; `enabled` is the setting, and the reads are followed without it. */
  ended(now: Ended, enabled: boolean): boolean {
    if (now.state !== "shown") {
      return false;
    }
    const before = this.needing;
    const needing = new Set<string>();
    for (const row of now.panel.groups.flatMap((g) => g.rows)) {
      // A plan not read keeps what was known of it; one that is read and not the person's, or not listed, is forgotten.
      if (row.category === "needs_you" || (row.category === "not_read" && before?.has(row.number))) {
        needing.add(row.number);
      }
    }
    this.needing = needing;
    return enabled && before?.size === 0 && needing.size > 0;
  }

  /** The repository shown changed (#88): nothing of the one before is known, and the next read is a first one. */
  moved(): void {
    this.needing = undefined;
  }
}
