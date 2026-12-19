import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { openRoles } from "../panel/commands";
import { buildPanel, Panel, Row } from "../panel/model";
import { Exec, Io } from "../wb/run";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { page, type Page } from "./page";

// #158: a card that waits for the person's answer (`person_move` waits, `waits_for.reason` answer) said "Waits for
// answer <plan>.q14", the plan's hash in it, with nothing to click (the owner, 2026-12-19: "just strange"). It names the
// question in people's words, the last part of `waits_for.name`, and never a hash. It shows "?", `wb answer <plan>` in a
// terminal, whether or not `questions` lists the question. Where `answered` holds the question, the answer is in, and the
// card offers ▷ for the round that folds it in. `wb status` names no role for that round (`waits_for.role` is person),
// so the ▷ opens the card's menu of roles, from `wb start <plan> -n --format json`, as the ▾ of #114, none marked next
// (q1 of the issue: the owner is asked; this is the recommended option). Where `waits_for.role` names a role, ▷ starts it.
//
// wb's status/waits.json is plan 56, whose answer is in: `answered` holds 56.coder.q3. The plan in 823's state, whose
// answer is not in and whose number is a hash, is built from it, as no example holds one.

const HASH = "a5e76ebd5b83629ac648765abde6e61023ac7eed";
const trusted = { trusted: true, flatpak: false, folder: "/work/brake" };

/** A plan in 823's state: named by its hash, waiting for the answer to q14, which `questions` does not list. */
const hashed = (): Line => ({
  ...planOf("waits"),
  number: HASH,
  name: "823-every-stop-where",
  waits_for: { role: "person", reason: "answer", name: `${HASH}.q14` },
  questions: [],
  answered: [],
});

/** Plan 56 before its answer is in. */
const unanswered = (): Line => ({ ...planOf("waits"), answered: [] });

const panelOf = (plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 0);
const rowOf = (plan: Line): Row => {
  const found = panelOf([plan]).groups.flatMap((g) => g.rows).find((r) => r.number === plan.number);
  assert.ok(found, `no row for ${plan.number}`);
  return found;
};

// The words of the card

test("#158: the card of a plan in 823's state names the question, q14, and no hash, on line 2 and in the chip", () => {
  const r = rowOf(hashed());
  assert.equal(r.says, "Waits for your answer to q14");
  assert.equal(r.said, "Waits for your answer to q14");
  assert.equal(r.chip.text, "Answer q14");
  for (const words of [r.says, r.said, r.chip.text]) {
    assert.ok(!words.includes(HASH.slice(0, 7)), `a hash in "${words}"`);
  }
});

test("#158: a card whose answer is not in shows ?, wb answer <plan> in a terminal, though questions does not list it", () => {
  const r = rowOf(hashed());
  assert.deepEqual(r.action, { kind: "answer" });
  assert.equal(r.foldOut.next, `wb answer ${HASH}`);
  assert.equal(r.step, `Answer q14 (wb answer ${HASH.slice(0, 7)}…)`);
  const plain = rowOf(unanswered());
  assert.equal(plain.says, "Waits for your answer to q3");
  assert.deepEqual(plain.action, { kind: "answer" });
  assert.equal(plain.step, "Answer q3 (wb answer 56)");
});

test("#158: a wb older than answered is read as no answer in: the card shows ?", () => {
  const plan = unanswered();
  delete plan.answered;
  const r = rowOf(plan);
  assert.equal(r.says, "Waits for your answer to q3");
  assert.deepEqual(r.action, { kind: "answer" });
});

test("#158: where waits_for.name has no last part after a dot, the card says Waits for your answer, and still shows ?", () => {
  for (const name of [null, HASH, `${HASH}.`, ""]) {
    const r = rowOf({ ...hashed(), waits_for: { role: "person", reason: "answer", name } });
    assert.equal(r.says, "Waits for your answer", String(name));
    assert.equal(r.chip.text, "Answer", String(name));
    assert.deepEqual(r.action, { kind: "answer" });
  }
});

