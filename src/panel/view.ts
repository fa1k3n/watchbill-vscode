import * as vscode from "vscode";
import { Throttle } from "../wb/throttle";
import { Terminals } from "../wb/terminals";
import { Where, WbRefusal } from "../wb/run";
import { activeJob, actOn, openRoles, revealJob, Runtime, showPlan, showTerminal, startRole, typeStatus } from "./commands";
import { makeNonce, panelHtml } from "./html";
import { FOLDER_KEY, fromKept, keepShowDone, KEY, keptFor, Showing, SHOW_DONE_KEY, showDoneOf } from "./last";
import { existsSync } from "node:fs";
import { Loaded, loadPanel, readingView, statusBarOf } from "./load";
import { WelcomeKeys } from "./welcome";
import { Action, buildPanel, commandOf, Count, filterRows, Panel, planToCopy, sessionRuns, shortPlan, statusCounts, statusItemName, StripItem, withTerminals } from "./model";
import { Notice } from "./notice";
import { Moves, Reader, spinning } from "./reading";
import { Status } from "../wb/status";
import { RoleItem } from "./roles";
import { Wake } from "./wake";

export const VIEW_ID = "watchbill.panel";

/** What the panel shows: a complete read, the last reading, or a read so far; or the line that says why it cannot. */
type Seen = { state: "shown"; panel: Panel; watch: string[] } | Extract<Loaded, { state: "cannot-read" }>;

/** The kinds counted in the status bar, in the strip's order. */
const KINDS: StripItem["key"][] = ["needs_you", "running", "not_started", "not_read"];

/**
 * The side panel, its status bar items, and the one notification when the state turns to needs you. It is read
 * again on a command, on a change of a path `wb status` names in `watch`, when the panel is shown, and once when a
 * running session may have become done by time alone, as `wb` asks of a client (#104). Never on an interval. Nothing is kept but the last reading, which the next one replaces: in the extension's storage for this
 * workspace, so that it is shown at once on opening, with its age, while a new read runs (#64). Its loss changes nothing
 * shown after the next read.
 */
export class PanelView implements vscode.WebviewViewProvider, vscode.Disposable {
  private view: vscode.WebviewView | undefined;
  /** What is shown now. */
  private loaded: Seen | undefined;
  /** When the one notification is given, from the reads that ended (#105). */
  private readonly notice = new Notice();
  /** The reading shown, and its age (#64). */
  private readonly showing = new Showing();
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
  /** The moves of the repository shown: a read of the one before is dropped (#88). */
  private readonly moves = new Moves();
  /** How Start (the job's terminal, #85) and Accept (a process) run (#79); set by the extension, which owns VS Code's parts of it. */
  runtime: Omit<Runtime, "terminals"> | undefined;
  /** Many paths change at once; one reading follows. */
  private readonly throttle = new Throttle(1000, () => void this.refresh());

  /** The one read for when a running session may have become done, which changes no path of `watch` (#104). */
  private readonly wake = new Wake(() => void this.refresh());

  /** True where no folder holds a git repository: the status bar's items are hidden (#81). */
  private hiddenBar: boolean;

  /** The welcome's context keys, from what is shown (#59): VS Code shows the welcome in place of the jobs panel by them. */
  private readonly keys = new WelcomeKeys((key, value) => void vscode.commands.executeCommand("setContext", key, value), existsSync);

  /** The view's title: it names the repository shown where more than one is found (#88). */
  private title = "Plans";

  /** Where `wb`'s own words of a refusal go: the Output channel (#87). */
  log?: (line: string) => void;

  /** Show done plans, the filter of the view's title bar (#126): kept in the workspace's storage, off at first. */
  private showDone: boolean;

