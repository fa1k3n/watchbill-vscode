import { strict as assert } from "node:assert";
import { mock, test } from "node:test";
import { showTerminal } from "../panel/commands";
import { panelHtml } from "../panel/html";
import { buildPanel, withTerminals, type Row } from "../panel/model";
import { JobTerminalLike, JobTerminals } from "../wb/jobterminals";
import * as run from "../wb/run";
import { parseStatus } from "../wb/status";
import { Terminals } from "../wb/terminals";
import { Line, planOf, together } from "./golden";
import { El, page, type Page } from "./page";
import { install } from "./vscode_stub";

// #140: a plan's card brings its terminal forward, by "Show terminal" on the row, only where this window has a terminal
// of that plan; a round that runs elsewhere says "runs in another terminal", with no icon; a closed terminal is no
// longer offered.

install();

class Fake implements JobTerminalLike {
  shown: ("focus" | "kept")[] = [];
  constructor(public name: string) {}
  sendText(): void {}
  show(preserveFocus?: boolean): void {
    this.shown.push(preserveFocus === true ? "kept" : "focus");
  }
}

const WORDS = "runs in another terminal";
const running = (number: string): Line => ({ ...planOf("running"), number });
const waiting = (number: string): Line => ({ ...planOf("in_the_flow"), number });
const done = (number: string): Line => ({ ...running(number), running: [{ ...planOf("running").running[0], done: true }] });
const io = { log: () => {}, fail: () => {} };

function setup() {
  const made: Fake[] = [];
  const at = { folder: "/repo" as string | undefined };
  let changes = 0;
  const jobs = new JobTerminals<Fake>({
    create: (options) => {
      const t = new Fake(options.name);
      made.push(t);
      return t;
    },
    location: "editor",
    folder: () => at.folder,
    now: () => new Date(2026, 11, 17, 8, 7),
    log: () => {},
    changed: () => void changes++,
  });
  const panelOf = (...plans: Line[]) => withTerminals(buildPanel(parseStatus(together(plans)), 0), (job) => jobs.at(job));
  const markOf = (plan: Line): Row["terminal"] => panelOf(plan).groups[0].rows[0].terminal;
  return { made, at, jobs, panelOf, markOf, changes: () => changes };
}

// The terminal found by the plan

test("#140: with two plans running from their cards, Show terminal of each brings its own terminal forward, with the focus", () => {
  const { made, jobs, panelOf } = setup();
  jobs.start("coder", "41");
  jobs.start("tester", "42");
  made.forEach((t) => (t.shown = []));
  const panel = panelOf(running("41"), running("42"));
  showTerminal(jobs, panel, "42");
  assert.deepEqual(made.map((t) => t.shown), [[], ["focus"]]);
  showTerminal(jobs, panel, "41");
  assert.deepEqual(made.map((t) => t.shown), [["focus"], ["focus"]]);
  assert.equal(made.length, 2, "none is made");
});

test("#140: Show terminal of a plan the reading does not hold shows nothing; of one whose terminal went, it says so and makes none", () => {
  const { made, jobs, panelOf } = setup();
  jobs.closed(jobs.start("coder", "41"));
  made[0].shown = [];
  showTerminal(jobs, panelOf(running("42")), "41");
  showTerminal(jobs, panelOf(running("41")), { job: "41" });
  assert.throws(() => showTerminal(jobs, panelOf(running("41")), "41"), /41: this window has no terminal of it/);
  assert.deepEqual(made.map((t) => t.shown), [[]]);
});

// Where it is offered

test("#140: the terminal is offered where this window has one of the plan, its round running in it or not", () => {
  const { jobs, markOf } = setup();
  const t = jobs.start("coder", "41");
  assert.equal(markOf(running("41")), "here");
  assert.equal(markOf(waiting("41")), "here", "the reading does not name the round yet");
  jobs.ended(t, 0, io);
  assert.equal(markOf(waiting("41")), "here", "an idle tab is a terminal of the plan");
  assert.equal(markOf(waiting("42")), null);
});

test("#140: a round that runs where this window has no terminal of the plan is elsewhere", () => {
  const { jobs, markOf } = setup();
  jobs.start("coder", "41");
  assert.equal(markOf(running("42")), "elsewhere");
});

test("#140: a round that runs elsewhere is so also where the plan's terminal here is idle", () => {
  const { jobs, markOf } = setup();
  jobs.ended(jobs.start("coder", "41"), 0, io);
  jobs.reading()(() => true);
  assert.equal(markOf(running("41")), "elsewhere");
});

test("#140: none is offered after the terminal closed", () => {
  const { jobs, markOf } = setup();
  assert.equal(jobs.closed(jobs.start("coder", "41")), true);
  assert.equal(markOf(waiting("41")), null);
  assert.equal(markOf(running("41")), null, "the reading is older than the close: no word of another terminal yet");
});

