import { strict as assert } from "node:assert";
import { test } from "node:test";
import { loadPanel, statusBarOf } from "../panel/load";
import { Exec, Where } from "../wb/run";
import { example, lines, planOf, together } from "./golden";

// What the panel does when it cannot read, and in what order it asks `wb`: the version first (#19), then the status.

const trusted: Where = { trusted: true, flatpak: false };

function fake(version: string, status: { code?: number; stdout: string; stderr?: string }) {
  const calls: string[][] = [];
  const exec: Exec = async (program, args) => {
    calls.push([program, ...args]);
    if (args[0] === "--version") {
      return { code: 0, stdout: version, stderr: "" };
    }
    return { code: status.code ?? 0, stdout: status.stdout, stderr: status.stderr ?? "" };
  };
  return { calls, exec };
}

test("wb is asked its version first, then its status as JSON, each as a program with an argument list", async () => {
  const { calls, exec } = fake("wb 0.13.0\n", { stdout: example("plan_to_accept") });
  const loaded = await loadPanel(trusted, exec, 0);
  assert.deepEqual(calls, [
    ["wb", "--version"],
    ["wb", "status", "--format", "json"],
  ]);
  assert.equal(loaded.state, "shown");
});

test("a repository wb reads is shown, with its panel and its paths to watch", async () => {
  const { exec } = fake("wb 0.13.0\n", { stdout: example("plan_to_accept") });
  const loaded = await loadPanel(trusted, exec, 0);
  assert.ok(loaded.state === "shown");
  assert.equal(loaded.panel.groups[0].rows[0].number, planOf("plan_to_accept").number);
  assert.deepEqual(loaded.watch, lines("plan_to_accept")[0].watch);
});

test("wb not on PATH is said in one line, and nothing is shown", async () => {
  const exec: Exec = async () => {
    throw Object.assign(new Error("spawn wb ENOENT"), { code: "ENOENT" });
  };
  const loaded = await loadPanel(trusted, exec, 0);
  assert.ok(loaded.state === "cannot-read");
  assert.equal(loaded.kind, "missing");
  assert.match(loaded.line, /wb is not on PATH/);
  assert.doesNotMatch(loaded.line, /\n/);
});

test("a repository not set up (wb ends with 2) is said in one line, and nothing is shown", async () => {
  const { exec } = fake("wb 0.13.0\n", { code: 2, stdout: "", stderr: "wb: no watchbill.yml\n" });
  const loaded = await loadPanel(trusted, exec, 0);
  assert.ok(loaded.state === "cannot-read");
  assert.equal(loaded.kind, "not-set-up");
  assert.match(loaded.line, /not set up/);
  assert.doesNotMatch(loaded.line, /\n/);
});

test("a format the extension does not know is said, and nothing is shown", async () => {
  const future = example("plan_to_accept").replace(/"format":1/g, '"format":2');
  const { exec } = fake("wb 0.13.0\n", { stdout: future });
  const loaded = await loadPanel(trusted, exec, 0);
  assert.ok(loaded.state === "cannot-read");
  assert.equal(loaded.kind, "unknown-format");
  assert.match(loaded.line, /format 2/);
  assert.equal("panel" in loaded, false);
});

test("a wb older than 0.13.0 is said, and its status is never asked", async () => {
  const { calls, exec } = fake("wb 0.12.1\n", { stdout: example("plan_to_accept") });
  const loaded = await loadPanel(trusted, exec, 0);
  assert.ok(loaded.state === "cannot-read");
  assert.equal(loaded.kind, "too-old");
  assert.deepEqual(calls, [["wb", "--version"]]);
});

test("a status that is not JSON is said, and nothing is shown", async () => {
  const { exec } = fake("wb 0.13.0\n", { stdout: "not json\n" });
  const loaded = await loadPanel(trusted, exec, 0);
  assert.ok(loaded.state === "cannot-read");
  assert.equal(loaded.kind, "unreadable");
});

test("in a Flatpak VS Code the panel says wb and its view need a VS Code from the distribution, and runs nothing", async () => {
  const { calls, exec } = fake("wb 0.13.0\n", { stdout: example("plan_to_accept") });
  const loaded = await loadPanel({ trusted: true, flatpak: true }, exec, 0);
  assert.ok(loaded.state === "cannot-read");
  assert.equal(loaded.kind, "flatpak");
  assert.match(loaded.line, /Flatpak/);
  assert.match(loaded.line, /distribution/);
  assert.deepEqual(calls, []);
});

test("in a workspace that is not trusted the panel says so, and runs nothing", async () => {
  const { calls, exec } = fake("wb 0.13.0\n", { stdout: example("plan_to_accept") });
  const loaded = await loadPanel({ trusted: false, flatpak: false }, exec, 0);
  assert.ok(loaded.state === "cannot-read");
  assert.equal(loaded.kind, "untrusted");
  assert.deepEqual(calls, []);
});

test("an error that is not a refusal of the extension is not swallowed", async () => {
  const exec: Exec = async () => {
    throw new Error("boom");
  };
  await assert.rejects(loadPanel(trusted, exec, 0), /boom/);
});

test("the status bar of a panel that was read is the panel's, and of one that was not is the line's kind", async () => {
  const { exec } = fake("wb 0.13.0\n", { stdout: together([planOf("plan_to_accept"), planOf("waiting_on_a_person")]) });
  const shown = await loadPanel(trusted, exec, 0);
  assert.equal(statusBarOf(shown).text, "wb: 2 need you");
  const missing = await loadPanel(trusted, async () => {
    throw Object.assign(new Error("x"), { code: "ENOENT" });
  }, 0);
  assert.equal(statusBarOf(missing).text, "wb: cannot read");
  assert.equal(statusBarOf(missing).attention, false);
  assert.deepEqual(statusBarOf(missing).reasons, []);
});
