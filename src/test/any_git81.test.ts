import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Exec, runWb, WbRefusal } from "../wb/run";
import { loadPanel, statusBarOf } from "../panel/load";
import { hasRepository, pickRepository, REPOSITORY_KEY, syncRepositoryContext, watchRepository } from "../wb/where";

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
  // Changed by #59: the key is one part of the panel's `when`, which also hides it where the welcome is shown.
  assert.ok((panel?.when ?? "").split("&&").map((p) => p.trim()).includes(REPOSITORY_KEY), panel?.when);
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

// Review of PR #82, finding 1: a repository made or removed after the window opened is found, as the Git extension does.

test("it also starts when VS Code has finished starting, so that a git init later is seen", () => {
  assert.ok(pkg.activationEvents.includes("onStartupFinished"));
});

class FakeWatcher {
  created: (() => void)[] = [];
  deleted: (() => void)[] = [];
  disposed = false;
  onDidCreate(l: () => void) {
    this.created.push(l);
  }
  onDidDelete(l: () => void) {
    this.deleted.push(l);
  }
  dispose() {
    this.disposed = true;
  }
}

test("the key turns true when .git appears in a folder, and false when it goes", async () => {
  const present = new Set<string>();
  const exists = (p: string) => present.has(p);
  const folders = [file("/a")];
  const made = new Map<string, FakeWatcher>();
  const set: unknown[] = [];
  const watch = watchRepository(
    folders,
    (folder) => {
      const w = new FakeWatcher();
      made.set(folder, w);
      return w;
    },
    () => void syncRepositoryContext(folders, exists, async (_k, v) => void set.push(v)),
  );
  const w = made.get("/a")!;
  present.add("/a/.git");
  w.created.forEach((l) => l());
  present.delete("/a/.git");
  w.deleted.forEach((l) => l());
  await Promise.resolve();
  assert.deepEqual(set, [true, false]);
  watch.dispose();
  assert.equal(w.disposed, true);
});

test("only a folder on the file system is watched, one watcher each", () => {
  const made: string[] = [];
  watchRepository(
    [file("/a"), { scheme: "vscode-remote", path: "/r" }, file("/b")],
    (folder) => {
      made.push(folder);
      return new FakeWatcher();
    },
    () => {},
  );
  assert.deepEqual(made, ["/a", "/b"]);
});

// Finding 3: with no repository nothing of Watchbill shows, the status bar included.

// Changed by #59: where wb is not set up the status bar shows nothing either, as Git with no repository (provisional,
// for the owner to agree in the review of #59).
test("the status bar is hidden where no folder holds a repository, and where wb is not set up", async () => {
  const exec: Exec = async () => ({ code: 2, stdout: "", stderr: "x\n" });
  const none = statusBarOf(await loadPanel({ trusted: true, flatpak: false, noRepository: true }, exec, 0));
  assert.equal(none.hidden, true);
  const notSetUp = statusBarOf(await loadPanel({ trusted: true, flatpak: false, folder: "/a" }, exec, 0));
  assert.equal(notSetUp.hidden, true);
});

test("the status bar is hidden where no folder holds a repository, also where the workspace is not trusted", async () => {
  const exec: Exec = async () => ({ code: 0, stdout: "", stderr: "" });
  const loaded = await loadPanel({ trusted: false, flatpak: false, noRepository: true }, exec, 0);
  assert.equal(statusBarOf(loaded).hidden, true);
  // Untrusted with a repository is still shown as "cannot read".
  const withRepo = await loadPanel({ trusted: false, flatpak: false, folder: "/a" }, exec, 0);
  assert.notEqual(statusBarOf(withRepo).hidden, true);
});
