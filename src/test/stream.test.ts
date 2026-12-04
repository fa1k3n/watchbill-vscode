import { strict as assert } from "node:assert";
import { test } from "node:test";
import { loadPanel } from "../panel/load";
import { Exec, execProgram, runWb, Where } from "../wb/run";
import { readStatus, Status } from "../wb/status";
import { planOf, together } from "./golden";

// #64: the panel reads the output of `wb status --format json` as it comes, line by line, and adds or updates each
// plan's row as its line arrives. Until fa1k3n/watchbill#570 is installed the lines all come at the end; either works.

const trusted: Where = { trusted: true, flatpak: false };
const text = together([planOf("plan_to_accept"), planOf("running"), planOf("waiting_on_a_person")]);

/** A `wb` that gives each line as it writes it, and says between them what it has written so far. */
function streaming(stdout: string, seen: string[]): Exec {
  return async (_program, args, _cwd, onLine) => {
    if (args[0] === "--version") {
      return { code: 0, stdout: "0.13.0\n", stderr: "" };
    }
    for (const line of stdout.split("\n").filter((l) => l !== "")) {
      seen.push(`wrote ${JSON.parse(line).number ?? JSON.parse(line).kind}`);
      onLine?.(line);
    }
    return { code: 0, stdout, stderr: "" };
  };
}

/** A `wb` as before #570: every line at the end, and it never calls `onLine`. */
function atTheEnd(stdout: string): Exec {
  return async (_program, args) => ({ code: 0, stdout: args[0] === "--version" ? "0.13.0\n" : stdout, stderr: "" });
}

const numbers = (s: Status): string[] => s.plans.map((p) => p.number);

test("each line is read as it comes: the status so far is given after the repository line and after each plan's line", async () => {
  const seen: string[] = [];
  const final = await readStatus(trusted, streaming(text, seen), (s) => seen.push(`read ${numbers(s).join(",")}`));
  assert.deepEqual(seen, [
    "wrote repository",
    "read ",
    "wrote 184",
    "read 184",
    "wrote 3",
    "read 184,3",
    "wrote 176",
    "read 184,3,176",
  ]);
  assert.deepEqual(numbers(final), ["184", "3", "176"]);
});

test("a wb that writes every line at the end gives the same status, each line read once, after the run", async () => {
  const said: string[][] = [];
  const final = await readStatus(trusted, atTheEnd(text), (s) => said.push(numbers(s)));
  assert.deepEqual(said, [[], ["184"], ["184", "3"], ["184", "3", "176"]]);
  assert.deepEqual(numbers(final), ["184", "3", "176"]);
});

test("a line given as it came is not given again when the run ends", async () => {
  const lines: string[] = [];
  const exec: Exec = async (_p, _a, _c, onLine) => {
    onLine?.("one");
    return { code: 0, stdout: "one\ntwo", stderr: "" };
  };
  await runWb(["status"], trusted, exec, (l) => lines.push(l));
  assert.deepEqual(lines.filter((l) => l !== ""), ["one", "two"]);
});

test("a line of a format the extension does not know stops the rows, and the read ends in the one line that says so", async () => {
  const future = together([planOf("plan_to_accept")]) + JSON.stringify({ ...planOf("running"), format: 2 }) + "\n" + JSON.stringify(planOf("waiting_on_a_person")) + "\n";
  const said: string[][] = [];
  await assert.rejects(readStatus(trusted, streaming(future, []), (s) => said.push(numbers(s))), /format 2/);
  assert.deepEqual(said, [[], ["184"]]);
});

test("loadPanel gives the panel so far as each line comes, and keeps the lines and the version of wb for the next opening", async () => {
  const shown: string[][] = [];
  const loaded = await loadPanel(trusted, streaming(text, []), 0, (s) => shown.push(numbers(s)));
  assert.deepEqual(shown, [[], ["184"], ["184", "3"], ["184", "3", "176"]]);
  assert.ok(loaded.state === "shown");
  assert.equal(loaded.kept.version, "0.13.0");
  assert.deepEqual(loaded.kept.lines, text.split("\n").filter((l) => l !== ""));
  assert.deepEqual(numbers(loaded.status), ["184", "3", "176"]);
});

test("the program is read as it writes: a line comes before the program has ended", async () => {
  const at: string[] = [];
  let ended = false;
  const script = "process.stdout.write('first\\n'); setTimeout(() => { process.stdout.write('second\\n'); }, 500);";
  const done = execProgram(process.execPath, ["-e", script], undefined, (line) => at.push(`${line}${ended ? " after the end" : ""}`));
  void done.then(() => { ended = true; });
  const outcome = await done;
  assert.deepEqual(at, ["first", "second"]);
  assert.equal(outcome.stdout, "first\nsecond\n");
  assert.equal(outcome.code, 0);
  // As before: the exit status and standard error are kept, and a program not there is ENOENT.
  const failed = await execProgram(process.execPath, ["-e", "process.stderr.write('no\\n'); process.exit(2);"], undefined, () => {});
  assert.equal(failed.code, 2);
  assert.equal(failed.stderr, "no\n");
  await assert.rejects(execProgram("wb-not-there-64", []), (err: { code?: unknown }) => err.code === "ENOENT");
});

// The review of PR #69, finding 1: a `wb` killed by a signal, or stopped at the cap of 16 MiB, has not ended its
// reading. It is a failure, never exit status 1: nothing of it is kept as the last reading, and it is said as a failure.

test("a program killed by a signal after some of its lines is a failure, not exit status 1", async () => {
  const lines: string[] = [];
  const script = `process.stdout.write(${JSON.stringify(together([planOf("plan_to_accept")]))}, () => process.kill(process.pid, "SIGKILL"));`;
  await assert.rejects(
    execProgram(process.execPath, ["-e", script], undefined, (line) => lines.push(line)),
    (err: Error & { code?: unknown }) => /stopped by SIGKILL/.test(err.message) && err.code !== "ENOENT",
  );
  assert.equal(lines.length, 2, "the lines that came were given as they came");
});

test("a program stopped at the cap of 16 MiB is a failure, not exit status 1", async () => {
  const script = "const b = Buffer.alloc(1024 * 1024, 120); let n = 0; const w = () => { while (n < 40) { n += 1; if (!process.stdout.write(b)) { process.stdout.once('drain', w); return; } } }; w();";
  await assert.rejects(execProgram(process.execPath, ["-e", script]), /16 MiB/);
});
