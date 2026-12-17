import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel, formatWait, type Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";
import { type El, NOW_SECONDS, page, type Page } from "./page";

// #66: the behaviour of the page, checked by running its script against a made-up page (page.ts), not by matching its
// source text. Each test names what it does as a person would: post a reading, press a key, click, move the pointer.

// The card says a time as the person's clock has it; the tests read it on UTC's.
process.env.TZ = "UTC";

const panelOf = (names: string[]): Panel => buildPanel(parseStatus(together(names.map(planOf))), 0);
const reading = (names: string[], extra: Record<string, unknown> = {}) => ({
  state: "shown",
  panel: panelOf(names),
  watch: [],
  ...extra,
});

/** A page that has been given a reading of these examples. */
function shown(names: string[], saved?: unknown): Page {
  const p = page(saved);
  p.post(reading(names));
  return p;
}

const ACCEPT = "184";
const RUNNING = "3";
const ANSWER = "176";
const START = "183";
const NOT_READ = "7";
const list = (p: Page) => p.$(".list");
const has = (e: El, cls: string) => e.classes().includes(cls);
const chevron = (p: Page, number: string) => p.row(number).querySelector(".chevron")!;
const peek = (p: Page) => p.$(".peek");
/** The pointer comes onto the row and rests there for half a second. */
const rest = (p: Page, number: string) => {
  p.hover(p.row(number));
  p.advance(500);
};

// The list as a tree

test("the list is a tree: group headers are treeitems of level 1, rows of level 2, and no listbox is left", () => {
  const p = shown(["plan_to_accept", "not_read"]);
  assert.equal(list(p).attrs.role, "tree");
  for (const head of p.$$(".fold")) {
    assert.equal(head.attrs.role, "treeitem");
    assert.equal(head.attrs["aria-level"], "1");
  }
  assert.equal(p.$$(".fold").length, 2);
  for (const row of p.$$(".row")) {
    assert.equal(row.attrs.role, "treeitem");
    assert.equal(row.attrs["aria-level"], "2");
  }
  assert.equal(p.$$(".row").length, 2);
  assert.deepEqual(
    p.$$("*").filter((e) => e.attrs.role === "listbox" || e.attrs.role === "option"),
    [],
  );
});

test("a row's treeitem says whether it is folded out, and the chevron keeps its own name", () => {
  const p = shown(["plan_to_accept"]);
  assert.equal(p.row(ACCEPT).attrs["aria-expanded"], "false");
  assert.equal(chevron(p, ACCEPT).attrs["aria-label"], "Fold out 184");
  p.click(chevron(p, ACCEPT));
  assert.equal(p.row(ACCEPT).attrs["aria-expanded"], "true");
  assert.equal(chevron(p, ACCEPT).attrs["aria-label"], "Fold in 184");
  assert.equal(chevron(p, ACCEPT).attrs["aria-expanded"], "true");
});

test("the fold-out icon is the codicon chevron-down folded and chevron-up open, in a button at the end of line 1", () => {
  const p = shown(["plan_to_accept"]);
  const path = () => chevron(p, ACCEPT).querySelector("path")!.attrs.d!;
  assert.equal(chevron(p, ACCEPT).tag, "button");
  assert.equal(chevron(p, ACCEPT).parent, p.row(ACCEPT).querySelector(".line1"));
  assert.equal(p.row(ACCEPT).querySelector(".line1")!.children.at(-1), chevron(p, ACCEPT));
  const down = path();
  p.click(chevron(p, ACCEPT));
  assert.notEqual(path(), down);
  p.click(chevron(p, ACCEPT));
  assert.equal(path(), down);
});

test("the tree names the selected row as its active one, and names none once the selection is cleared", () => {
  const p = shown(["plan_to_accept", "running"]);
  assert.equal(list(p).attrs["aria-activedescendant"], undefined);
  p.click(p.row(RUNNING));
  assert.equal(list(p).attrs["aria-activedescendant"], p.row(RUNNING).id);
  assert.equal(p.row(RUNNING).id, "row-3");
  p.key(list(p), "Escape");
  assert.equal(list(p).attrs["aria-activedescendant"], undefined);
});

// Selecting and the keys

