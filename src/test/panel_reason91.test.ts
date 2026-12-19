import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel, Panel, statusBar } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #91: a plan whose move is the person's and whose waits_for.reason is a word the extension does not know is a row of
// Waiting for you (#108; "Your move" before it), counted in Needs you, that says the word as wb wrote it, with the icon of a person and no action. The
// plans are built from wb's example files with a made-up word in waits_for.reason, as no example holds one yet; the
// words of each new reason come with the issue of that reason.

const WORD = "a_reason_not_known";

const panelOf = (plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 0);
const rowsOf = (panel: Panel) => panel.groups.flatMap((g) => g.rows);
const groupOfRow = (panel: Panel, number: string) => panel.groups.find((g) => g.rows.some((r) => r.number === number))?.key;

/** A plan to look at, as wb will write one for a reason of its own: waits_for {role: person, reason: <word>, name: null}. */
const lookFor = (reason: string, number = "91"): Line => ({
  ...planOf("named_by_its_job"),
  number,
  waits_for: { role: "person", reason, name: null },
});

/** A plan whose person_move is waits, waiting for a reason of its own. */
const waitsFor = (reason: string, number = "92"): Line => ({
  ...planOf("waits"),
  number,
  waits_for: { role: "person", reason, name: null },
});

test("a plan to look at that waits for a reason the extension does not know is a row of Plans that needs you, by that word", () => {
  const panel = panelOf([lookFor(WORD)]);
  const rows = rowsOf(panel);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(groupOfRow(panel, "91"), "plans");
  assert.equal(row.category, "needs_you");
  assert.equal(row.says, `Needs you: ${WORD}`);
  assert.equal(row.icon, "person");
  assert.equal(row.action, null);
});

test("a plan that waits, for a reason the extension does not know, is a row of Plans that needs you, by that word", () => {
  const panel = panelOf([waitsFor(WORD)]);
  const rows = rowsOf(panel);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(groupOfRow(panel, "92"), "plans");
  assert.equal(row.category, "needs_you");
  assert.equal(row.says, `Needs you: ${WORD}`);
  assert.equal(row.icon, "person");
  assert.equal(row.action, null);
});

test("a plan waiting for a reason the extension does not know is counted in Needs you", () => {
  const panel = panelOf([lookFor(WORD), waitsFor(WORD)]);
  assert.equal(panel.strip.find((s) => s.key === "needs_you")?.count, 2);
});

test("the status bar names a plan waiting for a reason the extension does not know by its number and the word", () => {
  const bar = statusBar(panelOf([lookFor(WORD)]));
  assert.deepEqual(bar.reasons, [`91 ${WORD}`]);
  assert.equal(bar.text, "wb: 1 needs you");
  assert.equal(bar.attention, true);
});

test("the status bar names a plan that waits, for a reason the extension does not know, by its number and the word", () => {
  const bar = statusBar(panelOf([waitsFor(WORD)]));
  assert.deepEqual(bar.reasons, [`92 ${WORD}`]);
  assert.equal(bar.text, "wb: 1 needs you");
});

test("plans waiting for a reason the extension does not know sit beside known ones, and every plan is shown", () => {
  const known = [
    "waiting_on_a_person",
    "plan_to_accept",
    "needs_person_no_question",
    "waits",
    "in_the_flow",
    "running",
    "named_by_its_job",
    "not_read",
  ].map((name) => planOf(name));
  const plans = [...known, lookFor(WORD), waitsFor(WORD), { ...planOf("in_the_flow"), number: "93", waits_for: { role: "coder", reason: WORD, name: null } }];
  const panel = panelOf(plans);
  const rows = rowsOf(panel);
  assert.equal(rows.length, plans.length);
  assert.deepEqual(
    rows.map((r) => r.number).sort(),
    plans.map((p) => p.number as string).sort(),
  );
  const unknown = rows.filter((r) => r.number === "91" || r.number === "92");
  assert.deepEqual(
    unknown.map((r) => [r.number, r.category, r.says]).sort(),
    [
      ["91", "needs_you", `Needs you: ${WORD}`],
      ["92", "needs_you", `Needs you: ${WORD}`],
    ],
  );
});

// A guard: it passes before the change, and keeps an agent's move with a reason not known from throwing or hiding.
test("an agent's move that waits for a reason the extension does not know does not throw and is shown under In the flow (#159; Plans of #126, Ready to start of #108 before)", () => {
  const plan: Line = { ...planOf("in_the_flow"), waits_for: { role: "coder", reason: WORD, name: null } };
  let panel: Panel | undefined;
  assert.doesNotThrow(() => {
    panel = panelOf([plan]);
    statusBar(panel);
  });
  const rows = rowsOf(panel!);
  assert.equal(rows.length, 1);
  assert.equal(groupOfRow(panel!, plan.number), "in_the_flow");
});

// A guard: it passes before the change, and keeps a whole status with a reason not known from throwing.
test("a status whose plans wait for a reason the extension does not know is read and built without throwing", () => {
  const text = together([lookFor(WORD), waitsFor(WORD)]);
  assert.doesNotThrow(() => statusBar(buildPanel(parseStatus(text), 0)));
});

// f3 of the review of PR #96: an empty reason is no reason. The row is as the person_move gives it with a null reason.
test("a plan whose reason is empty is the row its person_move gives, as with no reason", () => {
  for (const plan of [lookFor, waitsFor]) {
    const [empty] = rowsOf(panelOf([plan("")]));
    const [none] = rowsOf(panelOf([{ ...plan(""), waits_for: { role: "person", reason: null, name: null } }]));
    assert.deepEqual(
      [empty.category, empty.says, empty.icon, empty.action, empty.reason],
      [none.category, none.says, none.icon, none.action, none.reason],
    );
    assert.notEqual(empty.says, "Needs you: ");
  }
});

test("the status bar names no plan by an empty reason", () => {
  const bar = statusBar(panelOf([lookFor("")]));
  assert.deepEqual(bar.reasons, ["91 look at it"]);
});
