import * as vscode from "vscode";
import { checkWhere, Io, reportFailure, setCommandLog, Where } from "./wb/run";
import { JobTerminals, typeWhenReady } from "./wb/jobterminals";
import { handshake, versionLine } from "./wb/handshake";
import { PanelView, VIEW_ID } from "./panel/view";
import { terminalName } from "./panel/model";
import { WELCOME_ID } from "./panel/load";
import { actOn, initialise, readTab, removePlan } from "./panel/commands";
import { PlanDocuments } from "./panel/plandocs";
import { PLAN_SCHEME } from "./panel/planshow";
import { addIssueToPlan, addJob, addSelectionToPlan, newPlan, openPlans, planIssue, sendSelection, TrackerSource } from "./panel/takein";
import { readRemotes, readSelection, reviewUi, takeUi } from "./panel/takeui";
import { ChangeRole, changeRole } from "./panel/review";
import { Terminals } from "./wb/terminals";
import {
  EditorsSeen,
  findRepositories,
  isFlatpak,
  REPOSITORY_KEY,
  ShownRepository,
  terminalOptions,
  viewTitle,
  watchPlaces,
} from "./wb/where";
import { existsSync, readdirSync } from "node:fs";

/**
 * The extension starts where the workspace holds a git repository, as VS Code's Git extension does, and where it holds
 * `.watchbill/` (#81); its view is hidden where there is no repository. Every part that runs `wb` goes through `src/wb/`
 * (#19). It shows the panel of jobs (#1), and offers in the view's "…" menu `wb status`, typed in a terminal of its own;
 * `wb --version`, which only reads and so answers in a notification (#56); and Collapse All and Expand All (#54).
 */