test("a click selects that row alone, and a click on the row does not fold it out", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.click(p.row(ACCEPT));
  p.click(p.row(RUNNING));
  assert.ok(has(p.row(RUNNING), "selected"));
  assert.ok(!has(p.row(ACCEPT), "selected"));
  assert.ok(!has(p.row(RUNNING), "open"));
  assert.equal(p.row(RUNNING).attrs["aria-selected"], "true");
  assert.equal(p.row(ACCEPT).attrs["aria-selected"], "false");
  assert.equal(p.doc.activeElement, list(p), "the focus stays on the tree");
});

test("only a click on the fold-out icon folds a row out, and the selection stays where it was", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.click(p.row(ACCEPT));
  p.click(chevron(p, RUNNING));
  assert.ok(has(p.row(RUNNING), "open"));
  assert.ok(has(p.row(ACCEPT), "selected"));
  assert.ok(!has(p.row(RUNNING), "selected"));
});

test("the arrow keys move the selection from the first row, and stop at the ends", () => {
  const p = shown(["plan_to_accept", "running", "waiting_on_a_person"]);
  const order = p.$$(".row").map((r) => r.dataset.number!);
  const selected = () => p.$$(".row").filter((r) => has(r, "selected")).map((r) => r.dataset.number);
  p.key(list(p), "ArrowDown");
  assert.deepEqual(selected(), [order[0]]);
  p.key(list(p), "ArrowDown");
  assert.deepEqual(selected(), [order[1]]);
  p.key(list(p), "ArrowDown");
  p.key(list(p), "ArrowDown");
  assert.deepEqual(selected(), [order[2]], "the last row holds");
  p.key(list(p), "ArrowUp");
  assert.deepEqual(selected(), [order[1]]);
  p.key(list(p), "ArrowUp");
  p.key(list(p), "ArrowUp");
  assert.deepEqual(selected(), [order[0]], "the first row holds");
});

test("the selected row is kept in view, and a key pressed anywhere but on the tree does nothing", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.key(p.$("input"), "ArrowDown");
  p.key(chevron(p, ACCEPT), "ArrowDown");
  assert.equal(p.$$(".selected").length, 0);
  p.key(list(p), "ArrowDown");
  assert.equal(p.$(".row.selected").scrolledIntoView, 1);
});

test("Right or Enter folds the selected row out, Left folds it in; any number may be open", () => {
  for (const out of ["ArrowRight", "Enter"]) {
    const p = shown(["plan_to_accept", "running"]);
    p.click(p.row(ACCEPT));
    p.key(list(p), out);
    assert.ok(has(p.row(ACCEPT), "open"), out);
    p.click(p.row(RUNNING));
    p.key(list(p), out);
    assert.ok(has(p.row(ACCEPT), "open") && has(p.row(RUNNING), "open"), `${out}: both stay open`);
    p.key(list(p), "ArrowLeft");
    assert.ok(has(p.row(ACCEPT), "open") && !has(p.row(RUNNING), "open"), `${out}: Left folds the selected one in`);
  }
});

test("Right, Enter and Left do nothing with no row selected", () => {
  const p = shown(["plan_to_accept"]);
  for (const k of ["ArrowRight", "Enter", "ArrowLeft"]) {
    const ev = p.key(list(p), k);
    assert.equal(ev.defaultPrevented, false, k);
  }
  assert.equal(p.$$(".open").length, 0);
});

test("Escape with the focus on the list clears the selection, and the arrows then start again from the top", () => {
  const p = shown(["plan_to_accept", "running"]);
  const order = p.$$(".row").map((r) => r.dataset.number);
  p.key(list(p), "ArrowDown");
  p.key(list(p), "ArrowDown");
  assert.ok(has(p.row(order[1]!), "selected"));
  p.key(list(p), "Escape");
  assert.equal(p.$$(".selected").length, 0);
  p.key(list(p), "ArrowDown");
  assert.ok(has(p.row(order[0]!), "selected"), "from the first row");
});

