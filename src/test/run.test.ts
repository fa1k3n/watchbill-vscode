import { strict as assert } from "node:assert";
import { test } from "node:test";
import { Exec, runWb, WbRefusal } from "../wb/run";

const trusted = { trusted: true, flatpak: false };

function exec(result: { code: number; stdout?: string; stderr?: string } | "missing"): Exec & { calls: string[][] } {
  const calls: string[][] = [];
  const fn = async (program: string, args: string[]) => {
    calls.push([program, ...args]);
    if (result === "missing") {
      const err = new Error("spawn wb ENOENT") as NodeJS.ErrnoException;
      err.code = "ENOENT";
      throw err;
    }
    return { code: result.code, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
  };
  return Object.assign(fn, { calls });
}

test("wb is run as a program with an argument list, never through a shell", async () => {
  const e = exec({ code: 0, stdout: "ok\n" });
  const out = await runWb(["status", "42"], trusted, e);
  assert.deepEqual(e.calls, [["wb", "status", "42"]]);
  assert.equal(out.stdout, "ok\n");
});

test("in a workspace that is not trusted, no wb command runs", async () => {
  const e = exec({ code: 0 });
  await assert.rejects(runWb(["status"], { trusted: false, flatpak: false }, e), (err: WbRefusal) => {
    assert.equal(err.kind, "untrusted");
    return true;
  });
  assert.equal(e.calls.length, 0);
});

test("in a Flatpak VS Code, no wb command runs, and the line says why", async () => {
  const e = exec({ code: 0 });
  await assert.rejects(runWb(["status"], { trusted: true, flatpak: true }, e), (err: WbRefusal) => {
    assert.equal(err.kind, "flatpak");
    assert.match(err.message, /Flatpak/);
    return true;
  });
  assert.equal(e.calls.length, 0);
});

test("wb not on PATH is said in one line", async () => {
  await assert.rejects(runWb(["status"], trusted, exec("missing")), (err: WbRefusal) => {
    assert.equal(err.kind, "missing");
    assert.match(err.message, /PATH/);
    return true;
  });
});

test("a repository not set up (wb ends with 2) is said in one line", async () => {
  await assert.rejects(runWb(["status"], trusted, exec({ code: 2, stderr: "wb: not set up\n" })), (err: WbRefusal) => {
    assert.equal(err.kind, "not-set-up");
    return true;
  });
});

test("an exit status of 1 is a result, not an error: wb said it does not hold", async () => {
  const out = await runWb(["check"], trusted, exec({ code: 1, stdout: "differs\n" }));
  assert.equal(out.code, 1);
});
