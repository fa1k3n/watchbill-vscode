import * as vscode from "vscode";
import { Throttle } from "../wb/throttle";
import { Terminals } from "../wb/terminals";
import { Where, WbRefusal } from "../wb/run";
import { typeAction, typeStatus } from "./commands";
import { makeNonce, panelHtml } from "./html";
import { Loaded, loadPanel, statusBarOf } from "./load";
import { Count, filterRows, hashOf, shouldNotify, statusCounts, statusItemName, StripItem } from "./model";
import { Reader, spinning } from "./reading";

export const VIEW_ID = "watchbill.panel";

/** The kinds counted in the status bar, in the strip's order. */
const KINDS: StripItem["key"][] = ["needs_you", "running", "not_started", "not_read"];

/**
 * The side panel, its status bar items, and the one notification when the state turns to needs you. It is read
 * again on a command, on a change of a path `wb status` names in `watch`, and when the panel is shown. Never on a
 * timer. Nothing is kept but the last reading, which the next one replaces.
 */
export class PanelView implements vscode.WebviewViewProvider, vscode.Disposable {
  private view: vscode.WebviewView | undefined;
  private loaded: Loaded | undefined;
  private watchKey = "";
  private watchers: vscode.Disposable[] = [];
  /** The counts of the status bar, beside the branch (#61): the strip of pills, moved there. */
  private readonly counts: Map<StripItem["key"], vscode.StatusBarItem>;
  /** The revision the repository pins, on the right of the status bar. */
  private readonly pinned: vscode.StatusBarItem;
  /** The text of Needs you in the last reading, which spins while the next one runs (#48). */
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
    // Left, after the branch of VS Code's own source control item; each count one item, its codicon and its text.
    this.counts = new Map(
      KINDS.map((key, i) => {
        const item = vscode.window.createStatusBarItem(`watchbill.${key}`, vscode.StatusBarAlignment.Left, 59 - i);
        item.name = statusItemName(key);
        item.command = { title: "Filter the jobs", command: "watchbill.filter", arguments: [key] };
        return [key, item];
      }),
    );
    this.pinned = vscode.window.createStatusBarItem("watchbill.pinned", vscode.StatusBarAlignment.Right, 50);
    this.pinned.name = "Watchbill pinned revision";
    this.pinned.command = "workbench.view.extension.watchbill";
    this.reader = new Reader(
      (task) => Promise.resolve(vscode.window.withProgress({ location: { viewId: VIEW_ID } }, task)),
      () => this.read(),
      (busy) => {
        this.busy = busy;
        const needs = this.counts.get("needs_you")!;
        needs.text = spinning(this.text, busy);
        needs.show();
      },
      say,
    );
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = { enableScripts: true };
    const nonce = makeNonce();
    view.webview.html = panelHtml(nonce, view.webview.cspSource);
    view.webview.onDidReceiveMessage((m: { type?: string; number?: string; job?: unknown; shown?: unknown }) => {
      if (m.type === "ready") {
        this.post();
      } else if (m.type === "act" && typeof m.number === "string") {
        this.act(m.number);
      } else if (m.type === "copy") {
        this.copy(m.number, m.job, m.shown);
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
    this.showCounts(now.state === "shown" ? statusCounts(now.panel) : null, bar.text);
    if (bar.pinned) {
      this.pinned.text = `$(shield) ${bar.pinned}`;
      this.pinned.tooltip = "The revision of wb that watchbill.yml pins";
      this.pinned.show();
    } else {
      this.pinned.hide();
    }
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

  /**
   * The counts of the status bar, each one item: its codicon and its text, tinted as a whole only where it needs the
   * person or is not read. Where nothing was read, Needs you says why alone, as "wb: cannot read".
   */
  private showCounts(counts: Count[] | null, line: string): void {
    for (const key of KINDS) {
      const item = this.counts.get(key)!;
      const count = counts?.find((c) => c.key === key);
      if (key === "needs_you" && !count) {
        this.text = line;
        item.text = spinning(this.text, this.busy);
        item.tooltip = "Watchbill: open the panel";
        item.command = "workbench.view.extension.watchbill";
        item.color = undefined;
        item.show();
        continue;
      }
      if (!count) {
        item.hide();
        continue;
      }
      const text = `$(${count.icon}) ${count.text}`;
      if (key === "needs_you") {
        this.text = text;
      }
      item.text = key === "needs_you" ? spinning(text, this.busy) : text;
      item.tooltip = count.tooltip;
      item.command = { title: "Filter the jobs", command: "watchbill.filter", arguments: [key] };
      item.color = count.tint ? new vscode.ThemeColor(count.tint) : undefined;
      item.show();
    }
  }

  /** A count of the status bar was clicked: the panel shows, filtered to that kind, as the pill did; again, it clears. */
  filter(kind: unknown): void {
    if (typeof kind !== "string" || !(KINDS as string[]).includes(kind)) {
      return;
    }
    void vscode.commands.executeCommand(`${VIEW_ID}.focus`).then(() => {
      if (this.view) {
        void this.view.webview.postMessage({ type: "filter", kind });
      }
    });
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
   * Copies a job's whole hash (#67). The webview names the row, the job's index and the short hash it shows; the hash is
   * the last reading's, never the webview's word, and nothing is copied where the reading has another job there. It
   * runs nothing and writes nothing of `wb`.
   */
  private copy(number: unknown, job: unknown, shown: unknown): void {
    if (this.loaded?.state !== "shown") {
      return;
    }
    const hash = hashOf(this.loaded.panel, number, job, shown);
    if (hash === null) {
      return;
    }
    void Promise.resolve(vscode.env.clipboard.writeText(hash)).then(
      () => vscode.window.setStatusBarMessage(`Copied ${hash.slice(0, 12)}`, 2000),
      (err: unknown) => this.say(err),
    );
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
    for (const item of this.counts.values()) {
      item.dispose();
    }
    this.pinned.dispose();
  }
}
