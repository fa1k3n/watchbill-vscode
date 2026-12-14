import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { changeRole, plansOfChange, ReviewUi } from "../panel/review";
import { FORGES, readChange } from "../wb/forges";
import { logLine } from "../wb/quote";
import { Exec, Io, setCommandLog } from "../wb/run";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #123: Review with wb and Fix with wb hang on the change view of each forge's extension of the table (src/wb/forges.ts,
// `changeView`; the owner, 2026-12-13, forge-neutral). The plan is found by the change's number in wb's own JSON: the
// `changes` of each plan line of `wb status --format json` (status/review_findings_open.json: plan 303, change "178").
// The extension decides nothing: whether a plan holds the change, whether wb would start the role, is wb's. The start is
// `wb start <role> <plan>`, typed in the plan's terminal as every start.
//
// The [session] Deviations on #123: the items show on every change row, since VS Code's `when` cannot see the row's
// number (1); a change of no plan is said, and nothing runs (2); Fix with wb where wb names another role is said (3);
// the dry run says wb's reason before a start (4); the row's number, folder and repository are read as #122 reads an
// issue's, and asked where they cannot be (5).

const root = join(__dirname, "..", "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const ext = readFileSync(join(root, "src", "extension.ts"), "utf8");

const trusted = { trusted: true, flatpak: false, folder: "/work/brake" };
const REMOTES = ["git@forge.example:acme/brake-controller.git"];

/** A row of the change view, shaped as the forge's extension gives it: its tree node, with the change's model inside. */
function changeRow(number: unknown, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    pullRequestModel: {
      number,
      title: "Debounce the brake sensor",
      remote: { host: "forge.example", owner: "acme", repositoryName: "brake-controller" },
      html_url: `https://forge.example/acme/brake-controller/pull/${String(number)}`,
    },
    repository: { rootUri: { scheme: "file", fsPath: "/work/brake" } },
    ...over,
  };
}

/** The plan line of review_findings_open, with what is changed. */
const reviewed = (over: Line = {}): Line => ({ ...planOf("review_findings_open"), ...over });

/** The dry run of the plan: one line to a role, from wb's example whole_plan, with the plan's name and the role's fate. */
function startLines(plan: string, fates: Record<string, string[] | null>): string {
  const text = readFileSync(join(root, "test", "golden", "start", "whole_plan.json"), "utf8").replaceAll("<plan>", plan);
  const out: Line[] = [];
  for (const raw of text.split("\n").filter((l) => l.trim() !== "")) {
    const line: Line = JSON.parse(raw);
    const fate = fates[line.role];
    if (fate === undefined) {
      continue;
    }
    out.push({
      ...line,
      would_start: fate === null,
      blocked: (fate ?? []).map((words) => ({ check: "prompt", refusal: "limit", flag: null, gate: null, words })),
    });
  }
  return out.map((l) => JSON.stringify(l)).join("\n") + "\n";
}

/** wb, made up: `wb status --format json` gives `status`; `wb start <plan> -n --format json` gives `starts`. Each argv is kept. */
function fakeWb(status: { code?: number; stdout: string; stderr?: string }, starts?: { code?: number; stdout: string; stderr?: string }) {
  const ran: string[][] = [];
  const exec: Exec = async (program, args) => {
    assert.equal(program, "wb");
    ran.push(args);
    const pick = args[0] === "status" ? status : args[0] === "start" ? starts : undefined;
    if (!pick) {
      throw new Error(`no such wb in the test: ${args.join(" ")}`);
    }
    return { code: pick.code ?? 0, stdout: pick.stdout, stderr: pick.stderr ?? "" };
  };
  return { exec, ran };
}

function fakeIo(exec: Exec) {
  const log: string[] = [];
  const failed: string[] = [];
  let progress = 0;
  const io: Io = {
    log: (line) => log.push(line),
    fail: (message) => failed.push(message),
    progress: (task) => {
      progress += 1;
      return task();
    },
    exec,
  };
  return { io, log, failed, progress: () => progress };
}

/** The person: the number typed where it is asked, and the plan picked; each question is counted. */
function fakeUi(typed?: string, picked?: string) {
  const asked: (string | undefined)[] = [];
  const offered: string[][] = [];
  const ui: ReviewUi = {
    askChange: async (why) => {
      asked.push(why);
      return typed;
    },
    pickPlan: async (plans) => {
      offered.push([...plans]);
      return picked;
    },
  };
  return { ui, asked, offered };
}

/** The starts typed: role and plan, as the plan's terminal is given them. */
function starter() {
  const started: [string, string][] = [];
  return { start: (role: string, plan: string) => void started.push([role, plan]), started };
}

