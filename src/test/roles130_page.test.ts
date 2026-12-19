import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";
import { buildPanel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { type El, page, type Page } from "./page";

// #130, on the page: a click on the ▾ opens its menu at once, with a line that wb is asked, since the dry run of every
// role may take many seconds (over 20 on the build server). The roles take the line's place when they come; a failure
// is said in one line there, never nothing; and a refused role shows wb's reason under its name.

const PLAN = "brake-controller";
const KEPT = "a view of plan brake-controller is kept with work not taken back";
const tested = (): Line => ({
  ...planOf("in_the_flow"),
  number: PLAN,
  branch: `issue-${PLAN}`,
  stage: "tested",
  waits_for: { role: "coder", reason: null, name: null },
});
const reading = (plans: Line[]) => ({ state: "shown", panel: buildPanel(parseStatus(together(plans)), 0), watch: [] });
const ITEMS = [
  { role: "coder", label: "Start coder", next: true, refused: null, command: `wb start coder ${PLAN}` },
  { role: "planner", label: "Start planner", next: false, refused: null, command: `wb start planner ${PLAN}` },
  { role: "tester", label: "Start tester", next: false, refused: KEPT, command: `wb start tester ${PLAN}` },
];

const split = (p: Page, number = PLAN): El => p.row(number).querySelector(".roles")!;
const menu = (p: Page): El => p.$(".rolemenu");
const items = (p: Page): El[] => menu(p).querySelectorAll("button");
function clicked(plans: Line[] = [tested()]): Page {
  const p = page();
  p.post(reading(plans));
  p.click(split(p));
  return p;
}
const answer = (p: Page, more: object) => p.post({ type: "roles", number: PLAN, items: [], line: null, ...more });

test("#130 done when: a click on the ▾ of a tested card, whose next role is the coder, opens the menu with the coder in it", () => {
  const p = clicked();
  assert.equal(menu(p).hidden, false, "open at the click");
  answer(p, { items: ITEMS });
  assert.equal(menu(p).hidden, false);
  assert.ok(items(p)[0].textContent.includes("Start coder"));
  assert.equal(menu(p).attrs.role, "menu");
  assert.ok(!menu(p).textContent.includes("Asking wb"), "the roles take the line's place");
  assert.equal(p.doc.activeElement, items(p)[0]);
});

test("#130: at the click the menu says that wb is asked, read as a status, with the focus on the ▾", () => {
  const p = clicked();
  assert.equal(menu(p).textContent, "Asking wb…");
  assert.equal(menu(p).attrs.role, "status");
  assert.equal(split(p).attrs["aria-expanded"], "true");
  assert.equal(p.doc.activeElement, split(p));
});

test("#130: a second click, a click outside, Escape and Tab each close the menu while wb is asked, and the late answer draws nothing", () => {
  const ways: [string, (p: Page) => void][] = [
    ["a second click", (p) => p.click(split(p))],
    ["a click on the list", (p) => p.click(p.$(".list"))],
    // These stop their click, so the document hears it only on its way down.
    ["a click on the fold-out icon", (p) => p.click(p.row(PLAN).querySelector(".chevron")!)],
    ["a click on the gear", (p) => p.click(p.row(PLAN).querySelector(".gear")!)],
    ["Escape", (p) => p.key(split(p), "Escape")],
    ["Tab", (p) => p.key(split(p), "Tab")],
  ];
  for (const [name, way] of ways) {
    const p = clicked();
    way(p);
    assert.equal(menu(p).hidden, true, name);
    assert.equal(split(p).attrs["aria-expanded"], "false", name);
    answer(p, { items: ITEMS });
    answer(p, { line: "wb start -n failed." });
    assert.equal(menu(p).hidden, true, name);
  }
});

test("#130: a dry run that failed is said in one line in the menu, as text, and Escape closes it back to the ▾", () => {
  const p = clicked();
  const line = "wb start -n failed. <b>no</b>";
  answer(p, { line });
  assert.equal(menu(p).hidden, false);
  assert.equal(menu(p).textContent, line);
  assert.equal(menu(p).querySelector("b"), null);
  assert.equal(menu(p).attrs.role, "status");
  assert.equal(p.doc.activeElement, split(p));
  p.key(split(p), "Escape");
  assert.equal(menu(p).hidden, true);
  assert.equal(p.doc.activeElement, split(p));
});

test("#130: an answer with neither a role nor a line still says something", () => {
  const p = clicked();
  p.post({ type: "roles", number: PLAN });
  assert.equal(menu(p).hidden, false);
  assert.equal(menu(p).textContent, "wb gave no role for this plan.");
});

test("#130: a reading that comes while wb is asked, or after a failure, keeps the menu and its line", () => {
  const p = clicked();
  p.post(reading([tested(), planOf("running")]));
  assert.equal(menu(p).hidden, false);
  assert.equal(menu(p).textContent, "Asking wb…");
  assert.equal(p.doc.activeElement, split(p));
  answer(p, { line: "wb start -n failed." });
  p.post(reading([tested()]));
  assert.equal(menu(p).textContent, "wb start -n failed.");
});

test("#130: opening another card's ▾ asks for that one, and the first one's answer does not take its place", () => {
  const p = clicked([tested(), planOf("in_the_flow")]);
  p.click(split(p, "183"));
  answer(p, { items: ITEMS });
  assert.equal(menu(p).textContent, "Asking wb…");
  assert.equal(split(p).attrs["aria-expanded"], "false");
  assert.equal(split(p, "183").attrs["aria-expanded"], "true");
});

test("#130: a refused role shows wb's reason under its name, and is named by the role alone", () => {
  const p = clicked();
  answer(p, { items: ITEMS });
  const tester = items(p)[2];
  const why = tester.querySelector(".why");
  assert.ok(why, "the reason is drawn");
  assert.equal(why.hidden, false);
  assert.equal(why.textContent, KEPT);
  assert.equal(tester.attrs["aria-describedby"], why.id);
  assert.equal(tester.attrs["aria-label"], "Start tester");
  assert.equal(items(p)[0].attrs["aria-label"], "Start coder, next");
  assert.equal(items(p)[0].querySelector(".why"), null);
  // On a line of its own, wrapped in the menu's width, each of wb's refusals kept apart.
  assert.match(panelHtml("n", "x:"), /\.rolemenu \.why \{[^}]*flex-basis: 100%;[^}]*white-space: pre-line;[^}]*overflow-wrap: anywhere;/);
});

