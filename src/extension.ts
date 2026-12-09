import * as vscode from "vscode";
import { checkWhere, reportFailure, setCommandLog, Where } from "./wb/run";
import { makeTask, TASK_SOURCE, taskEnded } from "./wb/task";
import { versionLine } from "./wb/handshake";
import { PanelView, VIEW_ID } from "./panel/view";
import { Terminals } from "./wb/terminals";
import { isFlatpak, pickRepository, syncRepositoryContext, terminalOptions, watchRepository } from "./wb/where";
import { existsSync } from "node:fs";

/**
 * The extension starts where the workspace holds a git repository, as VS Code's Git extension does, and where it holds
 * `.watchbill/` (#81); its view is hidden where there is no repository. Every part that runs `wb` goes through `src/wb/`
 * (#19). It shows the panel of jobs (#1), and offers in the view's "…" menu `wb status`, typed in a terminal of its own;
 * `wb --version`, which only reads and so answers in a notification (#56); and Collapse All and Expand All (#54).
 */
export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("Watchbill");
  const folders = () => (vscode.workspace.workspaceFolders ?? []).map((f) => ({ scheme: f.uri.scheme, path: f.uri.fsPath }));
  // The view's `when` reads the key; with no repository it is hidden and `wb` runs nowhere (#81).
  const setRepositoryKey = () =>
    syncRepositoryContext(folders(), existsSync, (key, value) => vscode.commands.executeCommand("setContext", key, value));
  void setRepositoryKey();
  const repositoryChanged = () => void setRepositoryKey().then(() => panel.refresh());
  let watching: { dispose(): void } | undefined;
  const watchFolders = () => {
    watching?.dispose();
    watching = watchRepository(
      folders(),
      (folder) => vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(folder), "{.git,.watchbill}")),
      repositoryChanged,
    );
  };
  const where = (): Where => {
    const folder = pickRepository(folders(), existsSync);
    return { trusted: vscode.workspace.isTrusted, flatpak: isFlatpak(), folder, noRepository: folder === undefined };
  };
  const terminals = new Terminals(
    () => vscode.window.createTerminal(terminalOptions(where())),
    (line) => output.appendLine(line),
  );
  // Every command line `wb` is run with, reads included, is written to the one Output channel, as the Git extension's (#58).
  setCommandLog((line) => output.appendLine(line));

  const panel = new PanelView(where, terminals, say, context.workspaceState);
  panel.log = (line) => output.appendLine(line);
  // Start runs as a VS Code Task and Accept as a process (#79); each command line is in the Output channel (#58).
  panel.runtime = {
    task: (spec) => void vscode.tasks.executeTask(makeTask(vscodeKit, spec)),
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
  void panel.refresh();
  watchFolders();

  context.subscriptions.push(
    output,
    // A `.git` or `.watchbill` that appears or goes at the top of a folder: the key and the panel follow (#81).
    { dispose: () => watching?.dispose() },
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      watchFolders();
      repositoryChanged();
    }),
    { dispose: () => setCommandLog(undefined) },
    panel,
    vscode.window.registerWebviewViewProvider(VIEW_ID, panel),
    vscode.commands.registerCommand("watchbill.refresh", () => panel.refresh()),
    // The gear's menu of a row, and its right click (#61): VS Code gives the row's data-vscode-context.
    vscode.commands.registerCommand("watchbill.jobStatus", (context?: { job?: unknown }) => panel.jobStatus(context?.job)),
    // The gear's menu of a row holds its action, as the row's icon does (#75).
    vscode.commands.registerCommand("watchbill.answer", (context?: { job?: unknown }) => panel.answer(context?.job)),
    vscode.commands.registerCommand("watchbill.start", (context?: { job?: unknown }) => panel.start(context?.job)),
    vscode.commands.registerCommand("watchbill.accept", (context?: { job?: unknown }) => panel.accept(context?.job)),
    // A count of the status bar filters the panel, as the strip's pill did (#61).
    vscode.commands.registerCommand("watchbill.filter", (kind?: unknown) => panel.filter(kind)),
    vscode.commands.registerCommand("watchbill.collapseAll", () => panel.fold("collapse")),
    vscode.commands.registerCommand("watchbill.expandAll", () => panel.fold("expand")),
    // A command typed by a button ended: what it did shows at once, without waiting for the file watcher.
    vscode.window.onDidEndTerminalShellExecution((e) => {
      // Only a command the extension typed: each other command of the person is seen by the file watcher.
      if (terminals.ended(e.terminal)) {
        void panel.refresh();
      }
    }),
    // A Task of Start ended: what it did shows at once (#79), and a failure is said as Accept's is (#83).
    vscode.tasks.onDidEndTaskProcess((e) => {
      if (panel.runtime) {
        taskEnded(e.execution.task, e.exitCode, panel.runtime.io);
      }
      if (e.execution.task.source === TASK_SOURCE) {
        void panel.refresh();
      }
    }),
    // Trust granted after the panel opened: read wb at once.
    vscode.workspace.onDidGrantWorkspaceTrust(() => void panel.refresh()),
    vscode.window.onDidCloseTerminal((t) => terminals.closed(t)),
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

/** VS Code's parts of a Task: a process execution, so that no shell reads a value (#79). */
const vscodeKit = {
  process: (command: string, args: string[], options: { cwd?: string }) => new vscode.ProcessExecution(command, args, options),
  task: (definition: vscode.TaskDefinition, name: string, source: string, execution: vscode.ProcessExecution) =>
    new vscode.Task(definition, vscode.TaskScope.Workspace, name, source, execution),
  reveal: vscode.TaskRevealKind.Always,
  panel: vscode.TaskPanelKind.New,
};

export function deactivate(): void {}
