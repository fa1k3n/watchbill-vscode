import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml } from "../panel/html";
import { buildPanel, type Panel, type Row } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";
import { El, page, type Page } from "./page";

// #150: an accepted plan that is ready to go on (stage Accepted or later, nothing waits for the person, no round
// running) has its state icon in green, VS Code's codicon pass in testing.iconPassed, and its stage word in the same
// green. A round that runs keeps the spinner, and green is used for nothing else.

const html = panelHtml("n", "x:");

/** The first numbers of the codicon pass, from microsoft/vscode-codicons at 07e1e11163078a39a6bc74db97f3981394e0bd8e. */
const PASS_START = "M10.6484 5.64648C10.8434 5.45148";

/** brake-controller just accepted: its tester is next, no round has run (made up from `in_the_flow`). */
const accepted: Line = { ...planOf("in_the_flow"), number: "190", name: "brake-controller", stage: "accepted", waits_for: { role: "tester", reason: null, name: null } };
/** The same plan once its tester's round runs (made up from `running`). */
const acceptedRunning: Line = { ...planOf("running"), number: "191", name: "brake-controller", stage: "accepted", waits_for: { role: "tester", reason: null, name: null }, running: [{ role: "tester", round: 1, runner: null, since: 1700000000, quiet: null, done: false }] };

const panelOf = (plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 1_700_000_060, { showDone: true });
const rowOf = (plan: Line): Row => panelOf([plan]).groups.flatMap((g) => g.rows)[0];

function shown(plans: Line[]): Page {
  const p = page();
  p.post({ state: "shown", panel: panelOf(plans), watch: [] });
  return p;
}

function all(e: El): El[] {
  return [e, ...e.children.flatMap(all)];
}
const dOf = (svg: El): string => all(svg).filter((n) => n.tag === "path").map((n) => n.attrs.d).join(" ");
const ruleOf = (selector: string): string => new RegExp(selector.replace(/\./g, "\\.") + " \\{([^}]*)\\}").exec(html)?.[1] ?? "";

test("#150: an accepted plan not started is ready: its row's icon is ready and its tone is ready", () => {
  const r = rowOf(accepted);
  assert.equal(r.icon, "ready");
  assert.equal(r.tone, "ready");
});

test("#150: an accepted plan not started draws the codicon pass in the state, coloured green", () => {
  const p = shown([accepted]);
  const state = p.row("190").querySelector(".state")!;
  assert.deepEqual(state.classes(), ["state", "ready"]);
  const svg = state.querySelector("svg")!;
  assert.ok(dOf(svg).startsWith(PASS_START), dOf(svg).slice(0, 40));
  assert.deepEqual(svg.classes(), ["codicon"]);
  assert.match(ruleOf(".state.ready"), /color: var\(--vscode-testing-iconPassed\)/);
});

test("#150: the stage word Accepted on line 3 is in the same green", () => {
  const p = shown([accepted]);
  const stage = p.row("190").querySelector(".where .stage")!;
  assert.equal(stage.textContent, "Accepted");
  assert.deepEqual(stage.classes(), ["stage", "ready"]);
  assert.match(ruleOf(".stage.ready"), /color: var\(--vscode-testing-iconPassed\)/);
  assert.equal(p.row("190").querySelector(".where")!.textContent, "Accepted", "the stage alone (#155)");
});

test("#150: an accepted plan whose round runs has the spinner, not green", () => {
  const r = rowOf(acceptedRunning);
  assert.equal(r.icon, "running");
  assert.equal(r.tone, null);
  const p = shown([acceptedRunning]);
  const state = p.row("191").querySelector(".state")!;
  assert.deepEqual(state.classes(), ["state"]);
  assert.deepEqual(state.querySelector("svg")!.classes(), ["codicon", "spin"]);
  assert.deepEqual(p.row("191").querySelector(".where .stage")!.classes(), ["stage"]);
});

test("#150: a later stage ready to go on is green too", () => {
  assert.equal(rowOf(planOf("in_the_flow")).tone, "ready");
  assert.equal(rowOf({ ...planOf("in_the_flow"), stage: "fixed" }).tone, "ready");
});

test("#150: no plan before Accepted, none that waits for the person, and none with no next role is green", () => {
  const planned: Line = { ...planOf("in_the_flow"), stage: "planned", waits_for: { role: "planner", reason: null, name: null } };
  const none: Line = { ...planOf("in_the_flow"), stage: null, waits_for: { role: "planner", reason: null, name: null } };
  const noNextRole: Line = { ...planOf("in_the_flow"), waits_for: null };
  for (const plan of [planned, none, noNextRole, planOf("waits"), planOf("waiting_on_a_person"), planOf("plan_to_accept"), planOf("done")]) {
    const r = rowOf(plan);
    assert.notEqual(r.tone, "ready", `${plan.number} ${plan.stage}`);
    assert.notEqual(r.icon, "ready", `${plan.number} ${plan.stage}`);
  }
  assert.equal(rowOf(planned).icon, "next");
});

test("#150: green is used for nothing else, and only as the theme's colour", () => {
  const uses = [...html.matchAll(/([^{}\n]+)\{[^}]*testing-iconPassed[^}]*\}/g)].map((m) => m[1].trim());
  assert.deepEqual(uses, [".state.ready", ".stage.ready"]);
  assert.doesNotMatch(html, /:\s*(green|lime|#0f0|#00ff00)\b/i, "no green of the extension's own");
});