test("a click on the empty area clears the selection; a click on a row, a header or a control does not", () => {
  const p = shown(["plan_to_accept", "running", "not_read"]);
  p.click(p.row(ACCEPT));
  p.click(p.$$(".fold")[1]!);
  p.click(p.$$(".fold")[1]!);
  assert.ok(has(p.row(ACCEPT), "selected"), "a group header");
  p.click(p.$("input"));
  assert.ok(has(p.row(ACCEPT), "selected"), "the filter box");
  p.click(p.row(RUNNING).querySelector(".gear")!);
  assert.ok(has(p.row(ACCEPT), "selected"), "a control: the row that was selected stays");
  assert.ok(!has(p.row(RUNNING), "selected"), "a control: its own row is not selected");
  p.click(p.$(".search"));
  assert.ok(has(p.row(ACCEPT), "selected"), "the frame of the filter box: the row that was selected stays");
  p.click(p.row(ACCEPT));
  p.hover(p.row(RUNNING));
  p.advance(500);
  p.click(p.$(".peek"));
  assert.ok(has(p.row(ACCEPT), "selected"), "the hover fold-out, which lies outside the rows");
  p.click(list(p));
  assert.equal(p.$$(".selected").length, 0, "the empty area");
});

test("the selection is never kept: the state holds the folded groups and the rows folded out, and nothing else", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.click(p.row(ACCEPT));
  p.type("acc");
  p.click(chevron(p, ACCEPT));
  assert.ok(p.states.length > 0);
  for (const s of p.states) assert.deepEqual(Object.keys(s).sort(), ["folded", "open"]);
  assert.deepEqual(p.states.at(-1), { folded: [], open: [ACCEPT] });
});

test("the selection is not read back: a state that holds `selected` selects no row", () => {
  const p = shown(["plan_to_accept", "running"], { folded: [], open: [], selected: ACCEPT });
  assert.equal(p.$$(".selected").length, 0);
  assert.equal(list(p).attrs["aria-activedescendant"] ?? null, null);
});

// The gear's menu

test("the gear raises a contextmenu from itself, after the row's own data names its job", () => {
  const p = shown(["plan_to_accept"]);
  const gear = p.row(ACCEPT).querySelector(".gear")!;
  assert.deepEqual(JSON.parse(p.row(ACCEPT).dataset.vscodeContext!), {
    webviewSection: "job",
    job: ACCEPT,
    action: "accept",
    done: false,
    preventDefaultContextMenuItems: true,
  });
  assert.equal(gear.attrs["aria-label"], "Manage 184");
  p.click(gear);
  assert.equal(p.menus.length, 1);
  assert.equal(p.menus[0]!.target, gear);
  assert.equal(p.$$(".selected").length, 0, "opening the menu does not select the row");
});

test("Shift+F10 or the Menu key on the tree, with a row selected, opens the same menu as that row's gear", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.click(p.row(RUNNING));
  const ev = p.contextmenu(list(p));
  assert.equal(ev.defaultPrevented, true);
  assert.equal(ev.stopped, true, "the key's own event goes no further");
  assert.equal(p.menus.length, 1, "the one the page raised from the gear");
  assert.equal(p.menus[0]!.target, p.row(RUNNING).querySelector(".gear"));
});

test("the contextmenu on the tree with no row selected opens nothing, and one from a gear is left alone", () => {
  const p = shown(["plan_to_accept"]);
  const ev = p.contextmenu(list(p));
  assert.equal(ev.defaultPrevented, false);
  assert.equal(p.menus.length, 1, "only the event itself");
  p.contextmenu(p.row(ACCEPT).querySelector(".gear")!);
  assert.equal(p.menus.length, 2, "the page raised nothing more");
});

test("opening the menu closes the hover fold-out", () => {
  const p = shown(["plan_to_accept"]);
  rest(p, ACCEPT);
  assert.equal(peek(p).hidden, false);
  p.click(p.row(ACCEPT).querySelector(".gear")!);
  assert.equal(peek(p).hidden, true);
});

// The person's action

test("the action icon on a row posts the row's number and nothing else, for each kind of action", () => {
  for (const [name, number, label] of [
    ["plan_to_accept", ACCEPT, "Accept"],
    ["in_the_flow", START, "Start coder"],
    ["waiting_on_a_person", ANSWER, undefined],
  ] as const) {
    const p = shown([name]);
    const button = p.row(number).querySelector(".check, .play, .question")!;
    if (label) assert.equal(button.attrs["aria-label"], label);
    p.click(button);
    assert.deepEqual(p.sent.at(-1), { type: "act", number });
  }
});

test("a row with no action has no action icon", () => {
  const p = shown(["running"]);
  assert.equal(p.row(RUNNING).querySelector(".check, .play, .reply"), null);
});

