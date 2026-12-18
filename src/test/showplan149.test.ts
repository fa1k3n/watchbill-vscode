import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { actOn, readTab, Runtime, showPlan, PlanTabs, PlanUi } from "../panel/commands";
import { buildPanel } from "../panel/model";
import { addressOf, PLAN_LANGUAGE, PLAN_SCHEME, tabOf, type PlanAddress } from "../panel/planshow";
import { Exec, Io, setCommandLog, WbRefusal } from "../wb/run";
import { parseStatus } from "../wb/status";
import { Terminals } from "../wb/terminals";
import { JobTerminals } from "../wb/jobterminals";
import { Line, planOf, together } from "./golden";
import { page } from "./page";
import { install, stub } from "./vscode_stub";

// #149: a plan can be read in VS Code before it is accepted. "Show the plan" on a card opens what `wb plan show <plan>`
// prints in a read-only tab named for the plan; Accept on a card whose plan is not open opens it first and asks.

install();

const root = join(__dirname, "..", "..");
const trusted = { trusted: true, flatpak: false, folder: "/repo" };
const PRINTED = "plan 9634eb95c37c\nstate: written\n\nissue: '9634eb95c37c'\nrequirements: []\n";

/** A URI of the stub, given where VS Code's own is taken. */
const uriOf = (value: string) => stub.parse(value) as never;

const named = (number: string, name: string | null): Line => ({ ...planOf("plan_to_accept"), number, name });
const panelOf = (...plans: Line[]) => buildPanel(parseStatus(together(plans)), 0);

test.afterEach(() => setCommandLog(undefined));

/** `wb` as a process: `plan show` prints `shown`, `accept` ends with 0. Every call and the order of the parts kept. */
function setup(shown: { code: number; stdout?: string; stderr?: string } | Error = { code: 0, stdout: PRINTED }) {
  const order: string[] = [];
  const calls: { args: string[]; cwd?: string }[] = [];
  const log: string[] = [];
  const failed: string[] = [];
  const exec: Exec = async (_program, args, cwd) => {
    calls.push({ args, cwd });
    order.push(`wb ${args.join(" ")}`);
    if (args[0] === "plan") {
      if (shown instanceof Error) throw shown;
      return { code: shown.code, stdout: shown.stdout ?? "", stderr: shown.stderr ?? "" };
    }
    return { code: 0, stdout: "", stderr: "" };
  };
  const io: Io = {
    log: (line) => log.push(line),
    fail: (message) => failed.push(message),
    progress: async (task) => {
      order.push("progress");
      return task();
    },
    exec,
  };
  const open = new Map<string, string>();
  const opened: { address: PlanAddress; text: string }[] = [];
  const asked: { message: string; options: { modal?: boolean; detail?: string }; buttons: string[] }[] = [];
  let answer: string | undefined = "Accept";
  const tabs: PlanTabs = {
    shown: (folder, plan) => open.get(`${folder}\n${plan}`),
    open: async (address, text) => {
      order.push("open");
      opened.push({ address, text });
    },
  };
  const ui: PlanUi = {
    tabs,
    name: (job) => (job === "183" ? "brakes" : job),
    confirm: async (message, options, ...buttons) => {
      order.push("ask");
      asked.push({ message, options, buttons });
      return answer;
    },
  };
  const rt: Runtime = {
    terminals: new Terminals(() => ({ sendText: () => {}, show: () => {} })),
    jobs: new JobTerminals({
      create: () => ({ sendText: () => {}, show: () => {} }),
      location: "editor",
      folder: () => "/repo",
      now: () => new Date(),
      log: () => {},
    }),
    io,
    plans: ui,
  };
  return {
    rt,
    io,
    calls,
    order,
    log,
    failed,
    opened,
    asked,
    tabs,
    /** A tab of the plan is open, holding `text`, as wb printed it when the tab was opened or read again. */
    setOpen: (plan: string, text = PRINTED) => open.set(`/repo\n${plan}`, text),
    answer: (a: string | undefined) => (answer = a),
  };
}

// Show the plan

