import { checkWhere, Io, runVisible, runWb, WbRefusal, Where } from "../wb/run";
import { readStarts } from "../wb/start";
import { NO_ROLE, RoleItem, roleMenu, RolesAnswer } from "./roles";
import { JobTerminalLike, JobTerminals } from "../wb/jobterminals";
import { Terminals } from "../wb/terminals";
import { Action, Command, Panel, sessionRuns, shortPlan, terminalName } from "./model";
import { PlanAddress } from "./planshow";
import { noticeWord } from "../wb/quote";
import { atLeast, PUSHES_REMOVAL, Version } from "../version";

/** The arguments of `wb` that an action runs. Each value is quoted as one word of the shell. */
export function argsOf(job: string, action: Command): string[] {
  switch (action.kind) {
    case "start":
      return ["start", action.role, job];
    case "accept":
      return ["accept", job];
    case "answer":
      // `wb` asks each question in the terminal, until the answer panel of #5 is built (#133).
      return ["answer", job];
  }
}

/** What an action needs to run: the terminals of the extension's own, the jobs' terminals, and the parts of a process (#79, #85). */
export interface Runtime {
  terminals: Terminals;
  /** The job's terminal, in the editor area, where each stage of the job runs (#85). */
  jobs: JobTerminals;
  io: Io;
  /** The tabs of the plans, and the question before Accept (#149). */
  plans?: PlanUi;
}

/** The plans' tabs open in this window (#149). */
export interface PlanTabs {
  /**
   * The text of a tab of `plan`, of the repository `folder`, open in this window, as `wb plan show` printed it when it was
   * opened or read again; `undefined` where none is open, or its read failed (the review of PR #151, f1).
   */
  shown(folder: string | undefined, plan: string): string | undefined;
  /** Opens a read-only tab of the plan with `text`, or brings its tab forward with it. */
  open(address: PlanAddress, text: string): PromiseLike<void>;
}

/** What Accept needs to show the plan first (#149): its tabs, its name in the reading shown, and VS Code's modal dialog. */
export interface PlanUi {
  tabs: PlanTabs;
  name(job: string): string;
  confirm(message: string, options: { modal?: boolean; detail?: string }, ...buttons: string[]): PromiseLike<string | undefined>;
}

/** The button of Accept's question (#149). */
export const ACCEPT = "Accept";

/**
 * Reads what `wb plan show <plan>` prints (#149), as a process through the one module that runs `wb`, with progress on
 * the view and its command line in the Output channel. A failure is said as every other: what `wb` wrote in the Output
 * channel and an error notification with "Show Output"; then `undefined`.
 */
export async function readPlan(plan: string, where: Where, io: Io): Promise<string | undefined> {
  const words = `wb plan show ${plan}`;
  try {
    const outcome = await io.progress(() => runWb(["plan", "show", plan], where, io.exec));
    if (outcome.code === 0) {
      return outcome.stdout;
    }
    const said = outcome.stderr.split("\n", 1)[0]?.trim() || "wb gave no reason.";
    sayFailure(io, words, new WbRefusal("refused", said, outcome));
  } catch (err) {
    sayFailure(io, words, err);
  }
  return undefined;
}

/**
 * "Show the plan" of a card (#149): `wb plan show <plan>` is read, and its text opened whole in a read-only tab named
 * for the plan. The plan is the reading's, never the webview's word alone: nothing where the reading shown has no such
 * row. Refuses, and runs nothing, where no command may run. True where the tab opened.
 */
export async function showPlan(where: Where, panel: Panel | undefined, job: unknown, io: Io, tabs: PlanTabs): Promise<boolean> {
  checkWhere(where);
  const named = jobIn(panel, job);
  if (named === undefined) {
    return false;
  }
  return openPlan(where, named, terminalName(panel, named), io, tabs);
}

async function openPlan(where: Where, plan: string, name: string, io: Io, tabs: PlanTabs): Promise<boolean> {
  const text = await readPlan(plan, where, io);
  if (text === undefined) {
    return false;
  }
  await tabs.open({ folder: where.folder, plan, name }, text);
  return true;
}

/**
 * Before Accept (#149): `wb plan show <plan>` is read again. Where a tab of the plan is open and shows that text, Accept
 * runs. Otherwise the tab is opened, or given the new text (the review of PR #151, f2: a plan changed since its tab was
 * read), and VS Code's modal dialog asks "Accept the plan <name> as shown?". True where Accept may run.
 */
async function shownFirst(plans: PlanUi, where: Where, job: string, io: Io): Promise<boolean> {
  checkWhere(where);
  const text = await readPlan(job, where, io);
  if (text === undefined) {
    return false;
  }
  if (plans.tabs.shown(where.folder, job) === text) {
    return true;
  }
  const name = plans.name(job);
  await plans.tabs.open({ folder: where.folder, plan: job, name }, text);
  return (await plans.confirm(`Accept the plan ${name} as shown?`, { modal: true }, ACCEPT)) === ACCEPT;
}

