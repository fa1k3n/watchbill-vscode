import { canRead, parseVersion } from "../version";
import { parseStatus, Plan, Status } from "../wb/status";

/**
 * The last reading, shown at once on opening while a new read runs (#64), and the rows of a read that runs, as their
 * lines come. It is a cache as `CLAUDE.md` allows: kept in the extension's storage for this workspace, and its loss
 * changes nothing shown after the next read. Nothing here imports VS Code, so that it is tested as it is.
 */

/** The key of the last reading in `workspaceState`. */
export const KEY = "watchbill.lastReading";

/** The key of the folder the last reading was read in (#88): one reading is kept, for the repository read last. */
export const FOLDER_KEY = "watchbill.lastReadingFolder";

/**
 * The key of Show done plans (#126), in `workspaceState` and as the context key that swaps the two commands of the view's
 * title bar. A setting of the view, as VS Code keeps a view's filter: it is no state of `wb`, and its loss shows done plans
 * hidden, as at first.
 */
export const SHOW_DONE_KEY = "watchbill.showDone";

/** Whether done plans are shown: only where `true` is kept; off at first. */
export function showDoneOf(state: { get(key: string): unknown }): boolean {
  return state.get(SHOW_DONE_KEY) === true;
}

/** Keeps Show done plans in the workspace's storage, and sets the context key that swaps the title bar's two commands. */
export async function keepShowDone(
  state: { update(key: string, value: unknown): PromiseLike<void> },
  setContext: (key: string, value: unknown) => unknown,
  value: boolean,
): Promise<void> {
  setContext(SHOW_DONE_KEY, value);
  await state.update(SHOW_DONE_KEY, value);
}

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
 * The kept reading, shown again only where it was read in `folder`, the repository shown now (#88). A reading kept with
 * no folder, as before #88, is not shown.
 */
export function keptFor<T>(kept: T | null | undefined, keptFolder: unknown, folder: string | undefined): T | null {
  if (folder === undefined || keptFolder !== folder) {
    return null;
  }
  return kept ?? null;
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

/** The reading shown, and the age of a kept reading while it is shown. */
export class Showing {
  /** The last complete reading, or the kept one; the rows of a running read are merged into it. */
  base: Status | null = null;
  /** The second the kept reading shown was read; null once a read has ended, so that its age goes. */
  readAt: number | null = null;

  /** The kept reading is shown, read at `at`. */
  shown(status: Status, at: number): void {
    this.base = status;
    this.readAt = at;
  }

  /** The status read so far, merged into the reading shown: what is shown now. */
  line(sofar: Status): Status {
    return merged(this.base, sofar, false);
  }

  /** The read ended: with its status, which is shown from now on, or with none where it failed. */
  end(status: Status | null): void {
    if (status) {
      this.base = status;
      this.readAt = null;
    }
  }

  /** The read ended in a line that says why nothing is shown: no reading is shown, nor merged into the next. */
  clear(): void {
    this.base = null;
    this.readAt = null;
  }
}