test("#149: Show the plan runs wb plan show <plan> as a process in the repository, with progress, and its line in the Output channel", async () => {
  const { io, calls, order, log, tabs } = setup();
  const lines: string[] = [];
  setCommandLog((line) => lines.push(line));
  assert.equal(await showPlan(trusted, panelOf(named("183", "brakes")), "183", io, tabs), true);
  assert.deepEqual(calls, [{ args: ["plan", "show", "183"], cwd: "/repo" }]);
  assert.deepEqual(order, ["progress", "wb plan show 183", "open"]);
  assert.deepEqual(lines, ["wb 'plan' 'show' '183'"]);
  assert.deepEqual(log, [], "what wb printed is the tab's, not the Output channel's");
});

test("#149: Show the plan opens the text wb printed, whole, in a tab named for the plan, of the plan and the repository", async () => {
  const { io, opened, tabs } = setup();
  await showPlan(trusted, panelOf(named("183", "brakes")), "183", io, tabs);
  assert.deepEqual(opened, [{ address: { folder: "/repo", plan: "183", name: "brakes" }, text: PRINTED }]);
});

test("#149: a plan wb gives no name is named in its tab as wb's commands take it", async () => {
  const { io, opened, tabs } = setup();
  await showPlan(trusted, panelOf(named("9634eb95c37cfdbdba855bbcc76a844cb1f917f9", null)), "9634eb95c37cfdbdba855bbcc76a844cb1f917f9", io, tabs);
  assert.equal(opened[0].address.name, "9634eb95c37cfdbdba855bbcc76a844cb1f917f9");
});

test("#149: Show the plan of a plan the reading shown does not hold runs nothing and opens nothing", async () => {
  const { io, calls, opened, tabs } = setup();
  assert.equal(await showPlan(trusted, panelOf(named("183", "brakes")), "184", io, tabs), false);
  assert.equal(await showPlan(trusted, panelOf(named("183", "brakes")), { job: "183" }, io, tabs), false);
  assert.equal(await showPlan(trusted, undefined, "183", io, tabs), false);
  assert.deepEqual(calls, []);
  assert.deepEqual(opened, []);
});

test("#149: where wb plan show fails, no tab opens, and the failure is said as every other, what wb wrote in the Output channel", async () => {
  const { io, opened, tabs, failed, log } = setup({ code: 1, stdout: "", stderr: "wb: no plan 183 here\n" });
  assert.equal(await showPlan(trusted, panelOf(named("183", "brakes")), "183", io, tabs), false);
  assert.deepEqual(opened, []);
  assert.deepEqual(log, ["wb: no plan 183 here"]);
  assert.equal(failed.length, 1);
  assert.match(failed[0], /^wb plan show 183 failed with exit status 1\. wb: no plan 183 here$/);
});

test("#149: where wb is not on PATH, no tab opens and it is said", async () => {
  const gone = Object.assign(new Error("spawn wb ENOENT"), { code: "ENOENT" });
  const { io, opened, tabs, failed } = setup(gone);
  assert.equal(await showPlan(trusted, panelOf(named("183", "brakes")), "183", io, tabs), false);
  assert.deepEqual(opened, []);
  assert.match(failed[0], /^wb plan show 183 failed\. wb is not on PATH/);
});

test("#149: in a workspace that is not trusted, Show the plan refuses and runs nothing", async () => {
  const { io, calls, opened, tabs } = setup();
  await assert.rejects(showPlan({ trusted: false, flatpak: false, folder: "/repo" }, panelOf(named("183", "brakes")), "183", io, tabs), WbRefusal);
  assert.deepEqual(calls, []);
  assert.deepEqual(opened, []);
});

// Accept shows the plan first

test("#149: Accept on a plan whose tab is not open opens it, then asks in a modal, then runs wb accept as a process", async () => {
  const { rt, order, asked, opened } = setup();
  await actOn(rt, trusted, "183", { kind: "accept" }, () => {});
  assert.deepEqual(order, ["progress", "wb plan show 183", "open", "ask", "progress", "wb accept 183"]);
  assert.deepEqual(opened.map((o) => o.address), [{ folder: "/repo", plan: "183", name: "brakes" }]);
  assert.deepEqual(asked, [{ message: "Accept the plan brakes as shown?", options: { modal: true }, buttons: ["Accept"] }]);
});

