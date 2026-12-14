import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { buildPanel, type Panel, type Row } from "../panel/model";
import { addJob, TakeUi } from "../panel/takein";
import { Io } from "../wb/run";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { page } from "./page";

// #126, the review of PR #129: a done card offers no action, "Add a job…" included (f1); its state icon is VS Code's
// codicon pass, the mark of what is passed or completed (f2); the fold-out says the same stage as line 3 (f4).

const root = join(__dirname, "..", "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const panelOf = (plans: Line[], showDone = true): Panel => buildPanel(parseStatus(together(plans)), 0, { showDone });
const rowOf = (plan: Line): Row => panelOf([plan]).groups.flatMap((g) => g.rows).find((r) => r.number === plan.number)!;

// f1

test("#126 (f1): a done card's row says so to VS Code's menu, and an open card's does not", () => {
  const p = page();
  p.post({ state: "shown", panel: panelOf([planOf("done"), planOf("in_the_flow")]), watch: [] });
  assert.equal(JSON.parse(p.row("9").dataset.vscodeContext).done, true);
  assert.equal(JSON.parse(p.row("183").dataset.vscodeContext).done, false);
});

test("#126 (f1): Add a job… is not in the menu of a done card", () => {
  const item = pkg.contributes.menus["webview/context"].find((m: { command: string }) => m.command === "watchbill.addJob");
  assert.equal(item.when, "webviewId == 'watchbill.panel' && webviewSection == 'job' && !done");
});

test("#126 (f1): Add a job… on a done plan runs nothing and asks nothing", async () => {
  const asked: string[] = [];
  const ui = new Proxy({}, { get: (_t, key) => (...args: unknown[]) => (asked.push(String(key)), key === "selection" ? undefined : Promise.resolve(args.length ? undefined : "issue")) }) as unknown as TakeUi;
  const runs: string[][] = [];
  const io: Io = { log: () => {}, fail: () => {}, progress: (task) => task(), exec: async (_p, args) => (runs.push(args), { code: 0, stdout: "", stderr: "" }) };
  const tracker = { version: async () => "0.14.0", word: async () => "github" } as unknown as Parameters<typeof addJob>[5];
  await addJob(ui, { trusted: true, flatpak: false, folder: "/work/brake" }, io, panelOf([planOf("done"), planOf("in_the_flow")]), "9", tracker);
  assert.deepEqual(runs, []);
  assert.deepEqual(asked, []);
});

// f2

test("#126 (f2): a done card's state icon is VS Code's codicon pass", () => {
  assert.equal(rowOf(planOf("done")).icon, "done");
  const p = page();
  p.post({ state: "shown", panel: panelOf([planOf("done")]), watch: [] });
  const path = p.row("9").querySelector(".state")!.querySelector("path")!;
  assert.ok(path.attrs.d.startsWith("M10.6484 5.64648C10.8434 5.45148"), path.attrs.d.slice(0, 40));
});

// f4

test("#126 (f4): the fold-out says the stage in the same words as line 3", () => {
  for (const name of ["running", "in_the_flow", "plan_to_accept", "no_file", "no_next_role", "done"]) {
    const r = rowOf(planOf(name));
    assert.equal(r.foldOut.stage, r.stage, name);
  }
  assert.equal(rowOf(planOf("running")).foldOut.stage, "Built");
  assert.equal(rowOf(planOf("no_file")).foldOut.stage, "Not planned");
  assert.equal(rowOf(planOf("done")).foldOut.stage, "Done");
  assert.equal(rowOf(planOf("not_read")).foldOut.stage, null);
});

// A guard: it passes before the change, and holds what f4 keeps.
test("#126 (f4): what the letters say stays as before", () => {
  assert.equal(rowOf(planOf("running")).foldOut.meaning, "built, running");
});
