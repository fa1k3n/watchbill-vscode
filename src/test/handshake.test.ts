import { strict as assert } from "node:assert";
import { test } from "node:test";
import { handshake, versionLine } from "../wb/handshake";
import { Exec, WbRefusal } from "../wb/run";

const trusted = { trusted: true, flatpak: false };
const say = (stdout: string): Exec => async () => ({ code: 0, stdout, stderr: "" });

test("a wb of 0.13.0 or later passes the handshake, and its version is kept", async () => {
  const v = await handshake(trusted, say("0.13.0\n"));
  assert.deepEqual(v, { major: 0, minor: 13, patch: 0 });
});

test("a wb older than 0.13.0 is said in one line, naming both versions", async () => {
  await assert.rejects(handshake(trusted, say("wb 0.12.1\n")), (err: WbRefusal) => {
    assert.equal(err.kind, "too-old");
    assert.match(err.message, /0\.12\.1/);
    assert.match(err.message, /0\.13\.0/);
    return true;
  });
});

test("output that is no version of wb is said, and nothing more is run", async () => {
  await assert.rejects(handshake(trusted, say("something else\n")), (err: WbRefusal) => {
    assert.equal(err.kind, "unknown-version");
    return true;
  });
});

// #56: Show wb Version answers in a notification, from the same handshake.
test("the line of Show wb Version names wb and its version, as wb --version gives it", async () => {
  let ran: string[] = [];
  const exec: Exec = async (program, args) => {
    ran = [program, ...args];
    return { code: 0, stdout: "wb 0.14.2 (commit 1a2b3c4, build 2026-12-04)\n", stderr: "" };
  };
  assert.equal(await versionLine(trusted, exec), "wb 0.14.2");
  assert.deepEqual(ran, ["wb", "--version"]);
});

test("Show wb Version fails as the handshake fails: a version it does not know, or no wb", async () => {
  await assert.rejects(versionLine(trusted, say("wb 0.12.1\n")), (err: WbRefusal) => err.kind === "too-old");
  await assert.rejects(versionLine(trusted, say("something else\n")), (err: WbRefusal) => err.kind === "unknown-version");
  const missing: Exec = async () => {
    throw Object.assign(new Error("spawn wb ENOENT"), { code: "ENOENT" });
  };
  await assert.rejects(versionLine(trusted, missing), (err: WbRefusal) => err.kind === "missing");
});

test("Show wb Version runs nothing in a workspace that is not trusted", async () => {
  let ran = false;
  const exec: Exec = async () => {
    ran = true;
    return { code: 0, stdout: "wb 0.14.2\n", stderr: "" };
  };
  await assert.rejects(versionLine({ trusted: false, flatpak: false }, exec), (err: WbRefusal) => err.kind === "untrusted");
  assert.equal(ran, false);
});
