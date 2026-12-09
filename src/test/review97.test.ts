import { strict as assert } from "node:assert";
import { test } from "node:test";
import { FOLDER_KEY, KEY, keptFor } from "../panel/last";
import { Moves } from "../panel/reading";
import { TerminalLike, Terminals } from "../wb/terminals";
import { EditorsSeen, ShownRepository } from "../wb/where";
import { planOf, together } from "./golden";

// #88, the first review of PR #97: the panel follows the active editor between repositories, so nothing of one
// repository may be shown, kept or typed into in another.

const has = (...present: string[]) => (p: string) => present.includes(p);

class Fake implements TerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

test("#88 f1: a read that began before the repository shown moved is no longer current, and one begun after is", () => {
  const moves = new Moves();
  const first = moves.start();
  assert.equal(first(), true);
  moves.moved();
  assert.equal(first(), false);
  const second = moves.start();
  assert.equal(second(), true);
  assert.equal(first(), false);
});

test("#88 f2: an idle terminal made in one repository is not typed into for another; a new one is made", () => {
  const made: Fake[] = [];
  let folder: string | undefined = "/w/a";
  const pool = new Terminals(
    () => {
      const t = new Fake();
      made.push(t);
      return t;
    },
    undefined,
    () => folder,
  );
  pool.type(["status"]);
  pool.ended(made[0]);
  folder = "/w/b";
  pool.type(["status"]);
  assert.equal(made.length, 2);
  assert.deepEqual(made[0].sent, ["wb 'status'"]);
  assert.deepEqual(made[1].sent, ["wb 'status'"]);
});

test("#88 f2: an idle terminal is used again for the repository it was made in", () => {
  const made: Fake[] = [];
  let folder: string | undefined = "/w/a";
  const pool = new Terminals(
    () => {
      const t = new Fake();
      made.push(t);
      return t;
    },
    undefined,
    () => folder,
  );
  pool.type(["status"]);
  pool.ended(made[0]);
  folder = "/w/b";
  pool.type(["doctor"]);
  pool.ended(made[1]);
  folder = "/w/a";
  pool.type(["status", "42"]);
  assert.equal(made.length, 2);
  assert.deepEqual(made[0].sent, ["wb 'status'", "wb 'status' '42'"]);
});

test("#88 f3: an active editor that is not a file keeps the repository shown while a file is open", () => {
  const shown = new ShownRepository(() => ["/w/a", "/w/b"], has("/w/a/.git", "/w/b/.git", "/w/b/.watchbill"));
  assert.equal(shown.move("/w/a/build.rs", true), true);
  assert.equal(shown.shown, "/w/a");
  // The Settings editor, a webview or an untitled file: files are still open.
  assert.equal(shown.move(undefined, true), false);
  assert.equal(shown.shown, "/w/a");
  // The last file closed: back to the first with .watchbill.
  assert.equal(shown.move(undefined, false), true);
  assert.equal(shown.shown, "/w/b");
});

test("#88 f3: a repository shown that is no longer found is not kept, though a file is open", () => {
  let repos = ["/w/a", "/w/b"];
  const shown = new ShownRepository(() => repos, has("/w/a/.git", "/w/b/.git", "/w/b/.watchbill"));
  shown.move("/w/a/build.rs", true);
  repos = ["/w/b"];
  assert.equal(shown.move(undefined, true), true);
  assert.equal(shown.shown, "/w/b");
});

test("#88 f4: the kept reading is shown again only in the folder it was read in", () => {
  const kept = { version: "0.13.0", at: 1000, lines: together([planOf("running")]).split("\n").filter((l) => l !== "") };
  assert.notEqual(FOLDER_KEY, KEY);
  assert.ok(keptFor(kept, "/w/a", "/w/a"));
  assert.equal(keptFor(kept, "/w/a", "/w/b"), null);
  // A reading kept before #88 says no folder: it is not shown.
  assert.equal(keptFor(kept, undefined, "/w/a"), null);
  assert.equal(keptFor(kept, "/w/a", undefined), null);
  assert.equal(keptFor(undefined, "/w/a", "/w/a"), null);
});

test("#88 f7: the editors are worked out again only where the active file or the set of open files changed", () => {
  const seen = new EditorsSeen();
  assert.equal(seen.changed("/w/a/x.c", ["/w/a/x.c", "/w/b/y.c"]), true);
  // A tab turned dirty, was pinned or moved: the same files.
  assert.equal(seen.changed("/w/a/x.c", ["/w/a/x.c", "/w/b/y.c"]), false);
  assert.equal(seen.changed("/w/a/x.c", ["/w/b/y.c", "/w/a/x.c"]), false);
  assert.equal(seen.changed("/w/b/y.c", ["/w/b/y.c", "/w/a/x.c"]), true);
  assert.equal(seen.changed("/w/b/y.c", ["/w/b/y.c"]), true);
  assert.equal(seen.changed(undefined, ["/w/b/y.c"]), true);
});
