import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";
import { argsOf } from "../panel/commands";
import { buildPanel, type Row } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { type El, page, type Page } from "./page";

// #106: a card's next step is started by the icon on its row, whose tooltip names the step in words and the command;
// the command in the fold-out is text, to read or copy, and no link.

const HASH = "edf57dd3fb0cbaa4c1d2e3f405162738495a6b7c";
const panelOf = (plans: Line[]) => buildPanel(parseStatus(together(plans)), 0);
const rowOf = (plan: Line): Row => panelOf([plan]).groups.flatMap((g) => g.rows)[0];
function shown(plan: Line, open = false): Page {
  const p = page({ folded: [], open: open ? [rowOf(plan).number] : [] });
  p.post({ state: "shown", panel: panelOf([plan]), watch: [] });
  return p;
}
const button = (p: Page): El => p.$(".row").querySelector(".question, .play, .check")!;
const named = (number: string): Line => ({ ...planOf("in_the_flow"), number });

const KINDS = [
  { file: "in_the_flow", title: /^Start the coder \(wb start coder 183\)$/, label: /^Start coder$/ },
  { file: "plan_to_accept", title: /^Accept the plan \(wb accept 184\)$/, label: /^Accept$/ },
  { file: "waiting_on_a_person", title: /^Answer \d+ questions? \(wb answer 176\)$/, label: /^Answer \d+ questions?$/ },
];

for (const k of KINDS) {
  test(`#106: the tooltip of the button of ${k.file} names the step in words and its command; its name stays`, () => {
    const b = button(shown(planOf(k.file)));
    assert.match(b.title, k.title);
    assert.match(b.attrs["aria-label"], k.label);
  });
}

test("#106: a plan named by a long hash is cut to 7 digits in the tooltip alone; the command is whole in the fold-out", () => {
  const p = shown(named(HASH), true);
  assert.equal(button(p).title, "Start the coder (wb start coder edf57dd…)");
  assert.equal(p.$(".out .next").textContent, `wb start coder ${HASH}`);
});

test("#106: a name that is no hash, and a hash of 7 digits, are whole in the tooltip", () => {
  for (const number of ["42-debounce-of-the-wheel-speed", "edf57dd"]) {
    assert.equal(button(shown(named(number))).title, `Start the coder (wb start coder ${number})`);
  }
});

test("#106: the command in the tooltip is the one the action runs", () => {
  for (const { file } of KINDS) {
    const row = rowOf(planOf(file));
    const command = ["wb", ...argsOf(row.number, row.action!)].join(" ");
    assert.ok(row.step?.endsWith(`(${command})`), `${row.step} names ${command}`);
    assert.equal(row.foldOut.next, command);
  }
  assert.equal(rowOf(planOf("running")).step, null, "no action, no tooltip");
});

test("#106: Next is text in the fold-out, in place and on hover: no link, no tab stop, and a click on it runs nothing", () => {
  const open = shown(planOf("plan_to_accept"), true);
  const hover = shown(planOf("plan_to_accept"));
  hover.hover(hover.$(".row"));
  hover.advance(500);
  for (const [where, p] of [["in place", open], ["on hover", hover]] as const) {
    const next = p.$(".out .next");
    assert.equal(next.textContent, "wb accept 184", where);
    assert.equal(next.tag, "span", where);
    assert.equal(next.href, "", where);
    assert.equal(next.onclick, undefined, where);
    assert.equal(next.tabIndex, -1, where);
    assert.equal(next.dataset.keep, undefined, where);
    p.click(next);
    assert.deepEqual(p.sent.filter((m) => m.type === "act"), [], where);
    assert.equal(p.$$(".out a").length, 0, where);
  }
});

test("#106: no rule gives Next a link's look", () => {
  const html = panelHtml("n", "x:");
  assert.doesNotMatch(html, /--vscode-textLink/);
  assert.doesNotMatch(html, /\.next:hover|\.next:focus-visible|\.out\.inplace \.next/);
});

test("#106: a click on Next marks the whole command, also where a hash is cut with an ellipsis, never a part of it", () => {
  const rule = /\n {2}\.out \.next \{([^}]*)\}/.exec(panelHtml("n", "x:"))![1];
  assert.match(rule, /(?:^|[ ;])user-select: all;/);
});

test("#106: text marked in the fold-out stays marked: the click that ends the marking draws nothing again", () => {
  const p = shown(planOf("plan_to_accept"), true);
  const head = p.$(".out .head");
  p.window.selected = true;
  p.click(head);
  assert.ok(p.$(".out .head") === head, "the same element is still drawn");
  assert.equal(p.$$(".selected").length, 0);
  assert.deepEqual(p.sent.filter((m) => m.type !== "ready"), []);
});

// Guards: they pass before the change.
test("#106: with no text marked, a click in the fold-out selects the row, as before", () => {
  const p = shown(planOf("plan_to_accept"), true);
  p.click(p.$(".out .head"));
  assert.equal(p.$$(".selected").length, 1);
});

test("#106: a click on the row itself selects it, whatever is marked", () => {
  const p = shown(planOf("plan_to_accept"), true);
  p.window.selected = true;
  p.click(p.$(".row .title"));
  assert.equal(p.$$(".selected").length, 1);
});