/**
 * A plan's tab that VS Code asks for again, after a reload or by ↻ (#149; the review of PR #151, f4, f5): read as Show the
 * plan reads it, only in the repository shown, where `wb` may run, and only for a plan of the reading shown, never for
 * the tab's address alone. Otherwise nothing runs, nothing is notified, and `log` says why in the Output channel.
 */
export async function readTab(address: PlanAddress, where: Where, panel: Panel | undefined, io: Io, log: (line: string) => void): Promise<string | undefined> {
  const why =
    where.folder !== address.folder
      ? `is of ${address.folder ?? "no folder"}, not the repository shown: it is read again when that one is shown`
      : panel === undefined
        ? "is read again once wb status has been read"
        : jobIn(panel, address.plan) === undefined
          ? "names a plan the last reading of wb status does not hold"
          : undefined;
  if (why !== undefined) {
    log(`The tab of plan ${address.plan} ${why}.`);
    return undefined;
  }
  try {
    checkWhere(where);
  } catch (err) {
    log(`The tab of plan ${address.plan} is not read again: ${err instanceof Error ? err.message : String(err)}`);
    return undefined;
  }
  return readPlan(address.plan, where, io);
}

/**
 * Runs `action` as #58 decided (#79). Start types its stage into the job's terminal in the editor area, where the session
 * runs in its view, with its command line in the Output channel (#85). Accept is a process with progress on the view.
 * Answer is typed into a terminal, where `wb` asks the person each question, until the answer panel of #5. Refuses, and
 * runs nothing, in a workspace that is not trusted, in a Flatpak VS Code, and for a value that cannot be typed safely.
 */
export async function doAction(rt: Runtime, where: Where, job: string, action: Command): Promise<void> {
  checkWhere(where);
  const args = argsOf(job, action);
  switch (action.kind) {
    case "start":
      rt.jobs.start(action.role, job);
      return;
    case "accept":
      await runVisible(args, where, rt.io);
      return;
    case "answer":
      rt.terminals.type(args);
      return;
  }
}

/**
 * Open wb status for this job in a Terminal, the gear's menu of a row (#61): types `wb status <plan>` into a terminal
 * of the extension's own, since the person asks for one. Refuses as `doAction` does.
 */
export function typeStatus(terminals: Terminals, where: Where, job: string): void {
  checkWhere(where);
  terminals.type(["status", job]);
}

/** The modal dialog of Initialise wb: VS Code's `showWarningMessage` with `modal`, as Git's before an action (#59). */
export interface InitUi {
  /** The repository whose welcome is shown, or `undefined` where none is (the review of PR #100, f1). */
  welcome(): string | undefined;
  confirm(message: string, options: { modal?: boolean; detail?: string }, ...buttons: string[]): PromiseLike<string | undefined>;
}

/** The button of the dialog, and of the welcome. */
export const INITIALISE = "Initialise wb";

/**
 * Initialise wb, the welcome's button and the command palette's (#59). Refuses, and asks nothing, where no `wb` runs.
 * Otherwise asks in a modal dialog, then runs `wb init --yes` as a process, with progress, its command line and what
 * `wb` wrote in the Output channel, and a failure said with "Show Output". Closing the dialog runs nothing. Where the
 * welcome shown is not the repository's of `where`, or none is, it asks nothing and runs nothing.
 */
export async function initialise(where: Where, ui: InitUi, io: Io): Promise<void> {
  checkWhere(where);
  // Never on a repository other than the one whose welcome is shown: the editor may have moved since (#88).
  if (where.folder === undefined || ui.welcome() !== where.folder) {
    return;
  }
  const answer = await ui.confirm(
    "Initialise wb in this repository?",
    { modal: true, detail: "This runs wb init --yes: wb writes its files in .watchbill/, taking each answer it proposes." },
    INITIALISE,
  );
  if (answer !== INITIALISE) {
    return;
  }
  await runVisible(["init", "--yes"], where, io);
}

/** The dialog and the notification of Remove plan…: VS Code's `showWarningMessage` with `modal`, and `showInformationMessage` (#99). */
export interface RemoveUi {
  confirm(message: string, options: { modal?: boolean; detail?: string }, ...buttons: string[]): PromiseLike<string | undefined>;
  inform(message: string, ...buttons: string[]): PromiseLike<string | undefined>;
}

/** The button of the dialog of Remove plan…, as Git's Delete Branch has its own word. */
export const REMOVE = "Remove";

/** The button of the notification after a removal `wb` did not push. */
export const PUSH = "Push to origin";

