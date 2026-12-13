import { basename, extname, resolve } from "node:path";
import { Intake, issueFolderOf, issueNumberOf, issueTitleOf, planArgs, proposeName, readNumbers, sourceOf } from "../wb/intake";
import { checkWhere, Io, runVisible, Where } from "../wb/run";
import { Panel } from "./model";

/**
 * Taking a job in from VS Code (#122): New plan… (the ＋ of the view's title bar) and Add a job… (a plan's card); Plan
 * with wb and Add to plan… (GitHub's Issues view); Send to wb (a selection in the editor). Each asks the person through
 * `TakeUi`, then runs `wb plan -b <plan>` as a process, once for each job, through `runVisible`, as every action: its
 * command line and what `wb` wrote in the Output channel, a failure as an error with "Show Output", and the panel read
 * again after. The extension decides nothing: whether the plan is there, stale or refused is what `wb` says.
 */

/** Where a job comes from, as the ＋'s quick pick offers it. */
export type Way = "issue" | "selection" | "file" | "words";

/** The items of the ＋'s quick pick, in their order. */
export const WAYS: readonly { way: Way; label: string }[] = [
  { way: "issue", label: "From an issue…" },
  { way: "selection", label: "From the selection" },
  { way: "file", label: "From a file…" },
  { way: "words", label: "Write it…" },
];

/** A selection in the editor: its text, its file from the repository's top, its lines counted from 1, and git's commit. */
export interface Selected {
  text: string;
  path: string;
  first: number;
  last: number;
  /** The commit the file's repository stands at, from VS Code's built-in Git extension; none where git holds no file. */
  commit?: string;
}

/**
 * What the flows ask the person, through VS Code's quick picks and input boxes. `undefined` is a question closed: then
 * nothing runs.
 */
export interface TakeUi {
  /** One of `ways`, those that can be taken now. */
  pickWay(ways: readonly { way: Way; label: string }[]): Promise<Way | undefined>;
  /** The issue numbers, as typed; `why` says why they are asked, where it is not the plain question. */
  askNumbers(why?: string): Promise<string | undefined>;
  /** A few lines of one's own. */
  askWords(): Promise<string | undefined>;
  /** A file's path. */
  pickFile(): Promise<string | undefined>;
  /** The active editor's selection, where there is one. */
  selection(): Selected | undefined;
  /** The plan's name, `proposal` offered and editable. */
  askName(proposal: string): Promise<string | undefined>;
  /** A level named by the person; `null` for the repository's. */
  askLevel(): Promise<string | null | undefined>;
  /** One of the open plans. */
  pickPlan(plans: readonly string[]): Promise<string | undefined>;
  /** What should be done with a selection: Implement, Fix, Refactor, or one's own words. */
  askWhat(): Promise<string | undefined>;
}

/** The adapter of GitHub's Issues view: its rows are GitHub's issues. */
const GITHUB = "github";

/**
 * Runs `wb plan -b <plan>` for each intake, in order, and stops at the first that does not end with 0: that failure is
 * said as any other, and the jobs after it are not taken in, which the Output channel says.
 */
async function takeIn(plan: string, intakes: readonly Intake[], level: string | undefined, where: Where, io: Io): Promise<void> {
  for (let i = 0; i < intakes.length; i++) {
    if (!(await runVisible(planArgs(plan, intakes[i], level), where, io))) {
      const rest = intakes.slice(i + 1).map((t) => (t.kind === "issue" ? `#${t.number}` : "a text"));
      if (rest.length > 0) {
        io.log(`Stopped at the first that failed: ${rest.join(", ")} not taken into ${plan}.`);
      }
      return;
    }
  }
}

/** The ways that can be taken now: From the selection only where there is one (#124, f5). */
function waysNow(ui: TakeUi): readonly { way: Way; label: string }[] {
  return ui.selection() ? WAYS : WAYS.filter((w) => w.way !== "selection");
}

