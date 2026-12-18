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

test("#155: the page draws no branch on line 3 and no rule cuts a branch before the stage", () => {
  assert.doesNotMatch(html, /Line 3, quiet: the stage and the branch/);
  assert.doesNotMatch(html, /The branch is cut before the stage/);
  assert.doesNotMatch(html, /svgOf\(BRANCH\), el\("span", "", r\./, "line 3 draws no branch");
});

test("#155: Show terminal always shows on a card that has one: no rule hides it, nor shows it only on hover, selection or focus", () => {
  assert.doesNotMatch(html, /\.tab \{ display: none; \}/);
  assert.doesNotMatch(html, /\.row:hover \.tab/);
  assert.doesNotMatch(html, /\.row:focus-within \.tab/);
  assert.doesNotMatch(html, /\.tab\.shown/);
});
