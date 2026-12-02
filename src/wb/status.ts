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

/** A session that runs now; `since` is in seconds since 1970. */
export interface Running {
  role: string;
  round: number;
  runner: string | null;
  since: number;
  quiet: number | null;
}

export interface Plan {
  kind: "plan";
  number: string;
  branch: string | null;
  stage: string | null;
  /** Whose move it is, in wb's word; null for a plan that is done. */
  move: string | null;
  person_move: string | null;
  /** Null for a plan that is done, and for an open plan with no next role. */
  waits_for: { role: string; reason: string | null; name: string | null } | null;
  changes: unknown[];
  questions: string[];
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

/** Reads the lines of `wb status --format json`. A refusal is said in one line, and nothing is read. */
export function parseStatus(text: string): Status {
  let repository: Repository | undefined;
  const plans: Plan[] = [];
  const skipped: string[] = [];
  for (const line of text.split("\n")) {
    if (line.trim() === "") {
      continue;
    }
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
        `wb status printed format ${JSON.stringify(record.format)}, which this extension does not read (it reads format ${FORMAT}). Nothing is shown.`,
      );
    }
    switch (record.kind) {
      case "repository":
        if (repository) {
          throw unreadable("two repository lines");
        }
        repository = record as unknown as Repository;
        break;
      case "plan":
        plans.push(record as unknown as Plan);
        break;
      default:
        skipped.push(String(record.kind));
    }
  }
  if (!repository) {
    throw unreadable("no repository line");
  }
  return { repository, plans, skipped };
}

/** Runs `wb status --format json`, with an argument list, and reads it. */
export async function readStatus(where: Where, exec: Exec = execProgram): Promise<Status> {
  const outcome = await runWb(["status", "--format", "json"], where, exec);
  return parseStatus(outcome.stdout);
}

function unreadable(what: string): WbRefusal {
  return new WbRefusal("unreadable", `wb status printed ${what}, so nothing is shown.`);
}
