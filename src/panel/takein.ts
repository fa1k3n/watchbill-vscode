import { basename, extname, resolve } from "node:path";
import { atLeast, FROM_ALONE, Version } from "../version";
import { ForgeRow, readRow, TRACKERS } from "../wb/forges";
import {
  Intake,
  isMarkdown,
  planArgs,
  proposeName,
  readNumbers,
  remoteRepository,
  Repository,
  requirementRows,
  sameRepository,
  sourceOf,
} from "../wb/intake";
import { checkWhere, Io, runVisible, Where } from "../wb/run";
import { Panel } from "./model";

/**
 * Taking a job in from VS Code (#122): New plan… (the ＋ of the view's title bar) and Add a job… (a plan's card); Plan
 * with wb and Add to plan… (the issue view of a forge's extension, `forges.ts`); Send to wb (a selection in the editor).
 * Each asks the person through `TakeUi`, then runs `wb plan -b <plan>` as a process, once for each job, through
 * `runVisible`, as every action: its command line and what `wb` wrote in the Output channel, a failure as an error with
 * "Show Output", and the panel read again after. The extension decides nothing: whether the plan is there, stale or
 * refused is what `wb` says.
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
  /** The file's language, as VS Code names it (`markdown`). */
  language?: string;
  /** The whole lines of the selection, from `first` to `last`, where the editor gives them; else the text's lines. */
  lines?: string[];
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
  /** The plan's name, `proposal` offered and editable; `ids` the requirements' IDs it is for, where it is for some. */
  askName(proposal: string, ids?: readonly string[]): Promise<string | undefined>;
  /** A level named by the person; `null` for the repository's. */
  askLevel(): Promise<string | null | undefined>;
  /** One of the open plans. */
  pickPlan(plans: readonly string[]): Promise<string | undefined>;
  /** What should be done with a selection: Implement, Fix, Refactor, or one's own words; `ids` the requirements' IDs. */
  askWhat(ids?: readonly string[]): Promise<string | undefined>;
  /** The tracker's word, one of `words` or one typed, before `wb` 0.15.0 where the setting has none. */
  pickTracker(words: readonly string[]): Promise<string | undefined>;
}

/**
 * Where the tracker's word of `--from` comes from (#122, deviation 6): the version `wb --version` says (the handshake),
 * which only picks the form of the words, and the workspace setting `watchbill.tracker`, which the person's answer is
 * stored in.
 */
export interface TrackerSource {
  version(): Promise<Version>;
  /** The setting's word; empty or none where it is not set. */
  setting(): string | undefined;
  /** Stores the word in the workspace's setting. */
  store(word: string): PromiseLike<void>;
}

/**
 * The tracker's word for `--from`: none with `wb` 0.15.0 or later, which takes the repository's own tracker
 * (fa1k3n/watchbill#809); before it, the setting's, or, where it is empty, the word the person picks or types, stored for
 * the workspace so that it is asked once. `undefined` where the question was closed: then nothing runs.
 */
async function trackerWord(ui: TakeUi, source: TrackerSource): Promise<{ word?: string } | undefined> {
  if (atLeast(await source.version(), FROM_ALONE)) {
    return {};
  }
  const set = source.setting()?.trim();
  if (set) {
    return { word: set };
  }
  const picked = (await ui.pickTracker(TRACKERS))?.trim();
  if (!picked) {
    return undefined;
  }
  await source.store(picked);
  return { word: picked };
}

/** One intake for each issue number, with the tracker's word where one is given. */
function issueIntakes(numbers: readonly string[], tracker: { word?: string }): Intake[] {
  return numbers.map((number): Intake => (tracker.word === undefined ? { kind: "issue", number } : { kind: "issue", tracker: tracker.word, number }));
}

/** How a job not taken in is named in the Output channel: an issue by its number, a requirement by its ID. */
function jobWord(intake: Intake): string {
  if (intake.kind === "issue") {
    return `#${intake.number}`;
  }
  return intake.kind === "text" && intake.label !== undefined ? intake.label : "a text";
}

/**
 * Runs `wb plan -b <plan>` for each intake, in order, and stops at the first that does not end with 0: that failure is
 * said as any other, and the jobs after it are not taken in, which the Output channel says.
 */