test("#140 f2: a round whose terminal closed here is not said to run elsewhere while wb still names it, as it takes its work back", () => {
  const { jobs, markOf } = setup();
  jobs.closed(jobs.start("coder", "41"));
  jobs.reading()(() => true);
  assert.equal(markOf(running("41")), null);
  jobs.reading()(() => false);
  assert.equal(markOf(running("41")), "elsewhere", "a round named after a reading without one is another");
});

test("#140 f2: a reading of another repository says nothing of a terminal closed in this one", () => {
  const { at, jobs, markOf } = setup();
  jobs.closed(jobs.start("coder", "41"));
  at.folder = "/other";
  jobs.reading()(() => false);
  at.folder = "/repo";
  assert.equal(markOf(running("41")), null);
});

test("#140 f3: a reading begun after one end and before the next does not know of the next", () => {
  const { jobs, markOf } = setup();
  jobs.ended(jobs.start("coder", "41"), 0, io);
  const between = jobs.reading();
  jobs.ended(jobs.start("coder", "41"), 0, io);
  between(() => true);
  assert.equal(markOf(running("41")), "here");
});

test("#140: a round that just ended here is not said to run in another terminal, until a reading begun after it ends", () => {
  const { jobs, markOf } = setup();
  const t = jobs.start("coder", "41");
  const before = jobs.reading();
  jobs.ended(t, 0, io);
  assert.equal(markOf(running("41")), "here");
  before(() => true);
  assert.equal(markOf(running("41")), "here", "a reading begun before the end does not know of it");
  jobs.reading()(() => true);
  assert.equal(markOf(running("41")), "elsewhere");
});

test("#140: a terminal of the plan in another repository is not this one's", () => {
  const { at, jobs, markOf } = setup();
  jobs.start("coder", "41");
  at.folder = "/other";
  assert.equal(markOf(running("41")), "elsewhere");
  assert.equal(markOf(waiting("41")), null);
});

test("#140: a done session's card keeps its own action and gets no second icon, and no words", () => {
  const { jobs, markOf } = setup();
  assert.equal(markOf(done("41")), null);
  jobs.start("coder", "41");
  assert.equal(markOf(done("41")), null);
});

test("#140: each change of a job's terminal is told, so that the cards follow; another terminal's is not", () => {
  const { jobs, changes } = setup();
  const t = jobs.start("coder", "41");
  let before = 0;
  const told = (what: string) => {
    assert.ok(changes() > before, what);
    before = changes();
  };
  told("started");
  jobs.ended(t, 0, io);
  told("ended");
  jobs.started(t);
  told("a command started");
  jobs.closed(t);
  told("closed");
  const other = new Fake("other");
  jobs.started(other);
  jobs.ended(other, 0, io);
  assert.equal(jobs.closed(other), false);
  assert.equal(changes(), before);
});

// The card

function shown(...marks: ("here" | "idle" | "none")[]): Page {
  const { jobs, panelOf } = setup();
  marks.forEach((m, i) => void (m === "here" && jobs.start("coder", String(i + 1))));
  const p = page();
  p.post({ state: "shown", panel: panelOf(...marks.map((_, i) => running(String(i + 1)))), watch: [] });
  return p;
}

test("#140: the card has the icon Show terminal beside the gear, and a click on it asks for that plan's terminal alone", () => {
  const p = shown("here", "here");
  const icon = p.row("2").querySelector(".tab")!;
  assert.equal(icon.title, "Show terminal");
  assert.equal(icon.attrs["aria-label"], "Show terminal");
  const line = icon.parent!.children.map((c) => c.className);
  // Show the plan is beside the gear (#149).
  assert.deepEqual(line.slice(-3), ["terminal tab", "show", "gear"]);
  p.sent.length = 0;
  p.click(icon);
  assert.deepEqual(p.sent, [{ type: "terminal", number: "2" }]);
  assert.ok(!p.row("2").textContent.includes(WORDS));
});

test("#140: on a card with ▷ the icon is before it, so that ▷ and the gear stay in place when it shows", () => {
  const { jobs, panelOf } = setup();
  jobs.start("coder", "41");
  const p = page();
  p.post({ state: "shown", panel: panelOf(waiting("41")), watch: [] });
  const line = p.row("41").querySelector(".line3")!.children.map((c) => c.className);
  assert.deepEqual(line, ["where", "terminal tab", "play", "roles", "show", "gear"]);
});

test("#140: the card of a round run elsewhere says so, aloud too, and has no icon", () => {
  const p = shown("none");
  const row = p.row("1");
  assert.equal(row.querySelector(".elsewhere")!.textContent, WORDS);
  assert.ok(row.attrs["aria-label"].includes(WORDS));
  assert.equal(row.querySelector(".tab"), null);
});

