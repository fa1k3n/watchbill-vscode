import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";
import { buildPanel, Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { type El, page, type Page } from "./page";

// #114, on the page (#66: its script run against a made-up page): the card's ▶ is a split button, as VS Code's own. The
// main part starts waits_for.role, as before; the ▾ beside it asks the extension for the roles, and only then: the page
// posts { type: "roles", number }, the extension runs the dry run and posts back { type: "roles", number, items }, the
// items of `roleMenu`. The page draws them as a menu: the next first and marked, a role wb refuses greyed with wb's
// words as its hover. Picking one posts { type: "start", number, role }; the extension types it in the job's terminal.

const PLAN = "brake-controller";
const KEPT = "a view of plan brake-controller is kept with work not taken back";

/** The plan of brake-controller after a review with a must: the fixer is next, no session runs. */
const reviewed = (): Line => ({
  ...planOf("in_the_flow"),
  number: PLAN,
  branch: `issue-${PLAN}`,
  stage: "reviewed",
  waits_for: { role: "fixer", reason: null, name: null },
});

const panelOf = (plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 0);
const reading = (plans: Line[]) => ({ state: "shown", panel: panelOf(plans), watch: [] });

/** The items as the extension posts them for the plan after a review: fixer next, coder refused. */
const ITEMS = [
  { role: "fixer", label: "Start fixer", next: true, refused: null, command: `wb start fixer ${PLAN}` },
  { role: "planner", label: "Start planner", next: false, refused: null, command: `wb start planner ${PLAN}` },
  { role: "coder", label: "Start coder", next: false, refused: KEPT, command: `wb start coder ${PLAN}` },
  { role: "reviewer", label: "Start reviewer", next: false, refused: null, command: `wb start reviewer ${PLAN}` },
];

function shown(plans: Line[] = [reviewed()]): Page {
  const p = page();
  p.post(reading(plans));
  return p;
}

const split = (p: Page, number: string): El => {
  const b = p.row(number).querySelector(".roles");
  assert.ok(b, `the row ${number} has no ▾`);
  return b;
};
const asked = (p: Page) => p.sent.filter((m) => m.type === "roles");
/** The ▾ is opened, and the extension answers with these items. */
function opened(items: unknown[] = ITEMS): Page {
  const p = shown();
  p.click(split(p, PLAN));
  p.post({ type: "roles", number: PLAN, items });
  return p;
}
const menuItems = (p: Page): El[] => p.$(".rolemenu").querySelectorAll("button");

test("#114: a card whose step is a start has the ▶ and, beside it, a ▾ that opens a menu; one whose step is no start has none", () => {
  const p = shown();
  const row = p.row(PLAN);
  const play = row.querySelector(".play");
  assert.ok(play, "the main part stays");
  const more = split(p, PLAN);
  assert.equal(more.tag, "button");
  assert.equal(more.attrs["aria-haspopup"], "menu");
  assert.equal(more.parent, play!.parent, "the two parts stand together");
  // A card whose step is no start (an answer, an acceptance) has no ▾.
  const q = shown([reviewed(), planOf("waiting_on_a_person"), planOf("plan_to_accept")]);
  assert.ok(q.row(PLAN).querySelector(".roles"));
  assert.equal(q.row("176").querySelector(".roles"), null);
  assert.equal(q.row("184").querySelector(".roles"), null);
});

// A guard: it passes before the change, and keeps the main part as it was.
test("#114: the main part still starts the next role, as before", () => {
  const p = shown();
  const play = p.row(PLAN).querySelector(".play")!;
  assert.equal(play.attrs["aria-label"], "Start fixer");
  p.click(play);
  assert.deepEqual(p.sent.filter((m) => m.type === "act"), [{ type: "act", number: PLAN }]);
});


test("#114: a reading asks for no roles: the dry run is run only when the ▾ opens", () => {
  const p = shown();
  p.post(reading([reviewed()]));
  p.post(reading([reviewed(), planOf("running")]));
  assert.deepEqual(asked(p), []);
  p.click(split(p, PLAN));
  assert.deepEqual(asked(p), [{ type: "roles", number: PLAN }]);
});

test("#114: opening the ▾ neither selects the row nor starts anything", () => {
  const p = shown();
  p.click(split(p, PLAN));
  assert.deepEqual(p.sent.filter((m) => m.type === "act" || m.type === "start" || m.type === "select"), []);
});

test("#114: the menu lists the items in the order the extension gives, each by its words, the next first and marked", () => {
  const p = opened();
  const items = menuItems(p);
  assert.equal(items.length, 4);
  assert.ok(items[0].textContent.includes("Start fixer"), items[0].textContent);
  assert.ok(items[1].textContent.includes("Start planner"));
  assert.ok(items[2].textContent.includes("Start coder"));
  assert.ok(items[3].textContent.includes("Start reviewer"));
  assert.ok(items[0].classes().includes("next"), "the next is marked");
  assert.ok(items.slice(1).every((i) => !i.classes().includes("next")));
});

test("#114: a role wb refuses is greyed and cannot be picked, yet stays in the menu's keys, with wb's words as its hover and its description", () => {
  const p = opened();
  const coder = menuItems(p)[2];
  // As VS Code's menus: a greyed item is still reached and read, so it is not `disabled`, which would take it out.
  assert.equal(coder.disabled, false);
  assert.equal(coder.attrs["aria-disabled"], "true");
  assert.ok(coder.classes().includes("refused"));
  assert.equal(coder.title, KEPT);
  const why = coder.attrs["aria-describedby"];
  assert.ok(why, "the item names its description");
  const described = p.$$("*").find((e) => e.id === why);
  assert.ok(described, `nothing on the page has the id ${why}`);
  assert.equal(described.textContent, KEPT);
  p.click(coder);
  assert.deepEqual(p.sent.filter((m) => m.type === "start"), []);
  assert.equal(p.$$(".rolemenu").filter((m) => !m.hidden).length, 1, "a click on a greyed item leaves the menu open");
  for (const i of [0, 1, 3]) {
    assert.equal(menuItems(p)[i].attrs["aria-disabled"], undefined);
    assert.equal(menuItems(p)[i].attrs["aria-describedby"], undefined);
  }
});

const focused = (p: Page): El => p.doc.activeElement;
const roleOf = (e: El): string | undefined => e.dataset.role;

test("#114: the menu opens with its first item focused, and the arrows move over every item, a greyed one too, round the ends", () => {
  const p = opened();
  assert.equal(roleOf(focused(p)), "fixer");
  p.key(focused(p), "ArrowDown");
  p.key(focused(p), "ArrowDown");
  assert.equal(roleOf(focused(p)), "coder", "the greyed coder is reached");
  p.key(focused(p), "ArrowDown");
  p.key(focused(p), "ArrowDown");
  assert.equal(roleOf(focused(p)), "fixer", "down from the last is the first");
  p.key(focused(p), "ArrowUp");
  assert.equal(roleOf(focused(p)), "reviewer", "up from the first is the last");
});

test("#114: Home and End move to the first and the last item, as in VS Code's menus", () => {
  const p = opened();
  p.key(focused(p), "End");
  assert.equal(roleOf(focused(p)), "reviewer");
  p.key(focused(p), "Home");
  assert.equal(roleOf(focused(p)), "fixer");
});

test("#114: Enter on a greyed item does nothing and leaves the menu open; Enter on another picks it", () => {
  const p = opened();
  p.key(focused(p), "End");
  p.key(focused(p), "ArrowUp");
  assert.equal(roleOf(focused(p)), "coder");
  p.key(focused(p), "Enter");
  assert.deepEqual(p.sent.filter((m) => m.type === "start"), []);
  assert.equal(p.$$(".rolemenu").filter((m) => !m.hidden).length, 1);
  p.key(focused(p), "ArrowDown");
  p.key(focused(p), "Enter");
  assert.deepEqual(p.sent.filter((m) => m.type === "start"), [{ type: "start", number: PLAN, role: "reviewer" }]);
});

test("#114: where wb refuses every role, the menu is still reached by the keys, and Escape closes it back to the ▾", () => {
  const p = opened(ITEMS.map((i) => ({ ...i, refused: KEPT })));
  assert.equal(roleOf(focused(p)), "fixer");
  p.key(focused(p), "ArrowDown");
  assert.equal(roleOf(focused(p)), "planner");
  p.key(focused(p), "Escape");
  assert.equal(p.$$(".rolemenu").filter((m) => !m.hidden).length, 0);
  assert.equal(focused(p), split(p, PLAN));
});

test("#114: Escape on the ▾ while wb is asked closes it: its answer then draws nothing, and the focus stays on the ▾", () => {
  const p = shown();
  p.click(split(p, PLAN));
  split(p, PLAN).focus();
  assert.equal(split(p, PLAN).attrs["aria-expanded"], "true", "the menu is open while wb is asked (#130)");
  p.key(split(p, PLAN), "Escape");
  p.post({ type: "roles", number: PLAN, items: ITEMS });
  assert.equal(p.$$(".rolemenu").filter((m) => !m.hidden).length, 0);
  assert.equal(focused(p), split(p, PLAN));
});

test("#114: a reading that comes while the menu is open keeps it open, with the focus on the item it was on", () => {
  const p = opened();
  p.key(focused(p), "ArrowDown");
  p.key(focused(p), "ArrowDown");
  assert.equal(roleOf(focused(p)), "coder");
  p.post(reading([reviewed(), planOf("running")]));
  assert.equal(p.$$(".rolemenu").filter((m) => !m.hidden).length, 1);
  assert.equal(roleOf(focused(p)), "coder");
  assert.ok(p.$(".rolemenu").contains(focused(p)));
});

test("#114: the ▶ and the ▾ are parted by a line, as VS Code's split buttons", () => {
  const html = panelHtml("n", "x:");
  assert.match(html, /\.roles::before \{[^}]*width: 1px;[^}]*background: var\(--vscode-button-separator/);
});

test("#114: picking a role asks the extension to start it on that plan, and closes the menu", () => {
  const p = opened();
  p.click(menuItems(p)[3]);
  assert.deepEqual(p.sent.filter((m) => m.type === "start"), [{ type: "start", number: PLAN, role: "reviewer" }]);
  assert.equal(p.$$(".rolemenu").filter((m) => !m.hidden).length, 0);
});

test("#114: on a host with a launcher the menu says Enqueue, as the extension words it", () => {
  const items = ITEMS.map((i) => ({ ...i, label: i.label.replace("Start", "Enqueue") }));
  const p = opened(items);
  for (const b of menuItems(p)) {
    assert.ok(b.textContent.includes("Enqueue"), b.textContent);
    assert.ok(!b.textContent.includes("Start"), b.textContent);
  }
});

test("#114: an answer for another plan, or for a ▾ not opened, draws no menu", () => {
  const p = shown([reviewed(), planOf("in_the_flow")]);
  p.post({ type: "roles", number: PLAN, items: ITEMS });
  assert.equal(p.$$(".rolemenu").filter((m) => !m.hidden).length, 0);
  p.click(split(p, "183"));
  p.post({ type: "roles", number: PLAN, items: ITEMS });
  // The ▾ that is open still says that wb is asked (#130).
  assert.equal(menuItems(p).length, 0);
});

test("#114: Escape closes the menu and starts nothing", () => {
  const p = opened();
  p.key(menuItems(p)[0], "Escape");
  assert.equal(p.$$(".rolemenu").filter((m) => !m.hidden).length, 0);
  assert.deepEqual(p.sent.filter((m) => m.type === "start"), []);
});