/**
 * Remove plan…, a card's menu (#99). Refuses, and asks nothing, where no `wb` runs; nothing where the reading shown has
 * no row of the plan. Otherwise a modal dialog names the plan, by the name `wb` gives where it gives one, and Remove runs
 * `wb plan remove <plan>` as a process, as Accept, with the view's progress, its command line and what `wb` wrote in the
 * Output channel, a failure said with "Show Output", and `wb` read again after; the row goes at that read. Where `wb`
 * removed it and does not push a removal itself (before 0.14.0, fa1k3n/watchbill#790), as `wb --version` says, a
 * notification says the removal is local, and its button types `git push origin refs/watchbill/plans/<plan>` in a
 * terminal of the extension's own in the folder of the removal, never in one where a session runs. A version that
 * cannot be read then is said as every failure.
 */
export async function removePlan(
  where: Where,
  panel: Panel | undefined,
  job: unknown,
  ui: RemoveUi,
  io: Io,
  terminals: Terminals,
  version: () => Promise<Version>,
): Promise<void> {
  checkWhere(where);
  // The plan is the reading's, never the webview's word alone.
  const row = typeof job === "string" ? panel?.groups.flatMap((g) => g.rows).find((r) => r.number === job) : undefined;
  if (!row) {
    return;
  }
  const plan = row.number;
  const shown = noticeWord(row.name ?? shortPlan(plan));
  const answer = await ui.confirm(`Remove plan ${shown}?`, { modal: true, detail: "Its records are kept; it leaves the list." }, REMOVE);
  if (answer !== REMOVE || !(await runVisible(["plan", "remove", plan], where, io))) {
    return;
  }
  let pushes: boolean;
  try {
    pushes = atLeast(await version(), PUSHES_REMOVAL);
  } catch (err) {
    // Said as every failure: whether the removal reached origin is not known (the review of PR #153, f3).
    const said = err instanceof Error ? err.message : String(err);
    io.log(said);
    io.fail(`Plan ${shown} is removed, but whether the removal reached origin is not known: wb --version failed. ${said}`);
    return;
  }
  if (pushes) {
    return;
  }
  const pressed = await ui.inform(
    `Plan ${shown} is removed here only. This wb does not push the removal, and the next fetch brings the plan back.`,
    PUSH,
  );
  if (pressed === PUSH) {
    // In the folder the removal ran in, though the panel may have moved to another repository since (#88; the review
    // of PR #153, f1); `where` is that folder's.
    checkWhere(where);
    terminals.type(["push", "origin", `refs/watchbill/plans/${plan}`], "git", where.folder);
  }
}

/**
 * Runs `action` as `doAction` does; a Start whose stage is typed then selects its job's row (#85). The action of a session
 * that is done runs nothing: it brings the job's terminal forward with the focus where a session runs in it, and
 * throws where none does in this window (#104). Accept shows the plan first, where its tab is not open, and asks (#149).
 */
export async function actOn(rt: Runtime, where: Where, job: string, action: Action, select: (job: string) => void): Promise<void> {
  if (action.kind === "session") {
    rt.jobs.showDone(job);
    return;
  }
  // The card's menu of roles is opened on the page, and a role picked there starts as the ▾'s pick does (#158).
  if (action.kind === "roles") {
    return;
  }
  if (action.kind === "accept" && rt.plans && !(await shownFirst(rt.plans, where, job, rt.io))) {
    return;
  }
  await doAction(rt, where, job, action);
  if (action.kind === "start") {
    select(job);
  }
}

/**
 * A card's ▾ was opened (#114): `wb start <plan> -n --format json` is run once, through the one module that runs `wb`,
 * with progress on the view, and its items are given, the next role first. A failure of `wb` is said as any other, as
 * `runVisible` says it: what `wb` wrote in the Output channel and an error notification with "Show Output"; then no
 * item is given (the review of PR #116, f1), and the first line of the failure is given for the menu to say (#130).
 */
export async function askRoles(plan: string, next: string | null, where: Where, io: Io): Promise<RolesAnswer> {
  const words = `wb start ${plan} -n --format json`;
  try {
    const starts = await io.progress(() => readStarts(plan, where, io.exec));
    // No launcher is named by anything yet (#112): each item says Start.
    const items = roleMenu(plan, next, starts, null);
    return { items, line: items.length > 0 ? null : NO_ROLE };
  } catch (err) {
    sayFailure(io, words, err);
    const said = (err instanceof Error ? err.message : String(err)).split("\n", 1)[0];
    return { items: [], line: `wb start -n failed. ${said}` };
  }
}

