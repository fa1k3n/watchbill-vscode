import { strict as assert } from "node:assert";
import { test } from "node:test";
import { handshake } from "../wb/handshake";
import { Exec, WbRefusal } from "../wb/run";

const trusted = { trusted: true, flatpak: false };
const say = (stdout: string): Exec => async () => ({ code: 0, stdout, stderr: "" });

test("a wb of 0.13.0 or later passes the handshake, and its version is kept", async () => {
  const v = await handshake(trusted, say("wb 0.13.0\n"));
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
