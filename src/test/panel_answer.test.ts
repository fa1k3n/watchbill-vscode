import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml, makeNonce } from "../panel/html";
import { loadPanel, statusBarOf } from "../panel/load";
import { buildPanel, Row, shouldNotify, statusBar } from "../panel/model";
import { Exec, runWb } from "../wb/run";
import { parseStatus } from "../wb/status";
import { Terminals } from "../wb/terminals";
import { pickFolder } from "../wb/where";
import { example, Line, lines, planOf, together } from "./golden";

// The answer to the review of #1 (PR #42). Lines with null fields are built from an example file with those fields
// set to null, since no example holds them yet: the tests move to the files of fa1k3n/watchbill#531 when they come.

const panelOf = (text: string, now = 0) => buildPanel(parseStatus(text), now);
const rowsOf = (panel: ReturnType<typeof buildPanel>) => panel.groups.flatMap((g) => g.rows);
const patched = (name: string, patch: Line): Line => ({ ...planOf(name), ...patch });

// 1. wb runs in the workspace folder.

test("wb runs in the workspace folder it is given, for the version and the status", async () => {
  const calls: (string | undefined)[] = [];
  const exec: Exec = async (_program, args, cwd) => {
    calls.push(cwd);
    return { code: 0, stdout: args[0] === "--version" ? "wb 0.13.0\n" : example("nothing_to_do"), stderr: "" };
  };
  await loadPanel({ trusted: true, flatpak: false, folder: "/work/brake" }, exec, 0);
  assert.deepEqual(calls, ["/work/brake", "/work/brake"]);
});

test("runWb gives exec the folder as it is", async () => {
  let given: string | undefined;
  const exec: Exec = async (_p, _a, cwd) => {
    given = cwd;
    return { code: 0, stdout: "", stderr: "" };
  };
  await runWb(["status"], { trusted: true, flatpak: false, folder: "/work/x" }, exec);
  assert.equal(given, "/work/x");
});

test("the folder is the first file folder of the workspace that holds .watchbill", () => {
  const folders = [
    { scheme: "vscode-remote", path: "/a" },
    { scheme: "file", path: "/b" },
    { scheme: "file", path: "/c" },
  ];
  assert.equal(pickFolder(folders, (p) => p === "/c" || p === "/a"), "/c");
  assert.equal(pickFolder(folders, () => false), undefined);
  assert.equal(pickFolder([], () => true), undefined);
});

// 2. Lines whose move, person_move and waits_for are null.

test("a plan that is done (move, person_move and waits_for null) is in no group and no count", () => {
  const done = patched("in_the_flow", { move: null, person_move: null, waits_for: null });
  const panel = panelOf(together([done]));
  assert.deepEqual(panel.groups, []);
  assert.deepEqual(panel.strip.map((s) => s.count), [0, 0, 0, 0]);
});

test("an agent's move with waits_for null does not throw, and has no action", () => {
  const plan = patched("in_the_flow", { waits_for: null });
  const rows = rowsOf(panelOf(together([plan])));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].action, null);
  assert.equal(rows[0].chip.blocks, false);
});

// 3. The badge of stage: the letter of the stage, then why a person must move (wb status -s).

const badgeOf = (plan: Line) => rowsOf(panelOf(together([plan])))[0].badge;

test("the badge is the stage letter, then the letter of why the person must move", () => {
  assert.equal(badgeOf(planOf("waiting_on_a_person")), "BQ");
  assert.equal(badgeOf(planOf("plan_to_accept")), "PP");
  assert.equal(badgeOf(planOf("needs_a_person")), "BN");
  assert.equal(badgeOf(planOf("waits")), "AW");
  assert.equal(badgeOf(planOf("in_the_flow")), "T");
  assert.equal(badgeOf(planOf("running")), "B");
  assert.equal(badgeOf(planOf("named_by_its_job")), "L");
});

test("a plan that could not be read has the badge **", () => {
  assert.equal(badgeOf(planOf("not_read")), "**");
});

// 4. The status bar: sessions running and the pinned revision.

const withRepository = (patch: Line, plans: Line[]): string => {
  const repository = { ...lines("nothing_to_do")[0], ...patch };
  return [repository, ...plans].map((l) => JSON.stringify(l)).join("\n") + "\n";
};
const pinned = (revision: string, installed: boolean): Line => ({
  pinned: { version: "0.14.0", revision },
  installed_is_pinned: installed,
});

test("the status bar counts the sessions running, not the plans", () => {
  const plan = planOf("running");
  const two = { ...plan, running: [plan.running[0], { ...plan.running[0], role: "tester" }] };
  assert.equal(statusBar(panelOf(withRepository({}, [two]))).sessions, "2 sessions running");
  assert.equal(statusBar(panelOf(withRepository({}, [plan]))).sessions, "1 session running");
  assert.equal(statusBar(panelOf(withRepository({}, []))).sessions, "no sessions running");
});

