import { strict as assert } from "node:assert";
import { test } from "node:test";
import { panelHtml, makeNonce } from "../panel/html";
import { buildPanel, statusBar } from "../panel/model";
import { Exec, runWb, checkWhere, WbRefusal } from "../wb/run";
import { parseStatus } from "../wb/status";
import { terminalOptions } from "../wb/where";
import { lines } from "./golden";

// The answer to the second look at #1 (PR #42).

// 14. A pinned revision and version that are null.

test("a null pinned revision and version: the bar leaves the pinned part out and does not throw", () => {
  const repo = lines("in_the_flow")[0];
  const nulled = { ...repo, pinned: { version: null, revision: null } };
  const plans = lines("in_the_flow").filter((l) => l.kind !== "repository");
  const text = [nulled, ...plans].map((l) => JSON.stringify(l)).join("\n") + "\n";
  const bar = statusBar(buildPanel(parseStatus(text), 0));
  assert.equal(bar.pinned, "not pinned");
});

test("a pinned revision that is there is still said short", () => {
  const repo = { ...lines("in_the_flow")[0], pinned: { version: "0.13.0", revision: "a1b2c3d4e5f6" } };
  const bar = statusBar(buildPanel(parseStatus(JSON.stringify(repo) + "\n"), 0));
  assert.match(bar.pinned ?? "", /^[0-9a-f]{7} pinned/);
});

// 15. No folder with .watchbill; the terminals' folder.

test("where no folder holds .watchbill, wb is not run, and the line says so", async () => {
  let ran = false;
  const exec: Exec = async () => {
    ran = true;
    return { code: 0, stdout: "", stderr: "" };
  };
  await assert.rejects(
    runWb(["status"], { trusted: true, flatpak: false, noRepository: true }, exec),
    (err: WbRefusal) => err.kind === "no-repository" && !err.message.includes("\n"),
  );
  assert.equal(ran, false);
  assert.throws(() => checkWhere({ trusted: true, flatpak: false, noRepository: true }), WbRefusal);
});

test("the terminals are made in the folder that was read", () => {
  assert.deepEqual(terminalOptions({ folder: "/work/brake" }), {
    name: "wb",
    cwd: "/work/brake",
  });
});

// 17. The untrusted line says when the panel reads.

test("the untrusted line says the panel reads wb once the workspace is trusted", async () => {
  await assert.rejects(runWb(["status"], { trusted: false, flatpak: false }), (err: WbRefusal) =>
    err.message.includes("once the workspace is trusted"),
  );
});

// 4. The badge's text is centred in its pill.

test("the badge is centred: flex, a height and an equal line height", () => {
  const html = panelHtml("n", "x:");
  const rule = /\.badge \{([^}]*)\}/.exec(html)?.[1] ?? "";
  assert.match(rule, /display: inline-flex/);
  assert.match(rule, /align-items: center/);
  assert.match(rule, /justify-content: center/);
  const h = /height: (\d+)px/.exec(rule)?.[1];
  assert.ok(h);
  assert.match(rule, new RegExp(`line-height: ${h}px`));
  assert.match(html, /\.badge\.bad [^}]*\{[^}]*(padding-top|position|transform)/);
});

test("makeNonce still makes a nonce", () => {
  assert.ok(makeNonce().length >= 16);
});

// Buttons: outline pills, centred in their row, in theme colours only.

test("the buttons are outline pills centred in their line, with theme colours, a focus ring, and no colour of their own (#61)", () => {
  const html = panelHtml("n", "x:");
  const rule = /\.act \{([^}]*)\}/.exec(html)?.[1] ?? "";
  assert.match(rule, /align-self: center/);
  assert.match(rule, /border-radius: 999px/);
  assert.match(rule, /background: transparent/);
  assert.match(rule, /border: 1px solid var\(--vscode-button-background\)/);
  assert.match(rule, /color: var\(--vscode-button-background\)/);
  assert.match(html, /\.act:hover \{[^}]*--vscode-toolbar-hoverBackground/);
  assert.match(html, /\.act:focus-visible \{[^}]*--vscode-focusBorder/);
  // Colour is on the row's icon alone (#61): a pill of a row that needs the person is not amber.
  assert.doesNotMatch(html, /\.act \{[^}]*--vscode-editorWarning-foreground/);
  assert.doesNotMatch(rule, /#[0-9a-fA-F]{3,6}\b|rgb\(/);
});
