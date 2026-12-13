import { execProgram, Exec, runWb, WbRefusal, Where } from "./run";
import { FORMAT } from "./status";

/**
 * Reading `wb start <plan> -n --format json` (fa1k3n/watchbill#381, #114): the dry run of every role of the revision on
 * one plan, one JSON line to a role, in the revision's order. Each line says whether `wb` would start the role now, and
 * where it would not, `wb`'s words for each refusal. A dry run writes nothing. Only the fields wb's example files hold
 * are read (fa1k3n/watchbill tests/golden/start/, copied to `test/golden/start/`).
 */

/** One refusal of a role, as `wb` gives it; `words` is what the person reads. */
export interface Blocked {
  check: string;
  refusal: string;
  flag: string | null;
  gate: string | null;
  words: string;
}

/** One line of the form `start`. */
export interface StartLine {
  kind: "start";
  plan: string;
  role: string;
  /** Null where `wb` gives no round, as for a role it refuses before it counts one. */
  round: number | null;
  would_start: boolean;
  blocked: Blocked[];
}

/**
 * The lines of the form `start`, in the order `wb` gave them. A line of a format the extension does not know is said,
 * and nothing is read; a line of another kind is left out.
 */
export function parseStarts(text: string): StartLine[] {
  const starts: StartLine[] = [];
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
        `wb start printed format ${JSON.stringify(record.format)}, which this extension does not read. Update the Watchbill extension.`,
      );
    }
    if (record.kind !== "start") {
      continue;
    }
    if (typeof record.role !== "string" || typeof record.would_start !== "boolean" || !Array.isArray(record.blocked)) {
      throw unreadable("a line of a role it could not read");
    }
    starts.push(record as unknown as StartLine);
  }
  return starts;
}

/**
 * Runs `wb start <plan> -n --format json` through the one module that runs `wb`, in the repository's folder, and reads
 * it. Exit status 1, where `wb` would start no role or refuses one, is a result when `wb` gives the roles' lines; with
 * no line of a role, `wb` refused before it came to the roles (the review of PR #116, f1), and that is a refusal with
 * `wb`'s first line of standard error, as 2 is. Nothing runs where no command may.
 */
export async function readStarts(plan: string, where: Where, exec: Exec = execProgram): Promise<StartLine[]> {
  const outcome = await runWb(["start", plan, "-n", "--format", "json"], where, exec);
  const starts = parseStarts(outcome.stdout);
  if (outcome.code !== 0 && starts.length === 0) {
    const said = outcome.stderr.split("\n", 1)[0]?.trim() ?? "";
    throw new WbRefusal(
      "refused",
      said ? `wb refused the dry run of plan ${plan}: ${said}` : `wb refused the dry run of plan ${plan}, and said nothing.`,
      outcome,
    );
  }
  return starts;
}

function unreadable(what: string): WbRefusal {
  return new WbRefusal("unreadable", `wb start printed ${what}, so no role is listed.`);
}
