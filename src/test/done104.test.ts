import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { actOn, Runtime } from "../panel/commands";
import { buildPanel, Panel, Row, statusBar } from "../panel/model";
import { JobTerminalLike, JobTerminals } from "../wb/jobterminals";
import { parseStatus } from "../wb/status";
import { TerminalLike, Terminals } from "../wb/terminals";
import { Line, planOf, together } from "./golden";
import { page, type Page } from "./page";

// #104: a session that `wb` gives as done (`done` of `running[]`, fa1k3n/watchbill#770) waits for the person to exit it:
// its plan needs you, and its action brings the session's terminal forward. The state is wb's word alone: `quiet` is
// never compared to find it. The issue's "Your move" is Needs you since the groups went (#126).

// The card says a time as the person's clock has it (#103); the tests read it on UTC's.
process.env.TZ = "UTC";

const SAYS = "Done: exit the session to bring its work back";
const root = join(__dirname, "..", "..");
const trusted = { trusted: true, flatpak: false, folder: "/work/brake" };

const panelOf = (...plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 1700000600);
const rowOf = (plan: Line): Row => panelOf(plan).groups[0].rows[0];
const count = (panel: Panel, key: string) => panel.strip.find((s) => s.key === key)!.count;
const done = (): Line => planOf("session_done_waiting");
/** The plan of the example, its one session with other fields. */
const withSession = (more: Line): Line => ({ ...done(), running: [{ ...done().running[0], ...more }] });

test("#104: a plan whose session wb gives as done needs you, says to exit the session, and offers its terminal", () => {
  const panel = panelOf(done());
  const row = panel.groups[0].rows[0];
  assert.equal(row.category, "needs_you");
  assert.equal(row.says, SAYS);
  assert.deepEqual(row.chip, { text: "Exit the session", blocks: true });
  assert.equal(row.icon, "person");
  assert.equal(row.tone, "needs");
  assert.deepEqual(row.action, { kind: "session" });
  assert.equal(row.step, "Show session", "the tooltip names no command, since it runs none (#106)");
  assert.equal(row.runs, true);
  assert.equal(count(panel, "needs_you"), 1);
  assert.equal(count(panel, "running"), 0);
  assert.equal(panel.calm, null);
});

test("#104: the status bar says why the plan needs you", () => {
  assert.deepEqual(statusBar(panelOf(done())).reasons, ["3 exit the session"]);
});

test("#104: the fold-out says the session is done, and names no next command, since the step is no command of wb", () => {
  const { meaning, next } = rowOf(done()).foldOut;
  assert.equal(meaning, "planned, a session is done and waits for you to exit it");
  assert.equal(next, null);
});

test("#104: once the session is spoken to again, its plan is back under Running, and offers nothing", () => {
  assert.equal(rowOf(done()).category, "needs_you");
  const row = rowOf(withSession({ done: false, quiet: 2 }));
  assert.equal(row.category, "running");
  assert.equal(row.says, "Running: planner round 1 · since 22:13");
  assert.equal(row.action, null);
  assert.equal(row.foldOut.meaning, "planned, running");
});

test("#104: the state is wb's word, never worked out from quiet", () => {
  assert.equal(rowOf(withSession({ done: false, quiet: 100000 })).category, "running");
  assert.equal(rowOf(withSession({ done: true, quiet: 0 })).category, "needs_you");
  assert.equal(rowOf(withSession({ done: true, quiet: null })).category, "needs_you");
});

test("#104: a wb before 0.15.0, which gives no done, shows the plan as running", () => {
  const session = { ...done().running[0] };
  delete session.done;
  assert.equal(rowOf({ ...done(), running: [session] }).category, "running");
});

test("#104: where several sessions of a plan run, one that is done is enough", () => {
  const one = done().running[0];
  assert.equal(rowOf({ ...done(), running: [{ ...one, role: "coder", done: false }, one] }).category, "needs_you");
});