  constructor(
    private readonly where: () => Where,
    private readonly terminals: Terminals,
    private readonly say: (err: unknown) => void,
    private readonly state: vscode.Memento,
  ) {
    this.showDone = showDoneOf(this.state);
    void vscode.commands.executeCommand("setContext", SHOW_DONE_KEY, this.showDone);
    // Worked out at start, so neither the first read's spinner nor a kept reading shows where there is no repository.
    this.hiddenBar = where().noRepository === true;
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
      // On the view that is shown: the welcome while wb is not set up, else the jobs panel (#48, #59).
      (task) => Promise.resolve(vscode.window.withProgress({ location: { viewId: readingView(this.loaded) } }, task)),
      () => this.read(),
      (busy) => {
        this.busy = busy;
        const needs = this.counts.get("needs_you")!;
        needs.text = spinning(this.text, busy);
        if (!this.hiddenBar) {
          needs.show();
        }
      },
      say,
    );
    // The last reading, at once, with its age, and the status bar's counts from it (#64); a new read follows. Only
    // where it was read in the repository shown now (#88).
    const kept = keptFor(fromKept(this.state.get(KEY)), this.state.get(FOLDER_KEY), where().folder);
    if (kept && !this.hiddenBar) {
      this.showing.shown(kept.status, kept.at);
      this.display(this.seenOf(kept.status));
    }
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.title = this.title;
    view.webview.options = { enableScripts: true };
    const nonce = makeNonce();
    view.webview.html = panelHtml(nonce, view.webview.cspSource);
    view.webview.onDidReceiveMessage((m: { type?: string; number?: string; shown?: unknown; role?: unknown }) => {
      if (m.type === "ready") {
        this.post();
      } else if (m.type === "act" && typeof m.number === "string") {
        this.act(m.number);
      } else if (m.type === "copy") {
        this.copy(m.number, m.shown);
      } else if (m.type === "copyCommand") {
        this.copyCommand(m.number, m.shown);
      } else if (m.type === "select") {
        this.select(m.number);
      } else if (m.type === "terminal") {
        this.showTerminal(m.number);
      } else if (m.type === "showPlan") {
        void this.showPlan(m.number);
      } else if (m.type === "roles") {
        this.roles(m.number);
      } else if (m.type === "start") {
        this.startPicked(m.number, m.role);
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

  /** Sets the view's title, as `viewTitle` gives it (#88). */
  setTitle(title: string): void {
    this.title = title;
    if (this.view) {
      this.view.title = title;
    }
  }

  /**
   * The repository shown changed (#88): nothing of the one before is shown, merged into the next reading, or counted
   * for the one notification; a read of the one before that still runs is dropped; `wb status` is read in the new one.
   */
  moved(): Promise<void> {
    this.moves.moved();
    this.wake.cancel();
    this.showing.clear();
    this.listed.clear();
    this.notice.moved();
    this.restore(undefined);
    return this.refresh();
  }

  /** Reads `wb` again, and shows it, with VS Code's progress on the view. A read asked for while one runs is run once after it. */
  refresh(): Promise<void> {
    return this.reader.refresh();
  }

  /**
   * One read of `wb`. Each plan's row takes its place as its line comes, and the rows it has not named stay until it
   * ends (#64). A complete read is kept for the next opening. A read that fails, other than by a refusal (a `wb` stopped
   * by a signal or the cap among them), keeps nothing, and the panel shows again what it showed before the read, with
   * its age: never new rows under an old age (the review of PR #69). The failure is said, as any other. A read of a
   * repository no longer shown shows nothing, keeps nothing and says nothing (#88).
   */
  private async read(): Promise<void> {
    const current = this.moves.start();
    const where = this.where();
    const shownBefore = this.loaded;
    const terminalsRead = this.runtime?.jobs.reading();
    const sofar = (status: Status) => {
      if (current()) {
        this.partly(status);
      }
    };
    let loaded: Loaded;
    try {
      loaded = await loadPanel(where, undefined, Date.now() / 1000, sofar, (line) => this.log?.(line));
    } catch (err) {
      if (!current()) {
        return;
      }
      this.showing.end(null);
      this.restore(shownBefore);
      this.wake.stopped();
      throw err;
    }
    if (!current()) {
      return;
    }
    if (loaded.state === "shown" && this.showDone) {
      // Done plans are shown (#126): the panel is built again from the same reading with them.
      loaded = { ...loaded, panel: this.panelOf(loaded.status) };
    }
    if (loaded.state === "shown") {
      const read = loaded.panel;
      terminalsRead?.((job) => sessionRuns(read, job));
      this.showing.end(loaded.status);
      void Promise.resolve(this.state.update(KEY, loaded.kept)).catch(() => {});
      void Promise.resolve(this.state.update(FOLDER_KEY, where.folder)).catch(() => {});
    } else {
      this.showing.clear();
    }
    this.show(loaded);
  }

  /** The status read so far: the rows it names take their places, the others stay, and the counts follow (#64). */
  private partly(status: Status): void {
    this.display(this.seenOf(this.showing.line(status)));
  }

  /** Shows again what was shown before a read that failed; where nothing was, nothing is. */
  private restore(seen: Seen | undefined): void {
    if (seen) {
      this.display(seen);
      return;
    }
    this.loaded = undefined;
    // Nothing is shown: no welcome either, so that one repository's is never shown for another (#59, PR #100, f1).
    this.keys.show(undefined, this.where().folder);
    this.showCounts(null, "wb");
    this.pinned.hide();
    if (this.view) {
      this.view.badge = undefined;
      void this.view.webview.postMessage(null);
    }
  }

  private seenOf(status: Status): Seen {
    return { state: "shown", panel: this.panelOf(status), watch: status.repository.watch };
  }

  /** The panel of a reading now, with done plans where Show done plans is on (#126). */
  private panelOf(status: Status): Panel {
    const now = Date.now() / 1000;
    return buildPanel(status, now, { showDone: this.showDone });
  }

  /**
   * Show done plans, or hide them (#126): the two commands of the view's title bar, as the Problems view's filter. The
   * setting is kept in the workspace's storage and as the context key that swaps the two; the reading shown is drawn
   * again with it, and `wb` is not asked again.
   */
  setShowDone(value: boolean): void {
    this.showDone = value;
    void keepShowDone(this.state, (key, v) => vscode.commands.executeCommand("setContext", key, v), value).catch(() => {});
    const base = this.showing.base;
    if (base && this.loaded?.state === "shown") {
      this.display(this.seenOf(base));
    }
  }

  /** Shows what is read: the panel, the status bar's counts, the pinned revision and the view's badge. */
  private display(now: Seen): void {
    this.loaded = now;
    // The welcome takes the jobs panel's place where wb reports the repository not set up, in its second state after
    // wb init wrote .watchbill/ and before it is committed; VS Code switches them (#59).
    this.keys.show(now, this.where().folder);
    const bar = statusBarOf(now);
    // No git repository, or wb not set up: nothing of Watchbill shows in the status bar (#81, #59).
    this.hiddenBar = bar.hidden === true;
    if (this.hiddenBar) {
      this.counts.forEach((item) => item.hide());
      this.pinned.hide();
      if (this.view) {
        this.view.badge = undefined;
      }
      this.post();
      return;
    }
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
    this.post();
  }

  /** The repository whose welcome is shown, or `undefined` where none is: Initialise wb acts only there (#59). */
  get welcome(): string | undefined {
    return this.keys.welcome;
  }

  /** A read ended. The one notification: the state turned from nothing needing the person to something that does. */
  private show(now: Loaded): void {
    this.display(now);
    const bar = statusBarOf(now);
    if (this.notice.ended(now, vscode.workspace.getConfiguration("watchbill").get<boolean>("notifyWhenNeedsYou", true))) {
      void vscode.window.showInformationMessage(`Watchbill: ${bar.text.replace(/^wb: /, "")} (${bar.reasons.join(", ")}).`);
    }
    if (now.state === "shown") {
      this.watch(now.watch);
      this.wake.after(now.status);
    } else {
      this.wake.cancel();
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

  /** A job's terminal was made or closed, or a command in it started or ended: the cards follow, and `wb` is not asked (#140). */
  terminalsChanged(): void {
    this.post();
  }

  /** The person closed `terminal`. Where it was a job's, the session in it ended with it, so `wb` is read again (#140). */
  terminalClosed(terminal: vscode.Terminal): void {
    if (this.runtime?.jobs.closed(terminal)) {
      void this.refresh();
    }
  }

  /**
   * Sends the page what is shown, each row with what this window knows of its terminal (#140), and the second the last
   * reading was read while it is shown (#64).
   */
  private post(): void {
    if (!this.view || !this.loaded) {
      return;
    }
    const seen = this.loaded;
    const jobs = this.runtime?.jobs;
    void this.view.webview.postMessage(
      seen.state === "shown"
        ? { state: "shown", panel: jobs ? withTerminals(seen.panel, (job) => jobs.at(job)) : seen.panel, watch: seen.watch, readAt: this.showing.readAt }
        : { state: seen.state, kind: seen.kind, line: seen.line },
    );
  }

  /** Folds every group of the panel, or opens every one: Collapse All and Expand All of the view's "…" menu (#54). */
  fold(all: "collapse" | "expand"): void {
    if (this.view) {
      void this.view.webview.postMessage({ type: "fold", all });
    }
  }

  /**
   * Runs the action of the row the webview names: Start in the job's terminal (#85), Accept as a process, Answer typed
   * (#79); a session that is done has its terminal brought forward (#104). What runs comes from the reading shown, never from the webview. A Start selects the job's row (#85).
   * It acts at once, also while a read runs, and `wb` refuses what no longer holds (the owner, 2026-12-04, #64).
   */
  private act(number: string): void {
    if (this.loaded?.state !== "shown") {
      return;
    }
    const row = this.loaded.panel.groups.flatMap((g) => g.rows).find((r) => r.number === number);
    if (!row?.action) {
      return;
    }
    const runtime = this.runtime;
    if (!runtime) {
      return;
    }
    actOn({ ...runtime, terminals: this.terminals }, this.where(), row.number, row.action, (job) => this.selectRow(job)).catch(
      (err: unknown) => this.say(err instanceof WbRefusal || err instanceof Error ? err : new Error(String(err))),
    );
  }

  /**
   * A card's ▾ was opened (#114): `openRoles` runs the dry run once, with progress on the view, and its items are posted
   * to the page, or the line that says why there are none (#130). Only then, never on a reading. The items are kept for
   * the plan, so that a pick is held to them (the review of PR #116, f5): a cache, asked of `wb` again at each open.
   */
  private roles(number: unknown): void {
    if (typeof number === "string") {
      this.listed.delete(number);
    }
    void openRoles(this.shownPanel(), number, () => this.where(), this.runtime?.io, this.asking).then((answer) => {
      if (!answer) {
        return;
      }
      this.listed.set(answer.number, answer.items);
      if (this.view) {
        void this.view.webview.postMessage({ type: "roles", ...answer });
      }
    });
  }

  /** The plans whose dry run for a ▾ runs now (#130). */
  private readonly asking = new Set<string>();

  /** The items of the last dry run of each plan whose ▾ was opened (#114). */
  private readonly listed = new Map<string, RoleItem[]>();

  /** A role picked from a card's ▾ (#114): typed in the job's terminal, as ▶ does, from the reading shown and the roles listed. */
  private startPicked(number: unknown, role: unknown): void {
    const runtime = this.runtime;
    if (!runtime) {
      return;
    }
    const listed = typeof number === "string" ? this.listed.get(number) : undefined;
    startRole({ ...runtime, terminals: this.terminals }, this.where(), this.shownPanel(), number, role, listed, (job) => this.selectRow(job)).catch(
      (err: unknown) => this.say(err instanceof WbRefusal || err instanceof Error ? err : new Error(String(err))),
    );
  }

  /** The reading shown, where one is. */
  shownPanel(): Panel | undefined {
    return this.loaded?.state === "shown" ? this.loaded.panel : undefined;
  }

  /** Selects the job's row on the page, the focus left where it is (#85): after a Start, or as its tab comes forward. */
  selectRow(job: string): void {
    if (this.view) {
      void this.view.webview.postMessage({ type: "select", number: job });
    }
  }

  /**
   * A job's row was selected (#85): its terminal comes forward and the focus stays in the list, as the Explorer brings a
   * file's editor forward. It runs nothing of `wb`.
   */
  private select(job: unknown): void {
    if (this.runtime) {
      revealJob(this.runtime.jobs, this.shownPanel(), job, "list");
    }
  }

  /** "Show session", the gear's menu of a row (#85): as selecting the row, with the focus in the tab; says where there is none. */
  showSession(job: unknown): void {
    if (!this.runtime) {
      return;
    }
    try {
      revealJob(this.runtime.jobs, this.shownPanel(), job, "tab");
    } catch (err) {
      this.say(err);
    }
  }

  /** "Show terminal", the icon of a card (#140): the plan's terminal, with the focus; says where it is gone. Runs nothing. */
  private showTerminal(job: unknown): void {
    if (!this.runtime) {
      return;
    }
    try {
      showTerminal(this.runtime.jobs, this.shownPanel(), job);
    } catch (err) {
      this.say(err);
    }
  }

  /**
   * "Show the plan", the icon of a card and its gear's menu (#149): `wb plan show <plan>` in a read-only tab named for the
   * plan. The plan is the reading's, never the webview's word alone. It acts at once, also while a read runs (#64).
   */
  async showPlan(job: unknown): Promise<void> {
    const plans = this.runtime?.plans;
    if (!this.runtime || !plans) {
      return;
    }
    try {
      await showPlan(this.where(), this.shownPanel(), job, this.runtime.io, plans.tabs);
    } catch (err) {
      this.say(err);
    }
  }

  /** A terminal became the active one: where it is a job's tab, the job's row is selected, as the Explorer does (#85, f5). */
  activeTerminal(terminal: vscode.Terminal | undefined): void {
    const job = this.runtime ? activeJob(this.runtime.jobs, this.shownPanel(), terminal) : undefined;
    if (job !== undefined) {
      this.selectRow(job);
    }
  }

  /**
   * Copies the plan as `wb`'s commands take it (#103). The webview names the row and the short form it shows; what is
   * copied is the last reading's, never the webview's word. It runs nothing and writes nothing of `wb`. It copies at once,
   * also while a read runs (the owner, 2026-12-04, #64).
   */
  private copy(number: unknown, shown: unknown): void {
    if (this.loaded?.state !== "shown") {
      return;
    }
    const plan = planToCopy(this.loaded.panel, number, shown);
    if (plan === null) {
      return;
    }
    void Promise.resolve(vscode.env.clipboard.writeText(plan)).then(
      () => vscode.window.setStatusBarMessage(`Copied ${shortPlan(plan)}`, 2000),
      (err: unknown) => this.say(err),
    );
  }

  /**
   * Copies the command of a row's next step (#106), as `copy` does a hash: the last reading's, never the webview's word,
   * and nothing where the plan has moved on since the page showed it. It runs nothing.
   */
  private copyCommand(number: unknown, shown: unknown): void {
    if (this.loaded?.state !== "shown") {
      return;
    }
    const command = commandOf(this.loaded.panel, number, shown);
    if (command === null) {
      return;
    }
    void Promise.resolve(vscode.env.clipboard.writeText(command)).then(
      () => vscode.window.setStatusBarMessage("Copied the command", 2000),
      (err: unknown) => this.say(err),
    );
  }

  /**
   * Open wb status for this job in a Terminal (#61). The webview names the job; the job typed is the row's of the last
   * reading, never the webview's word. It acts at once, also while a read runs (the owner, 2026-12-04, #64).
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

  /**
   * The gear's menu of a row (#75): Answer…, Start and Accept do what the row's icon does, each on a row of its kind only.
   * The webview names the job; the row is the last reading's. It acts at once, also while a read runs (#64).
   */
  answer(job: unknown): void {
    this.actOn(job, "answer");
  }

  start(job: unknown): void {
    this.actOn(job, "start");
  }

  accept(job: unknown): void {
    this.actOn(job, "accept");
  }

  /**
   * Start a role… of the gear's menu, on a card whose answer is in and whose round `wb` names no role for (#158): the
   * page opens the card's menu of roles, as its ▷ does. The row is the last reading's.
   */
  pickRole(job: unknown): void {
    if (this.loaded?.state !== "shown" || typeof job !== "string" || !this.view) {
      return;
    }
    const row = this.loaded.panel.groups.flatMap((g) => g.rows).find((r) => r.number === job);
    if (row?.action?.kind === "roles") {
      void this.view.webview.postMessage({ type: "openRoles", number: row.number });
    }
  }

  private actOn(job: unknown, kind: Action["kind"]): void {
    if (this.loaded?.state !== "shown" || typeof job !== "string") {
      return;
    }
    const row = this.loaded.panel.groups.flatMap((g) => g.rows).find((r) => r.number === job);
    if (row?.action?.kind === kind) {
      this.act(row.number);
    }
  }

  /** Watches the paths that `wb status` names in `watch`, by VS Code's file watcher. */
  private watch(paths: string[]): void {
    // The folder is in the key: the same relative paths in another repository are other paths (#88).
    const key = [this.where().folder ?? "", ...paths].join("\n");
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
    this.wake.cancel();
    this.watchers.forEach((w) => w.dispose());
    for (const item of this.counts.values()) {
      item.dispose();
    }
    this.pinned.dispose();
  }
}