/** The jobs of a way, from the person, and the name proposed for them; `undefined` where a question was closed. */
async function gather(way: Way, ui: TakeUi, adapter: string): Promise<{ intakes: Intake[]; proposal: string } | undefined> {
  switch (way) {
    case "issue": {
      const numbers = readNumbers((await ui.askNumbers()) ?? "");
      if (!numbers) {
        return undefined;
      }
      return { intakes: numbers.map((number) => ({ kind: "issue", adapter, number })), proposal: proposeName(undefined, numbers[0]) };
    }
    case "selection": {
      const selected = ui.selection();
      if (!selected) {
        return undefined;
      }
      return { intakes: [selectionIntake([selected.text], selected)], proposal: "" };
    }
    case "file": {
      const path = await ui.pickFile();
      if (!path) {
        return undefined;
      }
      return { intakes: [{ kind: "file", path }], proposal: proposeName(basename(path, extname(path))) };
    }
    case "words": {
      const words = await ui.askWords();
      if (words === undefined || words.trim() === "") {
        return undefined;
      }
      return { intakes: [{ kind: "text", messages: [words] }], proposal: "" };
    }
  }
}

/** A selection taken in: the words given, each one `-m`, and its source `<path>:<lines>@<commit>`. */
function selectionIntake(messages: string[], selected: Selected): Intake {
  return { kind: "text", messages, source: sourceOf(selected.path, selected.first, selected.last, selected.commit) };
}

/** The name the person gave, where it is one; a closed or empty box is none. */
async function nameOf(ui: TakeUi, proposal: string): Promise<string | undefined> {
  const name = (await ui.askName(proposal))?.trim();
  return name ? name : undefined;
}

/**
 * New plan…, the ＋ of the view's title bar (#122): where the job comes from, then the plan's name and its level, then
 * one `wb plan -b <name>` for each job. Refuses, and asks nothing, where no `wb` command runs.
 */
export async function newPlan(ui: TakeUi, where: Where, io: Io, adapter: string): Promise<void> {
  checkWhere(where);
  const way = await ui.pickWay(waysNow(ui));
  if (!way) {
    return;
  }
  const taken = await gather(way, ui, adapter);
  if (!taken) {
    return;
  }
  const name = await nameOf(ui, taken.proposal);
  if (!name) {
    return;
  }
  const level = await ui.askLevel();
  if (level === undefined) {
    return;
  }
  await takeIn(name, taken.intakes, level ?? undefined, where, io);
}

/** The plans of the reading shown, without one `wb` could not read: those a job may be added to. */
export function openPlans(panel: Panel | undefined): string[] {
  if (!panel) {
    return [];
  }
  const names = panel.groups.filter((g) => g.key !== "not_read").flatMap((g) => g.rows.map((r) => r.number));
  return [...new Set(names)];
}

/** The plan named, where the reading shown has its row: never the webview's word alone. */
function planIn(panel: Panel | undefined, plan: unknown): string | undefined {
  if (!panel || typeof plan !== "string") {
    return undefined;
  }
  return panel.groups.some((g) => g.rows.some((r) => r.number === plan)) ? plan : undefined;
}

/**
 * Add a job…, on a plan's card (#122): the ＋'s quick pick, for that plan, and no name asked. Nothing where the reading
 * shown has no row of that plan.
 */
export async function addJob(ui: TakeUi, where: Where, io: Io, panel: Panel | undefined, plan: unknown, adapter: string): Promise<void> {
  checkWhere(where);
  const named = planIn(panel, plan);
  if (named === undefined) {
    return;
  }
  const way = await ui.pickWay(waysNow(ui));
  if (!way) {
    return;
  }
  const taken = await gather(way, ui, adapter);
  if (!taken) {
    return;
  }
  const level = await ui.askLevel();
  if (level === undefined) {
    return;
  }
  await takeIn(named, taken.intakes, level ?? undefined, where, io);
}

/** Whether two paths name the one folder. */
function sameFolder(a: string, b: string): boolean {
  return resolve(a) === resolve(b);
}

/** What asking for the number says, where the row is of another repository or its repository cannot be read. */
const NOT_HERE = "This issue may be of another repository than the one wb runs in. The number of an issue of this repository's tracker";

