import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { handshake } from "../wb/handshake";
import { loadPanel } from "../panel/load";
import { panelHtml } from "../panel/html";
import { Exec, WbRefusal, Where } from "../wb/run";
import { parseStatus } from "../wb/status";
import { REPOSITORY_KEY } from "../wb/where";
import { example } from "./golden";

// #87: where wb cannot be read, one line shows with the step that puts it right, the filter box is hidden, and the
// commands that need a repository are hidden where there is none.

const trusted: Where = { trusted: true, flatpak: false };
const pkg = JSON.parse(readFileSync(join(__dirname, "..", "..", "package.json"), "utf8"));
const say = (stdout: string): Exec => async () => ({ code: 0, stdout, stderr: "" });

test("a wb older than 0.13.0 is too old, and the line ends with the step", async () => {
  await assert.rejects(handshake(trusted, say("wb 0.12.0\n")), (err: WbRefusal) => {
    assert.equal(err.kind, "too-old");
    assert.equal(err.message, "wb 0.12.0 is too old for this extension. Install wb 0.13.0 or later.");
    return true;
  });
});

test("output that is no version says what to install", async () => {
  await assert.rejects(handshake(trusted, say("something else\n")), (err: WbRefusal) => {
    assert.equal(err.kind, "unknown-version");
    assert.equal(err.message, "wb --version printed no version this extension knows. Install wb 0.13.0 or later.");
    return true;
  });
});

test("a format not known says to update the extension", () => {
  const two = example("in_the_flow").replace(/"format":1/g, '"format":2');
  assert.throws(
    () => parseStatus(two),
    (err: WbRefusal) => {
      assert.equal(err.kind, "unknown-format");
      assert.equal(err.message, "wb status printed format 2, which this extension does not read. Update the Watchbill extension.");
      return true;
    },
  );
});

test("the panel says wb is not installed, and how to install it", async () => {
  const exec: Exec = async () => {
    throw Object.assign(new Error("spawn wb ENOENT"), { code: "ENOENT" });
  };
  const loaded = await loadPanel(trusted, exec, 0);
  assert.ok(loaded.state === "cannot-read");
  assert.equal(loaded.kind, "missing");
  assert.equal(loaded.line, "wb is not on PATH. Install the watchbill RPM, 0.13.0 or later, on the machine of the repository.");
});

function notSetUp(version: string, stderr: string): Exec {
  return async (_p, args) =>
    args[0] === "--version" ? { code: 0, stdout: version, stderr: "" } : { code: 2, stdout: "", stderr };
}

const asked = "wb status: .watchbill/watchbill.yml is not there. Watchbill is not set up in this repository.\n";

test("where wb status ends with 2, the line is Watchbill is not set up, once, with no guess and no words of wb", async () => {
  const loaded = await loadPanel(trusted, notSetUp("0.13.0\n", asked), 0);
  assert.ok(loaded.state === "cannot-read");
  assert.equal(loaded.kind, "not-set-up");
  assert.equal(loaded.line, "Watchbill is not set up in this repository. Run wb init.");
});

test("where wb --version ends with 2, the line is the same", async () => {
  const exec: Exec = async () => ({ code: 2, stdout: "", stderr: asked });
  const loaded = await loadPanel(trusted, exec, 0);
  assert.ok(loaded.state === "cannot-read");
  assert.equal(loaded.kind, "not-set-up");
  assert.equal(loaded.line, "Watchbill is not set up in this repository. Run wb init.");
});

test("wb's own words of that refusal go to the log sink, not into the line", async () => {
  const log: string[] = [];
  // The sink is the fifth argument of loadPanel; the builder may shape it, as long as a function of one line is taken.
  const load = loadPanel as unknown as (...a: unknown[]) => ReturnType<typeof loadPanel>;
  const loaded = await load(trusted, notSetUp("0.13.0\n", asked), 0, undefined, (l: string) => log.push(l));
  assert.ok(loaded.state === "cannot-read");
  assert.doesNotMatch(loaded.line, /watchbill\.yml|used wrongly/);
  assert.ok(log.some((l) => l.includes(".watchbill/watchbill.yml is not there")), `log was ${JSON.stringify(log)}`);
});

// The page.

const html = panelHtml("n", "x:");
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};

test("the hidden attribute holds on the filter box: a rule makes [hidden] display none, after .search's display", () => {
  const hiddenRule = /\n {2}(?:\[hidden\]|\.search\[hidden\]) \{[^}]*display: none(?: !important)?;?[^}]*\}/.exec(html);
  assert.ok(hiddenRule, "no rule that [hidden] is display: none");
  const important = /display: none !important/.test(hiddenRule[0]);
  const after = hiddenRule.index > html.indexOf("\n  .search {");
  assert.ok(important || after, "the [hidden] rule must be !important or come after .search");
  assert.match(rule(".search"), /display: flex/);
});

test("the filter box is hidden where there is no data or wb cannot be read", () => {
  assert.match(html, /search\.hidden = !data \|\| data\.state === "cannot-read";/);
});

// Already green before #87: the page draws only the one line and returns.
test("in cannot-read the page draws the one line and nothing after it", () => {
  assert.match(html, /if \(data\.state === "cannot-read"\) \{ top\.append\(el\("p", "line", data\.line\)\); return; \}/);
});

// The Command Palette.

test("Show version, wb status in a terminal and Refresh are in the Command Palette only where there is a repository", () => {
  assert.equal(REPOSITORY_KEY, "watchbill.hasRepository");
  const palette: { command: string; when?: string }[] = pkg.contributes.menus.commandPalette;
  for (const command of ["watchbill.showVersion", "watchbill.status", "watchbill.refresh"]) {
    const entry = palette.find((e) => e.command === command);
    assert.equal(entry?.when, "watchbill.hasRepository", command);
  }
});

test("the view passes its log sink to the read, and extension.ts sets it to the Output channel", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  assert.match(view, /loadPanel\([^\n]*\(line\) => this\.log\?\.\(line\)\)/);
  const extension = readFileSync(join(__dirname, "..", "..", "src", "extension.ts"), "utf8");
  assert.match(extension, /panel\.log = \(line\) => output\.appendLine\(line\);/);
});