// ---------------------------------------------------------------------------------------------------------------------
// The table: the change rows of the forge's extension, and how a row is read

test("#123: the first entry with an extension names the context of its change rows, as a when clause's =~ writes it", () => {
  const e = FORGES.find((f) => f.extension)!.extension!;
  assert.ok(e.changeContext.startsWith("/") && e.changeContext.endsWith("/"), e.changeContext);
  assert.notEqual(e.changeContext, e.rowContext);
});

test("#123: a change row gives its number, its folder and its own repository, read from the row's object", () => {
  assert.deepEqual(readChange(changeRow(178)), {
    number: "178",
    folder: "/work/brake",
    repository: { host: "forge.example", path: "acme/brake-controller" },
  });
});

test("#123: a change row that cannot be read reads as nothing, and never throws (deviation 5)", () => {
  const throws = {
    get pullRequestModel(): unknown {
      throw new Error("disposed");
    },
    get repository(): unknown {
      throw new Error("disposed");
    },
  };
  for (const row of [undefined, null, 178, "178", {}, { pullRequestModel: {} }, changeRow("178"), changeRow(-1), changeRow(1.5), throws]) {
    assert.equal(readChange(row).number, undefined, row === throws ? "getters that throw" : JSON.stringify(row));
  }
  assert.equal(readChange(changeRow(178, { repository: { rootUri: { scheme: "vscode-vfs", fsPath: "/work/brake" } } })).folder, undefined);
  assert.equal(readChange(throws).folder, undefined);
  assert.equal(readChange(throws).repository, undefined);
});

// ---------------------------------------------------------------------------------------------------------------------
// What VS Code is given

interface MenuItem {
  command?: string;
  when?: string;
  group?: string;
}
const menu = (name: string): MenuItem[] => pkg.contributes.menus[name] ?? [];
const commandOf = (id: string): { title?: string } | undefined => pkg.contributes.commands.find((c: { command: string }) => c.command === id);
const extensions = FORGES.flatMap((f) => (f.extension ? [f.extension] : []));
const changeRowWhen = (e: { changeView: string; changeContext: string }) =>
  `view == ${e.changeView} && viewItem =~ ${e.changeContext} && watchbill.hasRepository && !watchbill.notSetUp`;

test("#123: Review with wb and Fix with wb are on the change rows of each forge's extension of the table, and only there", () => {
  assert.equal(commandOf("watchbill.reviewWithWb")?.title, "Review with wb");
  assert.equal(commandOf("watchbill.fixWithWb")?.title, "Fix with wb");
  assert.ok(extensions.length > 0);
  for (const e of extensions) {
    const onChanges = menu("view/item/context").filter((m) => m.when === changeRowWhen(e));
    assert.deepEqual(onChanges.map((m) => m.command), ["watchbill.reviewWithWb", "watchbill.fixWithWb"]);
    const elsewhere = menu("view/item/context").filter((m) => (m.when ?? "").includes(`view == ${e.changeView} `) && m.when !== changeRowWhen(e));
    assert.deepEqual(elsewhere, []);
  }
});