test("#104: the plan comes before one that runs", () => {
  // Both in the flow (#159): a built plan whose reviewer's session is done, beside wb's example whose reviewer runs.
  const running = planOf("running");
  const doneThere: Line = { ...running, number: "4", running: [{ ...running.running[0], quiet: 600, done: true }] };
  const rows = panelOf(running, doneThere).groups[0].rows;
  assert.deepEqual(rows.map((r) => r.number), ["4", "3"]);
});

// The action

class Tab implements JobTerminalLike {
  sent: string[] = [];
  shown: (boolean | undefined)[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(preserveFocus?: boolean): void {
    this.shown.push(preserveFocus);
  }
}

function setup() {
  const tabs: Tab[] = [];
  const typed: string[] = [];
  const ran: string[][] = [];
  const other: TerminalLike = { sendText: (t: string) => void typed.push(t), show: () => {} };
  const at = { folder: "/work/brake" };
  const jobs = new JobTerminals({
    create: () => {
      const t = new Tab();
      tabs.push(t);
      return t;
    },
    location: "editor",
    folder: () => at.folder,
    now: () => new Date(2026, 11, 17, 10, 5),
    log: () => {},
  });
  const exec = async (_: string, args: string[]) => {
    ran.push(args);
    return { code: 0, stdout: "", stderr: "" };
  };
  const io = { log: () => {}, fail: () => {}, progress: <T>(task: () => Promise<T>) => task(), exec };
  const rt = { terminals: new Terminals(() => other), jobs, io } as unknown as Runtime;
  return { rt, jobs, tabs, typed, ran, at };
}

test("#104: the action brings the session's terminal forward with the focus; it types nothing and runs no wb", async () => {
  const { rt, jobs, tabs, typed, ran } = setup();
  jobs.start("planner", "3");
  const before = [...tabs[0].sent];
  tabs[0].shown = [];
  await actOn(rt, trusted, "3", rowOf(done()).action!, () => {});
  assert.equal(tabs.length, 1);
  assert.deepEqual(tabs[0].shown, [undefined]);
  assert.deepEqual(tabs[0].sent, before);
  assert.deepEqual([typed, ran], [[], []]);
});

// The session may run elsewhere, though this window has a tab of the plan (the review of PR #138, f1); and the reading may
// be old, the session exited since. Then no tab is shown or made, and the one line says what holds in both.
const ELSEWHERE = {
  message: "3: this window knows no terminal where a session of it runs. If one still runs, exit it in the terminal where it was started.",
};
const press = (rt: Runtime) => actOn(rt, trusted, "3", rowOf(done()).action!, () => {});

test("#104: where this window never had a terminal of the plan, the action says so, and makes none", async () => {
  const { rt, tabs } = setup();
  await assert.rejects(press(rt), ELSEWHERE);
  assert.equal(tabs.length, 0);
});

test("#104: where the plan's tab is idle, the action does not show it, and says so", async () => {
  const { rt, jobs, tabs } = setup();
  jobs.ended(jobs.start("tester", "3") as Tab, 0, { log: () => {}, fail: () => {} });
  tabs[0].shown = [];
  await assert.rejects(press(rt), ELSEWHERE);
  assert.deepEqual([tabs.length, tabs[0].shown], [1, []]);
});

test("#104: where the person closed the plan's tab, the action makes none again, and says so", async () => {
  const { rt, jobs, tabs } = setup();
  jobs.closed(jobs.start("tester", "3") as Tab);
  await assert.rejects(press(rt), ELSEWHERE);
  assert.equal(tabs.length, 1);
});

test("#104: a session in the tab of another repository's plan of the same name is not shown", async () => {
  const { rt, jobs, tabs, at } = setup();
  jobs.start("planner", "3");
  tabs[0].shown = [];
  at.folder = "/work/other";
  await assert.rejects(press(rt), ELSEWHERE);
  assert.deepEqual([tabs.length, tabs[0].shown], [1, []]);
});

test("#104: Show session and the selection of the row stay as they were: an idle tab is shown, a closed one made again", () => {
  const { jobs, tabs } = setup();
  const tab = jobs.start("tester", "3") as Tab;
  jobs.ended(tab, 0, { log: () => {}, fail: () => {} });
  tab.shown = [];
  jobs.showSession("3", true);
  jobs.select("3", true);
  assert.deepEqual(tab.shown, [undefined, true]);
  jobs.closed(tab);
  jobs.showSession("3", true);
  assert.equal(tabs.length, 2);
});

// The page

// src/icons/terminal.svg of microsoft/vscode-codicons at 07e1e11163078a39a6bc74db97f3981394e0bd8e, drawn on 24 by 24.
const TERMINAL =
  "M18.75 1.5H5.25C3.1815 1.5 1.5 3.183 1.5 5.25V18.75C1.5 20.8185 3.1815 22.5 5.25 22.5H18.75C20.8185 22.5 22.5 20.8185 22.5 18.75V5.25C22.5 3.183 20.8185 1.5 18.75 1.5ZM21 18.75C21 19.9905 19.9905 21 18.75 21H5.25C4.0095 21 3 19.9905 3 18.75V5.25C3 4.0095 4.0095 3 5.25 3H18.75C19.9905 3 21 4.0095 21 5.25V18.75ZM10.281 13.281L5.781 17.781C5.634 17.928 5.442 18 5.25 18C5.058 18 4.866 17.9265 4.719 17.781C4.4265 17.4885 4.4265 17.013 4.719 16.7205L8.688 12.7515L4.719 8.7825C4.4265 8.49 4.4265 8.0145 4.719 7.722C5.0115 7.4295 5.487 7.4295 5.7795 7.722L10.2795 12.222C10.572 12.5145 10.572 12.99 10.2795 13.2825L10.281 13.281ZM19.5 17.25C19.5 17.664 19.164 18 18.75 18H11.25C10.836 18 10.5 17.664 10.5 17.25C10.5 16.836 10.836 16.5 11.25 16.5H18.75C19.164 16.5 19.5 16.836 19.5 17.25Z";

function shown(plan: Line): Page {
  const p = page();
  p.post({ state: "shown", panel: panelOf(plan), watch: [] });
  return p;
}

test("#104: the card's action is the terminal codicon, named Show session, and sends the row's number alone", () => {
  const p = shown(done());
  const row = p.$(".row")!;
  assert.equal(row.querySelector(".says")!.textContent, SAYS);
  const button = row.querySelector(".terminal");
  assert.ok(button, "the row has the terminal button");
  assert.equal(button!.attrs["aria-label"], "Show session");
  assert.equal(button!.title, "Show session");
  assert.equal(button!.querySelector("svg")!.attrs.viewBox, "0 0 24 24");
  assert.equal(button!.querySelectorAll("path").map((x) => x.attrs.d).join(""), TERMINAL);
  assert.equal(row.querySelector(".check"), null);
  assert.equal(row.querySelector(".roles"), null);
  p.click(button!);
  assert.deepEqual(p.sent.filter((m) => m.type === "act"), [{ type: "act", number: "3" }]);
});

test("#104: the gear's menu has Show session once on such a card, the item every card has", () => {
  const context = JSON.parse(shown(done()).$(".row")!.dataset.vscodeContext) as { action: string };
  assert.equal(context.action, "session");
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const items = pkg.contributes.menus["webview/context"] as { command: string; when: string }[];
  const named = /action == '(\w+)'/;
  assert.deepEqual(
    items.filter((i) => (named.exec(i.when)?.[1] ?? "session") === "session").map((i) => i.command),
    ["watchbill.showPlan", "watchbill.jobStatus", "watchbill.showSession", "watchbill.addJob", "watchbill.removePlan"],
  );
});
