import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { initialise, InitUi } from "../panel/commands";
import { isNotSetUp, Loaded, loadPanel, NOT_SET_UP_KEY, statusBarOf } from "../panel/load";
import { Exec, Io, RefusalKind, setCommandLog, WbRefusal, Where } from "../wb/run";
import { REPOSITORY_KEY } from "../wb/where";
import { example } from "./golden";

// #59: in a git repository where wb is not set up, the Watchbill view shows VS Code's welcome content (`viewsWelcome`)
// and an Initialise wb button, as Source Control's "Initialize Repository", in place of the jobs panel. VS Code switches
// the views by a context key the extension sets from what wb reports. Initialise wb asks in a modal dialog, then runs
// `wb init --yes` as a process through the one module that runs wb. Nothing of wb is in the status bar there, as Git
// shows nothing with no repository (the owner, 2026-12-09). The target is docs/target/welcome.png.

const pkg = JSON.parse(readFileSync(join(__dirname, "..", "..", "package.json"), "utf8"));
const root = join(__dirname, "..", "..");
const trusted: Where = { trusted: true, flatpak: false, folder: "/repo" };

test.afterEach(() => setCommandLog(undefined));

// The context key, from each state wb reports.

test("the welcome's context key is watchbill.notSetUp", () => {
  assert.equal(NOT_SET_UP_KEY, "watchbill.notSetUp");
});

test("the key is true where wb status ends with 2: the repository is not set up", async () => {
  const exec: Exec = async (_p, args) =>
    args[0] === "--version"
      ? { code: 0, stdout: "0.13.0\n", stderr: "" }
      : { code: 2, stdout: "", stderr: "wb status: .watchbill/watchbill.yml is not there.\n" };
  const loaded = await loadPanel(trusted, exec, 0);
  assert.equal(isNotSetUp(loaded), true);
});

test("the key is false where wb status is read: the repository is set up", async () => {
  const exec: Exec = async (_p, args) =>
    args[0] === "--version"
      ? { code: 0, stdout: "0.13.0\n", stderr: "" }
      : { code: 0, stdout: example("in_the_flow"), stderr: "" };
  const loaded = await loadPanel(trusted, exec, 0);
  assert.equal(loaded.state, "shown");
  assert.equal(isNotSetUp(loaded), false);
});

test("the key is false in every other state wb cannot be read in: only not set up shows the welcome", () => {
  const others: RefusalKind[] = ["untrusted", "no-repository", "flatpak", "missing", "too-old", "unknown-version", "unknown-format", "unreadable"];
  for (const kind of others) {
    const loaded: Loaded = { state: "cannot-read", kind, line: "x" };
    assert.equal(isNotSetUp(loaded), false, kind);
  }
  assert.equal(isNotSetUp({ state: "cannot-read", kind: "not-set-up", line: "x" }), true);
});

test("the key is false before anything is read", () => {
  assert.equal(isNotSetUp(undefined), false);
});

test("the key is false where the workspace is not trusted: no wb runs, so nothing says it is not set up", async () => {
  let ran = false;
  const exec: Exec = async () => {
    ran = true;
    return { code: 2, stdout: "", stderr: "x\n" };
  };
  const loaded = await loadPanel({ trusted: false, flatpak: false, folder: "/repo" }, exec, 0);
  assert.equal(ran, false);
  assert.equal(isNotSetUp(loaded), false);
});

