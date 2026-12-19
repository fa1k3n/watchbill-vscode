import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { type El, page, type Page } from "./page";

// #157, on the page (#66: its script run against a made-up page): a card that waits for a person has one ▶ that opens
// the menu of roles, as the ▾ of a card whose next is a round does. It has nothing to split, so it is a single dropdown
// button, as VS Code's, with no ▾ (the first look at PR #160, f5). It starts nothing: it asks the extension for the roles.

const NEEDS = "822-doctor-finds-main";
const LOOK = "826-round-whose-work";
const NEXT = "39-watchdog";

const needsTester = (): Line => ({ ...planOf("needs_person_no_question"), number: NEEDS, needs_person: { role: "tester", round: 1 } });
const lookNoRole = (): Line => ({ ...planOf("no_file"), number: LOOK, waits_for: { role: "person", reason: "look", name: null } });
const nextCoder = (): Line => ({ ...planOf("in_the_flow"), number: NEXT });

function shown(): Page {
  const p = page();
  p.post({ state: "shown", panel: buildPanel(parseStatus(together([needsTester(), lookNoRole(), nextCoder()])), 0), watch: [] });
  return p;
}

const button = (p: Page, number: string): El => {
  const b = p.row(number).querySelector(".play");
  assert.ok(b, `the row ${number} has no ▶`);
  return b;
};
const ITEMS = [
  { role: "planner", label: "Start planner", next: false, refused: null, command: `wb start planner ${NEEDS}` },
  { role: "coder", label: "Start coder", next: false, refused: null, command: `wb start coder ${NEEDS}` },
];

test("#157: a card that waits for a person has one ▶ named Choose a role to start, and no ▾ (f5)", () => {
  const p = shown();
  for (const number of [NEEDS, LOOK]) {
    const b = button(p, number);
    assert.equal(b.attrs["aria-label"], "Choose a role to start");
    assert.equal(b.attrs["aria-haspopup"], "menu");
    assert.equal(b.attrs["aria-expanded"], "false");
    assert.equal(p.row(number).querySelector(".roles"), null, `${number} has no ▾`);
  }
  assert.equal(button(p, NEEDS).title, "Needs you: tester, round 1. Choose the role to start");
  // A card whose next is a round keeps its split button.
  assert.ok(p.row(NEXT).querySelector(".roles"));
});

test("#157: its ▶ opens the menu under itself, starts nothing, and keeps the focus, with aria-expanded true", () => {
  const p = shown();
  p.click(button(p, NEEDS));
  assert.deepEqual(p.sent.filter((m) => m.type === "act"), [], "nothing is started");
  assert.deepEqual(p.sent.filter((m) => m.type === "roles"), [{ type: "roles", number: NEEDS }]);
  assert.equal(p.$(".rolemenu").hidden, false, "the menu opens");
  assert.equal(button(p, NEEDS).attrs["aria-expanded"], "true");
  assert.equal(p.doc.activeElement, button(p, NEEDS));
});

test("#157: Escape closes the menu, gives the focus back to its ▶, and sets aria-expanded false; a second click closes it too", () => {
  const p = shown();
  p.click(button(p, NEEDS));
  p.post({ type: "roles", number: NEEDS, items: ITEMS, line: null });
  p.key(p.doc.activeElement as El, "Escape");
  assert.equal(p.$(".rolemenu").hidden, true);
  assert.equal(p.doc.activeElement, button(p, NEEDS));
  assert.equal(button(p, NEEDS).attrs["aria-expanded"], "false");
  p.click(button(p, LOOK));
  assert.equal(p.$(".rolemenu").hidden, false);
  p.click(button(p, LOOK));
  assert.equal(p.$(".rolemenu").hidden, true);
  assert.equal(button(p, LOOK).attrs["aria-expanded"], "false");
});

test("#157: the menu marks no role next, and a role picked from it is posted, as from the ▾", () => {
  const p = shown();
  p.click(button(p, NEEDS));
  p.post({ type: "roles", number: NEEDS, items: ITEMS, line: null });
  const items = p.$(".rolemenu").querySelectorAll("button");
  assert.equal(items.length, 2);
  assert.equal(items.filter((i) => i.querySelector(".mark")).length, 0, "no role is marked next");
  p.click(items[1]);
  assert.deepEqual(p.sent.filter((m) => m.type === "start"), [{ type: "start", number: NEEDS, role: "coder" }]);
  assert.equal(p.$(".rolemenu").hidden, true);
});
