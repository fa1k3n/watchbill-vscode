import * as vscode from "vscode";

/**
 * The extension starts where the workspace holds `.watchbill/`. Until the module that runs `wb` (#19) and the
 * panel of jobs (#1) are built, it does nothing but say that it is there: it runs no `wb` command.
 */
export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel("Watchbill");
  context.subscriptions.push(output);
  context.subscriptions.push(
    vscode.commands.registerCommand("watchbill.showVersion", () => {
      const version = context.extension.packageJSON.version as string;
      void vscode.window.showInformationMessage(
        `Watchbill ${version}: the panel of jobs comes with 0.1.0, once wb 0.13.0 is there.`,
      );
    }),
  );
  output.appendLine(
    vscode.workspace.isTrusted
      ? "Watchbill is active. It runs no wb command yet."
      : "Watchbill is active in a workspace that is not trusted: it runs no wb command.",
  );
}

export function deactivate(): void {}
