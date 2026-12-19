import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { page, type Page } from "./page";

// #157, on the page (#66: its script run against a made-up page): a card that waits for a person has ▶ and its ▾, as a
// card whose next is a round does. Where a role is named (needs_person.role), the main part posts { type: "act" }, as on
// any other card. Where none is, the main part opens the menu of roles, as the ▾ does: it asks the extension for them.

const NEEDS = "827-view-builds";
const LOOK = "826-round-whose-work";

const needsCoder = (): Line => ({ ...planOf("needs_person_no_question"), number: NEEDS, branch: `issue-${NEEDS}` });
const lookNoRole = (): Line => ({ ...planOf("no_file"), number: LOOK, waits_for: { role: "person", reason: "look", name: null } });

function shown(): Page {
  const p = page();
  p.post({ state: "shown", panel: buildPanel(parseStatus(together([needsCoder(), lookNoRole()])), 0), watch: [] });
  return p;
}

test("#157: a card whose session needs a person has ▶ and its ▾; ▶ starts the role, as on any other card", () => {
  const p = shown();
  const row = p.row(NEEDS);
  const play = row.querySelector(".play");
  assert.ok(play, "the card has ▶");
  assert.equal(play!.attrs["aria-label"], "Start coder");
  assert.match(play!.title, /^Needs you: coder, round 1\. A person acts, then starts a round\. Start the coder \(wb start coder 827-view-builds\)$/);
  const more = row.querySelector(".roles");
  assert.ok(more, "the card has ▾");
  assert.equal(more!.parent, play!.parent, "the two parts stand together");
  p.click(play!);
  assert.deepEqual(p.sent.filter((m) => m.type === "act"), [{ type: "act", number: NEEDS }]);
});

test("#157: a card to look at with no role named has ▶ and its ▾; ▶ opens the menu of roles and starts nothing", () => {
  const p = shown();
  const row = p.row(LOOK);
  const play = row.querySelector(".play");
  assert.ok(play, "the card has ▶");
  assert.equal(play!.attrs["aria-label"], "Choose a role to start");
  assert.equal(play!.attrs["aria-haspopup"], "menu");
  assert.ok(row.querySelector(".roles"), "the card has ▾");
  p.click(play!);
  assert.deepEqual(p.sent.filter((m) => m.type === "act"), [], "nothing is started");
  assert.deepEqual(p.sent.filter((m) => m.type === "roles"), [{ type: "roles", number: LOOK }]);
  assert.equal(p.$(".rolemenu").hidden, false, "the menu opens");
  // The extension answers; picking a role posts it, as from the ▾.
  p.post({ type: "roles", number: LOOK, items: [{ role: "planner", label: "Start planner", next: false, refused: null, command: `wb start planner ${LOOK}` }], line: null });
  const items = p.$(".rolemenu").querySelectorAll("button");
  assert.equal(items.length, 1);
  assert.equal(items[0].querySelector(".mark"), null, "no role is marked next");
  p.click(items[0]);
  assert.deepEqual(p.sent.filter((m) => m.type === "start"), [{ type: "start", number: LOOK, role: "planner" }]);
});
