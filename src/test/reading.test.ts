import { strict as assert } from "node:assert";
import { test } from "node:test";
import { Reader } from "../panel/reading";

// #48: every read of wb runs inside VS Code's progress on the view, and the status bar spins while it runs.

function harness(load: () => Promise<void>) {
  const events: string[] = [];
  const progress = async <T>(task: () => Promise<T>): Promise<T> => {
    events.push("begin");
    try {
      return await task();
    } finally {
      events.push("end");
    }
  };
  const reader = new Reader(progress, load, (busy) => events.push(busy ? "busy" : "idle"), () => events.push("error"));
  return { events, reader };
}

test("a read runs inside the progress, and the progress ends when the read ends", async () => {
  const seen: string[] = [];
  const { events, reader } = harness(async () => { seen.push("load"); });
  await reader.refresh();
  assert.deepEqual(seen, ["load"]);
  assert.deepEqual(events, ["busy", "begin", "end", "idle"]);
});

test("the progress ends when the read throws, and the error is said", async () => {
  const { events, reader } = harness(async () => { throw new Error("no"); });
  await reader.refresh();
  assert.deepEqual(events, ["busy", "begin", "end", "error", "idle"]);
});

test("a read asked for while one runs starts no second progress; the one read that follows has its own", async () => {
  let release: () => void = () => {};
  let calls = 0;
  const { events, reader } = harness(() => {
    calls += 1;
    return calls === 1 ? new Promise<void>((r) => { release = r; }) : Promise.resolve();
  });
  const first = reader.refresh();
  await reader.refresh();
  await reader.refresh();
  assert.deepEqual(events, ["busy", "begin"]);
  release();
  await first;
  await new Promise((r) => setImmediate(r));
  assert.equal(calls, 2);
  assert.deepEqual(events.filter((e) => e === "begin").length, 2);
  assert.deepEqual(events.filter((e) => e === "end").length, 2);
});

test("the status bar's text spins while reading, and not after", async () => {
  const { spinning } = await import("../panel/reading");
  assert.equal(spinning("wb: 1 needs you", true), "$(sync~spin) wb: 1 needs you");
  assert.equal(spinning("wb: 1 needs you", false), "wb: 1 needs you");
});

test("Refresh is a ↻ in the view's title bar, as in Explorer and Source Control, and not a button in the panel", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const pkg = JSON.parse(readFileSync(join(__dirname, "..", "..", "package.json"), "utf8"));
  const command = pkg.contributes.commands.find((c: { command: string }) => c.command === "watchbill.refresh");
  assert.equal(command.icon, "$(refresh)");
  const title = pkg.contributes.menus["view/title"];
  assert.ok(title.some((m: { command: string; when: string; group: string }) =>
    m.command === "watchbill.refresh" && m.when === "view == watchbill.panel" && m.group === "navigation"));
  const { panelHtml } = await import("../panel/html");
  const html = panelHtml("n", "x:");
  assert.doesNotMatch(html, /"Refresh"/);
  assert.doesNotMatch(html, /type: "refresh"/);
});

test("a text that starts with a codicon spins in its place, so the item stays one icon and its words (#61)", async () => {
  const { spinning } = await import("../panel/reading");
  assert.equal(spinning("$(person) 1 needs you", true), "$(sync~spin) 1 needs you");
  assert.equal(spinning("$(check) nothing needs you", true), "$(sync~spin) nothing needs you");
  assert.equal(spinning("$(person) 1 needs you", false), "$(person) 1 needs you");
});
