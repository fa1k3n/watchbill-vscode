import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { isWritten, Loaded, loadPanel, readingView, WRITTEN_KEY } from "../panel/load";
import { Exec, RefusalKind, Where } from "../wb/run";
import { example } from "./golden";

// #59, the owner's choice 3 (2026-12-10): `wb init --yes` writes .watchbill/ but commits nothing, so wb status still
// reports the repository not set up after Initialise wb. The welcome stays, in a second state: its text says that wb
// init wrote .watchbill/ and that it is to be committed before wb can read it, and a ↻ in the view's title bar reads wb
// again. The extension tells the second state by `.watchbill` at the top of the repository, as it already looks for it
// to find the repositories and as the watchers see it appear or go; it reads no file in it. So the state is worked out
// again after a reload of the window, and nothing is kept. The target is docs/target/welcome.png.

const pkg = JSON.parse(readFileSync(join(__dirname, "..", "..", "package.json"), "utf8"));
const root = join(__dirname, "..", "..");
const trusted: Where = { trusted: true, flatpak: false, folder: "/repo" };
const notSetUp: Loaded = { state: "cannot-read", kind: "not-set-up", line: "x" };
const conjuncts = (when?: string) => (when ?? "").split("&&").map((p) => p.trim());

/** A file system that holds only the paths given, and the paths asked. */
function fs(...there: string[]) {
  const asked: string[] = [];
  return { asked, exists: (p: string) => (asked.push(p), there.includes(p)) };
}

// The second state's context key.

test("the second state's context key is watchbill.written", () => {
  assert.equal(WRITTEN_KEY, "watchbill.written");
});

test("it is true where wb reports the repository not set up and .watchbill is at the top of the repository", () => {
  const f = fs("/repo/.watchbill");
  assert.equal(isWritten(notSetUp, "/repo", f.exists), true);
  assert.ok(f.asked.includes("/repo/.watchbill"), `asked ${JSON.stringify(f.asked)}`);
});

test("it is false where wb reports the repository not set up and there is no .watchbill: the first state", () => {
  assert.equal(isWritten(notSetUp, "/repo", fs().exists), false);
});

test("it looks for .watchbill only, and reads no file of it", () => {
  const f = fs("/repo/.watchbill");
  isWritten(notSetUp, "/repo", f.exists);
  assert.deepEqual(f.asked, ["/repo/.watchbill"]);
});

test("it is false in every other state, even with .watchbill there: only a repository not set up shows the welcome", () => {
  const there = fs("/repo/.watchbill").exists;
  const others: RefusalKind[] = ["untrusted", "no-repository", "flatpak", "missing", "too-old", "unknown-version", "unknown-format", "unreadable"];
  for (const kind of others) {
    assert.equal(isWritten({ state: "cannot-read", kind, line: "x" }, "/repo", there), false, kind);
  }
  assert.equal(isWritten(undefined, "/repo", there), false, "before anything is read");
  assert.equal(isWritten(notSetUp, undefined, there), false, "with no repository shown");
});

test("it is false where wb status is read: the repository is set up, and the jobs panel is shown", async () => {
  const exec: Exec = async (_p, args) =>
    args[0] === "--version"
      ? { code: 0, stdout: "0.13.0\n", stderr: "" }
      : { code: 0, stdout: example("in_the_flow"), stderr: "" };
  const loaded = await loadPanel(trusted, exec, 0);
  assert.equal(loaded.state, "shown");
  assert.equal(isWritten(loaded, "/repo", fs("/repo/.watchbill").exists), false);
});

test("after Initialise wb, wb status still ends with 2, and with .watchbill there the key is true", async () => {
  const exec: Exec = async (_p, args) =>
    args[0] === "--version"
      ? { code: 0, stdout: "0.14.0\n", stderr: "" }
      : { code: 2, stdout: "", stderr: "wb status: .watchbill/watchbill.yml is not in HEAD.\n" };
  const loaded = await loadPanel(trusted, exec, 0);
  assert.equal(isWritten(loaded, "/repo", fs("/repo/.watchbill").exists), true);
});

test("the panel sets the key with VS Code's setContext each time it has read, from the repository shown", () => {
  const view = readFileSync(join(root, "src", "panel", "view.ts"), "utf8");
  assert.match(view, /executeCommand\(\s*"setContext",\s*WRITTEN_KEY,/);
  assert.match(view, /isWritten\(/);
});

// The contributions of package.json: the key by its name, as VS Code reads it there.

const WRITTEN = "watchbill.written";

type Welcome = { view: string; contents: string; when?: string };
const entries: Welcome[] = (pkg.contributes.viewsWelcome ?? []).filter((w: Welcome) => w.view === "watchbill.welcome");

test("the welcome has two states, each shown by the key: before Initialise wb, and after it", () => {
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.map((e) => e.when).sort(), [`!${WRITTEN}`, WRITTEN].sort());
});

test("the second state's text: wb init wrote .watchbill/, it is to be committed, and ↻ reads wb again; no button", () => {
  const second = entries.find((e) => e.when === WRITTEN);
  assert.ok(second, "no welcome entry with the when watchbill.written");
  assert.deepEqual(second.contents.split("\n"), [
    "wb init wrote .watchbill/. wb reads it only once it is committed.",
    "Commit .watchbill/ in Source Control, then read wb again with ↻ above. The jobs panel then takes this view's place.",
  ]);
  assert.doesNotMatch(second.contents, /command:watchbill\.init/);
});

type Title = { command: string; when?: string; group?: string };
const welcomeTitle = (): Title[] =>
  (pkg.contributes.menus["view/title"] as Title[]).filter((m) => conjuncts(m.when).includes("view == watchbill.welcome"));

test("the ↻ is in the welcome's title bar in the second state only, as the jobs panel's: watchbill.refresh, navigation", () => {
  const title = welcomeTitle();
  assert.equal(title.length, 1, JSON.stringify(title));
  assert.equal(title[0].command, "watchbill.refresh");
  assert.equal(title[0].group, "navigation");
  assert.deepEqual(conjuncts(title[0].when).sort(), ["view == watchbill.welcome", WRITTEN].sort());
  const command = pkg.contributes.commands.find((c: { command: string }) => c.command === "watchbill.refresh");
  assert.equal(command?.icon, "$(refresh)");
});

// A read started by the ↻ on the welcome shows its progress on the view that is shown, as the jobs panel shows its own
// (#48): VS Code draws no progress on a view that is hidden.

test("a read shows its progress on the welcome while the welcome is shown, and on the jobs panel otherwise", () => {
  assert.equal(readingView(notSetUp), "watchbill.welcome");
  const others: RefusalKind[] = ["untrusted", "no-repository", "flatpak", "missing", "too-old", "unknown-version", "unknown-format", "unreadable"];
  for (const kind of others) {
    assert.equal(readingView({ state: "cannot-read", kind, line: "x" }), "watchbill.panel", kind);
  }
  assert.equal(readingView({ state: "shown" }), "watchbill.panel");
  assert.equal(readingView(undefined), "watchbill.panel", "before anything is read");
});

test("the panel's reads take the view of their progress from what is shown", () => {
  const view = readFileSync(join(root, "src", "panel", "view.ts"), "utf8");
  assert.match(view, /withProgress\(\s*\{\s*location:\s*\{\s*viewId:\s*readingView\(/);
});