test("Next, in the fold-out, is text (#106): a click on it runs nothing, and selects the row as any click there does", () => {
  const p = shown(["plan_to_accept"], { folded: [], open: [ACCEPT] });
  const next = p.$(".out .next");
  assert.equal(next.textContent, "wb accept 184");
  p.click(next);
  assert.deepEqual(p.sent.filter((m) => m.type !== "ready"), [{ type: "select", number: ACCEPT }]);
});

// The hover fold-out

test("a row under the pointer for half a second shows the fold-out over the rows below; not a moment sooner", () => {
  const p = shown(["plan_to_accept"]);
  assert.equal(peek(p).hidden, true);
  p.hover(p.row(ACCEPT));
  p.advance(499);
  assert.equal(peek(p).hidden, true);
  p.advance(1);
  assert.equal(peek(p).hidden, false);
  assert.match(peek(p).textContent, /accept/i);
});

test("the pointer leaving the row before the half second has passed shows nothing", () => {
  const p = shown(["plan_to_accept"]);
  p.hover(p.row(ACCEPT));
  p.advance(300);
  p.leave(p.row(ACCEPT));
  p.advance(1000);
  assert.equal(peek(p).hidden, true);
});

test("the hover fold-out goes when the pointer leaves the row, but not when it moves onto the fold-out", () => {
  const p = shown(["plan_to_accept"]);
  rest(p, ACCEPT);
  p.leave(p.row(ACCEPT), peek(p));
  assert.equal(peek(p).hidden, false, "onto the fold-out");
  p.leave(peek(p));
  assert.equal(peek(p).hidden, true, "off the fold-out");
  rest(p, ACCEPT);
  p.leave(p.row(ACCEPT), null);
  assert.equal(peek(p).hidden, true, "off the row");
});

test("the hover fold-out goes when the page scrolls", () => {
  const p = shown(["plan_to_accept"]);
  rest(p, ACCEPT);
  p.scroll();
  assert.equal(peek(p).hidden, true);
});

test("the hover fold-out lies under the row where it fits, else above it where it fits there, else under it", () => {
  // The row's place and the fold-out's height are the browser's; the page's own window is 600 high.
  const at = (top: number, bottom: number, height: number) => {
    const p = shown(["plan_to_accept"]);
    p.window.scrollY = 0;
    p.row(ACCEPT).rect = { left: 10, top, right: 310, bottom, width: 300, height: bottom - top };
    peek(p).layoutHeight = height;
    rest(p, ACCEPT);
    return peek(p).style.top;
  };
  // Below the row it is lifted by 5, so that its text lies where the open fold-out's does.
  assert.equal(at(100, 160, 120), "155px");
  assert.equal(at(400, 460, 140), "455px");
  assert.equal(at(400, 460, 160), "240px");
  assert.equal(at(300, 360, 300), "0px");
  assert.equal(at(100, 160, 500), "155px");
});

test("the hover fold-out is inset from the row's left and as wide as the row less its insets, in the page's own scroll", () => {
  const p = shown(["plan_to_accept"]);
  p.window.scrollX = 4;
  p.window.scrollY = 20;
  p.row(ACCEPT).rect = { left: 10, top: 100, right: 310, bottom: 160, width: 300, height: 60 };
  rest(p, ACCEPT);
  assert.equal(peek(p).style.left, "37px");
  assert.equal(peek(p).style.width, "276px");
  assert.equal(peek(p).style.top, "175px");
});

test("a hover that shows survives a redraw by a new reading, on the same row", () => {
  const p = shown(["plan_to_accept", "running"]);
  rest(p, ACCEPT);
  p.post(reading(["plan_to_accept", "running"]));
  assert.equal(peek(p).hidden, false);
});

// What is kept

test("the rows folded out and the folded groups are kept in the state, each time they change, and come back", () => {
  const p = shown(["plan_to_accept", "not_read"]);
  p.click(chevron(p, ACCEPT));
  assert.deepEqual(p.states.at(-1), { folded: [], open: [ACCEPT] });
  p.click(p.$$(".fold")[1]!);
  assert.deepEqual(p.states.at(-1), { folded: ["not_read"], open: [ACCEPT] });
  const again = shown(["plan_to_accept", "not_read"], p.states.at(-1));
  assert.ok(has(again.row(ACCEPT), "open"));
  assert.equal(again.$$(".row").length, 1, "the folded group's rows are not drawn");
});

test("all groups start open and all rows folded, where nothing is kept", () => {
  const p = shown(["plan_to_accept", "running"]);
  assert.equal(p.$$(".row").length, 2);
  assert.equal(p.$$(".open").length, 0);
  for (const head of p.$$(".fold")) assert.equal(head.attrs["aria-expanded"], "true");
});

