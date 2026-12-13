import { strict as assert } from "node:assert";
import { test } from "node:test";
import { findRepositories, pickShown, repositoryOf, ShownRepository, viewTitle, watchPlaces } from "../wb/where";

// #88: the repositories are found as VS Code's Git finds them: at the top of each workspace folder, one level down,
// and the repository that holds a file open in an editor, however deep. The panel and the status bar show the
// repository of the active editor's file, and the view's title names it where there is more than one.

const has = (...present: string[]) => (p: string) => present.includes(p);
const file = (path: string) => ({ scheme: "file", path });
/** A directory listing: the names in each folder, as `readdirSync` gives them. */
const listing = (tree: Record<string, string[]>) => (dir: string) => tree[dir] ?? [];

test("#88: a repository one level down in a workspace folder is found", () => {
  const found = findRepositories(
    [file("/w")],
    has("/w/watchbill-trial/.watchbill", "/w/watchbill-trial/.git"),
    listing({ "/w": ["notes", "watchbill-trial"] }),
    [],
  );
  assert.deepEqual(found, ["/w/watchbill-trial"]);
});

test("#88: the top of a folder comes first, then the folders one level down, by name; .git or .watchbill each count", () => {
  const found = findRepositories(
    [file("/w"), file("/v")],
    has("/w/.git", "/w/zeta/.git", "/w/alpha/.watchbill", "/v/b/.git"),
    listing({ "/w": ["zeta", "alpha", ".git"], "/v": ["b"] }),
    [],
  );
  assert.deepEqual(found, ["/w", "/w/alpha", "/w/zeta", "/v/b"]);
});

test("#88: no deeper than one level, node_modules is not looked in, and a folder not on the file system is not", () => {
  const found = findRepositories(
    [file("/w"), { scheme: "vscode-remote", path: "/r" }],
    has("/w/a/b/.git", "/w/node_modules/.git", "/r/.git", "/r/x/.git"),
    listing({ "/w": ["a", "node_modules"], "/w/a": ["b"], "/r": ["x"] }),
    [],
  );
  assert.deepEqual(found, []);
});

test("#88: the repository of a file open in an editor, however deep, is found, after the others, once", () => {
  const exists = has("/w/top/.git", "/w/src/deep/lib/.git");
  const tree = listing({ "/w": ["src", "top"], "/w/src": ["deep"] });
  const found = findRepositories([file("/w")], exists, tree, ["/w/src/deep/lib/x/y.c", "/w/top/a.c", "/w/src/deep/lib/z.c"]);
  assert.deepEqual(found, ["/w/top", "/w/src/deep/lib"]);
});

test("#88: the repository of a file is the nearest folder above it that holds .git, inside its workspace folder", () => {
  const folders = [file("/w")];
  assert.equal(repositoryOf("/w/a/b/c/file.rs", folders, has("/w/a/.git", "/w/a/b/.git")), "/w/a/b");
  // A .git file, as in a worktree or a submodule, counts as Git counts it.
  assert.equal(repositoryOf("/w/a/file.rs", folders, has("/w/a/.git")), "/w/a");
  assert.equal(repositoryOf("/w/file.rs", folders, has("/w/.git")), "/w");
  assert.equal(repositoryOf("/w/a/file.rs", folders, has()), undefined);
  // Above the workspace folder is not looked in, and a file outside every folder has none.
  assert.equal(repositoryOf("/w/a/file.rs", folders, has("/.git")), undefined);
  assert.equal(repositoryOf("/elsewhere/r/file.rs", folders, has("/elsewhere/r/.git")), undefined);
});

test("#88: the repository shown is the active editor's, the deepest that holds its file", () => {
  const repos = ["/w/a", "/w/b", "/w/a/sub"];
  const exists = has("/w/a/.git", "/w/b/.watchbill", "/w/b/.git", "/w/a/sub/.git");
  assert.equal(pickShown(repos, "/w/a/src/main.rs", exists), "/w/a");
  assert.equal(pickShown(repos, "/w/a/sub/x.c", exists), "/w/a/sub");
  // A folder whose name only starts as a repository's does is not inside it.
  assert.equal(pickShown(["/w/a", "/w/ab"], "/w/ab/x.c", has("/w/a/.git", "/w/ab/.git")), "/w/ab");
});

test("#88: with no file open, or a file outside any repository, the first with .watchbill is shown, else the first with .git", () => {
  const exists = has("/w/a/.git", "/w/b/.git", "/w/b/.watchbill");
  assert.equal(pickShown(["/w/a", "/w/b"], undefined, exists), "/w/b");
  assert.equal(pickShown(["/w/a", "/w/b"], "/elsewhere/x.c", exists), "/w/b");
  assert.equal(pickShown(["/w/a", "/w/b"], undefined, has("/w/a/.git", "/w/b/.git")), "/w/a");
  // Nothing runs where no repository is found.
  assert.equal(pickShown([], "/w/a/x.c", exists), undefined);
});

test("#88: the panel follows the active editor between two repositories, and reads again only when it moves", () => {
  const exists = has("/w/a/.git", "/w/b/.git", "/w/b/.watchbill");
  const shown = new ShownRepository(() => ["/w/a", "/w/b"], exists);
  // Before any editor: the first with .watchbill.
  assert.equal(shown.shown, "/w/b");
  assert.equal(shown.move("/w/a/build.rs"), true);
  assert.equal(shown.shown, "/w/a");
  assert.equal(shown.move("/w/a/src/lib.rs"), false);
  assert.equal(shown.shown, "/w/a");
  assert.equal(shown.move("/w/b/build.rs"), true);
  assert.equal(shown.shown, "/w/b");
  // No editor active: back to the first with .watchbill, which is shown already.
  assert.equal(shown.move(undefined), false);
  assert.equal(shown.move("/w/a/build.rs"), true);
  assert.equal(shown.move(undefined), true);
  assert.equal(shown.shown, "/w/b");
});

test("#88: the panel follows the repositories found when they change", () => {
  let repos = ["/w/a"];
  const shown = new ShownRepository(() => repos, has("/w/a/.git", "/w/b/.git"));
  assert.equal(shown.move("/w/b/x.c"), false);
  assert.equal(shown.shown, "/w/a");
  repos = ["/w/a", "/w/b"];
  assert.equal(shown.move("/w/b/x.c"), true);
  assert.equal(shown.shown, "/w/b");
  repos = [];
  assert.equal(shown.move("/w/b/x.c"), true);
  assert.equal(shown.shown, undefined);
});

test("#88: the view's title names the repository shown where more than one is found", () => {
  assert.equal(viewTitle(["/w/watchbill-trial", "/w/other"], "/w/watchbill-trial"), "Plans · watchbill-trial");
  assert.equal(viewTitle(["/w/watchbill-trial", "/w/other"], "/w/other"), "Plans · other");
  assert.equal(viewTitle(["/w/watchbill-trial"], "/w/watchbill-trial"), "Plans");
  assert.equal(viewTitle([], undefined), "Plans");
});

test("#88: the watchers follow the same places: the top and one level down of each folder, and each repository deeper", () => {
  const places = watchPlaces(
    [file("/w"), { scheme: "vscode-remote", path: "/r" }],
    ["/w", "/w/a", "/w/src/deep/lib"],
  );
  assert.deepEqual(places, [
    { base: "/w", glob: "{.git,.watchbill,*/.git,*/.watchbill}" },
    { base: "/w/src/deep/lib", glob: "{.git,.watchbill}" },
  ]);
});
