import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Exec, runWb, WbRefusal } from "../wb/run";
import { hasRepository, pickRepository, REPOSITORY_KEY, syncRepositoryContext } from "../wb/where";

// #81: the extension starts in any git repository, as VS Code's Git extension does, and hides its view where the
// workspace holds none. No `wb` runs where there is none.

const pkg = JSON.parse(readFileSync(join(__dirname, "..", "..", "package.json"), "utf8"));

const has = (...present: string[]) => (p: string) => present.includes(p);
const file = (path: string) => ({ scheme: "file", path });

test("it starts where a workspace holds a git repository, and still where it holds .watchbill", () => {
  assert.ok(pkg.activationEvents.includes("workspaceContains:.git"));
  assert.ok(pkg.activationEvents.includes("workspaceContains:.watchbill"));
});

test("the Watchbill view is shown only where the extension's context key says there is a repository", () => {
  const views: { id: string; when?: string }[] = pkg.contributes.views.watchbill;
  const panel = views.find((v) => v.id === "watchbill.panel");
  assert.equal(panel?.when, REPOSITORY_KEY);
  assert.equal(REPOSITORY_KEY, "watchbill.hasRepository");
});

test("a folder with .git, or with .watchbill, is a repository; a folder with neither is not", () => {
  assert.equal(hasRepository([file("/a")], has("/a/.git")), true);
  assert.equal(hasRepository([file("/a")], has("/a/.watchbill")), true);
  assert.equal(hasRepository([file("/a")], has()), false);
  assert.equal(hasRepository([], has("/a/.git")), false);
  // A folder that is not on the file system is not looked in.
  assert.equal(hasRepository([{ scheme: "vscode-remote", path: "/a" }], has("/a/.git")), false);
});

test("wb runs in the folder that holds .watchbill, else in the first that holds .git", () => {
  const folders = [file("/a"), file("/b"), file("/c")];
  assert.equal(pickRepository(folders, has("/a/.git", "/c/.watchbill")), "/c");
  assert.equal(pickRepository(folders, has("/b/.git", "/c/.git")), "/b");
  assert.equal(pickRepository(folders, has()), undefined);
});

test("the context key is set true with a git repository and false without one", async () => {
  const set: [string, unknown][] = [];
  const setContext = async (key: string, value: unknown) => void set.push([key, value]);
  await syncRepositoryContext([file("/a")], has("/a/.git"), setContext);
  await syncRepositoryContext([file("/a")], has(), setContext);
  await syncRepositoryContext([], has(), setContext);
  assert.deepEqual(set, [
    [REPOSITORY_KEY, true],
    [REPOSITORY_KEY, false],
    [REPOSITORY_KEY, false],
  ]);
});

test("where there is no git repository, no wb runs, and the line says so", async () => {
  let ran = false;
  const exec: Exec = async () => {
    ran = true;
    return { code: 0, stdout: "", stderr: "" };
  };
  const folder = pickRepository([file("/a")], has());
  await assert.rejects(
    runWb(["status"], { trusted: true, flatpak: false, folder, noRepository: folder === undefined }, exec),
    (err: WbRefusal) => err.kind === "no-repository" && /git repository/.test(err.message),
  );
  assert.equal(ran, false);
});

test("in a git repository wb has not set up, wb runs and its status 2 is the one line of today", async () => {
  const exec: Exec = async () => ({ code: 2, stdout: "", stderr: "not a watchbill repository\n" });
  const folder = pickRepository([file("/a")], has("/a/.git"));
  assert.equal(folder, "/a");
  await assert.rejects(
    runWb(["status"], { trusted: true, flatpak: false, folder, noRepository: false }, exec),
    (err: WbRefusal) => err.kind === "not-set-up",
  );
});
