import * as vscode from "vscode";
import { Throttle } from "../wb/throttle";
import { Terminals } from "../wb/terminals";
import { Where, WbRefusal } from "../wb/run";
import { typeAction, typeStatus } from "./commands";
import { makeNonce, panelHtml } from "./html";
import { Loaded, loadPanel, statusBarOf } from "./load";
import { filterRows, shouldNotify } from "./model";
import { Reader, spinning } from "./reading";

export const VIEW_ID = "watchbill.panel";

/**
 * The side panel, its status bar item, and the one notification when the state turns to needs you. It is read
 * again on a command, on a change of a path `wb status` names in `watch`, and when the panel is shown. Never on a
 * timer. Nothing is kept but the last reading, which the next one replaces.
 */
export class PanelView implements vscode.WebviewViewProvider, vscode.Disposable {
  private view: vscode.WebviewView | undefined;
  private loaded: Loaded | undefined;
  private watchKey = "";
  private watchers: vscode.Disposable[] = [];
  private readonly item: vscode.StatusBarItem;
  /** The status bar's text of the last reading, which spins while the next one runs (#48). */
  private text = "wb";
  private busy = false;
  private readonly reader: Reader;
  /** Many paths change at once; one reading follows. */
  private readonly throttle = new Throttle(1000, () => void this.refresh());

  constructor(
    private readonly where: () => Where,
    private readonly terminals: Terminals,
    private readonly say: (err: unknown) => void,
  ) {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
    this.item.command = `workbench.view.extension.watchbill`;
    this.item.name = "Watchbill";
    this.reader = new Reader(
      (task) => Promise.resolve(vscode.window.withProgress({ location: { viewId: VIEW_ID } }, task)),
      () => this.read(),
      (busy) => {
        this.busy = busy;
        this.item.text = spinning(this.text, busy);
        this.item.show();
      },
      say,
    );
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = { enableScripts: true };
    const nonce = makeNonce();
    view.webview.html = panelHtml(nonce, view.webview.cspSource);
    view.webview.onDidReceiveMessage((m: { type?: string; number?: string }) => {
      if (m.type === "ready") {
        this.post();
      } else if (m.type === "act" && typeof m.number === "string") {
        this.act(m.number);
      }
    });
    view.onDidChangeVisibility(() => {
      if (view.visible) {
        void this.refresh();
      }
    });
    view.onDidDispose(() => {
      this.view = undefined;
    });
    this.post();
  }

  /** Reads `wb` again, and shows it, with VS Code's progress on the view. A read asked for while one runs is run once after it. */
  refresh(): Promise<void> {
    return this.reader.refresh();
  }

  private async read(): Promise<void> {
    const before = this.loaded;
    const loaded = await loadPanel(this.where());
    this.loaded = loaded;
    this.show(before, loaded);
  }

  /** The one notification: the state turned from nothing needing the person to something that does. */
  private show(before: Loaded | undefined, now: Loaded): void {
    const bar = statusBarOf(now);
    this.text = [bar.reasons.length > 0 ? `${bar.text} · ${bar.reasons.join(" · ")}` : bar.text, bar.sessions, bar.pinned]
      .filter((x) => x)
      .join(" · ");
    this.item.text = spinning(this.text, this.busy);
    this.item.tooltip = "Watchbill: open the panel";
    this.item.backgroundColor = bar.attention ? new vscode.ThemeColor("statusBarItem.warningBackground") : undefined;
    this.item.show();
    const count = now.state === "shown" ? filterRows(now.panel, "needs_you").length : 0;
    if (this.view) {
      this.view.badge = count > 0 ? { value: count, tooltip: bar.reasons.join(", ") } : undefined;
    }
    const was = before?.state === "shown" ? filterRows(before.panel, "needs_you").length : null;
    if (shouldNotify(was, count, vscode.workspace.getConfiguration("watchbill").get<boolean>("notifyWhenNeedsYou", true))) {
      void vscode.window.showInformationMessage(`Watchbill: ${bar.text.replace(/^wb: /, "")} (${bar.reasons.join(", ")}).`);
    }
    this.post();
    if (now.state === "shown") {
      this.watch(now.watch);
    }
  }

  private post(): void {
    if (this.view && this.loaded) {
      void this.view.webview.postMessage(this.loaded);
    }
  }

  /** Folds every group of the panel, or opens every one: Collapse All and Expand All of the view's "…" menu (#54). */
  fold(all: "collapse" | "expand"): void {
    if (this.view) {
      void this.view.webview.postMessage({ type: "fold", all });
    }
  }

  /** Types the action of the row the webview names. What is typed comes from the last reading, never from the webview. */
  private act(number: string): void {
    if (this.loaded?.state !== "shown") {
      return;
    }
    const row = this.loaded.panel.groups.flatMap((g) => g.rows).find((r) => r.number === number);
    if (!row?.action) {
      return;
    }
    try {
      typeAction(this.terminals, this.where(), row.number, row.action);
    } catch (err) {
      this.say(err instanceof WbRefusal || err instanceof Error ? err : new Error(String(err)));
    }
  }

  /**
   * Open wb status for this job in a Terminal (#61). The webview names the job; the job typed is the row's of the last
   * reading, never the webview's word.
   */
  jobStatus(job: unknown): void {
    if (this.loaded?.state !== "shown" || typeof job !== "string") {
      return;
    }
    const row = this.loaded.panel.groups.flatMap((g) => g.rows).find((r) => r.number === job);
    if (!row) {
      return;
    }
    try {
      typeStatus(this.terminals, this.where(), row.number);
    } catch (err) {
      this.say(err);
    }
  }

  /** Watches the paths that `wb status` names in `watch`, by VS Code's file watcher. */
  private watch(paths: string[]): void {
    const key = paths.join("\n");
    if (key === this.watchKey) {
      return;
    }
    this.watchKey = key;
    this.watchers.forEach((w) => w.dispose());
    this.watchers = [];
    // The folder `wb` runs in, so that a relative path of `watch` is the one `wb` meant.
    const folderPath = this.where().folder;
    const folder = folderPath ? { uri: vscode.Uri.file(folderPath) } : undefined;
    const changed = () => this.throttle.ask();
    for (const p of paths) {
      const bases: [vscode.Uri, string][] = [];
      if (p.startsWith("/")) {
        const cut = p.lastIndexOf("/");
        bases.push([vscode.Uri.file(cut > 0 ? p.slice(0, cut) : "/"), p.slice(cut + 1)]);
      } else if (folder) {
        bases.push([folder.uri, p]);
      }
      for (const [base, pattern] of bases) {
        for (const glob of [pattern, `${pattern}/**`]) {
          const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(base, glob));
          w.onDidChange(changed);
          w.onDidCreate(changed);
          w.onDidDelete(changed);
          this.watchers.push(w);
        }
      }
    }
  }

  dispose(): void {
    this.watchers.forEach((w) => w.dispose());
    this.item.dispose();
  }
}