/**
 * What the page is told when the ▾ of `number` opens (#130), or the ▷ of a card whose answer is in (#158). The plan is
 * the row of the reading shown whose step is a start or the menu of roles, never the webview's word alone; where there
 * is none, or nothing can run yet, a line says so, since the page's menu is open and waits. The dry run may take many
 * seconds: a ▾ closed and opened again while `wb` is asked waits for the same run, kept in `asking`, and `undefined` is
 * given, as where no plan is named. So it is where the panel has moved to another repository when `wb` has answered:
 * `where` is asked again then (the review of PR #131, f3).
 */
export async function openRoles(
  panel: Panel | undefined,
  number: unknown,
  where: () => Where,
  io: Io | undefined,
  asking: Set<string>,
): Promise<({ number: string } & RolesAnswer) | undefined> {
  if (typeof number !== "string") {
    return undefined;
  }
  const row = panel?.groups.flatMap((g) => g.rows).find((r) => r.number === number);
  // The ▾ of a start, with its role marked next, or the ▷ of a card whose answer is in, with none (#158).
  const action = row?.action;
  if (action?.kind !== "start" && action?.kind !== "roles") {
    return { number, items: [], line: "The last reading of wb names no role to start on this plan." };
  }
  if (!io) {
    return { number, items: [], line: "The extension cannot run wb yet. Try again in a moment." };
  }
  const asked = where();
  const key = `${asked.folder ?? ""}\n${number}`;
  if (asking.has(key)) {
    return undefined;
  }
  asking.add(key);
  try {
    const answer = await askRoles(number, action.kind === "start" ? action.role : null, asked, io);
    return where().folder === asked.folder ? { number, ...answer } : undefined;
  } finally {
    asking.delete(key);
  }
}

/**
 * Says a failure of `wb` run as a process to read it, as `runVisible` says one: what `wb` wrote in the Output channel,
 * or the reason where it wrote nothing, then an error notification with "Show Output" naming `words`, the command line
 * (#114; Review with wb and Fix with wb, #123).
 */
export function sayFailure(io: Pick<Io, "log" | "fail">, words: string, err: unknown): void {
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

/**
 * A role picked from a card's ▾ (#114): types `wb start <role> <plan>` in the job's terminal, as the card's ▶ does, and
 * selects the job's row. The plan is the reading's, never the webview's word alone: nothing where the reading shown has
 * no such row. The role is held to the last dry run of that plan, `listed`: only a role `wb` listed as one it would
 * start is typed, and nothing else (the review of PR #116, f5). Refuses where no command may run. `wb` itself refuses
 * again a role it would not start.
 */
export async function startRole(
  rt: Runtime,
  where: Where,
  panel: Panel | undefined,
  job: unknown,
  role: unknown,
  listed: readonly RoleItem[] | undefined,
  select: (job: string) => void,
): Promise<void> {
  checkWhere(where);
  const named = jobIn(panel, job);
  if (named === undefined || typeof role !== "string") {
    return;
  }
  const item = listed?.find((i) => i.plan === named && i.role === role);
  if (!item || item.refused !== null) {
    return;
  }
  await actOn(rt, where, named, { kind: "start", role: item.role }, select);
}

/** The job named, where the reading shown has its row: never the webview's word alone. */
function jobIn(panel: Panel | undefined, job: unknown): string | undefined {
  if (!panel || typeof job !== "string") {
    return undefined;
  }
  return panel.groups.some((g) => g.rows.some((r) => r.number === job)) ? job : undefined;
}

/**
 * A job's row was selected (`focus` "list"), or "Show session" was chosen on its gear's menu ("tab") (#85): its terminal
 * comes forward, made again only as `JobTerminals` says, with `wb`'s word on whether a session runs from the reading
 * shown. Nothing where the reading has no such row. "Show session" throws where there is nothing to show.
 */
export function revealJob<T extends JobTerminalLike>(jobs: JobTerminals<T>, panel: Panel | undefined, job: unknown, focus: "list" | "tab"): void {
  const named = jobIn(panel, job);
  if (!panel || named === undefined) {
    return;
  }
  const runs = sessionRuns(panel, named);
  if (focus === "list") {
    jobs.select(named, runs);
  } else {
    jobs.showSession(named, runs);
  }
}

/** "Show terminal" of a card (#140): the plan's terminal comes forward. Nothing where the reading shown has no such row. */
export function showTerminal<T extends JobTerminalLike>(jobs: JobTerminals<T>, panel: Panel | undefined, job: unknown): void {
  const named = jobIn(panel, job);
  if (named !== undefined) {
    jobs.show(named);
  }
}

/** The job whose row a terminal made active selects, as the Explorer selects the active editor's file (#85, f5). */
export function activeJob<T extends JobTerminalLike>(jobs: JobTerminals<T>, panel: Panel | undefined, terminal: T | undefined): string | undefined {
  return jobIn(panel, jobs.jobOf(terminal));
}
