import { canRead, parseVersion } from "../version";
import { parseStatus, Plan, Status } from "../wb/status";

/**
 * The last reading, shown at once on opening while a new read runs (#64), and the rows of a read that runs, as their
 * lines come. It is a cache as `CLAUDE.md` allows: kept in the extension's storage for this workspace, and its loss
 * changes nothing shown after the next read. Nothing here imports VS Code, so that it is tested as it is.
 */

/** The key of the last reading in `workspaceState`. */
export const KEY = "watchbill.lastReading";

/** What is kept of a complete read: the version of `wb` that wrote it, the second it was read, and its lines. */
export interface Kept {
  version: string;
  at: number;
  lines: string[];
}

/**
 * The kept reading, read again, or nothing: where it is not one, or a `wb` or a format the extension does not read
 * wrote it. Nothing is said of a reading not shown; the read that runs says what it says.
 */
export function fromKept(value: unknown): { status: Status; at: number } | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { version, at, lines } = value as Record<string, unknown>;
  if (typeof version !== "string" || typeof at !== "number" || !Array.isArray(lines) || !lines.every((l) => typeof l === "string")) {
    return null;
  }
  const v = parseVersion(version);
  if (!v || !canRead(v)) {
    return null;
  }
  try {
    return { status: parseStatus(lines.join("\n")), at };
  } catch {
    return null;
  }
}

/**
 * What is shown while a read runs: the rows it has named take their places, in the last reading's order, and the last
 * reading's other rows stay. When the read ends, only what it read is shown.
 */
export function merged(last: Status | null, now: Status, ended: boolean): Status {
  if (ended || !last) {
    return now;
  }
  const named = new Map(now.plans.map((p) => [p.number, p]));
  const plans: Plan[] = last.plans.map((p) => named.get(p.number) ?? p);
  const before = new Set(last.plans.map((p) => p.number));
  plans.push(...now.plans.filter((p) => !before.has(p.number)));
  return { repository: now.repository, plans, skipped: last.skipped };
}

/** The age of the reading shown, said quietly: "read 4 min ago". */
export function agoOf(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) {
    return "read just now";
  }
  const minutes = Math.floor(s / 60);
  if (minutes < 60) {
    return `read ${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `read ${hours} h ago`;
  }
  const days = Math.floor(hours / 24);
  return `read ${days} ${days === 1 ? "day" : "days"} ago`;
}

/**
 * The reading shown, and which of its rows a running read has not named yet. A row not named is stale: an action on
 * it waits for the read to end (`whenFresh`).
 */
export class Showing {
  /** The last complete reading, or the kept one; the rows of a running read are merged into it. */
  base: Status | null = null;
  /** The second the kept reading shown was read; null once a read has ended, so that its age goes. */
  readAt: number | null = null;
  private pending: Set<string> | null = null;

  /** The kept reading is shown, read at `at`. */
  shown(status: Status, at: number): void {
    this.base = status;
    this.readAt = at;
  }

  /** A read starts: every row shown is stale until the read names it. */
  start(): void {
    this.pending = new Set((this.base?.plans ?? []).map((p) => p.number));
  }

  /** The status read so far: the rows it names are no longer stale. What is shown now. */
  line(sofar: Status): Status {
    for (const p of sofar.plans) {
      this.pending?.delete(p.number);
    }
    return merged(this.base, sofar, false);
  }

  /** The read ended: with its status, which is shown from now on, or with none where it failed. */
  end(status: Status | null): void {
    this.pending = null;
    if (status) {
      this.base = status;
      this.readAt = null;
    }
  }

  /** The read ended in a line that says why nothing is shown: no reading is shown, nor merged into the next. */
  clear(): void {
    this.pending = null;
    this.base = null;
    this.readAt = null;
  }

  isStale(number: string): boolean {
    return this.pending?.has(number) ?? false;
  }
}

/**
 * An action on a row (Answer, Accept, Next, the gear's menu, copy) waits, where its row is stale, until the read ends
 * (#64). The caller then looks the row up again in what is shown, and does nothing where the read no longer names it.
 */
export async function whenFresh(showing: Showing, number: unknown, settled: () => Promise<void>): Promise<void> {
  if (typeof number === "string" && showing.isStale(number)) {
    await settled();
  }
}
