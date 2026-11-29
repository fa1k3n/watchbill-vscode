import { strict as assert } from "node:assert";
import { test } from "node:test";
import { canRead, parseVersion } from "../version";

test("the version is read from the first line of wb --version", () => {
  assert.deepEqual(parseVersion("wb 0.13.0\n"), { major: 0, minor: 13, patch: 0 });
  assert.deepEqual(parseVersion("wb 0.14.2 (commit 1a2b3c4, build 2026-12-04, run 123)\nmore"), {
    major: 0,
    minor: 14,
    patch: 2,
  });
});

test("output that is not a version of wb gives none", () => {
  assert.equal(parseVersion(""), undefined);
  assert.equal(parseVersion("git version 2.47.0"), undefined);
  assert.equal(parseVersion("wb 0.13"), undefined);
  assert.equal(parseVersion("wb 0.13.0x"), undefined);
});

test("a wb older than 0.13.0 cannot be read; 0.13.0 and later can", () => {
  assert.equal(canRead({ major: 0, minor: 12, patch: 9 }), false);
  assert.equal(canRead({ major: 0, minor: 13, patch: 0 }), true);
  assert.equal(canRead({ major: 0, minor: 14, patch: 0 }), true);
  assert.equal(canRead({ major: 1, minor: 0, patch: 0 }), true);
});