/**
 * The issue number of a row of GitHub's Issues view, where the row is of the repository `wb` runs in: its number read
 * from its object, and its folder read as defensively (#124, f1). That extension lists the issues of every folder of the
 * workspace and of the person's own queries, so a row may be of another repository, whose number is not this tracker's.
 */
function rowNumber(arg: unknown, where: Where): string | undefined {
  const folder = issueFolderOf(arg);
  if (folder === undefined || where.folder === undefined || !sameFolder(folder, where.folder)) {
    return undefined;
  }
  return issueNumberOf(arg);
}

/**
 * The issue numbers of a row of GitHub's Issues view; where its object gives none, or the row is not this repository's,
 * asked of the person.
 */
async function numbersOf(arg: unknown, ui: TakeUi, where: Where): Promise<string[] | undefined> {
  const read = rowNumber(arg, where);
  if (read !== undefined) {
    return [read];
  }
  return readNumbers((await ui.askNumbers(issueNumberOf(arg) !== undefined ? NOT_HERE : undefined)) ?? "");
}

/**
 * Plan with wb, on a row of GitHub's Issues view (#122): a new plan of that issue, its name proposed from the row's
 * title, `wb plan -b <name> --from github <n>`. Where the row's number cannot be read, or the row is not of the
 * repository `wb` runs in, the number is asked for. This extension
 * never talks to GitHub: `wb` reads the issue.
 */
export async function planIssue(arg: unknown, ui: TakeUi, where: Where, io: Io): Promise<void> {
  checkWhere(where);
  const numbers = await numbersOf(arg, ui, where);
  if (!numbers) {
    return;
  }
  const title = rowNumber(arg, where) !== undefined ? issueTitleOf(arg) : undefined;
  const name = await nameOf(ui, proposeName(title, numbers[0]));
  if (!name) {
    return;
  }
  await takeIn(name, numbers.map((number) => ({ kind: "issue", adapter: GITHUB, number })), undefined, where, io);
}

/** One of `plans`, picked by the person; none where the pick is closed or names no plan offered. */
async function planOf(plans: readonly string[], ui: TakeUi): Promise<string | undefined> {
  const plan = await ui.pickPlan(plans);
  return plan !== undefined && plans.includes(plan) ? plan : undefined;
}

/** Add to plan…, on a row of GitHub's Issues view (#122): the issue is one more job of the open plan picked. */
export async function addIssueToPlan(arg: unknown, plans: readonly string[], ui: TakeUi, where: Where, io: Io): Promise<void> {
  checkWhere(where);
  const numbers = await numbersOf(arg, ui, where);
  if (!numbers) {
    return;
  }
  const plan = await planOf(plans, ui);
  if (!plan) {
    return;
  }
  await takeIn(plan, numbers.map((number) => ({ kind: "issue", adapter: GITHUB, number })), undefined, where, io);
}

/** The selection and what should be done with it; none where there is no selection or the question was closed. */
async function sent(ui: TakeUi): Promise<Intake | undefined> {
  const selected = ui.selection();
  if (!selected) {
    return undefined;
  }
  const what = (await ui.askWhat())?.trim();
  if (!what) {
    return undefined;
  }
  return selectionIntake([what, selected.text], selected);
}

/**
 * Send to wb, Start a plan, on a selection (#122): what should be done, then the plan's name; `wb plan -b <name> -m
 * <what> -m <excerpt> --source <path>:<lines>@<commit>`.
 */
export async function sendSelection(ui: TakeUi, where: Where, io: Io): Promise<void> {
  checkWhere(where);
  const intake = await sent(ui);
  if (!intake) {
    return;
  }
  const name = await nameOf(ui, "");
  if (!name) {
    return;
  }
  await takeIn(name, [intake], undefined, where, io);
}

/** Send to wb, Add to a plan…, on a selection (#122): the selection is one more job of the open plan picked. */
export async function addSelectionToPlan(plans: readonly string[], ui: TakeUi, where: Where, io: Io): Promise<void> {
  checkWhere(where);
  const intake = await sent(ui);
  if (!intake) {
    return;
  }
  const plan = await planOf(plans, ui);
  if (!plan) {
    return;
  }
  await takeIn(plan, [intake], undefined, where, io);
}