test("#140: the icon shows on the row hovered, selected or with the focus, and not else", () => {
  const html = panelHtml("n", "x:");
  assert.match(html, /\.tab \{ display: none; \}/);
  assert.match(html, /\.row:hover \.tab, \.row\.selected \.tab, \.row:focus-within \.tab \{ display: inline-flex; \}/);
});

test("#140 f1: a reading leaves the focus on Show terminal of a row not selected, though the icon is drawn hidden", (t) => {
  const p = shown("here");
  // As a browser: an element with no box takes no focus. The icon has one on a row with the focus, or while it is `shown`.
  const focus = El.prototype.focus;
  t.mock.method(El.prototype as { focus(): void }, "focus", function (this: El) {
    if (!this.classes().includes("tab") || this.classes().includes("shown")) {
      focus.call(this);
    }
  });
  const icon = () => p.row("1").querySelector(".tab")!;
  p.doc.focused = icon();
  p.post({ type: "fold", all: "expand" });
  assert.equal(p.doc.activeElement, icon());
  assert.ok(!icon().classes().includes("shown"), "it hides again as the focus leaves the row");
});

// The view: what it sends the page follows the terminals, with no reading of wb for it

/** Lets every read that can end do so. */
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

async function viewOf() {
  const { PanelView } = await import("../panel/view");
  const wb = { reads: 0, plan: running("41"), gate: Promise.resolve() };
  mock.method(run, "execProgram", async (_program: string, args: string[]) => {
    if (args[0] === "--version") {
      return { code: 0, stdout: "wb 0.15.0\n", stderr: "" };
    }
    wb.reads++;
    const stdout = together([wb.plan]);
    await wb.gate;
    return { code: 0, stdout, stderr: "" };
  });
  const said: unknown[] = [];
  const view = new PanelView(
    () => ({ trusted: true, flatpak: false, folder: "/repo" }),
    new Terminals(() => ({ sendText: () => {}, show: () => {} })),
    (err) => said.push(err),
    { get: () => undefined, update: async () => {}, keys: () => [] } as never,
  );
  const made: Fake[] = [];
  const jobs = new JobTerminals<Fake>({
    create: (options) => (made.push(new Fake(options.name)), made[made.length - 1]),
    location: "editor",
    folder: () => "/repo",
    now: () => new Date(),
    log: () => {},
    changed: () => view.terminalsChanged(),
  });
  view.runtime = { jobs: jobs as unknown as JobTerminals, io: { ...io, progress: (task) => task() } };
  const posted: { panel?: { groups: { rows: Row[] }[] } }[] = [];
  let send: (m: unknown) => void = () => {};
  view.resolveWebviewView({
    webview: {
      cspSource: "x:",
      postMessage: async (m: never) => posted.push(m),
      onDidReceiveMessage: (f: (m: unknown) => void) => (send = f),
    },
    onDidChangeVisibility: () => {},
    onDidDispose: () => {},
  } as never);
  const mark = () => posted[posted.length - 1].panel?.groups[0].rows[0].terminal;
  return { view, wb, jobs, made, said, mark, send: (m: unknown) => send(m) };
}

test("#140: the view tells the page at once as a plan's terminal is made and closed, and brings it forward when asked", async () => {
  const { view, wb, jobs, made, said, mark, send } = await viewOf();
  await view.refresh();
  assert.equal(mark(), "elsewhere");
  jobs.start("coder", "41");
  assert.equal(mark(), "here");
  made[0].shown = [];
  send({ type: "terminal", number: "41" });
  assert.deepEqual(made[0].shown, ["focus"]);
  wb.plan = waiting("41");
  const reads = wb.reads;
  view.terminalClosed(made[0] as never);
  assert.equal(mark(), null);
  send({ type: "terminal", number: "41" });
  assert.equal(said.length, 1);
  await settle();
  assert.ok(wb.reads > reads, "wb is read again as the terminal closes");
  wb.plan = running("41");
  await view.refresh();
  assert.equal(mark(), "elsewhere");
  view.dispose();
});

test("#140 f6: the close of a job's terminal alone asks wb again", async () => {
  const { view, wb, jobs, made } = await viewOf();
  await view.refresh();
  jobs.start("coder", "41");
  const reads = wb.reads;
  view.terminalClosed(new Fake("other") as never);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(wb.reads, reads);
  view.terminalClosed(made[0] as never);
  await settle();
  assert.equal(wb.reads, reads + 1);
  view.dispose();
});

test("#140 f6: a round that ends while a reading runs is not said to run elsewhere by that reading", async () => {
  const { view, wb, jobs, made, mark } = await viewOf();
  await view.refresh();
  jobs.start("coder", "41");
  let open: () => void = () => {};
  wb.gate = new Promise((resolve) => (open = resolve));
  const read = view.refresh();
  await settle();
  jobs.ended(made[0], 0, io);
  open();
  await read;
  assert.equal(mark(), "here");
  await view.refresh();
  assert.equal(mark(), "elsewhere");
  view.dispose();
});