test("#130: a menu that fits neither under the ▾ nor over it stays within the page", () => {
  const p = clicked();
  p.window.innerHeight = 200;
  menu(p).layoutHeight = 180;
  // The ▾ of the made-up page ends at 60.
  answer(p, { items: ITEMS });
  assert.equal(menu(p).style.top, "12px");
});

test("#130: the menu's right edge is the ▾'s, and it keeps clear of the page's left edge", () => {
  const p = clicked();
  menu(p).rect = { ...menu(p).rect, width: 200 };
  // The ▾ of the made-up page ends at 300.
  answer(p, { items: ITEMS });
  assert.equal(menu(p).style.left, "100px");
  assert.equal(menu(p).style.maxWidth, "292px");
});

// The first review of PR #131. f1: the wait is long, and the person goes back to the editor meanwhile.

const STATES: [string, (p: Page) => void][] = [
  ["while wb is asked", () => {}],
  ["with its items", (p) => answer(p, { items: ITEMS })],
  ["with a failure's line", (p) => answer(p, { line: "wb start -n failed." })],
];

test("#130 f1: the menu closes when the window loses the focus, in every state, and the focus is not taken back", () => {
  for (const [name, come] of STATES) {
    const p = clicked();
    come(p);
    assert.equal(menu(p).hidden, false, name);
    p.blur();
    assert.equal(menu(p).hidden, true, name);
    assert.equal(split(p).attrs["aria-expanded"], "false", name);
    assert.equal(p.doc.hasFocus(), false, name);
    answer(p, { items: ITEMS });
    assert.equal(menu(p).hidden, true, `${name}: a late answer draws nothing`);
    assert.equal(p.doc.hasFocus(), false, `${name}: a late answer takes no focus`);
  }
});

test("#130 f1: a ▾ opened again after the window lost the focus draws the answer of the dry run that still ran", () => {
  const p = clicked();
  p.blur();
  p.click(split(p));
  assert.equal(menu(p).textContent, "Asking wb…");
  answer(p, { items: ITEMS });
  assert.equal(p.doc.activeElement, items(p)[0]);
});

test("#130 f1: an answer moves the focus only from the ▾, and only where the window has it", () => {
  // The window lost the focus and the page was not told: the roles are drawn, and the keyboard stays where it is.
  const p = clicked();
  p.doc.windowFocused = false;
  p.doc.focused = null;
  answer(p, { items: ITEMS });
  assert.equal(p.doc.hasFocus(), false);
  // The focus moved on within the page.
  const q = clicked();
  q.$("input").focus();
  answer(q, { items: ITEMS });
  assert.equal(q.doc.activeElement, q.$("input"));
  // Lost to the body, as when the row is drawn again: the menu takes it.
  const r = clicked();
  r.doc.focused = null;
  answer(r, { items: ITEMS });
  assert.equal(r.doc.activeElement, items(r)[0]);
});

test("#130 f2: a scroll of the page closes the menu in every state, as VS Code's menus", () => {
  for (const [name, come] of STATES) {
    const p = clicked();
    come(p);
    p.doc.scrollingElement.scrollTop = 100;
    p.scroll();
    assert.equal(menu(p).hidden, true, name);
    assert.equal(split(p).attrs["aria-expanded"], "false", name);
  }
});

test("#130 f2: a scroll inside the menu, and the one a redraw puts back, leave it open", () => {
  const p = page();
  p.post(reading([tested()]));
  p.doc.scrollingElement.scrollTop = 60;
  p.click(split(p));
  p.scroll();
  assert.equal(menu(p).hidden, false, "the redraw of the click");
  p.post(reading([tested(), planOf("running")]));
  p.scroll();
  assert.equal(menu(p).hidden, false, "the redraw of a reading");
  answer(p, { items: ITEMS });
  p.scroll();
  menu(p).scrollTop = 30;
  p.scroll(menu(p));
  assert.equal(menu(p).hidden, false, "a scroll of the menu's own");
});

// f3: after a move the view posts null until the other repository is read.
test("#130 f3: a move to another repository closes the menu, which is not left at Asking wb…", () => {
  const p = clicked();
  p.post(null);
  assert.equal(menu(p).hidden, true);
  p.post(reading([tested()]));
  assert.equal(menu(p).hidden, true);
  assert.equal(split(p).attrs["aria-expanded"], "false");
});
