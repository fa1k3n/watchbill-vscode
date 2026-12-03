import * as vscode from "vscode";
import { handshake } from "./wb/handshake";
import { checkWhere, Where } from "./wb/run";
import { PanelView, VIEW_ID } from "./panel/view";
import { Terminals } from "./wb/terminals";
import { isFlatpak, pickFolder, terminalOptions } from "./wb/where";
import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * The extension starts where the workspace holds `.watchbill/`. Every part that runs `wb` goes through `src/wb/`
 * (#19). It shows the panel of jobs (#1), and offers two commands besides: the version of `wb`, and `wb status` typed in a
 * terminal of its own.
 */
export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("Watchbill");
  const where = (): Where => {
    const folder = pickFolder(
      (vscode.workspace.workspaceFolders ?? []).map((f) => ({ scheme: f.uri.scheme, path: f.uri.fsPath })),
      (p) => existsSync(join(p, ".watchbill")),
    );
    return { trusted: vscode.workspace.isTrusted, flatpak: isFlatpak(), folder, noRepository: folder === undefined };
  };
  const terminals = new Terminals(() => vscode.window.createTerminal(terminalOptions(where())));

  const panel = new PanelView(where, terminals, say);
  void panel.refresh();

  context.subscriptions.push(
    output,
    panel,
    vscode.window.registerWebviewViewProvider(VIEW_ID, panel),
    vscode.commands.registerCommand("watchbill.refresh", () => panel.refresh()),
    vscode.commands.registerCommand("watchbill.collapseAll", () => panel.fold("collapse")),
    vscode.commands.registerCommand("watchbill.expandAll", () => panel.fold("expand")),
    // A command typed by a button ended: what it did shows at once, without waiting for the file watcher.
    vscode.window.onDidEndTerminalShellExecution((e) => {
      // Only a command the extension typed: each other command of the person is seen by the file watcher.
      if (terminals.ended(e.terminal)) {
        void panel.refresh();
      }
    }),
    // Trust granted after the panel opened: read wb at once.
    vscode.workspace.onDidGrantWorkspaceTrust(() => void panel.refresh()),
    vscode.window.onDidCloseTerminal((t) => terminals.closed(t)),
    vscode.commands.registerCommand("watchbill.showVersion", async () => {
      try {
        const v = await handshake(where());
        void vscode.window.showInformationMessage(`wb ${v.major}.${v.minor}.${v.patch}: the extension can read it.`);
      } catch (err) {
        say(err);
      }
    }),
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

export function deactivate(): void {}