test("the status bar names the pinned revision, short, and says where the installed wb is not it", () => {
  const rev = "a1b2c3d4e5f60718";
  assert.equal(statusBar(panelOf(withRepository(pinned(rev, true), []))).pinned, "a1b2c3d pinned");
  assert.equal(
    statusBar(panelOf(withRepository(pinned(rev, false), []))).pinned,
    "a1b2c3d pinned, installed differs",
  );
});

test("a panel that was not read has no sessions and no revision in its bar", async () => {
  const exec: Exec = async () => {
    throw Object.assign(new Error("spawn wb ENOENT"), { code: "ENOENT" });
  };
  const bar = statusBarOf(await loadPanel({ trusted: true, flatpak: false }, exec, 0));
  assert.equal(bar.sessions, "");
  assert.equal(bar.pinned, null);
});

// Notes: the wait counts on the extension's clock.

test("a row carries the second its wait began, for the page to count from", () => {
  const plan = planOf("running");
  const row: Row = rowsOf(panelOf(together([plan]), plan.running[0].since + 600))[0];
  assert.equal(row.since, plan.running[0].since);
  assert.equal(row.waited, "10m");
  assert.equal(rowsOf(panelOf(together([planOf("plan_to_accept")]), 5))[0].since, null);
});

test("the page counts the waits itself each minute, and asks wb for nothing", () => {
  const html = panelHtml("N", "csp:");
  assert.match(html, /setInterval\([^)]*60000\)/);
  assert.match(html, /function formatWait/);
  const timer = html.slice(html.indexOf("setInterval"));
  assert.doesNotMatch(timer.slice(0, timer.indexOf(";")), /postMessage/);
});

// Notes: refresh only for the extension's own terminals.

test("a command that ends in a terminal of the extension's own is said so, and in any other is not", () => {
  const own = { sendText() {}, show() {} };
  const other = { sendText() {}, show() {} };
  const terminals = new Terminals(() => own);
  terminals.type(["status"]);
  assert.equal(terminals.ended(own), true);
  assert.equal(terminals.ended(other), false);
});

// Notes: the nonce, the content security policy, text only.

test("the nonce is 16 random bytes in base64, and new each time", () => {
  const a = makeNonce();
  assert.match(a, /^[A-Za-z0-9+/]{22}==$/);
  assert.notEqual(a, makeNonce());
});

test("the page has the content security policy of no source but its own nonce", () => {
  const html = panelHtml("abc123", "vscode-resource:");
  assert.match(html, /default-src 'none'/);
  assert.match(html, /script-src 'nonce-abc123'/);
  assert.match(html, /style-src vscode-resource: 'nonce-abc123'/);
  assert.doesNotMatch(html, /unsafe-inline|unsafe-eval/);
  assert.equal((html.match(/<script/g) ?? []).length, 1);
  assert.match(html, /<script nonce="abc123">/);
});

test("values are written as text only: no innerHTML, outerHTML, insertAdjacentHTML, document.write or eval", () => {
  const html = panelHtml("n", "c");
  for (const word of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function"]) {
    assert.ok(!html.includes(word), word);
  }
  assert.match(html, /\.textContent = content/);
});

// Notes: the one notification.

test("the notification is for the turn from none needing the person to some, and only if the setting is on", () => {
  assert.equal(shouldNotify(0, 1, true), true);
  assert.equal(shouldNotify(0, 1, false), false);
  assert.equal(shouldNotify(null, 1, true), false);
  assert.equal(shouldNotify(1, 2, true), false);
  assert.equal(shouldNotify(1, 0, true), false);
  assert.equal(shouldNotify(0, 0, true), false);
});

// Notes: No job yet, only where there is no plan at all.

test("No job yet is said only where there is no plan and no job not planned", () => {
  assert.match(panelOf(example("nothing_to_do")).calm![0], /No job yet/);
  const notPlanned = panelOf(example("job_not_planned"));
  assert.doesNotMatch(notPlanned.calm![0], /No job yet/);
  assert.match(notPlanned.calm![1], /not planned/);
});

test("where plans are there but none is shown (all done), it is quiet, not No job yet", () => {
  const done = patched("in_the_flow", { move: null, person_move: null, waits_for: null });
  const calm = panelOf(together([done])).calm!;
  assert.doesNotMatch(calm[0], /No job yet/);
});

test("nothing is said as calm where someone needs the person", () => {
  assert.equal(panelOf(together([planOf("plan_to_accept")])).calm, null);
});

// Notes: a null round.

test("needs_person with a null round says no round", () => {
  const plan = patched("needs_a_person", { needs_person: { role: "coder", round: null } });
  const row = rowsOf(panelOf(together([plan])))[0];
  assert.equal(row.chip.text, "Needs you: coder");
});
