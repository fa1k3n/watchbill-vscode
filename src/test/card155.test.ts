import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";
import { buildPanel, type Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { El, page, type Page } from "./page";

// #155, the owner on 2026-12-18: "it is quite confusing with the shell icon popping in front and hiding based on mouse
// hover, have it always show; the branch doesn't need to be shown in the compacted view." Show terminal (#140) always
// shows on a card that has a terminal here; line 3 holds the stage alone, so that it is not cut. The branch stays in
// the card's details with its commits not pushed, and the filter still finds a plan by it.

const html = panelHtml("n", "x:");
const BRANCH = "issue-822-doctor-finds-the-broken-links";
const tested: Line = { ...planOf("in_the_flow"), number: "822-doctor", name: "doctor", branch: BRANCH, stage: "tested", unpushed: 2 };
const other: Line = { ...planOf("plan_to_accept"), number: "184", branch: "issue-184-other" };
const panelOf = (plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 0);

function shown(plans: Line[], saved?: unknown): Page {
  const p = page(saved);
  p.post({ state: "shown", panel: panelOf(plans), watch: [] });
  return p;
}
function all(e: El): El[] {
  return [e, ...e.children.flatMap(all)];
}

test("#155: line 3 holds the stage alone, whole: no branch, no branch icon, and no dot after the stage", () => {
  const p = shown([tested]);
  const where = p.row("822-doctor").querySelector(".line3 .where")!;
  assert.equal(where.textContent, "Tested");
  assert.deepEqual(all(where).filter((n) => n.tag === "svg"), [], "no branch icon");
  assert.ok(!p.row("822-doctor").textContent.includes(BRANCH), "the folded card shows no branch");
});

test("#155: the card's accessible name says what it shows, the stage, and no branch", () => {
  const p = shown([tested]);
  const label = p.row("822-doctor").attrs["aria-label"]!;
  assert.ok(label.includes("Tested"), label);
  assert.ok(!label.includes(BRANCH), label);
});

test("#155: the details still show the branch, with its count of commits not pushed", () => {
  const p = shown([tested], { folded: [], open: ["822-doctor"] });
  const out = p.row("822-doctor").parent!.querySelector(".out")!;
  assert.ok(out, "the details are drawn");
  assert.ok(out.textContent.includes(BRANCH), out.textContent);
  assert.ok(out.textContent.includes("2 not pushed"), out.textContent);
});

test("#155: the filter still finds a plan by its branch", () => {
  const p = shown([tested, other]);
  p.type("doctor-finds-the-broken");
  assert.deepEqual(p.$$(".row").map((r) => r.dataset.number), ["822-doctor"]);
  p.type("ISSUE-184");
  assert.deepEqual(p.$$(".row").map((r) => r.dataset.number), ["184"]);
});

// The page's CSS rules, each its selector and its declarations, comments left out.
function rulesOf(page: string): { selector: string; decls: Map<string, string> }[] {
  const style = page.slice(page.indexOf("<style"), page.indexOf("</style>")).replace(/^<style[^>]*>/, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const out: { selector: string; decls: Map<string, string> }[] = [];
  for (const m of style.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls = new Map<string, string>();
    for (const d of m[2]!.split(";")) {
      const at = d.indexOf(":");
      if (at > 0) decls.set(d.slice(0, at).trim(), d.slice(at + 1).trim());
    }
    out.push({ selector: m[1]!.trim().replace(/\s+/g, " "), decls });
  }
  return out;
}
const reaches = (selector: string, cls: string): boolean => new RegExp(`\\.${cls}(?![\\w-])`).test(selector);

// The rules that would hide Show terminal: any rule whose selector reaches its classes and hides, at any state.
function hidesShowTerminal(page: string): string[] {
  return rulesOf(page)
    .filter((r) => reaches(r.selector, "tab") || reaches(r.selector, "terminal"))
    .filter((r) => r.decls.get("display") === "none" || r.decls.get("visibility") === "hidden" || /^0(\.0*)?$/.test(r.decls.get("opacity") ?? ""))
    .map((r) => r.selector);
}

// The rules that would cut the stage: a rule on the stage's place that clips or ellipsises, or lets it shrink.
function cutsTheStage(page: string): string[] {
  return rulesOf(page)
    .filter((r) => reaches(r.selector, "where") || reaches(r.selector, "stage"))
    .filter((r) => r.decls.has("text-overflow") || r.decls.get("overflow") === "hidden" || r.decls.get("min-width") === "0")
    .map((r) => r.selector);
}

test("#155: the stage is never cut: no rule on it clips, ellipsises or lets it shrink, on every card", () => {
  assert.deepEqual(cutsTheStage(html), []);
  const whole = rulesOf(html).find((r) => r.selector === ".line3 .where > span");
  assert.equal(whole?.decls.get("flex"), "none", "the stage keeps its width on every card, not only beside the words of a terminal elsewhere");
  assert.deepEqual(rulesOf(html).filter((r) => /\.where svg/.test(r.selector)).map((r) => r.selector), [], "no rule for a branch icon that is no longer drawn");
});

test("#155: the check of the stage's rules finds the rules that cut it before #155", () => {
  const before = `<style>.line3 .where { flex: 1; min-width: 0; overflow: hidden; } .line3 .where span { overflow: hidden; text-overflow: ellipsis; }</style>`;
  assert.deepEqual(cutsTheStage(before), [".line3 .where", ".line3 .where span"]);
});

test("#155: Show terminal always shows on a card that has one: no rule that reaches it hides it, at any state", () => {
  assert.deepEqual(hidesShowTerminal(html), []);
});

test("#155: the check of Show terminal's rules finds the rule of #140 that hid it, and others written another way", () => {
  const before = `<style>/* #140 */ .tab { display: none; }
  .row:hover .tab, .row.selected .tab { display: inline-flex; }
  .row:not(:hover) .terminal { visibility: hidden; }
  .row .terminal.tab { opacity: 0; } .tabs { display: none; }</style>`;
  assert.deepEqual(hidesShowTerminal(before), [".tab", ".row:not(:hover) .terminal", ".row .terminal.tab"]);
});