test("#149: Accept's question cancelled runs no wb accept; the tab stays", async () => {
  const { rt, calls, answer, opened } = setup();
  answer(undefined);
  await actOn(rt, trusted, "183", { kind: "accept" }, () => {});
  assert.deepEqual(calls.map((c) => c.args), [["plan", "show", "183"]]);
  assert.equal(opened.length, 1);
});

test("#149: Accept on a plan whose tab is open, and shows what wb prints now, asks nothing: the person has the plan before them", async () => {
  const { rt, order, setOpen, asked } = setup();
  setOpen("183");
  await actOn(rt, trusted, "183", { kind: "accept" }, () => {});
  assert.deepEqual(order, ["progress", "wb plan show 183", "progress", "wb accept 183"]);
  assert.deepEqual(asked, []);
});

test("#149 f2: Accept on a plan whose tab is open but no longer shows what wb prints gives the tab the new text and asks", async () => {
  const { rt, order, setOpen, opened, asked } = setup();
  setOpen("183", "plan 183\nstate: written, an older round\n");
  await actOn(rt, trusted, "183", { kind: "accept" }, () => {});
  assert.deepEqual(order, ["progress", "wb plan show 183", "open", "ask", "progress", "wb accept 183"]);
  assert.deepEqual(opened.map((o) => o.text), [PRINTED]);
  assert.equal(asked.length, 1);
});

test("#149: a tab of the same plan in another repository is not this one's", async () => {
  const { rt, order, setOpen } = setup();
  setOpen("183");
  await actOn(rt, { ...trusted, folder: "/other" }, "183", { kind: "accept" }, () => {});
  assert.deepEqual(order, ["progress", "wb plan show 183", "open", "ask", "progress", "wb accept 183"]);
});

test("#149: where wb plan show fails, Accept asks nothing and runs no wb accept", async () => {
  const { rt, calls, asked, failed } = setup({ code: 1, stderr: "wb: no plan\n" });
  await actOn(rt, trusted, "183", { kind: "accept" }, () => {});
  assert.deepEqual(calls.map((c) => c.args), [["plan", "show", "183"]]);
  assert.deepEqual(asked, []);
  assert.equal(failed.length, 1);
});

test("#149: in a workspace that is not trusted, Accept refuses before it shows or asks anything", async () => {
  const { rt, calls, asked, opened } = setup();
  await assert.rejects(actOn(rt, { trusted: false, flatpak: false, folder: "/repo" }, "183", { kind: "accept" }, () => {}), WbRefusal);
  assert.deepEqual(calls, []);
  assert.deepEqual(asked, []);
  assert.deepEqual(opened, []);
});

test("#149: Start and Answer show no plan and ask nothing", async () => {
  const { rt, calls, asked } = setup();
  await actOn(rt, trusted, "183", { kind: "answer" }, () => {});
  await actOn(rt, trusted, "183", { kind: "start", role: "tester" }, () => {});
  assert.ok(!calls.some((c) => c.args[0] === "plan"));
  assert.deepEqual(asked, []);
});

// The tab

test("#149: the tab is a document of the extension's own scheme, never a file, named for the plan, with the plan and repository in it", () => {
  const tab = tabOf({ folder: "/work/brake controller", plan: "9634eb95c37cfdbdba855bbcc76a844cb1f917f9", name: "brakes" });
  assert.equal(PLAN_SCHEME, "watchbill-plan");
  assert.equal(tab.path, "/brakes");
  assert.deepEqual(addressOf(tab.path, tab.query), { folder: "/work/brake controller", plan: "9634eb95c37cfdbdba855bbcc76a844cb1f917f9", name: "brakes" });
  assert.equal(PLAN_LANGUAGE, "yaml");
});

test("#149: a name with a slash is one tab name, and a query that is not the extension's names no plan", () => {
  const tab = tabOf({ folder: undefined, plan: "183", name: "a/b" });
  assert.equal(tab.path.lastIndexOf("/"), 0);
  assert.deepEqual(addressOf(tab.path, tab.query), { folder: undefined, plan: "183", name: "a/b" });
  assert.equal(addressOf("/x", ""), undefined);
  assert.equal(addressOf("/x", "folder=%2Frepo"), undefined);
});

