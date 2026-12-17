import * as Module from "node:module";

/**
 * A small `vscode` module, as far as `PanelView` uses it, so that a test runs the view itself (#104). It does nothing:
 * what the view shows is asked of the view. `install` must run before the view is imported.
 */
const nothing = () => {};

class Named {
  constructor(readonly value: unknown, readonly more?: unknown) {}
}

const vscode = {
  StatusBarAlignment: { Left: 1, Right: 2 },
  ThemeColor: Named,
  RelativePattern: Named,
  Uri: { file: (path: string) => new Named(path) },
  commands: { executeCommand: async () => undefined },
  window: {
    createStatusBarItem: () => ({ show: nothing, hide: nothing, dispose: nothing }),
    withProgress: (_options: unknown, task: () => Promise<unknown>) => task(),
    showInformationMessage: async () => undefined,
  },
  workspace: {
    getConfiguration: () => ({ get: (_key: string, fallback: unknown) => fallback }),
    createFileSystemWatcher: () => ({ onDidChange: nothing, onDidCreate: nothing, onDidDelete: nothing, dispose: nothing }),
  },
};

/** Gives the stub to every `require("vscode")` of this process from now on. */
export function install(): void {
  const loader = Module as unknown as { _load(request: string, ...rest: unknown[]): unknown };
  const load = loader._load;
  loader._load = (request, ...rest) => (request === "vscode" ? vscode : load.call(loader, request, ...rest));
}