test("#158: a card whose answer is in says so, by the question, and offers ▷ that opens the menu of roles", () => {
  const r = rowOf(planOf("waits"));
  assert.equal(r.says, "Your answer to q3 is in");
  assert.equal(r.chip.text, "Your answer to q3 is in");
  assert.deepEqual(r.action, { kind: "roles" });
  // It runs no command itself: the role is picked from wb's dry run.
  assert.equal(r.foldOut.next, null);
  // The hover says the answer is in, then what the ▶ asks, as on a card that waits for a person (#157): it does not say
  // which role folds the answer in.
  assert.equal(r.step, "Your answer to q3 is in. Choose the role to start");
  const h = rowOf({ ...hashed(), answered: [`${HASH}.q14`] });
  assert.equal(h.says, "Your answer to q14 is in");
  assert.deepEqual(h.action, { kind: "roles" });
  assert.equal(h.step, "Your answer to q14 is in. Choose the role to start");
  assert.ok(!h.step!.includes(HASH.slice(0, 7)), h.step!);
});

test("#158: where waits_for names a role for the round, the ▷ of a card whose answer is in starts it", () => {
  const r = rowOf({ ...planOf("waits"), waits_for: { role: "coder", reason: "answer", name: "56.coder.q3" } });
  assert.equal(r.says, "Your answer to q3 is in");
  assert.deepEqual(r.action, { kind: "start", role: "coder" });
  assert.equal(r.foldOut.next, "wb start coder 56");
});

// The extension's side of the ▷

function ioOf(stdout: string) {
  const runs: string[][] = [];
  const io: Io = {
    log: () => {},
    fail: () => {},
    progress: (task) => task(),
    exec: (async (_program, args) => {
      runs.push(args);
      return { code: 1, stdout, stderr: "" };
    }) as Exec,
  };
  return { io, runs };
}
const WHOLE = readFileSync(join(__dirname, "..", "..", "test", "golden", "start", "whole_plan.json"), "utf8").replaceAll("<plan>", "56");

test("#158: the ▷ of a card whose answer is in runs the dry run and gives every role, none marked next", async () => {
  const { io, runs } = ioOf(WHOLE);
  const answer = await openRoles(panelOf([planOf("waits")]), "56", () => trusted, io, new Set());
  assert.deepEqual(runs, [["start", "56", "-n", "--format", "json"]]);
  assert.equal(answer?.line, null);
  assert.deepEqual(answer?.items.map((i) => i.role), ["planner", "tester", "coder", "reviewer", "fixer", "officer"]);
  assert.ok(answer?.items.every((i) => !i.next));
});

// On the page

const reading = (plans: Line[]) => ({ state: "shown", panel: panelOf(plans), watch: [] });
function shown(plans: Line[]): Page {
  const p = page();
  p.post(reading(plans));
  return p;
}
const ITEMS = [
  { role: "planner", label: "Start planner", next: false, refused: null, command: "wb start planner 56" },
  { role: "coder", label: "Start coder", next: false, refused: null, command: "wb start coder 56" },
];

test("#158: on the page, the card in 823's state shows the question and ?, and no hash", () => {
  const p = shown([hashed()]);
  const row = p.row(HASH);
  assert.equal(row.querySelector(".says")!.textContent, "Waits for your answer to q14");
  const q = row.querySelector(".question");
  assert.ok(q, "the card has ?");
  assert.equal(q!.attrs["aria-label"], "Answer q14");
  p.click(q!);
  assert.deepEqual(p.sent.filter((m) => m.type === "act"), [{ type: "act", number: HASH }]);
});

test("#158: on the page, the ▷ of a card whose answer is in opens the menu of roles, as the ▾ does, and starts none itself", () => {
  const p = shown([planOf("waits")]);
  const row = p.row("56");
  assert.equal(row.querySelector(".says")!.textContent, "Your answer to q3 is in");
  assert.equal(row.querySelector(".question"), null);
  assert.equal(row.querySelector(".roles"), null, "the ▷ is the menu's button: no ▾ beside it");
  const play = row.querySelector(".play");
  assert.ok(play, "the card has ▷");
  assert.equal(play!.attrs["aria-label"], "Choose a role to start");
  assert.equal(play!.attrs["aria-haspopup"], "menu");
  assert.equal(play!.attrs["aria-expanded"], "false");
  assert.equal(play!.title, "Your answer to q3 is in. Choose the role to start");
  p.click(play!);
  assert.deepEqual(p.sent.filter((m) => m.type === "roles"), [{ type: "roles", number: "56" }]);
  assert.deepEqual(p.sent.filter((m) => m.type === "act"), []);
  assert.equal(p.row("56").querySelector(".play")!.attrs["aria-expanded"], "true");
  p.post({ type: "roles", number: "56", items: ITEMS });
  const items = p.$(".rolemenu").querySelectorAll("button");
  assert.deepEqual(items.map((b) => b.dataset.role), ["planner", "coder"]);
  p.click(items[1]);
  assert.deepEqual(p.sent.filter((m) => m.type === "start"), [{ type: "start", number: "56", role: "coder" }]);
  assert.equal(p.$$(".rolemenu").filter((m) => !m.hidden).length, 0);
});