test("#149: the tab opens read-only, as YAML, from the text it is given, and a refresh reads wb plan show again", async () => {
  const { PlanDocuments } = await import("../panel/plandocs");
  const shown: { uri: string; language?: string; preview?: unknown }[] = [];
  stub.reset();
  stub.onOpen = (uri) => shown.push({ uri });
  stub.onLanguage = (uri, language) => (shown[shown.length - 1].language = `${uri}:${language}`);
  const reads: PlanAddress[] = [];
  let text = "plan 183\nstate: written\n";
  const docs = new PlanDocuments(async (address) => (reads.push(address), text));
  const address = { folder: "/repo", plan: "183", name: "brakes" };
  await docs.open(address, "the first text\n");
  assert.equal(shown.length, 1);
  assert.match(shown[0].uri, /^watchbill-plan:\/brakes\?/);
  assert.equal(shown[0].language, `${shown[0].uri}:yaml`);
  assert.equal(stub.fsProviders.length, 0, "no file system is written: a content provider's document is read-only");
  assert.equal(await docs.provideTextDocumentContent(uriOf(shown[0].uri)), "the first text\n");
  assert.deepEqual(reads, [], "the tab is the text wb printed when it was opened");

  // The tab is open: the refresh reads it again, and VS Code is told it changed.
  stub.tabs = [shown[0].uri];
  assert.equal(docs.shown("/repo", "183"), "the first text\n");
  assert.equal(docs.shown("/other", "183"), undefined);
  assert.equal(docs.shown("/repo", "184"), undefined);
  const changed: string[] = [];
  docs.onDidChange((uri) => changed.push(uri.toString()));
  text = "plan 183\nstate: accepted\n";
  await docs.refresh();
  assert.deepEqual(reads, [address]);
  assert.deepEqual(changed, [shown[0].uri]);
  assert.equal(await docs.provideTextDocumentContent(uriOf(shown[0].uri)), text);
  docs.dispose();
});

test("#149: a tab VS Code restores after a reload reads wb plan show again; where it fails the tab says so in one line", async () => {
  const { PlanDocuments } = await import("../panel/plandocs");
  stub.reset();
  const tab = tabOf({ folder: "/repo", plan: "183", name: "brakes" });
  const docs = new PlanDocuments(async () => "plan 183\n");
  assert.equal(await docs.provideTextDocumentContent(uriOf(`watchbill-plan:${tab.path}?${tab.query}`)), "plan 183\n");
  const failing = new PlanDocuments(async () => undefined);
  assert.match(await failing.provideTextDocumentContent(uriOf(`watchbill-plan:${tab.path}?${tab.query}`)), /^wb plan show 183 failed/);
  docs.dispose();
  failing.dispose();
});

test("#149 f1: a tab whose read failed shows no plan, so Accept counts it as not open", async () => {
  const { PlanDocuments } = await import("../panel/plandocs");
  stub.reset();
  const tab = tabOf({ folder: "/repo", plan: "183", name: "brakes" });
  const uri = `watchbill-plan:${tab.path}?${tab.query}`;
  stub.tabs = [uri];
  const failing = new PlanDocuments(async () => undefined);
  await failing.provideTextDocumentContent(uriOf(uri));
  assert.equal(failing.shown("/repo", "183"), undefined);
  await failing.refresh();
  assert.equal(failing.shown("/repo", "183"), undefined);
  failing.dispose();
});

test("#149 f6: a tab VS Code opens again, as after a reload, is coloured as YAML; another document is not touched", async () => {
  const { PlanDocuments } = await import("../panel/plandocs");
  stub.reset();
  const languages: string[] = [];
  stub.onLanguage = (uri, language) => languages.push(`${uri} ${language}`);
  const docs = new PlanDocuments(async () => "plan 183\n");
  const tab = tabOf({ folder: "/repo", plan: "183", name: "brakes" });
  await docs.opened({ uri: uriOf(`watchbill-plan:${tab.path}?${tab.query}`), languageId: "plaintext" } as never);
  await docs.opened({ uri: uriOf(`watchbill-plan:${tab.path}?${tab.query}`), languageId: "yaml" } as never);
  await docs.opened({ uri: uriOf("file:/repo/a.txt"), languageId: "plaintext" } as never);
  assert.deepEqual(languages, [`watchbill-plan:${tab.path}?${tab.query} yaml`]);
  docs.dispose();
});