test("the panel sets the key with VS Code's setContext from what it read", () => {
  const sources = ["src/panel/view.ts", "src/extension.ts"].map((p) => readFileSync(join(root, p), "utf8")).join("\n");
  assert.match(sources, /executeCommand\(\s*"setContext",\s*NOT_SET_UP_KEY,/);
  assert.match(sources, /isNotSetUp\(/);
});

// The contributions of package.json.

type View = { id: string; name?: string; when?: string; type?: string };
const views: View[] = pkg.contributes.views.watchbill;
const welcome = views.find((v) => v.id === "watchbill.welcome");
const conjuncts = (when?: string) => (when ?? "").split("&&").map((p) => p.trim());

test("a view of its own, watchbill.welcome, in the Watchbill container: a tree view, since only a tree view has welcome content", () => {
  assert.ok(welcome, "no view watchbill.welcome");
  assert.ok(welcome.type === undefined || welcome.type === "tree", `type ${welcome.type}`);
});

test("the welcome is shown only in a git repository that is not set up", () => {
  assert.deepEqual(conjuncts(welcome?.when).sort(), [NOT_SET_UP_KEY, REPOSITORY_KEY].sort());
});

test("the jobs panel is hidden where the welcome is shown: VS Code switches the views", () => {
  const panel = views.find((v) => v.id === "watchbill.panel");
  assert.deepEqual(conjuncts(panel?.when).sort(), [`!${NOT_SET_UP_KEY}`, REPOSITORY_KEY].sort());
});

type Welcome = { view: string; contents: string; when?: string };

// Changed by the owner's choice 3 (2026-12-10): the welcome has a second state, after Initialise wb, and the first no
// longer says that the jobs panel follows at once (welcome59_written.test.ts).
test("the welcome's contents: the text, then [Initialise wb](command:watchbill.init) on a line of its own, as welcome.png", () => {
  const entries: Welcome[] = (pkg.contributes.viewsWelcome ?? []).filter(
    (w: Welcome) => w.view === "watchbill.welcome" && w.when === "!watchbill.written",
  );
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0].contents.split("\n"), [
    "wb is not set up in this repository. Initialise wb, then commit .watchbill/, and the jobs panel takes this view's place.",
    "[Initialise wb](command:watchbill.init)",
    "It asks first, then runs wb init --yes.",
  ]);
});

// Changed by the owner's choice 3 (2026-12-10): not where .watchbill/ is written, since wb init refuses there.
test("Initialise wb is a command, in the palette where the welcome is, before Initialise wb", () => {
  const command = pkg.contributes.commands.find((c: { command: string }) => c.command === "watchbill.init");
  assert.equal(command?.title, "Initialise wb");
  assert.equal(command?.category, "Watchbill");
  const palette = pkg.contributes.menus.commandPalette.find((m: { command: string }) => m.command === "watchbill.init");
  assert.ok(palette, "watchbill.init has no entry in the palette");
  assert.deepEqual(conjuncts(palette.when).sort(), [NOT_SET_UP_KEY, REPOSITORY_KEY, "!watchbill.written"].sort());
});

test("it starts in any git repository, as well as where .watchbill is", () => {
  assert.ok(pkg.activationEvents.includes("workspaceContains:.git"));
  assert.ok(pkg.activationEvents.includes("workspaceContains:.watchbill"));
});