test("#158: on the page, a click on the ▷ of an open menu closes it, as the ▾ does", () => {
  const p = shown([planOf("waits")]);
  p.click(p.row("56").querySelector(".play")!);
  p.click(p.row("56").querySelector(".play")!);
  assert.equal(p.$$(".rolemenu").filter((m) => !m.hidden).length, 0);
  assert.equal(p.sent.filter((m) => m.type === "roles").length, 1);
});

test("#158: the card's context says its action is roles, and the gear's menu has Choose a role to start… on such a card alone", () => {
  const context = JSON.parse(shown([planOf("waits")]).row("56").dataset.vscodeContext) as { action: string };
  assert.equal(context.action, "roles");
  const root = join(__dirname, "..", "..");
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const command = pkg.contributes.commands.find((c: { command: string }) => c.command === "watchbill.pickRole");
  assert.equal(command?.title, "Choose a role to start…", "the gear's item is named as the ▶ it stands for (#75; the third look at PR #162, f9)");
  const menu = pkg.contributes.menus["webview/context"].find((m: { command: string }) => m.command === "watchbill.pickRole");
  assert.equal(menu?.when, "webviewId == 'watchbill.panel' && webviewSection == 'job' && action == 'roles'");
  const palette = pkg.contributes.menus.commandPalette.find((m: { command: string }) => m.command === "watchbill.pickRole");
  assert.equal(palette?.when, "false");
  const ext = readFileSync(join(root, "src", "extension.ts"), "utf8");
  assert.ok(ext.includes(`registerCommand("watchbill.pickRole", (context?: { job?: unknown }) => panel.pickRole(context?.job))`));
  // The view tells the page to open the menu, on a card of the reading shown whose step is the menu of roles alone.
  const view = readFileSync(join(root, "src", "panel", "view.ts"), "utf8");
  const body = /\n {2}pickRole\(job: unknown\): void \{([\s\S]*?)\n {2}\}/.exec(view)?.[1] ?? "";
  assert.ok(body.includes('row?.action?.kind === "roles"'), body);
  assert.ok(body.includes('type: "openRoles"'), body);
});

test("#158: Choose a role to start… of the gear's menu opens the card's menu of roles on the page, as its ▷ does", () => {
  const p = shown([planOf("waits")]);
  p.post({ type: "openRoles", number: "56" });
  assert.deepEqual(p.sent.filter((m) => m.type === "roles"), [{ type: "roles", number: "56" }]);
  assert.equal(p.row("56").querySelector(".play")!.attrs["aria-expanded"], "true");
  // A card whose step is no menu of roles opens none.
  const q = shown([hashed()]);
  q.post({ type: "openRoles", number: HASH });
  assert.deepEqual(q.sent.filter((m) => m.type === "roles"), []);
});

test("#158 with #157: Choose a role to start… of the gear's menu opens the menu of a card that waits for a person too", () => {
  const p = shown([{ ...planOf("waits"), number: "57", move: "person", person_move: "needs_person", waits_for: { role: "person", reason: "needs_person", name: null }, needs_person: { role: "coder", round: 1 } }]);
  assert.deepEqual(JSON.parse(p.row("57").dataset.vscodeContext).action, "roles");
  p.post({ type: "openRoles", number: "57" });
  assert.deepEqual(p.sent.filter((m) => m.type === "roles"), [{ type: "roles", number: "57" }]);
  assert.equal(p.row("57").querySelector(".play")!.attrs["aria-expanded"], "true");
});