// f4, f5: a tab VS Code asks for, after a reload or by ↻, is read only as Show the plan reads it

test("#149 f4 f5: a tab is read again only in the repository shown, of a plan of the reading shown, where wb may run", async () => {
  const panel = panelOf(named("183", "brakes"));
  const address = { folder: "/repo", plan: "183", name: "brakes" };
  const cases: [string, Parameters<typeof readTab>[1], Parameters<typeof readTab>[2], PlanAddress][] = [
    ["another repository", trusted, panel, { ...address, folder: "/other" }],
    ["not trusted", { ...trusted, trusted: false }, panel, address],
    ["no reading shown", trusted, undefined, address],
    ["a plan the reading does not hold", trusted, panel, { ...address, plan: "-x" }],
  ];
  for (const [why, where, shown, a] of cases) {
    const { io, calls, failed } = setup();
    const lines: string[] = [];
    assert.equal(await readTab(a, where, shown, io, (line) => lines.push(line)), undefined, why);
    assert.deepEqual(calls, [], why);
    assert.deepEqual(failed, [], `${why}: no notification`);
    assert.equal(lines.length, 1, `${why}: one line in the Output channel`);
  }
  const { io, calls } = setup();
  assert.equal(await readTab(address, trusted, panel, io, () => {}), PRINTED);
  assert.deepEqual(calls, [{ args: ["plan", "show", "183"], cwd: "/repo" }]);
});

// The card

const PATHS = [
  "M8.58594 1.00098C8.98394 1.00098 9.36646 1.15943 9.64746 1.44043L12.5605 4.35352C12.8415 4.63552 13.001 5.01704 13.001 5.41504V13.001C13.001 14.106 12.106 15.001 11.001 15.001H5.00098C3.89599 15.001 3.00098 14.106 3.00098 13.001V6.00098H4.00098V13.001C4.00098 13.553 4.44899 14.001 5.00098 14.001H11.001C11.553 14.001 12.001 13.553 12.001 13.001V6.00098H9.50098C8.67299 6.00096 8.00098 5.32897 8.00098 4.50098V2.00098C7.99198 1.97699 7.98265 1.9527 7.97266 1.92871C7.89674 1.74704 7.78717 1.5812 7.64746 1.44238L7.20605 1.00098H8.58594ZM9 4.5C9 4.776 9.224 5 9.5 5H11.793L9 2.20703V4.5Z",
  "M4.5 0C4.63299 0 4.75952 0.0534683 4.85352 0.147461L6.85352 2.14746C6.90042 2.19336 6.93789 2.24775 6.96289 2.30859C6.98789 2.36959 7.00097 2.43498 7.00098 2.50098C7.00098 2.56698 6.98789 2.63236 6.96289 2.69336C6.93789 2.75323 6.90043 2.80956 6.85352 2.85547L4.85352 4.85547C4.75956 4.94917 4.63278 5.00195 4.5 5.00195C4.36722 5.00195 4.24044 4.94917 4.14648 4.85547C4.05248 4.76147 3.99902 4.63398 3.99902 4.50098C3.99903 4.36799 4.05249 4.24146 4.14648 4.14746L5.29297 3.00098H2.5C2.10201 3.00098 1.72045 3.15944 1.43945 3.44043C1.15846 3.72242 1.00001 4.10298 1 4.50098V5.50098C1 5.63398 0.947516 5.76147 0.853516 5.85547C0.759563 5.94817 0.632774 6.00098 0.5 6.00098C0.367225 6.00098 0.240437 5.94917 0.146484 5.85547C0.0534844 5.76147 0 5.63398 0 5.50098V4.50098C6.17892e-06 3.83799 0.263427 3.20239 0.732422 2.7334C1.20142 2.26441 1.83701 2.00098 2.5 2.00098H5.29297L4.14648 0.855469C4.05248 0.761469 3.99902 0.633977 3.99902 0.500977C3.99903 0.367985 4.05249 0.241455 4.14648 0.147461C4.24048 0.0534683 4.36701 0 4.5 0Z",
];