test("the extension registers watchbill.init, with a progress notification", () => {
  const ext = readFileSync(join(root, "src", "extension.ts"), "utf8");
  assert.match(ext, /registerCommand\("watchbill\.init"/);
  assert.match(ext, /initialise\(/);
  assert.match(ext, /ProgressLocation\.Notification/);
});

// Initialise wb.

function setup(answer: string | undefined, outcome: { code: number; stdout?: string; stderr?: string } | Error = { code: 0 }) {
  const order: string[] = [];
  const asked: { message: string; options: { modal?: boolean; detail?: string }; buttons: string[] }[] = [];
  const calls: { program: string; args: string[]; cwd?: string }[] = [];
  const log: string[] = [];
  const failed: string[] = [];
  const exec: Exec = async (program, args, cwd) => {
    calls.push({ program, args, cwd });
    order.push("exec");
    if (outcome instanceof Error) {
      throw outcome;
    }
    return { code: outcome.code, stdout: outcome.stdout ?? "", stderr: outcome.stderr ?? "" };
  };
  const ui: InitUi = {
    // The welcome shown is the repository's of `trusted` (the review of PR #100, f1).
    welcome: () => "/repo",
    confirm: async (message: string, options: { modal?: boolean; detail?: string }, ...buttons: string[]) => {
      order.push("confirm");
      asked.push({ message, options, buttons });
      return answer;
    },
  };
  const io: Io = {
    log: (line) => log.push(line),
    fail: (message) => failed.push(message),
    progress: async (task) => {
      order.push("progress start");
      try {
        return await task();
      } finally {
        order.push("progress end");
      }
    },
    exec,
    ended: () => order.push("read again"),
  };
  setCommandLog((line) => log.push(line));
  return { ui, io, order, asked, calls, log, failed };
}

test("Initialise wb asks first, in a modal dialog whose button is Initialise wb", async () => {
  const s = setup("Initialise wb");
  await initialise(trusted, s.ui, s.io);
  assert.equal(s.asked.length, 1);
  assert.equal(s.asked[0].options.modal, true);
  assert.deepEqual(s.asked[0].buttons, ["Initialise wb"]);
  assert.equal(s.order[0], "confirm");
});

test("Initialise wb runs wb init --yes and nothing else, as a process in the folder of the repository", async () => {
  const s = setup("Initialise wb");
  await initialise(trusted, s.ui, s.io);
  assert.deepEqual(s.calls, [{ program: "wb", args: ["init", "--yes"], cwd: "/repo" }]);
});

test("it runs with progress, after the dialog, and wb is read again after it ends", async () => {
  const s = setup("Initialise wb");
  await initialise(trusted, s.ui, s.io);
  assert.deepEqual(s.order, ["confirm", "progress start", "exec", "progress end", "read again"]);
});

test("its command line is in the Output channel, through the one module that runs wb, then what wb wrote", async () => {
  const s = setup("Initialise wb", { code: 0, stdout: "initialised\n", stderr: "" });
  await initialise(trusted, s.ui, s.io);
  assert.equal(s.log[0], "wb 'init' '--yes'");
  assert.ok(s.log.includes("initialised"));
  assert.deepEqual(s.failed, []);
});

test("a failure is said by io.fail, the error notification with Show Output, with its exit status", async () => {
  const s = setup("Initialise wb", { code: 1, stderr: "refused\n" });
  await initialise(trusted, s.ui, s.io);
  assert.equal(s.failed.length, 1);
  assert.match(s.failed[0], /wb init --yes failed/);
  assert.match(s.failed[0], /exit status 1/);
  assert.ok(s.log.includes("refused"));
});

test("wb not on PATH is a failure too, said by io.fail", async () => {
  const s = setup("Initialise wb", Object.assign(new Error("spawn wb ENOENT"), { code: "ENOENT" }));
  await initialise(trusted, s.ui, s.io);
  assert.equal(s.failed.length, 1);
  assert.match(s.failed[0], /wb init --yes failed/);
});

test("declining the dialog, or closing it, runs nothing and writes nothing", async () => {
  for (const answer of [undefined, "Cancel"]) {
    const s = setup(answer);
    await initialise(trusted, s.ui, s.io);
    assert.deepEqual(s.calls, [], String(answer));
    assert.deepEqual(s.log, [], String(answer));
    assert.deepEqual(s.failed, [], String(answer));
    assert.deepEqual(s.order, ["confirm"], String(answer));
  }
});

test("in a workspace VS Code does not trust nothing runs, and nothing is asked", async () => {
  const s = setup("Initialise wb");
  await assert.rejects(initialise({ trusted: false, flatpak: false, folder: "/repo" }, s.ui, s.io), (err: WbRefusal) => err.kind === "untrusted");
  assert.deepEqual(s.asked, []);
  assert.deepEqual(s.calls, []);
  assert.deepEqual(s.log, []);
});

test("where no folder holds a git repository, or in a Flatpak VS Code, nothing runs and nothing is asked", async () => {
  for (const where of [
    { trusted: true, flatpak: false, noRepository: true },
    { trusted: true, flatpak: true, folder: "/repo" },
  ]) {
    const s = setup("Initialise wb");
    await assert.rejects(initialise(where, s.ui, s.io), (err: WbRefusal) => err instanceof WbRefusal);
    assert.deepEqual(s.asked, []);
    assert.deepEqual(s.calls, []);
  }
});

// The status bar.

test("the status bar shows nothing of wb where the repository is not set up, as Git shows nothing with no repository", async () => {
  assert.equal(statusBarOf({ state: "cannot-read", kind: "not-set-up" }).hidden, true);
  const exec: Exec = async () => ({ code: 2, stdout: "", stderr: "x\n" });
  assert.equal(statusBarOf(await loadPanel(trusted, exec, 0)).hidden, true);
});

test("the status bar still says wb: cannot read in the other states it cannot read", () => {
  for (const kind of ["untrusted", "missing", "too-old", "unknown-version", "unknown-format", "unreadable"] as RefusalKind[]) {
    const bar = statusBarOf({ state: "cannot-read", kind });
    assert.notEqual(bar.hidden, true, kind);
    assert.equal(bar.text, "wb: cannot read", kind);
  }
});