export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("Watchbill");
  const folders = () => (vscode.workspace.workspaceFolders ?? []).map((f) => ({ scheme: f.uri.scheme, path: f.uri.fsPath }));
  // The repositories, as VS Code's Git finds them: the top of each folder, one level down, and those of the open files (#88).
  const repositories = () => findRepositories(folders(), existsSync, listFolder, openFiles());
  // The panel and the status bar show the repository of the active editor's file, as Git's branch in the status bar (#88).
  const shown = new ShownRepository(repositories, existsSync);
  shown.move(activeFile(), openFiles().length > 0);
  // The view's `when` reads the key; with no repository it is hidden and `wb` runs nowhere (#81).
  const setRepositoryKey = (found: string[]) => vscode.commands.executeCommand("setContext", REPOSITORY_KEY, found.length > 0);
  let watching: { dispose(): void } | undefined;
  let watchKey = "";
  // The watchers follow the same places as the repositories found (#88).
  const watchPlacesOf = (found: string[]) => {
    const places = watchPlaces(folders(), found);
    const key = JSON.stringify(places);
    if (key === watchKey) {
      return;
    }
    watchKey = key;
    watching?.dispose();
    const watchers = places.map((p) =>
      vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(p.base), p.glob)),
    );
    for (const w of watchers) {
      w.onDidCreate(repositoryChanged);
      w.onDidDelete(repositoryChanged);
    }
    watching = { dispose: () => watchers.forEach((w) => w.dispose()) };
  };
  /** Works out again what is found and shown; the panel reads `wb status` again only where the repository shown moved. */
  const follow = (): boolean => {
    const found = repositories();
    void setRepositoryKey(found);
    watchPlacesOf(found);
    const moved = shown.move(activeFile(), openFiles().length > 0);
    panel.setTitle(viewTitle(found, shown.shown));
    return moved;
  };
  // A tab that turns dirty, is pinned or moves changes nothing found: only a change of the files is worked out (#88).
  const editors = new EditorsSeen();
  const followEditor = () => {
    if (!editors.changed(activeFile(), openFiles())) {
      return;
    }
    if (follow()) {
      void panel.moved();
    }
  };
  const repositoryChanged = () => {
    if (follow()) {
      void panel.moved();
    } else {
      void panel.refresh();
    }
  };
  const where = (): Where => {
    const folder = shown.shown;
    return { trusted: vscode.workspace.isTrusted, flatpak: isFlatpak(), folder, noRepository: folder === undefined };
  };
  const terminals = new Terminals(
    (folder) => vscode.window.createTerminal(terminalOptions({ folder })),
    (line) => output.appendLine(line),
    () => where().folder,
  );
  // Each job's terminal, in the editor area, where every stage of the job runs (#85): a Task cannot go there.
  const jobs = new JobTerminals({
    create: (options) => vscode.window.createTerminal(options),
    location: vscode.TerminalLocation.Editor,
    folder: () => where().folder,
    now: () => new Date(),
    log: (line) => output.appendLine(line),
    // The tab is titled with the plan's name where `wb` gives it, from the reading shown (#126).
    title: (job) => terminalName(panel.shownPanel(), job),
    // The cards offer a terminal as it is made, and no longer once it closed (#140).
    changed: () => panel.terminalsChanged(),
    // A terminal just made is typed into once its shell reads, so that the line is drawn once (#85).
    type: (terminal, line) =>
      typeWhenReady(terminal, line, {
        active: (t) => t.shellIntegration !== undefined,
        onActive: (listener) => vscode.window.onDidChangeTerminalShellIntegration((e) => listener(e.terminal)),
        after: (ms, f) => void setTimeout(f, ms),
      }),
  });
  // Every command line `wb` is run with, reads included, is written to the one Output channel, as the Git extension's (#58).
  setCommandLog((line) => output.appendLine(line));

  const panel = new PanelView(where, terminals, say, context.workspaceState);
  panel.log = (line) => output.appendLine(line);
  // Start runs in the job's terminal (#85) and Accept as a process (#79); each command line is in the Output channel (#58).
  panel.runtime = {
    jobs,
    io: {
      log: (line) => output.appendLine(line),
      fail: (message) =>
        void reportFailure(message, {
          error: (m, ...buttons) => vscode.window.showErrorMessage(m, ...buttons),
          showOutput: () => output.show(true),
        }),
      progress: (task) => Promise.resolve(vscode.window.withProgress({ location: { viewId: VIEW_ID } }, task)),
      ended: () => void panel.refresh(),
    },
  };
  // Initialise wb (#59): as Accept, but its progress is a notification, since the welcome has no list to show it on.
  const initIo: Io = {
    ...panel.runtime.io,
    progress: (task) =>
      Promise.resolve(vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Initialising wb" }, task)),
  };
  // Taking a job in (#122): each way runs `wb plan -b` as a process, as Accept, with the view's progress bar.
  const takeIo = panel.runtime.io;
  // The plans' tabs (#149): `wb plan show` in a read-only document, read again by ↻; Accept shows the plan first.
  // A tab is read again as Show the plan reads it: in the repository shown, of a plan of the reading shown (#151, f4, f5).
  const planDocs = new PlanDocuments((address) => readTab(address, where(), panel.shownPanel(), takeIo, (line) => output.appendLine(line)));
  panel.runtime.plans = {
    tabs: planDocs,
    name: (job) => terminalName(panel.shownPanel(), job),
    confirm: (message, options, ...buttons) => vscode.window.showWarningMessage(message, options, ...buttons),
  };
  // The tracker's word of an issue (#122, deviation 6): none with wb 0.15.0 or later, as `wb --version` says; before it,
  // the workspace setting, since the extension reads no file of `.watchbill/`, asked once where it is empty.
  const tracker: TrackerSource = {
    version: () => handshake(where()),
    setting: () => vscode.workspace.getConfiguration("watchbill").get<string>("tracker"),
    store: (word) => vscode.workspace.getConfiguration("watchbill").update("tracker", word, vscode.ConfigurationTarget.Workspace),
  };
  const taking = async (flow: () => Promise<void>) => {
    try {
      await flow();
    } catch (err) {
      say(err);
    }
  };
  // Review with wb and Fix with wb (#123): a start, as the card's ▶, that selects the plan's row.
  const onChange = (role: ChangeRole, title: string, row: unknown) =>
    taking(async () =>
      changeRole(role, row, reviewUi(title), where(), takeIo, await readRemotes(where().folder), (r, plan) =>
        void actOn({ jobs, terminals, io: takeIo }, where(), plan, { kind: "start", role: r }, (job) => panel.selectRow(job)).catch(say),
      ),
    );
  follow();
  void panel.refresh();

  context.subscriptions.push(
    output,
    // A `.git` or `.watchbill` that appears or goes where the repositories are looked for: the key and the panel follow (#81, #88).
    { dispose: () => watching?.dispose() },
    vscode.workspace.onDidChangeWorkspaceFolders(repositoryChanged),
    // The active editor moves to a file of another repository, or a file is opened or closed: the panel follows (#88).
    vscode.window.onDidChangeActiveTextEditor(followEditor),
    vscode.window.tabGroups.onDidChangeTabs(followEditor),
    { dispose: () => setCommandLog(undefined) },
    panel,
    vscode.window.registerWebviewViewProvider(VIEW_ID, panel),
    // The welcome (#59): a tree view with no items, so that VS Code draws its welcome content (`viewsWelcome`). VS Code
    // shows it in place of the jobs panel by the context key the panel sets from what it read.
    vscode.window.createTreeView(WELCOME_ID, { treeDataProvider: { getChildren: () => [], getTreeItem: (item: never) => item } }),
    vscode.commands.registerCommand("watchbill.init", async () => {
      try {
        await initialise(
          where(),
          { welcome: () => panel.welcome, confirm: (m, options, ...buttons) => vscode.window.showWarningMessage(m, options, ...buttons) },
          initIo,
        );
      } catch (err) {
        say(err);
      }
    }),
    planDocs,
    vscode.workspace.registerTextDocumentContentProvider(PLAN_SCHEME, planDocs),
    vscode.workspace.onDidOpenTextDocument((doc) => void planDocs.opened(doc)),
    // ↻ reads wb status again, and each plan's tab open (#149).
    vscode.commands.registerCommand("watchbill.refresh", () => Promise.all([panel.refresh(), planDocs.refresh()])),
    // The gear's menu of a card (#149).
    vscode.commands.registerCommand("watchbill.showPlan", (context?: { job?: unknown }) => panel.showPlan(context?.job)),
    // The gear's menu of a row, and its right click (#61): VS Code gives the row's data-vscode-context.
    vscode.commands.registerCommand("watchbill.jobStatus", (context?: { job?: unknown }) => panel.jobStatus(context?.job)),
    // The gear's menu of a row holds its action, as the row's icon does (#75).
    vscode.commands.registerCommand("watchbill.answer", (context?: { job?: unknown }) => panel.answer(context?.job)),
    vscode.commands.registerCommand("watchbill.start", (context?: { job?: unknown }) => panel.start(context?.job)),
    vscode.commands.registerCommand("watchbill.pickRole", (context?: { job?: unknown }) => panel.pickRole(context?.job)),
    vscode.commands.registerCommand("watchbill.accept", (context?: { job?: unknown }) => panel.accept(context?.job)),
    // The gear's menu of a row: the job's terminal, with the focus (#85).
    vscode.commands.registerCommand("watchbill.showSession", (context?: { job?: unknown }) => panel.showSession(context?.job)),
    // A count of the status bar filters the panel, as the strip's pill did (#61).
    vscode.commands.registerCommand("watchbill.filter", (kind?: unknown) => panel.filter(kind)),
    // The ＋ of the view's title bar, as Source Control's (#122).
    vscode.commands.registerCommand("watchbill.newPlan", () =>
      taking(async () => newPlan(takeUi("New plan", where().folder, await readSelection(where().folder)), where(), takeIo, tracker)),
    ),
    // A plan's card: one more job of that plan (#122).
    vscode.commands.registerCommand("watchbill.addJob", (context?: { job?: unknown }) =>
      taking(async () => {
        const plan = typeof context?.job === "string" ? context.job : "the plan";
        const ui = takeUi(`Add a job to ${plan}`, where().folder, await readSelection(where().folder));
        await addJob(ui, where(), takeIo, panel.shownPanel(), context?.job, tracker);
      }),
    ),
    // A plan's card: Remove plan…, last in its menu (#99). A modal dialog first, as Git's Delete Branch; then a process.
    vscode.commands.registerCommand("watchbill.removePlan", (context?: { job?: unknown }) =>
      taking(() =>
        removePlan(
          where(),
          panel.shownPanel(),
          context?.job,
          {
            confirm: (m, options, ...buttons) => vscode.window.showWarningMessage(m, options, ...buttons),
            inform: (m, ...buttons) => vscode.window.showInformationMessage(m, ...buttons),
          },
          takeIo,
          terminals,
          () => handshake(where()),
        ),
      ),
    ),
    // The issue view of a forge's extension, where one of src/wb/forges.ts is installed (#122): its row's own object is
    // given, and the remotes of the repository wb runs in, from VS Code's Git extension (#124, f8).
    vscode.commands.registerCommand("watchbill.planWithWb", (row?: unknown) =>
      taking(async () =>
        planIssue(row, takeUi("Plan with wb", where().folder, undefined), where(), takeIo, tracker, await readRemotes(where().folder)),
      ),
    ),
    vscode.commands.registerCommand("watchbill.addToPlan", (row?: unknown) =>
      taking(async () =>
        addIssueToPlan(
          row,
          openPlans(panel.shownPanel()),
          takeUi("Add to plan", where().folder, undefined),
          where(),
          takeIo,
          tracker,
          await readRemotes(where().folder),
        ),
      ),
    ),
    // The change view of a forge's extension, where one of src/wb/forges.ts is installed (#123): the plan is the one whose
    // changes hold the row's number in wb status; the role is typed in the plan's terminal, as every start.
    vscode.commands.registerCommand("watchbill.reviewWithWb", (row?: unknown) => onChange("reviewer", "Review with wb", row)),
    vscode.commands.registerCommand("watchbill.fixWithWb", (row?: unknown) => onChange("fixer", "Fix with wb", row)),
    // Send to wb, on a selection in the editor (#122).
    vscode.commands.registerCommand("watchbill.startPlan", () =>
      taking(async () => sendSelection(takeUi("Send to wb: start a plan", where().folder, await readSelection(where().folder)), where(), takeIo)),
    ),
    vscode.commands.registerCommand("watchbill.addSelection", () =>
      taking(async () =>
        addSelectionToPlan(
          openPlans(panel.shownPanel()),
          takeUi("Send to wb: add to a plan", where().folder, await readSelection(where().folder)),
          where(),
          takeIo,
        ),
      ),
    ),
    vscode.commands.registerCommand("watchbill.collapseAll", () => panel.fold("collapse")),
    vscode.commands.registerCommand("watchbill.expandAll", () => panel.fold("expand")),
    // Show done plans, the filter of the view's title bar (#126): two commands swapped by a context key.
    vscode.commands.registerCommand("watchbill.showDone", () => panel.setShowDone(true)),
    vscode.commands.registerCommand("watchbill.hideDone", () => panel.setShowDone(false)),
    // A command started in a job's terminal: it is busy until the command ends (#85).
    vscode.window.onDidStartTerminalShellExecution((e) => jobs.started(e.terminal)),
    // A job's tab brought forward selects its row, as the Explorer selects the active editor's file (#85).
    vscode.window.onDidChangeActiveTerminal((t) => panel.activeTerminal(t)),
    // A command typed by a button ended: what it did shows at once, without waiting for the file watcher.
    vscode.window.onDidEndTerminalShellExecution((e) => {
      // Only a command the extension typed: each other command of the person is seen by the file watcher.
      if (terminals.ended(e.terminal)) {
        void panel.refresh();
        return;
      }
      // A stage of a job ended: what it did shows at once, and a failure is said as Accept's is (#83, #85).
      if (panel.runtime) {
        jobs.ended(e.terminal, e.exitCode, panel.runtime.io);
      }
    }),
    // Trust granted after the panel opened: read wb at once.
    vscode.workspace.onDidGrantWorkspaceTrust(() => void panel.refresh()),
    vscode.window.onDidCloseTerminal((t) => {
      terminals.closed(t);
      panel.terminalClosed(t);
    }),
    // Only reads, so it answers in a notification, as VS Code answers a short read (#56).
    vscode.commands.registerCommand("watchbill.showVersion", async () => {
      try {
        void vscode.window.showInformationMessage(await versionLine(where()));
      } catch (err) {
        say(err);
      }
    }),
    // The person asked for the terminal: typed into one of its own (#54).
    vscode.commands.registerCommand("watchbill.status", () => {
      try {
        checkWhere(where());
      } catch (err) {
        say(err);
        return;
      }
      terminals.type(["status"]);
    }),
  );

  function say(err: unknown): void {
    const line = err instanceof Error ? err.message : String(err);
    output.appendLine(line);
    void vscode.window.showWarningMessage(line);
  }
}

/** The names in a folder, or none where it cannot be read. */
function listFolder(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

/** The file of the active editor, where it is on the file system. */
function activeFile(): string | undefined {
  const uri = vscode.window.activeTextEditor?.document.uri;
  return uri?.scheme === "file" ? uri.fsPath : undefined;
}

/** The files open in an editor's tabs, on the file system, the active one first (#88). */
function openFiles(): string[] {
  const tabs = vscode.window.tabGroups.all
    .flatMap((g) => g.tabs)
    .map((t) => (t.input instanceof vscode.TabInputText ? t.input.uri : undefined))
    .filter((u): u is vscode.Uri => u?.scheme === "file")
    .map((u) => u.fsPath);
  const active = activeFile();
  return active === undefined ? tabs : [active, ...tabs.filter((t) => t !== active)];
}

export function deactivate(): void {}