test("#123: the two are not in the command palette, and each is registered by the extension", () => {
  for (const id of ["watchbill.reviewWithWb", "watchbill.fixWithWb"]) {
    assert.equal(menu("commandPalette").find((m) => m.command === id)?.when, "false", id);
    assert.ok(new RegExp(`registerCommand\\("${id.replace(".", "\\.")}"`).test(ext), `${id} is not registered in src/extension.ts`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// The plan of a change, from wb's JSON

test("#123: the plan of a change is the one whose changes hold its number, as wb status gives it", () => {
  const status = parseStatus(together([reviewed({ number: "302", changes: [] }), reviewed()]));
  assert.deepEqual(
    plansOfChange(status, "178").map((p) => p.number),
    ["303"],
  );
  assert.deepEqual(plansOfChange(status, "179"), []);
  assert.deepEqual(plansOfChange(parseStatus(together([reviewed({ changes: [178, null, { n: "178" }] })])), "178"), []);
});

// ---------------------------------------------------------------------------------------------------------------------
// Review with wb

test("#123: Review with wb on a plan's change asks wb status, then the dry run, then types wb start reviewer <plan>", async () => {
  const wb = fakeWb({ stdout: together([reviewed()]) }, { code: 1, stdout: startLines("303", { reviewer: null, fixer: ["no findings"] }) });
  const { io, failed, progress } = fakeIo(wb.exec);
  const { ui, asked } = fakeUi();
  const { start, started } = starter();
  await changeRole("reviewer", changeRow(178), ui, trusted, io, REMOTES, start);
  assert.deepEqual(wb.ran, [
    ["status", "--format", "json"],
    ["start", "303", "-n", "--format", "json"],
  ]);
  assert.deepEqual(started, [["reviewer", "303"]]);
  assert.deepEqual(asked, []);
  assert.deepEqual(failed, []);
  assert.equal(progress(), 2);
});

test("#123: on a change of no plan nothing is started, and it says so as a failure, with the line in the Output channel (deviation 2)", async () => {
  const wb = fakeWb({ stdout: together([reviewed()]) });
  const { io, log, failed } = fakeIo(wb.exec);
  const { start, started } = starter();
  await changeRole("reviewer", changeRow(179), fakeUi().ui, trusted, io, REMOTES, start);
  assert.deepEqual(wb.ran, [["status", "--format", "json"]]);
  assert.deepEqual(started, []);
  assert.deepEqual(failed, ["No plan of wb has change 179."]);
  assert.ok(log.includes("No plan of wb has change 179."), JSON.stringify(log));
});

test("#123: where wb would not start the role, nothing is typed, and wb's words are said (deviation 4)", async () => {
  const words = "a reviewer session of plan 303 runs already";
  const wb = fakeWb({ stdout: together([reviewed()]) }, { code: 1, stdout: startLines("303", { reviewer: [words, words] }) });
  const { io, log, failed } = fakeIo(wb.exec);
  const { start, started } = starter();
  await changeRole("reviewer", changeRow(178), fakeUi().ui, trusted, io, REMOTES, start);
  assert.deepEqual(started, []);
  assert.equal(failed.length, 1);
  assert.ok(failed[0].includes(words), failed[0]);
  assert.equal(failed[0].split(words).length, 2, "each of wb's words said once");
  assert.ok(log.some((l) => l.includes(words)), JSON.stringify(log));
});

test("#123: where the dry run gives no line of the role, nothing is typed, and it is said", async () => {
  const wb = fakeWb({ stdout: together([reviewed()]) }, { code: 0, stdout: startLines("303", { coder: null }) });
  const { io, failed } = fakeIo(wb.exec);
  const { start, started } = starter();
  await changeRole("reviewer", changeRow(178), fakeUi().ui, trusted, io, REMOTES, start);
  assert.deepEqual(started, []);
  assert.equal(failed.length, 1);
  assert.match(failed[0], /reviewer/);
});

test("#123: a wb status that fails is said as any failure, and nothing more runs", async () => {
  const wb = fakeWb({ code: 2, stdout: "", stderr: "wb: not set up\n" });
  const { io, log, failed } = fakeIo(wb.exec);
  const { start, started } = starter();
  await changeRole("reviewer", changeRow(178), fakeUi().ui, trusted, io, REMOTES, start);
  assert.deepEqual(wb.ran, [["status", "--format", "json"]]);
  assert.deepEqual(started, []);
  assert.equal(failed.length, 1);
  assert.ok(log.includes("wb: not set up"), JSON.stringify(log));
});

test("#123: in a workspace that is not trusted, nothing runs and nothing is asked", async () => {
  const wb = fakeWb({ stdout: together([reviewed()]) });
  const { io } = fakeIo(wb.exec);
  const { ui, asked } = fakeUi("178");
  const { start, started } = starter();
  await assert.rejects(changeRole("reviewer", changeRow(178), ui, { ...trusted, trusted: false }, io, REMOTES, start));
  assert.deepEqual(wb.ran, []);
  assert.deepEqual(asked, []);
  assert.deepEqual(started, []);
});

// ---------------------------------------------------------------------------------------------------------------------
// Fix with wb

test("#123: Fix with wb where wb names the fixer next types wb start fixer <plan>", async () => {
  const plan = reviewed({ move: "agent", person_move: null, waits_for: { role: "fixer", reason: null, name: null }, needs_person: null });
  const wb = fakeWb({ stdout: together([plan]) }, { code: 1, stdout: startLines("303", { reviewer: ["a review waits for its fixer"], fixer: null }) });
  const { io, failed } = fakeIo(wb.exec);
  const { start, started } = starter();
  await changeRole("fixer", changeRow(178), fakeUi().ui, trusted, io, REMOTES, start);
  assert.deepEqual(started, [["fixer", "303"]]);
  assert.deepEqual(failed, []);
});

test("#123: Fix with wb where wb names another role says what wb names, and runs no dry run (deviation 3)", async () => {
  const wb = fakeWb({ stdout: together([reviewed()]) });
  const { io, failed } = fakeIo(wb.exec);
  const { start, started } = starter();
  await changeRole("fixer", changeRow(178), fakeUi().ui, trusted, io, REMOTES, start);
  assert.deepEqual(wb.ran, [["status", "--format", "json"]]);
  assert.deepEqual(started, []);
  assert.deepEqual(failed, ["wb names person next for plan 303 (needs_person), not the fixer."]);
});

test("#123: Fix with wb on a plan that waits for no role says so", async () => {
  const wb = fakeWb({ stdout: together([reviewed({ waits_for: null })]) });
  const { io, failed } = fakeIo(wb.exec);
  const { start, started } = starter();
  await changeRole("fixer", changeRow(178), fakeUi().ui, trusted, io, REMOTES, start);
  assert.deepEqual(started, []);
  assert.deepEqual(failed, ["wb names no role next for plan 303, so not the fixer."]);
});

// ---------------------------------------------------------------------------------------------------------------------
// A row that cannot be read, or is of another repository (deviation 5)

test("#123: where the row gives no number, the change's number is asked, and the one typed names the plan", async () => {
  const wb = fakeWb({ stdout: together([reviewed()]) }, { code: 1, stdout: startLines("303", { reviewer: null }) });
  const { io } = fakeIo(wb.exec);
  const { ui, asked } = fakeUi(" #178 ");
  const { start, started } = starter();
  await changeRole("reviewer", { something: "else" }, ui, trusted, io, REMOTES, start);
  assert.equal(asked.length, 1);
  assert.equal(asked[0], undefined, "the plain question");
  assert.deepEqual(started, [["reviewer", "303"]]);
});

test("#123: a row of another folder or another repository is not taken: the number is asked, saying why", async () => {
  for (const row of [
    changeRow(178, { repository: { rootUri: { scheme: "file", fsPath: "/work/other" } } }),
    changeRow(178, { pullRequestModel: { number: 178, remote: { host: "forge.example", owner: "other", repositoryName: "x" } } }),
    changeRow(178, { pullRequestModel: { number: 178 } }),
  ]) {
    const wb = fakeWb({ stdout: together([reviewed()]) });
    const { io } = fakeIo(wb.exec);
    const { ui, asked } = fakeUi();
    const { start, started } = starter();
    await changeRole("reviewer", row, ui, trusted, io, REMOTES, start);
    assert.equal(asked.length, 1, JSON.stringify(row));
    assert.ok(typeof asked[0] === "string" && asked[0].length > 0, "it says why");
    assert.deepEqual(wb.ran, [], "closed, nothing runs");
    assert.deepEqual(started, []);
  }
});

test("#123: a number typed that is not one number runs nothing", async () => {
  for (const typed of ["", "abc", "178 179", "$(reboot)"]) {
    const wb = fakeWb({ stdout: together([reviewed()]) });
    const { io } = fakeIo(wb.exec);
    const { start, started } = starter();
    await changeRole("reviewer", undefined, fakeUi(typed).ui, trusted, io, REMOTES, start);
    assert.deepEqual(wb.ran, [], typed);
    assert.deepEqual(started, []);
  }
});

test("#123: where several plans hold the change, the person picks one; closed, nothing starts", async () => {
  const other = reviewed({ number: "304", branch: "plan-304-work" });
  for (const picked of ["304", undefined, "999"]) {
    const wb = fakeWb({ stdout: together([reviewed(), other]) }, { code: 1, stdout: startLines(picked ?? "x", { reviewer: null }) });
    const { io } = fakeIo(wb.exec);
    const { ui, offered } = fakeUi(undefined, picked);
    const { start, started } = starter();
    await changeRole("reviewer", changeRow(178), ui, trusted, io, REMOTES, start);
    assert.deepEqual(offered, [["303", "304"]]);
    assert.deepEqual(started, picked === "304" ? [["reviewer", "304"]] : [], String(picked));
  }
});

test("#123: every command line run is in the Output channel, by the one module that runs wb", async () => {
  const lines: string[] = [];
  setCommandLog((l) => lines.push(l));
  try {
    const wb = fakeWb({ stdout: together([reviewed()]) }, { code: 1, stdout: startLines("303", { reviewer: null }) });
    const { io } = fakeIo(wb.exec);
    await changeRole("reviewer", changeRow(178), fakeUi().ui, trusted, io, REMOTES, starter().start);
  } finally {
    setCommandLog(undefined);
  }
  assert.deepEqual(lines, [logLine(["status", "--format", "json"]), logLine(["start", "303", "-n", "--format", "json"])]);
});
