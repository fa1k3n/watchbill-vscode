import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { panelHtml } from "../panel/html";
import { argsOf } from "../panel/commands";
import { buildPanel, commandOf, type Command, type Row } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { type El, page, type Page } from "./page";

// #106: a card's next step is started by the icon on its row, whose tooltip names the step in words and the command;
// the command in the fold-out is text, to read, with an icon that copies it, and no link.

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
    const command = ["wb", ...argsOf(row.number, row.action as Command)].join(" ");
    assert.ok(row.step?.endsWith(`(${command})`), `${row.step} names ${command}`);
    assert.equal(row.foldOut.next, command);
  }
  assert.equal(rowOf(planOf("running")).step, null, "no action, no tooltip");
});

test("#106: Next is text in the fold-out, in place and on hover: no link, no tab stop of its own, and a click on it runs nothing", () => {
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

// The review of PR #136, f1 and f2: a copy icon copies the command, and the fold-out holds back no click.

const copyOf = (p: Page): El => {
  const copy = p.$(".out .next").querySelector(".copy");
  assert.ok(copy, "the copy icon follows the command");
  return copy!;
};

test("#106 f2: right after the command is the copy icon the plan has (#103), held to its last word", () => {
  const p = shown({ ...planOf("plan_to_accept"), jobs: [{ name: "debounce", hash: HASH }] }, true);
  const copy = copyOf(p);
  assert.equal(copy.attrs.role, "button");
  assert.equal(copy.attrs["aria-label"], "Copy command");
  assert.equal(copy.title, "Copy command");
  assert.equal(copy.tabIndex, 0);
  const drawn = (e: El) => e.querySelectorAll("path").map((x) => x.attrs.d).join("");
  assert.equal(drawn(copy), drawn(p.$$(".out .copy").find((c) => c.title === "Copy plan")!));
  // One unit with the last word, so that the icon never starts a line, and follows a hash cut with an ellipsis.
  assert.ok(copy.parent!.classes().includes("unit"));
  assert.deepEqual(copy.parent!.children.map((c) => c.textContent), ["184", ""]);
  assert.equal(p.$(".out .next").textContent, "wb accept 184", "the text reads as the command");
});

test("#106 f2: a click, Enter or Space on the copy icon sends the row's number and the command shown, and no more", () => {
  const p = shown(named(HASH), true);
  const copy = copyOf(p);
  const message = { type: "copyCommand", number: HASH, shown: `wb start coder ${HASH}` };
  const ev = p.click(copy);
  assert.equal(ev.stopped, true, "the click does not also select the row");
  p.key(copy, "a");
  p.key(copy, "Tab");
  p.key(copy, "Enter");
  p.key(copy, " ");
  assert.deepEqual(p.sent.filter((m) => m.type !== "ready"), [message, message, message]);
});

test("#106 f2: the copy icon is in the hover too, and a row with no next step has none", () => {
  const p = shown(planOf("plan_to_accept"));
  p.hover(p.$(".row"));
  p.advance(500);
  assert.ok(copyOf(p));
  assert.equal(shown(planOf("running"), true).$$(".out .next").length, 0);
});

test("#106 f2: the extension takes the command from its last reading, and none where it is no longer the one shown", () => {
  const panel = panelOf([planOf("in_the_flow"), planOf("running")]);
  assert.equal(commandOf(panel, "183", "wb start coder 183"), "wb start coder 183");
  // The plan moved on since the page was drawn: another role, another step, or none.
  assert.equal(commandOf(panel, "183", "wb start tester 183"), null);
  assert.equal(commandOf(panel, "183", "wb accept 183"), null);
  assert.equal(commandOf(panel, rowOf(planOf("running")).number, "wb start coder 3"), null);
  assert.equal(commandOf(panel, "999", "wb start coder 183"), null);
  for (const bad of [undefined, null, "", "wb", 3, ["wb start coder 183"]]) {
    assert.equal(commandOf(panel, "183", bad), null, String(bad));
  }
  for (const bad of [undefined, null, 183]) assert.equal(commandOf(panel, bad, "wb start coder 183"), null, String(bad));
});

test("#106 f2: the extension writes the command to the clipboard, and the status bar says Copied for two seconds", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  assert.match(view, /m\.type === "copyCommand"/);
  assert.match(view, /this\.copyCommand\(m\.number, m\.shown\)/);
  assert.match(view, /commandOf\(this\.loaded\.panel, number, shown\)/);
  assert.match(view, /vscode\.env\.clipboard\.writeText\(command\)/);
  assert.match(view, /vscode\.window\.setStatusBarMessage\("Copied the command", 2000\)/);
});

test("#106 f1: a click in the fold-out closes the funnel's menu and selects the row, also where text is marked", () => {
  for (const marked of [false, true]) {
    for (const at of [".out .head", ".out .next"]) {
      const p = shown(planOf("plan_to_accept"), true);
      p.click(p.$(".search").querySelectorAll(".icon").at(-1)!);
      assert.equal(p.$$(".menu").length, 1, "the funnel's menu is open");
      p.window.selected = marked;
      p.click(p.$(at));
      assert.equal(p.$$(".menu").length, 0, `${at}, marked: ${marked}`);
      assert.equal(p.$$(".selected").length, 1, `${at}, marked: ${marked}`);
    }
  }
});

test("#106 f1: the page marks no text by itself", () => {
  assert.doesNotMatch(panelHtml("n", "x:"), /user-select|getSelection/);
});
