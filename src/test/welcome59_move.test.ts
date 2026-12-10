import { strict as assert } from "node:assert";
import { test } from "node:test";
import { initialise, InitUi } from "../panel/commands";
import { Loaded, NOT_SET_UP_KEY, readingView, WRITTEN_KEY } from "../panel/load";
import { WelcomeKeys } from "../panel/welcome";
import { Exec, Io, setCommandLog, Where } from "../wb/run";

// #59, the first review of PR #100 (f1, f2, f5): the welcome's two context keys belong to the repository they were read
// in. Where the view shows nothing (the active editor moved to another repository, #88, or a read failed with nothing
// shown before it), both keys are false again, so the welcome of one repository is never shown for another, and the
// read's progress goes to the view that is shown. Initialise wb acts only on the repository whose welcome is shown. The
// keys are worked out by a part that does not import VS Code, so that it is tested as it runs.

const notSetUp: Loaded = { state: "cannot-read", kind: "not-set-up", line: "x" };
const read = { state: "shown" } as const;

/** The keys, with a file system that holds only the paths given; each key set, and each path asked, in order. */
function keys(...there: string[]) {
  const sets: [string, boolean][] = [];
  const asked: string[] = [];
  const k = new WelcomeKeys(
    (key, value) => sets.push([key, value]),
    (path) => (asked.push(path), there.includes(path)),
  );
  return { k, sets, asked };
}

test("a read that says the repository is not set up sets both keys, for the repository it was read in", () => {
  const { k, sets } = keys("/a/.watchbill");
  k.show(notSetUp, "/a");
  assert.deepEqual(sets, [
    [NOT_SET_UP_KEY, true],
    [WRITTEN_KEY, true],
  ]);
  assert.equal(k.welcome, "/a");
});

test("the keys reset when the view shows nothing: a move to another repository, or a failed read with nothing before", () => {
  const { k, sets } = keys("/a/.watchbill");
  k.show(notSetUp, "/a");
  sets.length = 0;
  k.show(undefined, "/b");
  assert.deepEqual(sets, [
    [NOT_SET_UP_KEY, false],
    [WRITTEN_KEY, false],
  ]);
  assert.equal(k.welcome, undefined, "no welcome is shown for /b before its own read");
  assert.equal(readingView(undefined), "watchbill.panel", "the next read's progress is on the jobs panel, which is shown again");
});

test("a move between two repositories not set up: the welcome is the second's only after its own read", () => {
  const { k } = keys();
  k.show(notSetUp, "/a");
  k.show(undefined, "/b");
  assert.equal(k.welcome, undefined);
  k.show(notSetUp, "/b");
  assert.equal(k.welcome, "/b");
});

test("where wb status is read, the welcome goes and no path is looked for", () => {
  const { k, sets, asked } = keys("/a/.watchbill");
  k.show(notSetUp, "/a");
  sets.length = 0;
  asked.length = 0;
  k.show(read, "/a");
  assert.deepEqual(sets, [
    [NOT_SET_UP_KEY, false],
    [WRITTEN_KEY, false],
  ]);
  assert.deepEqual(asked, []);
  assert.equal(k.welcome, undefined);
});

test("each key is set only where it changes, and nothing is set before the first read changes it", () => {
  const { k, sets } = keys();
  k.show(undefined, "/a");
  k.show(read, "/a");
  assert.deepEqual(sets, []);
  k.show(notSetUp, "/a");
  k.show(notSetUp, "/a");
  assert.deepEqual(sets, [[NOT_SET_UP_KEY, true]]);
});

// Initialise wb acts only on the repository whose welcome is shown.

function setup(welcome: string | undefined) {
  const calls: string[][] = [];
  const asked: string[] = [];
  const exec: Exec = async (_program, args) => {
    calls.push(args);
    return { code: 0, stdout: "", stderr: "" };
  };
  const ui: InitUi = {
    welcome: () => welcome,
    confirm: async (message: string) => {
      asked.push(message);
      return "Initialise wb";
    },
  };
  const io: Io = { log: () => {}, fail: () => {}, progress: (task) => task(), exec, ended: () => {} };
  setCommandLog(() => {});
  return { ui, io, calls, asked };
}

test.afterEach(() => setCommandLog(undefined));

test("Initialise wb asks nothing and runs nothing where the welcome shown is another repository's, or none", async () => {
  const where: Where = { trusted: true, flatpak: false, folder: "/b" };
  for (const welcome of ["/a", undefined]) {
    const s = setup(welcome);
    await initialise(where, s.ui, s.io);
    assert.deepEqual(s.asked, [], String(welcome));
    assert.deepEqual(s.calls, [], String(welcome));
  }
});

test("Initialise wb runs in the repository whose welcome is shown", async () => {
  const s = setup("/b");
  await initialise({ trusted: true, flatpak: false, folder: "/b" }, s.ui, s.io);
  assert.deepEqual(s.calls, [["init", "--yes"]]);
});