test("a group's header is a button with a chevron, its title and its count of rows", () => {
  const p = shown(["waiting_on_a_person", "needs_person_no_question", "not_read"]);
  const [head] = p.$$(".fold");
  assert.equal(head!.tag, "button");
  assert.equal(head!.querySelector(".chev")!.textContent, "⌄");
  assert.equal(head!.querySelector(".tally")!.textContent, "2");
  assert.equal(p.$$(".fold")[1]!.querySelector(".tally")!.textContent, "1");
  p.click(head!);
  assert.equal(p.$$(".fold")[0]!.querySelector(".chev")!.textContent, "›");
  assert.equal(p.$$(".fold")[0]!.querySelector(".tally")!.textContent, "2", "the count stays");
});

test("a group's header folds its rows away and out again, keeps its focus, and says so in aria-expanded", () => {
  const p = shown(["plan_to_accept", "not_read"]);
  p.click(p.$$(".fold")[0]!);
  const head = p.$$(".fold")[0]!;
  assert.equal(head.attrs["aria-expanded"], "false");
  assert.equal(p.$$(".row").length, 1);
  assert.equal(p.doc.activeElement.dataset.key, head.dataset.key);
  p.click(p.$$(".fold")[0]!);
  assert.equal(p.$$(".row").length, 2);
});

test("a row folded out and then no longer printed by wb is dropped from what the page keeps", () => {
  const p = shown(["plan_to_accept", "running"], { folded: [], open: [ACCEPT, RUNNING] });
  assert.deepEqual(p.states.at(-1)?.open.sort(), [ACCEPT, RUNNING]);
  p.post(reading(["running"]));
  assert.deepEqual(p.states.at(-1)?.open, [RUNNING]);
});

test("a row kept folded out from before is dropped on the first reading that does not print it", () => {
  const p = page({ folded: ["running"], open: ["gone-long-ago"] });
  p.post(reading(["running"]));
  assert.deepEqual(p.states.at(-1), { folded: ["running"], open: [] });
});

test("Collapse All and Expand All, as the extension posts them, fold or open every group, and keep that", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.post({ type: "fold", all: "collapse" });
  assert.equal(p.$$(".row").length, 0);
  assert.deepEqual(p.states.at(-1)?.folded.sort(), ["not_read", "plans"]);
  p.post({ type: "fold", all: "expand" });
  assert.equal(p.$$(".row").length, 2);
  assert.deepEqual(p.states.at(-1)?.folded, []);
});

// The filter box and its menu

test("the filter reads the name, the branch and what each job waits for, and says so where nothing is left", () => {
  const p = shown(["plan_to_accept", "running", "not_read"]);
  p.type("accept the plan");
  assert.deepEqual(p.$$(".row").map((r) => r.dataset.number), [ACCEPT], "what it waits for");
  p.type("RUNNING: REVIEWER");
  assert.deepEqual(p.$$(".row").map((r) => r.dataset.number), [RUNNING], "case does not matter");
  p.type("  ");
  assert.equal(p.$$(".row").length, 3, "blanks filter nothing");
  p.type("no such thing");
  assert.equal(p.$$(".row").length, 0);
});

test("the clear icon is disabled while the box is empty; a click on it empties the box and keeps the focus there", () => {
  const p = shown(["plan_to_accept", "running"]);
  const clear = p.named("Clear the filter");
  assert.equal(clear.disabled, true);
  p.type("accept");
  assert.equal(p.named("Clear the filter").disabled, false);
  assert.equal(p.$$(".row").length, 1);
  p.click(p.named("Clear the filter"));
  assert.equal(p.$("input").value, "");
  assert.equal(p.$$(".row").length, 2);
  assert.equal(p.doc.activeElement, p.$("input"));
});

test("Escape in the box empties it and keeps the focus there", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.type("accept");
  const ev = p.key(p.$("input"), "Escape");
  assert.equal(ev.defaultPrevented, true);
  assert.equal(p.$("input").value, "");
  assert.equal(p.$$(".row").length, 2);
  assert.equal(p.doc.activeElement, p.$("input"));
  assert.equal(p.key(p.$("input"), "a").defaultPrevented, false, "another key is left alone");
});