async function takeIn(plan: string, intakes: readonly Intake[], level: string | undefined, where: Where, io: Io): Promise<void> {
  for (let i = 0; i < intakes.length; i++) {
    if (!(await runVisible(planArgs(plan, intakes[i], level), where, io))) {
      const rest = intakes.slice(i + 1).map(jobWord);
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
async function gather(way: Way, ui: TakeUi, source: TrackerSource): Promise<{ intakes: Intake[]; proposal: string } | undefined> {
  switch (way) {
    case "issue": {
      const numbers = readNumbers((await ui.askNumbers()) ?? "");
      if (!numbers) {
        return undefined;
      }
      const tracker = await trackerWord(ui, source);
      if (!tracker) {
        return undefined;
      }
      return { intakes: issueIntakes(numbers, tracker), proposal: proposeName(undefined, numbers[0]) };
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
export async function newPlan(ui: TakeUi, where: Where, io: Io, tracker: TrackerSource): Promise<void> {
  checkWhere(where);
  const way = await ui.pickWay(waysNow(ui));
  if (!way) {
    return;
  }
  const taken = await gather(way, ui, tracker);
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
  // A plan that is done, where Show done plans is on, is not open (#126).
  const names = panel.groups.filter((g) => g.key !== "not_read").flatMap((g) => g.rows.filter((r) => r.category !== "done").map((r) => r.number));
  return [...new Set(names)];
}

/** The plan named, where the reading shown has its row and it is not done (#126): never the webview's word alone. */
function planIn(panel: Panel | undefined, plan: unknown): string | undefined {
  if (!panel || typeof plan !== "string") {
    return undefined;
  }
  return panel.groups.some((g) => g.rows.some((r) => r.number === plan && r.category !== "done")) ? plan : undefined;
}

/**
 * Add a job…, on a plan's card (#122): the ＋'s quick pick, for that plan, and no name asked. Nothing where the reading
 * shown has no row of that plan.
 */
export async function addJob(
  ui: TakeUi,
  where: Where,
  io: Io,
  panel: Panel | undefined,
  plan: unknown,
  tracker: TrackerSource,
): Promise<void> {
  checkWhere(where);
  const named = planIn(panel, plan);
  if (named === undefined) {
    return;
  }
  const way = await ui.pickWay(waysNow(ui));
  if (!way) {
    return;
  }
  const taken = await gather(way, ui, tracker);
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
 * The issue number of a row of a forge's issue view, where the row is of the repository `wb` runs in: its number read
 * from its object, its folder (#124, f1) and its own repository (#124, f8) read as defensively. Its folder is the folder
 * `wb` runs in, and its repository is one of the remotes of that repository, as VS Code's Git extension lists them. The
 * forge's extension lists the issues of every folder of the workspace and of the person's own queries, and gives a row
 * of a query the folder it was listed under, so a row may be of another repository, whose number is not this tracker's.
 * A row of a forge's change view is held to the same (#123).
 */
export function rowNumber(row: ForgeRow, where: Where, remotes: readonly string[]): string | undefined {
  if (row.folder === undefined || where.folder === undefined || !sameFolder(row.folder, where.folder)) {
    return undefined;
  }
  const own = row.repository;
  const here = remotes.map(remoteRepository).filter((r): r is Repository => r !== undefined);
  if (own === undefined || !here.some((r) => sameRepository(own, r))) {
    return undefined;
  }
  return row.number;
}

/**
 * The issue numbers of a row of a forge's issue view, and its title where the row is of this repository; where its object
 * gives no number, or the row is not this repository's, the numbers are asked of the person, and no title is given.
 */
async function numbersOf(
  arg: unknown,
  ui: TakeUi,
  where: Where,
  remotes: readonly string[],
): Promise<{ numbers: string[]; title?: string } | undefined> {
  const row = readRow(arg);
  const read = rowNumber(row, where, remotes);
  if (read !== undefined) {
    return { numbers: [read], title: row.title };
  }
  const typed = readNumbers((await ui.askNumbers(row.number !== undefined ? NOT_HERE : undefined)) ?? "");
  return typed ? { numbers: typed } : undefined;
}

/**
 * Plan with wb, on a row of a forge's issue view (#122): a new plan of that issue, its name proposed from the row's
 * title, `wb plan -b <name> --from [<tracker>] <n>`, the tracker's word as New plan…'s. Where the row's number cannot be
 * read, or the row is not of the repository `wb` runs in, the number is asked for. This extension never talks to a
 * forge: `wb` reads the issue. `remotes` are the addresses of the remotes of the repository `wb` runs in.
 */
export async function planIssue(
  arg: unknown,
  ui: TakeUi,
  where: Where,
  io: Io,
  tracker: TrackerSource,
  remotes: readonly string[],
): Promise<void> {
  checkWhere(where);
  const taken = await numbersOf(arg, ui, where, remotes);
  if (!taken) {
    return;
  }
  const word = await trackerWord(ui, tracker);
  if (!word) {
    return;
  }
  const name = await nameOf(ui, proposeName(taken.title, taken.numbers[0]));
  if (!name) {
    return;
  }
  await takeIn(name, issueIntakes(taken.numbers, word), undefined, where, io);
}

/** One of `plans`, picked by the person; none where the pick is closed or names no plan offered. */
async function planOf(plans: readonly string[], ui: TakeUi): Promise<string | undefined> {
  const plan = await ui.pickPlan(plans);
  return plan !== undefined && plans.includes(plan) ? plan : undefined;
}

/** Add to plan…, on a row of a forge's issue view (#122): the issue is one more job of the open plan picked. */
export async function addIssueToPlan(
  arg: unknown,
  plans: readonly string[],
  ui: TakeUi,
  where: Where,
  io: Io,
  tracker: TrackerSource,
  remotes: readonly string[],
): Promise<void> {
  checkWhere(where);
  const taken = await numbersOf(arg, ui, where, remotes);
  if (!taken) {
    return;
  }
  const word = await trackerWord(ui, tracker);
  if (!word) {
    return;
  }
  const plan = await planOf(plans, ui);
  if (!plan) {
    return;
  }
  await takeIn(plan, issueIntakes(taken.numbers, word), undefined, where, io);
}

/**
 * The jobs of a selection and what should be done with it; none where there is no selection or the question was closed.
 * In a Markdown file, each requirement's row of the selection is one job (#122, deviation 8): `-m '<what> <ID>: <text>'
 * -m '<row>' --source <path>:<line>@<commit>`, and `ids` names them. Else the selection is one job, its excerpt.
 */
async function sent(ui: TakeUi): Promise<{ intakes: Intake[]; ids?: string[] } | undefined> {
  const selected = ui.selection();
  if (!selected) {
    return undefined;
  }
  const rows = isMarkdown(selected.path, selected.language) ? requirementRows(selected.lines ?? selected.text.split("\n"), selected.first) : [];
  const ids = rows.length > 0 ? rows.map((r) => r.id) : undefined;
  const what = (await ui.askWhat(ids))?.trim();
  if (!what) {
    return undefined;
  }
  if (ids === undefined) {
    return { intakes: [selectionIntake([what, selected.text], selected)] };
  }
  const intakes = rows.map((r): Intake => ({
    kind: "text",
    messages: [r.text === "" ? `${what} ${r.id}` : `${what} ${r.id}: ${r.text}`, r.row],
    source: sourceOf(selected.path, r.line, r.line, selected.commit),
    label: r.id,
  }));
  return { intakes, ids };
}

/**
 * Send to wb, Start a plan, on a selection (#122): what should be done, then the plan's name; `wb plan -b <name> -m
 * <what> -m <excerpt> --source <path>:<lines>@<commit>`, or one run for each requirement's row, the name proposed from
 * the first ID.
 */
export async function sendSelection(ui: TakeUi, where: Where, io: Io): Promise<void> {
  checkWhere(where);
  const taken = await sent(ui);
  if (!taken) {
    return;
  }
  const name = (await ui.askName(taken.ids ? proposeName(taken.ids[0]) : "", taken.ids))?.trim();
  if (!name) {
    return;
  }
  await takeIn(name, taken.intakes, undefined, where, io);
}

/** Send to wb, Add to a plan…, on a selection (#122): the selection, or each requirement's row, is one more job of the plan picked. */
export async function addSelectionToPlan(plans: readonly string[], ui: TakeUi, where: Where, io: Io): Promise<void> {
  checkWhere(where);
  const taken = await sent(ui);
  if (!taken) {
    return;
  }
  const plan = await planOf(plans, ui);
  if (!plan) {
    return;
  }
  await takeIn(plan, taken.intakes, undefined, where, io);
}
