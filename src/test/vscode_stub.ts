import * as Module from "node:module";

/**
 * A small `vscode` module, as far as `PanelView` uses it, so that a test runs the view itself (#104). It does nothing:
 * what the view shows is asked of the view. `install` must run before the view is imported.
 */
const nothing = () => {};

class Named {
  constructor(readonly value: unknown, readonly more?: unknown) {}
}

/** A URI of a document of the extension's own scheme (#149): its parts, and one string for it. */
class StubUri {
  constructor(
    readonly scheme: string,
    readonly path: string,
    readonly query: string,
  ) {}
  toString(): string {
    return `${this.scheme}:${this.path}${this.query ? `?${this.query}` : ""}`;
  }
}

/** An editor tab's input of a text document, as VS Code's `TabInputText`. */
class TabInputText {
  constructor(readonly uri: StubUri) {}
}

/** VS Code's `EventEmitter`, as far as a content provider uses it. */
class EventEmitter<T> {
  private listeners: ((e: T) => void)[] = [];
  event = (listener: (e: T) => void) => {
    this.listeners.push(listener);
    return { dispose: () => (this.listeners = this.listeners.filter((l) => l !== listener)) };
  };
  fire(e: T): void {
    this.listeners.forEach((l) => l(e));
  }
  dispose(): void {
    this.listeners = [];
  }
}

/**
 * What a test sees of the editor and asks of it (#149): a document opened and its language, the tabs open, and the
 * file systems registered.
 */
export const stub = {
  onOpen: nothing as (uri: string) => void,
  onLanguage: nothing as (uri: string, language: string) => void,
  onShow: nothing as (uri: string) => void,
  /** The URIs of the tabs open, as their strings. */
  tabs: [] as string[],
  fsProviders: [] as unknown[],
  parse(value: string): StubUri {
    const colon = value.indexOf(":");
    const rest = value.slice(colon + 1);
    const q = rest.indexOf("?");
    return new StubUri(value.slice(0, colon), q < 0 ? rest : rest.slice(0, q), q < 0 ? "" : rest.slice(q + 1));
  },
  reset(): void {
    stub.onOpen = nothing;
    stub.onLanguage = nothing;
    stub.onShow = nothing;
    stub.tabs = [];
    stub.fsProviders = [];
  },
};

const vscode = {
  StatusBarAlignment: { Left: 1, Right: 2 },
  ThemeColor: Named,
  RelativePattern: Named,
  EventEmitter,
  TabInputText,
  Uri: {
    file: (path: string) => new Named(path),
    from: (parts: { scheme: string; path?: string; query?: string }) => new StubUri(parts.scheme, parts.path ?? "", parts.query ?? ""),
    parse: (value: string) => stub.parse(value),
  },
  commands: { executeCommand: async () => undefined },
  window: {
    createStatusBarItem: () => ({ show: nothing, hide: nothing, dispose: nothing }),
    withProgress: (_options: unknown, task: () => Promise<unknown>) => task(),
    showInformationMessage: async () => undefined,
    showTextDocument: async (doc: { uri: StubUri }) => stub.onShow(doc.uri.toString()),
    tabGroups: {
      get all() {
        return [{ tabs: stub.tabs.map((t) => ({ input: new TabInputText(stub.parse(t)) })) }];
      },
    },
  },
  languages: {
    setTextDocumentLanguage: async (doc: { uri: StubUri }, language: string) => {
      stub.onLanguage(doc.uri.toString(), language);
      return doc;
    },
  },
  workspace: {
    getConfiguration: () => ({ get: (_key: string, fallback: unknown) => fallback }),
    createFileSystemWatcher: () => ({ onDidChange: nothing, onDidCreate: nothing, onDidDelete: nothing, dispose: nothing }),
    openTextDocument: async (uri: StubUri) => {
      stub.onOpen(uri.toString());
      return { uri };
    },
    registerFileSystemProvider: (...args: unknown[]) => {
      stub.fsProviders.push(args);
      return { dispose: nothing };
    },
  },
};

/** Gives the stub to every `require("vscode")` of this process from now on. */
export function install(): void {
  const loader = Module as unknown as { _load(request: string, ...rest: unknown[]): unknown };
  const load = loader._load;
  loader._load = (request, ...rest) => (request === "vscode" ? vscode : load.call(loader, request, ...rest));
}