test("the filter box is made once: it is the same box after a new reading, with its text and its focus", () => {
  const p = shown(["plan_to_accept"]);
  const input = p.$("input");
  p.type("acc");
  input.focus();
  p.post(reading(["plan_to_accept", "running"]));
  assert.equal(p.$("input"), input);
  assert.equal(input.value, "acc");
  assert.equal(p.doc.activeElement, input);
});

test("the funnel opens a menu of the strip's kinds with their counts; the first has the focus; none is ticked", () => {
  const p = shown(["plan_to_accept", "running"]);
  const funnel = p.named("Filter by what each job waits for");
  assert.equal(funnel.attrs["aria-expanded"], "false");
  assert.equal(p.$$(".menu").length, 0);
  p.click(funnel);
  const items = p.$$(".menu button");
  assert.deepEqual(items.map((b) => b.dataset.key), ["needs_you", "running", "not_started", "not_read"]);
  assert.deepEqual(items.map((b) => b.textContent), ["Needs you1", "Running1", "Not started0", "Not read0"]);
  assert.ok(items.every((b) => b.attrs.role === "menuitemcheckbox" && b.attrs["aria-checked"] === "false"));
  assert.equal(p.doc.activeElement, items[0]);
  assert.equal(p.$(".menu").attrs.role, "menu");
  assert.equal(p.$(".menu").attrs["aria-label"], "Filter by what each job waits for");
  assert.ok(p.$$(".menu .tick").every((t) => t.attrs["aria-hidden"] === "true"), "the tick is not read");
  assert.equal(p.named("Filter by what each job waits for").attrs["aria-expanded"], "true");
});

test("picking a kind filters to it, ticks it and closes the menu; picking it again clears the filter", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.click(p.named("Filter by what each job waits for"));
  p.click(p.$$(".menu button")[1]!);
  assert.deepEqual(p.$$(".row").map((r) => r.dataset.number), [RUNNING]);
  assert.equal(p.$$(".menu").length, 0, "the menu is closed");
  assert.ok(has(p.named("Filter by what each job waits for"), "on"));
  p.click(p.named("Filter by what each job waits for"));
  assert.equal(p.$$(".menu button")[1]!.attrs["aria-checked"], "true");
  assert.equal(p.$$(".menu button")[1]!.textContent.startsWith("✓"), true);
  p.click(p.$$(".menu button")[1]!);
  assert.equal(p.$$(".row").length, 2);
  assert.ok(!has(p.named("Filter by what each job waits for"), "on"));
});

test("a count of the status bar filters the panel by its kind, and the same count again clears the filter", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.post({ type: "filter", kind: "running" });
  assert.deepEqual(p.$$(".row").map((r) => r.dataset.number), [RUNNING]);
  p.post({ type: "filter", kind: "needs_you" });
  assert.deepEqual(p.$$(".row").map((r) => r.dataset.number), [ACCEPT]);
  p.post({ type: "filter", kind: "needs_you" });
  assert.equal(p.$$(".row").length, 2);
});

test("the menu is driven by keys: Down and Up move the focus and wrap, Tab closes it", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.click(p.named("Filter by what each job waits for"));
  const at = () => p.$$(".menu button").indexOf(p.doc.activeElement);
  assert.equal(at(), 0);
  p.key(p.doc.activeElement, "ArrowDown");
  assert.equal(at(), 1);
  p.key(p.doc.activeElement, "ArrowUp");
  p.key(p.doc.activeElement, "ArrowUp");
  assert.equal(at(), 3, "Up from the first goes to the last");
  p.key(p.doc.activeElement, "ArrowDown");
  assert.equal(at(), 0, "Down from the last goes to the first");
  p.key(p.doc.activeElement, "Tab");
  assert.equal(p.$$(".menu").length, 0);
});

test("a new reading while the focus is on a menu item keeps the focus on the same item", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.click(p.named("Filter by what each job waits for"));
  p.key(p.doc.activeElement, "ArrowDown");
  p.key(p.doc.activeElement, "ArrowDown");
  assert.equal(p.doc.activeElement.dataset.key, "not_started");
  p.post(reading(["plan_to_accept", "running", "in_the_flow"]));
  assert.equal(p.doc.activeElement.dataset.key, "not_started");
  assert.equal(p.$$(".menu").length, 1);
});

