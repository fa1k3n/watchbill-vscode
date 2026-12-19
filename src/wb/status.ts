import { execProgram, Exec, runWb, WbRefusal, Where } from "./run";

/**
 * Reading `wb status --format json` (fa1k3n/watchbill#378): one JSON line for the repository, then one to a plan.
 * Each line carries `"format":1`. A format the extension does not know is said, and nothing is shown. Only the
 * fields wb's example files hold are read (fa1k3n/watchbill#387, copied to `test/golden/`).
 */

/** The format of the JSON lines this extension reads. */
export const FORMAT = 1;

export interface Repository {
  kind: "repository";
  default_branch: string;
  pinned: { version: string | null; revision: string | null };
  installed_is_pinned: boolean;
  /** The paths whose change means `wb status` may say something new, as wb names them. */
  watch: string[];
}

export interface Round {
  role: string;
  round: number;
  model: string | null;
  ran: string | null;
  time: string;
}

/** A session that runs now; `since` is in seconds since 1970, null where its start holds no time. */
export interface Running {
  role: string;
  round: number;
  runner: string | null;
  since: number | null;
  quiet: number | null;
  /** Whether the session is done and waits for the person to exit it, by `wb`'s word (fa1k3n/watchbill#770); absent before `wb` 0.15.0. */
  done?: boolean;
}

export interface Plan {
  kind: "plan";
  number: string;
  /** The plan's name, where `wb` shows one before the hash; null where it shows the hash alone (fa1k3n/watchbill#810). A command is still built from `number`. */
  name: string | null;
  branch: string | null;
  stage: string | null;
  /** Whose move it is, in wb's word; null for a plan that is done. */
  move: string | null;
  person_move: string | null;
  /** Null for a plan that is done, and for an open plan with no next role. */
  waits_for: { role: string; reason: string | null; name: string | null } | null;
  changes: unknown[];
  questions: string[];
  /** The questions answered, by the name `waits_for.name` gives (#158); absent before `wb` gives it, read as none. */
  answered?: string[];
  /** The role whose session needs a person, and its round; null where none does. */
  needs_person: { role: string; round: number | null } | null;
  unpushed: number;
  /** The jobs the plan is made of, in its order; a job may have no name. */
  jobs: { name: string | null; hash: string }[];
  rounds: Round[];
  running: Running[];
  kept: unknown[];
  /** Why wb could not read the plan's ref, in wb's words; null where it could. */
  not_read: string | null;
}

export interface Status {
  repository: Repository;
  plans: Plan[];
  /** The kinds of the lines left out, as the extension does not know them. */
  skipped: string[];
}

/**
 * The lines of `wb status --format json`, read one at a time as they come (#64). The first fault is kept, and the lines
 * after it are not read: the read ends in the one line that says so.
 */
export class StatusLines {
  private repository: Repository | undefined;
  private readonly plans: Plan[] = [];
  private readonly skipped: string[] = [];
  private fault: WbRefusal | undefined;
  /** Every line read, as `wb` wrote it, for the last reading kept (#64). */
  readonly lines: string[] = [];

  /** Reads one line. True where it is a line that changes what is shown: the repository's, or a plan's. */
  push(line: string): boolean {
    if (this.fault || line.trim() === "") {
      return false;
    }
    this.lines.push(line);
    try {
      return this.read(line);
    } catch (err) {
      this.fault = err instanceof WbRefusal ? err : unreadable("a line it could not read");
      return false;
    }
  }

  /** What is read so far, or nothing before the repository line or after a fault. */
  get sofar(): Status | null {
    if (this.fault || !this.repository) {
      return null;
    }
    return { repository: this.repository, plans: [...this.plans], skipped: [...this.skipped] };
  }

  /** Every line read: the status, or the refusal that says why nothing is shown. */
  end(): Status {
    if (this.fault) {
      throw this.fault;
    }
    if (!this.repository) {
      throw unreadable("no repository line");
    }
    return { repository: this.repository, plans: this.plans, skipped: this.skipped };
  }

  private read(line: string): boolean {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw unreadable("a line that is not JSON");
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw unreadable("a line that is not a JSON object");
    }
    const record = value as Record<string, unknown>;
    if (record.format !== FORMAT) {
      throw new WbRefusal(
        "unknown-format",
        `wb status printed format ${JSON.stringify(record.format)}, which this extension does not read. Update the Watchbill extension.`,
      );
    }
    switch (record.kind) {
      case "repository":
        if (this.repository) {
          throw unreadable("two repository lines");
        }
        this.repository = record as unknown as Repository;
        return true;
      case "plan":
        this.plans.push(record as unknown as Plan);
        return this.repository !== undefined;
      default:
        this.skipped.push(String(record.kind));
        return false;
    }
  }
}

/** Reads the lines of `wb status --format json`. A refusal is said in one line, and nothing is read. */
export function parseStatus(text: string): Status {
  const lines = new StatusLines();
  for (const line of text.split("\n")) {
    lines.push(line);
  }
  return lines.end();
}

/**
 * Runs `wb status --format json`, with an argument list, and reads it. Where `sofar` is given, it is given the status
 * read so far after the repository line and after each plan's line, as they come (#64).
 */
export async function readStatus(where: Where, exec: Exec = execProgram, sofar?: (status: Status) => void): Promise<Status> {
  return (await readStatusLines(where, exec, sofar)).status;
}

/** As `readStatus`, with the lines as `wb` wrote them. */
export async function readStatusLines(
  where: Where,
  exec: Exec = execProgram,
  sofar?: (status: Status) => void,
): Promise<{ status: Status; lines: string[] }> {
  const read = new StatusLines();
  await runWb(["status", "--format", "json"], where, exec, (line) => {
    const status = read.push(line) ? read.sofar : null;
    if (status && sofar) {
      sofar(status);
    }
  });
  return { status: read.end(), lines: read.lines };
}

function unreadable(what: string): WbRefusal {
  return new WbRefusal("unreadable", `wb status printed ${what}, so nothing is shown.`);
}