test("#149: each card has Show the plan, VS Code's codicon go-to-file, right before the gear, and a click asks for that plan alone", () => {
  const p = page();
  p.post({ state: "shown", panel: panelOf(named("183", "brakes"), { ...planOf("running"), number: "7" }), watch: [] });
  for (const number of ["183", "7"]) {
    const line = p.row(number).querySelector(".line3")!.children.map((c) => c.className);
    assert.deepEqual(line.slice(-2), ["show", "gear"], `card ${number}`);
  }
  const icon = p.row("183").querySelector(".show")!;
  assert.equal(icon.attrs["aria-label"], "Show the plan");
  assert.equal(icon.title, "Show the plan");
  assert.deepEqual(icon.querySelectorAll("path").map((x) => x.attrs.d), PATHS);
  assert.equal(icon.querySelectorAll("path")[0].attrs["fill-rule"], "evenodd");
  const before = p.sent.length;
  p.click(icon);
  assert.deepEqual(p.sent.slice(before).filter((m) => m.type !== "select"), [{ type: "showPlan", number: "183" }]);
  assert.ok(!p.sent.slice(before).some((m) => m.type === "select"), "the click does not select the row");
});

test("#149: Show the plan is a command, in the gear's menu of every card, hidden from the command palette", () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const command = (pkg.contributes.commands as { command: string; title: string }[]).find((c) => c.command === "watchbill.showPlan");
  assert.equal(command?.title, "Show the plan");
  const items = (pkg.contributes.menus["webview/context"] as { command: string; when: string; group: string }[]).filter((i) => i.command === "watchbill.showPlan");
  assert.deepEqual(items, [{ command: "watchbill.showPlan", when: "webviewId == 'watchbill.panel' && webviewSection == 'job'", group: "1_wb@0" }]);
  const palette = (pkg.contributes.menus.commandPalette as { command: string; when: string }[]).find((i) => i.command === "watchbill.showPlan");
  assert.equal(palette?.when, "false");
});

// The view

test("#149: the view runs Show the plan for the card the page names, from the reading shown, and the gear's command does the same", async () => {
  const run = await import("../wb/run");
  const { mock } = await import("node:test");
  const { PanelView } = await import("../panel/view");
  const args: string[][] = [];
  mock.method(run, "execProgram", async (_program: string, a: string[]) => {
    args.push(a);
    if (a[0] === "--version") return { code: 0, stdout: "wb 0.15.0\n", stderr: "" };
    if (a[0] === "plan") return { code: 0, stdout: PRINTED, stderr: "" };
    return { code: 0, stdout: together([named("183", "brakes")]), stderr: "" };
  });
  const view = new PanelView(
    () => trusted,
    new Terminals(() => ({ sendText: () => {}, show: () => {} })),
    () => {},
    { get: () => undefined, update: async () => {}, keys: () => [] } as never,
  );
  const { rt, opened } = setup();
  view.runtime = { jobs: rt.jobs, io: { log: () => {}, fail: () => {}, progress: (task) => task() }, plans: rt.plans };
  let send: (m: unknown) => void = () => {};
  view.resolveWebviewView({
    webview: { cspSource: "x:", postMessage: async () => true, onDidReceiveMessage: (f: (m: unknown) => void) => (send = f) },
    onDidChangeVisibility: () => {},
    onDidDispose: () => {},
  } as never);
  await view.refresh();
  send({ type: "showPlan", number: "183" });
  send({ type: "showPlan", number: "999" });
  await new Promise((resolve) => setTimeout(resolve, 10));
  await view.showPlan("183");
  assert.deepEqual(
    args.filter((a) => a[0] === "plan"),
    [
      ["plan", "show", "183"],
      ["plan", "show", "183"],
    ],
  );
  assert.equal(opened.length, 2);
  mock.restoreAll();
  view.dispose();
});