test("Escape in the box closes an open menu first, and clears the text only when no menu is open", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.type("accept");
  p.click(p.named("Filter by what each job waits for"));
  p.key(p.$("input"), "Escape");
  assert.equal(p.$$(".menu").length, 0);
  assert.equal(p.$("input").value, "accept", "the text stays");
  assert.equal(p.doc.activeElement, p.named("Filter by what each job waits for"), "the focus returns to the funnel");
  p.key(p.$("input"), "Escape");
  assert.equal(p.$("input").value, "");
});

test("Escape on an item closes the menu; a click outside it closes it; a click inside it, on its own frame, does not", () => {
  const p = shown(["plan_to_accept", "running"]);
  p.click(p.named("Filter by what each job waits for"));
  p.key(p.$$(".menu button")[0]!, "Escape");
  assert.equal(p.$$(".menu").length, 0);
  p.click(p.named("Filter by what each job waits for"));
  p.click(p.$(".menu"));
  assert.equal(p.$$(".menu").length, 1, "inside the menu");
  p.click(p.row(RUNNING));
  assert.equal(p.$$(".menu").length, 0, "outside it");
});

test("a second click on the funnel closes the menu", () => {
  const p = shown(["plan_to_accept"]);
  p.click(p.named("Filter by what each job waits for"));
  assert.equal(p.$$(".menu").length, 1);
  p.click(p.named("Filter by what each job waits for"));
  assert.equal(p.$$(".menu").length, 0);
});

test("the box and its menu are hidden where wb could not be read, and the menu is closed with them", () => {
  const p = shown(["plan_to_accept"]);
  p.click(p.named("Filter by what each job waits for"));
  p.post({ state: "cannot-read", line: "wb is not installed" });
  assert.equal(p.$(".search").hidden, true);
  assert.equal(p.$$(".menu").length, 0);
  assert.equal(p.$(".top").textContent, "wb is not installed");
  assert.equal(p.$$(".row").length, 0);
  p.post(reading(["plan_to_accept"]));
  assert.equal(p.$(".search").hidden, false);
  assert.equal(p.$$(".menu").length, 0, "it does not open again by itself");
});

// What the page says before and between readings

test("before a reading the page says it is reading, and the box is there", () => {
  const p = page();
  assert.equal(p.$(".top").textContent, "Reading wb status.");
  assert.equal(p.$(".search").hidden, true, "no reading yet: nothing to filter");
  assert.deepEqual(p.sent, [{ type: "ready" }]);
});

test("a calm panel says so, and a panel with a job does not", () => {
  const p = shown(["plan_to_accept"]);
  assert.equal(p.$$(".list > .line").length, 0);
  const q = page();
  q.post({ state: "shown", panel: { ...panelOf(["plan_to_accept"]), groups: [], calm: ["Calm.", "Nothing waits for you."] }, watch: [] });
  assert.equal(q.$(".list .line").textContent, "Calm. Nothing waits for you.");
});

// The clock of the page

test("the waits count on the page's own clock each minute, and nothing is sent to ask wb", () => {
  const p = shown(["running"]);
  const waited = () => p.row(RUNNING).querySelector(".waited")!.textContent;
  assert.equal(waited(), "<1m");
  p.advance(59_999);
  assert.equal(waited(), "<1m");
  p.advance(1);
  assert.equal(waited(), formatWait(120));
  p.advance(60_000);
  assert.equal(waited(), formatWait(180));
  assert.deepEqual(p.sent, [{ type: "ready" }]);
});

test("the age of the last reading, shown while a new read runs, counts on the same clock and goes when the read ends", () => {
  const p = page();
  p.post(reading(["plan_to_accept"], { readAt: NOW_SECONDS - 4 * 60 - 5 }));
  assert.equal(p.$(".read").textContent, "read 4 min ago");
  p.advance(60_000);
  assert.equal(p.$(".read").textContent, "read 5 min ago");
  p.post(reading(["plan_to_accept"], { readAt: null }));
  assert.equal(p.$$(".read").length, 0);
});

// The fold-out's copy icon

/** The example of a plan named by its job, with the hash wb names such a plan by. */
const HASHED = "90cc52365c04f7770f958b1517e28ff2aa333770";
const hashedPanel = (): Panel => buildPanel(parseStatus(together([{ ...planOf("named_by_its_job"), number: HASHED }])), 0);

