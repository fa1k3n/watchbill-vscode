import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { removePlan, RemoveUi } from "../panel/commands";
import { buildPanel, Panel } from "../panel/model";
import { Exec, Io, setCommandLog, WbRefusal, Where } from "../wb/run";
import { parseStatus } from "../wb/status";
import { TerminalLike, Terminals } from "../wb/terminals";
import { Version } from "../version";
import { planOf, together } from "./golden";

// #99: Remove plan… in a card's menu (its gear and its right click), last and in a group of its own, as VS Code places
// a destructive action. A modal dialog names the plan; Remove runs `wb plan remove <plan>` as a process, as Accept, with
// the view's progress, its command line in the Output channel, a failure said with "Show Output", and wb read again.
// Where this `wb` does not push the removal itself (before 0.14.0, fa1k3n/watchbill#790), a notification says it is
// local and offers the push, typed in a terminal of the extension's own.

const root = join(__dirname, "..", "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const ext = readFileSync(join(root, "src", "extension.ts"), "utf8");

interface MenuItem {
  command?: string;
  when?: string;
  group?: string;
}
const webviewMenu: MenuItem[] = pkg.contributes.menus["webview/context"];

const PLAN = "410-build-once-promote";
const trusted: Where = { trusted: true, flatpak: false, folder: "/repo" };

/** The panel with one plan of brake-controller, named by `number`, with `name` where wb gives one. */
const panelOf = (number: string, name: string | null = null): Panel =>
  buildPanel(parseStatus(together([{ ...planOf("in_the_flow"), number, name }])), 0);

class Fake implements TerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

test.afterEach(() => setCommandLog(undefined));

function setup(
  options: {
    answer?: string;
    outcome?: { code: number; stdout?: string; stderr?: string };
    version?: Version;
    push?: string;
  } = {},
) {
  const answer = "answer" in options ? options.answer : "Remove";
  const outcome = options.outcome ?? { code: 0 };
  const version = options.version ?? { major: 0, minor: 13, patch: 2 };
  const asked: { message: string; options: { modal?: boolean; detail?: string }; buttons: string[] }[] = [];
  const told: { message: string; buttons: string[] }[] = [];
  const calls: { program: string; args: string[]; cwd?: string }[] = [];
  const order: string[] = [];
  const log: string[] = [];
  const failed: string[] = [];
  const made: Fake[] = [];
  const exec: Exec = async (program, args, cwd) => {
    calls.push({ program, args, cwd });
    order.push("exec");
    return { code: outcome.code, stdout: outcome.stdout ?? "", stderr: outcome.stderr ?? "" };
  };
  const io: Io = {
    log: (line) => log.push(line),
    fail: (message) => {
      order.push("fail");
      failed.push(message);
    },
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
  const ui: RemoveUi = {
    confirm: async (message, opts, ...buttons) => {
      order.push("confirm");
      asked.push({ message, options: opts, buttons });
      return answer;
    },
    inform: async (message, ...buttons) => {
      order.push("inform");
      told.push({ message, buttons });
      return options.push;
    },
  };
  const terminals = new Terminals(
    () => {
      const t = new Fake();
      made.push(t);
      return t;
    },
    (line) => log.push(line),
  );
  const versions: string[] = [];
  const readVersion = async () => {
    versions.push("asked");
    order.push("version");
    return version;
  };
  return { asked, told, calls, order, log, failed, made, io, ui, terminals, readVersion, versions };
}

test("#99: Remove plan… is in a card's menu, its gear and its right click, as Add a job… is", () => {
  const command = pkg.contributes.commands.find((c: { command: string }) => c.command === "watchbill.removePlan");
  assert.equal(command?.title, "Remove plan…");
  const item = webviewMenu.find((m) => m.command === "watchbill.removePlan");
  assert.ok(item, "watchbill.removePlan is in webview/context");
  // Not on a done card, which offers no action (#126).
  assert.equal(item.when, "webviewId == 'watchbill.panel' && webviewSection == 'job' && !done");
  assert.ok(/registerCommand\("watchbill\.removePlan"/.test(ext), "watchbill.removePlan is registered in src/extension.ts");
  const palette = pkg.contributes.menus.commandPalette.find((m: MenuItem) => m.command === "watchbill.removePlan");
  assert.equal(palette?.when, "false", "it names a card, so it is not in the command palette");
});

test("#99: Remove plan… is last, in a group of its own, apart from the card's other items", () => {
  const item = webviewMenu.find((m) => m.command === "watchbill.removePlan")!;
  const groupOf = (m: MenuItem) => (m.group ?? "").split("@")[0];
  const group = groupOf(item);
  assert.ok(group !== "");
  const others = webviewMenu.filter((m) => m !== item);
  assert.ok(others.every((m) => groupOf(m) !== group), "no other item is in its group");
  assert.ok(others.every((m) => groupOf(m) < group), "its group sorts after every other group of the menu");
});

test("#99: a modal dialog names the plan and says what happens; its button is Remove", async () => {
  const s = setup({ answer: undefined });
  await removePlan(trusted, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, s.readVersion);
  assert.equal(s.asked.length, 1);
  assert.equal(s.asked[0].message, `Remove plan ${PLAN}?`);
  assert.deepEqual(s.asked[0].options, { modal: true, detail: "Its records are kept; it leaves the list." });
  assert.deepEqual(s.asked[0].buttons, ["Remove"]);
});

test("#99: the dialog names the plan by the name wb gives, and wb is given the plan as its commands take it", async () => {
  const hash = "0123456789abcdef0123456789abcdef01234567";
  const s = setup();
  await removePlan(trusted, panelOf(hash, "ring-clear"), hash, s.ui, s.io, s.terminals, s.readVersion);
  assert.equal(s.asked[0].message, "Remove plan ring-clear?");
  assert.deepEqual(s.calls[0].args, ["plan", "remove", hash]);
});

test("#99: Cancel, or the dialog closed, runs nothing", async () => {
  for (const answer of [undefined, "Cancel"]) {
    const s = setup({ answer });
    await removePlan(trusted, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, s.readVersion);
    assert.deepEqual(s.calls, []);
    assert.deepEqual(s.log, []);
    assert.deepEqual(s.told, []);
  }
});

test("#99: Remove runs wb plan remove <plan> as a process in the repository's folder, the plan one word", async () => {
  const odd = "it's $(rm -rf ~)";
  const s = setup();
  await removePlan(trusted, panelOf(odd), odd, s.ui, s.io, s.terminals, s.readVersion);
  assert.deepEqual(s.calls[0], { program: "wb", args: ["plan", "remove", odd], cwd: "/repo" });
});

test("#99: it runs after the dialog, with the view's progress, and wb is read again after it ends", async () => {
  const s = setup({ version: { major: 0, minor: 14, patch: 1 } });
  await removePlan(trusted, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, s.readVersion);
  assert.deepEqual(s.order.slice(0, 5), ["confirm", "progress start", "exec", "progress end", "read again"]);
});

test("#99: its command line is in the Output channel, then what wb wrote", async () => {
  const s = setup({ outcome: { code: 0, stdout: "removed\n" }, version: { major: 0, minor: 14, patch: 1 } });
  await removePlan(trusted, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, s.readVersion);
  assert.equal(s.log[0], `wb 'plan' 'remove' '${PLAN}'`);
  assert.ok(s.log.includes("removed"));
  assert.deepEqual(s.failed, []);
});

test("#99: a refusal of wb is an error notification with Show Output, as a failed Start's (#83), and nothing more is said", async () => {
  const s = setup({ outcome: { code: 1, stderr: "there is no plan x\n" } });
  await removePlan(trusted, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, s.readVersion);
  assert.deepEqual(s.failed, [`wb plan remove ${PLAN} failed with exit status 1.`]);
  assert.ok(s.log.includes("there is no plan x"));
  assert.ok(s.order.includes("read again"));
  assert.deepEqual(s.told, []);
  assert.deepEqual(s.made, []);
});

test("#99: where this wb does not push the removal (before 0.14.0), a notification says it is local and offers the push", async () => {
  const s = setup({ version: { major: 0, minor: 13, patch: 2 } });
  await removePlan(trusted, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, s.readVersion);
  assert.equal(s.told.length, 1);
  assert.equal(
    s.told[0].message,
    `Plan ${PLAN} is removed here only. This wb does not push the removal, and the next fetch brings the plan back.`,
  );
  assert.deepEqual(s.told[0].buttons, ["Push to origin"]);
  assert.deepEqual(s.made, [], "nothing is typed until the button is pressed");
});

test("#99: Push to origin types git push origin refs/watchbill/plans/<plan> in a terminal of the extension's own, quoted", async () => {
  const s = setup({ push: "Push to origin" });
  await removePlan(trusted, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, s.readVersion);
  assert.equal(s.made.length, 1);
  const line = `git 'push' 'origin' 'refs/watchbill/plans/${PLAN}'`;
  assert.deepEqual(s.made[0].sent, [line]);
  assert.ok(s.log.includes(line), "the line typed is in the Output channel");
});

test("#99: the push's ref is one word of the shell, whatever the plan holds", async () => {
  const odd = "it's $(rm -rf ~)";
  const s = setup({ push: "Push to origin" });
  await removePlan(trusted, panelOf(odd), odd, s.ui, s.io, s.terminals, s.readVersion);
  assert.deepEqual(s.made[0].sent, [`git 'push' 'origin' 'refs/watchbill/plans/it'\\''s $(rm -rf ~)'`]);
});

test("#99: the notification closed types nothing", async () => {
  const s = setup({ push: undefined });
  await removePlan(trusted, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, s.readVersion);
  assert.equal(s.told.length, 1);
  assert.deepEqual(s.made, []);
});

test("#99: where wb pushes the removal itself (0.14.0 or later, fa1k3n/watchbill#790), no notification is shown", async () => {
  for (const version of [
    { major: 0, minor: 14, patch: 0 },
    { major: 0, minor: 15, patch: 0 },
    { major: 1, minor: 0, patch: 0 },
  ]) {
    const s = setup({ version });
    await removePlan(trusted, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, s.readVersion);
    assert.equal(s.calls.length, 1);
    assert.deepEqual(s.told, [], JSON.stringify(version));
  }
});

test("#99 f3: where the version cannot be read after the removal, that is said as a failure, and no push is offered", async () => {
  const s = setup();
  const failing = async (): Promise<Version> => {
    throw new WbRefusal("unknown-version", "wb --version printed no version this extension knows.");
  };
  await removePlan(trusted, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, failing);
  assert.equal(s.calls.length, 1);
  assert.deepEqual(s.told, []);
  assert.deepEqual(s.failed, [
    `Plan ${PLAN} is removed, but whether the removal reached origin is not known: wb --version failed. wb --version printed no version this extension knows.`,
  ]);
  assert.ok(s.log.includes("wb --version printed no version this extension knows."), "the reason is in the Output channel");
});

test("#99: in a workspace VS Code does not trust, nothing is asked and nothing runs", async () => {
  const s = setup();
  await assert.rejects(
    removePlan({ ...trusted, trusted: false }, panelOf(PLAN), PLAN, s.ui, s.io, s.terminals, s.readVersion),
    (err: unknown) => err instanceof WbRefusal && err.kind === "untrusted",
  );
  assert.deepEqual(s.asked, []);
  assert.deepEqual(s.calls, []);
  assert.deepEqual(s.log, []);
});

test("#99: nothing is asked and nothing runs where the reading shown has no row of the plan", async () => {
  for (const job of ["another", undefined, 42]) {
    const s = setup();
    await removePlan(trusted, panelOf(PLAN), job, s.ui, s.io, s.terminals, s.readVersion);
    assert.deepEqual(s.asked, []);
    assert.deepEqual(s.calls, []);
  }
  const s = setup();
  await removePlan(trusted, undefined, PLAN, s.ui, s.io, s.terminals, s.readVersion);
  assert.deepEqual(s.asked, []);
  assert.deepEqual(s.calls, []);
});

test("#99 f1: Push to origin types in the folder of the removal, though the panel has moved to another repository", async () => {
  const s = setup({ push: "Push to origin" });
  let shown = "/repo";
  const made: { folder: string | undefined; terminal: Fake }[] = [];
  const terminals = new Terminals(
    (folder?: string) => {
      const terminal = new Fake();
      made.push({ folder, terminal });
      return terminal;
    },
    undefined,
    () => shown,
  );
  // An idle terminal of the extension's own in the other repository, which the push must not take.
  shown = "/other";
  terminals.ended(terminals.type(["status"]));
  shown = "/repo";
  const ui: RemoveUi = {
    ...s.ui,
    // The person moves to a file of the other repository before pressing the button (#88).
    inform: async () => {
      shown = "/other";
      return "Push to origin";
    },
  };
  await removePlan(trusted, panelOf(PLAN), PLAN, ui, s.io, terminals, s.readVersion);
  assert.equal(made.length, 2);
  assert.equal(made[1].folder, "/repo", "a terminal is made in the folder the removal ran in");
  assert.deepEqual(made[1].terminal.sent, [`git 'push' 'origin' 'refs/watchbill/plans/${PLAN}'`]);
  assert.deepEqual(made[0].terminal.sent, ["wb 'status'"]);
});
