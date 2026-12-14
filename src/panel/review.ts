import { readChange } from "../wb/forges";
import { readNumbers } from "../wb/intake";
import { checkWhere, Io, WbRefusal, Where } from "../wb/run";
import { readStarts, StartLine } from "../wb/start";
import { Plan, readStatus, Status } from "../wb/status";
import { rowNumber } from "./takein";

/**
 * Review with wb and Fix with wb, on a row of a forge's change view (#123; the owner, 2026-12-13, forge-neutral). The
 * plan is the one whose `changes`, in `wb status --format json`, hold the change's number; the extension never asks the
 * forge. Then the dry run, `wb start <plan> -n --format json`, as a card's ▾ runs it (#114); where `wb` would start the
 * role, `wb start <role> <plan>` is typed in the plan's terminal, as every start. The extension decides nothing: a
 * change of no plan, a role `wb` does not name or would not start, is said in `wb`'s words, and nothing runs (the
 * [session] Deviations on #123).
 */

/** The roles started from a change. */
export type ChangeRole = "reviewer" | "fixer";

/** What the flow asks the person, as VS Code's input box and quick pick. `undefined` is a question closed. */
export interface ReviewUi {
  /** The change's number, as typed; `why` says why it is asked, where it is not the plain question. */
  askChange(why?: string): Promise<string | undefined>;
  /** One of the plans that hold the change. */
  pickPlan(plans: readonly string[]): Promise<string | undefined>;
}

/** What asking for the number says, where the row is of another repository or its repository cannot be read. */
const NOT_HERE = "This change may be of another repository than the one wb runs in. The number of a change of this repository";

/** The plans whose `changes`, as `wb` gives them, hold the change's number, in `wb`'s order. */
export function plansOfChange(status: Status, number: string): Plan[] {
  return status.plans.filter((p) => Array.isArray(p.changes) && p.changes.some((c) => c === number));
}

/**
 * The change's number: read from the row where it is of the repository `wb` runs in (#122, deviation 7), else asked.
 * Only one number is taken; anything else typed is none.
 */
async function changeNumber(arg: unknown, ui: ReviewUi, where: Where, remotes: readonly string[]): Promise<string | undefined> {
  const row = readChange(arg);
  const read = rowNumber(row, where, remotes);
  if (read !== undefined) {
    return read;
  }
  const typed = readNumbers((await ui.askChange(row.number !== undefined ? NOT_HERE : undefined)) ?? "");
  return typed?.length === 1 ? typed[0] : undefined;
}

/** Says a refusal as every failure: the line in the Output channel, and the error with "Show Output". */
function say(io: Io, message: string): void {
  io.log(message);
  io.fail(message);
}

/** Says a failure of `wb` run as a process, as a card's ▾ says it (#114): what `wb` wrote, then the error. */
function sayFailure(io: Io, words: string, err: unknown): void {
  const said = err instanceof Error ? err.message : String(err);
  if (err instanceof WbRefusal && err.outcome) {
    for (const text of [err.outcome.stdout, err.outcome.stderr]) {
      text.split("\n").filter((l) => l !== "").forEach((l) => io.log(l));
    }
  } else {
    io.log(said);
  }
  const status = err instanceof WbRefusal && err.outcome ? ` with exit status ${err.outcome.code}` : "";
  io.fail(`${words} failed${status}. ${said}`);
}

/** The plan of the change: the one that holds it, or the one the person picks where several do; none where none does. */
async function planOf(plans: readonly Plan[], number: string, ui: ReviewUi, io: Io): Promise<Plan | undefined> {
  if (plans.length === 0) {
    say(io, `No plan of wb has change ${number}.`);
    return undefined;
  }
  if (plans.length === 1) {
    return plans[0];
  }
  const picked = await ui.pickPlan(plans.map((p) => p.number));
  return plans.find((p) => p.number === picked);
}

/** Why a fixer is not started where `wb` names another role next (deviation 3); none where it names the fixer. */
function notTheFixer(plan: Plan): string | undefined {
  const next = plan.waits_for;
  if (next?.role === "fixer") {
    return undefined;
  }
  return next
    ? `wb names ${next.role} next for plan ${plan.number}${next.reason ? ` (${next.reason})` : ""}, not the fixer.`
    : `wb names no role next for plan ${plan.number}, so not the fixer.`;
}

/** Why `wb`'s dry run would not start the role: its words, each said once; none where it would (deviation 4). */
function notStarted(role: ChangeRole, plan: string, line: StartLine | undefined): string | undefined {
  if (!line) {
    return `wb start ${plan} -n --format json gives no line of the ${role}, so it is not started.`;
  }
  if (line.would_start) {
    return undefined;
  }
  const words = [...new Set(line.blocked.map((b) => b.words).filter((w) => typeof w === "string" && w !== ""))];
  return `wb would not start the ${role} of plan ${plan}: ${words.length > 0 ? words.join(" ") : "it gives no words."}`;
}

/**
 * Review with wb (`reviewer`) or Fix with wb (`fixer`) on a row of a forge's change view. `remotes` are the addresses of
 * the remotes of the repository `wb` runs in; `start` types `wb start <role> <plan>` in the plan's terminal. Refuses,
 * and asks nothing, where no `wb` command may run.
 */
export async function changeRole(
  role: ChangeRole,
  arg: unknown,
  ui: ReviewUi,
  where: Where,
  io: Io,
  remotes: readonly string[],
  start: (role: ChangeRole, plan: string) => void,
): Promise<void> {
  checkWhere(where);
  const number = await changeNumber(arg, ui, where, remotes);
  if (number === undefined) {
    return;
  }
  let status: Status;
  try {
    status = await io.progress(() => readStatus(where, io.exec));
  } catch (err) {
    sayFailure(io, "wb status --format json", err);
    return;
  }
  const plan = await planOf(plansOfChange(status, number), number, ui, io);
  if (!plan) {
    return;
  }
  const other = role === "fixer" ? notTheFixer(plan) : undefined;
  if (other) {
    say(io, other);
    return;
  }
  let starts: StartLine[];
  try {
    starts = await io.progress(() => readStarts(plan.number, where, io.exec));
  } catch (err) {
    sayFailure(io, `wb start ${plan.number} -n --format json`, err);
    return;
  }
  const refused = notStarted(role, plan.number, starts.find((s) => s.role === role));
  if (refused) {
    say(io, refused);
    return;
  }
  start(role, plan.number);
}