test("the copy icon after the plan posts the row and what is shown, never the whole hash (#103)", () => {
  const p = page({ folded: [], open: [HASHED] });
  p.post({ state: "shown", panel: hashedPanel(), watch: [] });
  const copy = p.$(".out .copy");
  assert.equal(copy.attrs.role, "button");
  assert.equal(copy.attrs["aria-label"], "Copy plan");
  assert.equal(copy.tabIndex, 0);
  assert.equal(copy.parent!.textContent, "90cc52365c04");
  const ev = p.click(copy);
  assert.equal(ev.defaultPrevented, true);
  assert.equal(ev.stopped, true, "the click does not also select the row");
  assert.deepEqual(p.sent.at(-1), { type: "copy", number: HASHED, shown: "90cc52365c04" });
});

test("with two jobs there is still one copy icon of the plan and none of a job; the other is the command's (#103, #106)", () => {
  const p = page({ folded: [], open: [HASHED] });
  const panel = buildPanel(parseStatus(together([{ ...planOf("named_by_its_job"), number: HASHED, jobs: planOf("no_file").jobs }])), 0);
  p.post({ state: "shown", panel, watch: [] });
  const copies = p.$$(".out .copy");
  assert.deepEqual(copies.map((c) => c.title), ["Copy plan", "Copy command"]);
  p.click(copies[0]!);
  assert.deepEqual(p.sent.at(-1), { type: "copy", number: HASHED, shown: "90cc52365c04" });
});

test("Enter or Space on the copy icon copies as a click does; another key does not", () => {
  const p = shown(["named_by_its_job"], { folded: [], open: ["<plan>"] });
  const copy = p.$(".out .copy");
  const before = p.sent.length;
  p.key(copy, "a");
  p.key(copy, "Tab");
  assert.equal(p.sent.length, before);
  p.key(copy, "Enter");
  p.key(copy, " ");
  assert.equal(p.sent.length, before + 2);
  assert.equal(p.sent.at(-1).type, "copy");
});

test("a part cut with an ellipsis shows its whole text on hover; a part that fits has no tooltip", () => {
  const p = shown(["named_by_its_job"]);
  const title = p.row("<plan>").querySelector(".title")!;
  title.scrollWidth = 200;
  title.clientWidth = 100;
  p.hover(title);
  assert.equal(title.title, "<plan>");
  title.scrollWidth = 90;
  p.hover(title);
  assert.equal(title.title, "");
});

// The row

test("a row has the name and its wait, what it waits for, and the stage and the branch", () => {
  const p = shown(["running"]);
  const row = p.row(RUNNING);
  assert.equal(row.querySelector(".title")!.textContent, "3");
  assert.equal(row.querySelector(".says")!.textContent, "Running: reviewer round 1 · since 11-14 22:13");
  assert.ok(row.querySelector(".line1 .age .waited"));
  assert.ok(row.querySelector(".line3 .where"));
});

test("the letters of wb status -s are in the row's accessible name, with the name and what it says", () => {
  const p = shown(["plan_to_accept"]);
  const label = p.row(ACCEPT).attrs["aria-label"]!;
  assert.ok(label.startsWith("184, "), label);
  assert.ok(label.includes("Needs you: accept the plan"), label);
});

test("the count of open questions is a badge on the icon with its whole count in its name; 99 shows 99, 100 shows 99+", () => {
  const p = page();
  const panel = panelOf(["waiting_on_a_person"]);
  for (const [n, shownAs, name] of [
    [1, "1", "1 question open"],
    [99, "99", "99 questions open"],
    [100, "99+", "100 questions open"],
  ] as const) {
    panel.groups[0]!.rows[0]!.questions = n;
    p.post({ state: "shown", panel, watch: [] });
    const count = p.row(ANSWER).querySelector(".state .count")!;
    assert.equal(count.textContent, shownAs);
    assert.equal(count.attrs["aria-label"], name);
  }
  panel.groups[0]!.rows[0]!.questions = null;
  p.post({ state: "shown", panel, watch: [] });
  assert.equal(p.row(ANSWER).querySelector(".state .count"), null);
});

test("a row that is not read has a state icon of its own and no action, and a running row's icon spins", () => {
  const p = shown(["not_read", "running"]);
  assert.equal(p.row(NOT_READ).querySelector(".check, .play, .reply"), null);
  assert.equal(p.row(RUNNING).querySelector("svg.codicon")!.className, "codicon spin");
  assert.equal(p.row(NOT_READ).querySelector("svg.codicon")!.className, "codicon");
});
