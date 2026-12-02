import { strict as assert } from "node:assert";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Exec, WbRefusal } from "../wb/run";
import { parseStatus, readStatus } from "../wb/status";

// The example files of wb (fa1k3n/watchbill#387), copied at the commit test/golden/WATCHBILL names.
const golden = join(__dirname, "..", "..", "test", "golden");
const example = (name: string) => readFileSync(join(golden, "status", `${name}.json`), "utf8");
const trusted = { trusted: true, flatpak: false };

test("test/golden/WATCHBILL names one commit of wb, and the examples of wb status are there", () => {
  assert.match(readFileSync(join(golden, "WATCHBILL"), "utf8"), /^fa1k3n\/watchbill [0-9a-f]{40}\n$/);
  assert.ok(readdirSync(join(golden, "status")).length > 0);
});

test("every example of wb status is read, with no refusal", () => {
  for (const file of readdirSync(join(golden, "status"))) {
    const status = parseStatus(readFileSync(join(golden, "status", file), "utf8"));
    assert.equal(status.repository.kind, "repository", file);
  }
});

test("the repository's line gives its default branch and the paths to watch", () => {
  const { repository, plans } = parseStatus(example("nothing_to_do"));
  assert.equal(repository.default_branch, "main");
  assert.ok(repository.watch.includes(".git/refs/watchbill/plans"));
  assert.ok(repository.watch.includes("watchbill.yml"));
  assert.deepEqual(plans, []);
});

test("a plan in the flow is the agent's move, and names the role it waits for", () => {
  const { plans } = parseStatus(example("in_the_flow"));
  assert.equal(plans.length, 1);
  const [plan] = plans;
  assert.equal(plan.number, "183");
  assert.equal(plan.stage, "tested");
  assert.equal(plan.move, "agent");
  assert.equal(plan.waits_for?.role, "coder");
  assert.deepEqual(
    plan.rounds.map((r) => [r.role, r.round]),
    [["tester", 1]],
  );
});

test("a plan waiting on a person names the person's move and the question", () => {
  const [plan] = parseStatus(example("waiting_on_a_person")).plans;
  assert.equal(plan.move, "person");
  assert.equal(plan.person_move, "question");
  assert.equal(plan.waits_for?.name, "176.coder.q1");
  assert.deepEqual(plan.questions, ["176.coder.q1"]);
});

test("a plan wb could not read keeps wb's words of why", () => {
  const [plan] = parseStatus(example("not_read")).plans;
  assert.equal(plan.stage, null);
  assert.match(plan.not_read ?? "", /not as wb writes it/);
});

test("a format the extension does not know is said, and nothing is read", () => {
  const two = example("in_the_flow").replace(/"format":1/g, '"format":2');
  assert.throws(
    () => parseStatus(two),
    (err: WbRefusal) => {
      assert.equal(err.kind, "unknown-format");
      assert.match(err.message, /format 2/);
      return true;
    },
  );
});

test("one line in a format not known refuses the whole answer", () => {
  const lines = example("in_the_flow").trim().split("\n");
  lines[1] = lines[1].replace('"format":1', '"format":2');
  assert.throws(() => parseStatus(lines.join("\n")), (err: WbRefusal) => err.kind === "unknown-format");
});

test("a line that is not JSON is said, and nothing is read", () => {
  assert.throws(
    () => parseStatus(example("nothing_to_do") + "plan 183: tested\n"),
    (err: WbRefusal) => err.kind === "unreadable",
  );
});

test("an answer with no repository line is said, and nothing is read", () => {
  const plan = example("in_the_flow").trim().split("\n")[1];
  assert.throws(() => parseStatus(plan + "\n"), (err: WbRefusal) => err.kind === "unreadable");
});

test("a line of a kind the extension does not know is left out, and the rest is read", () => {
  const extra = '{"format":1,"kind":"something new","x":1}\n';
  const status = parseStatus(example("in_the_flow") + extra);
  assert.equal(status.plans.length, 1);
  assert.deepEqual(status.skipped, ["something new"]);
});

test("wb status is run as wb status --format json, with an argument list", async () => {
  const asked: string[][] = [];
  const exec: Exec = async (program, args) => {
    asked.push([program, ...args]);
    return { code: 0, stdout: example("in_the_flow"), stderr: "" };
  };
  const status = await readStatus(trusted, exec);
  assert.deepEqual(asked, [["wb", "status", "--format", "json"]]);
  assert.equal(status.plans[0].number, "183");
});

test("in a workspace not trusted, wb status is not run", async () => {
  let ran = false;
  const exec: Exec = async () => {
    ran = true;
    return { code: 0, stdout: "", stderr: "" };
  };
  await assert.rejects(readStatus({ trusted: false, flatpak: false }, exec), (err: WbRefusal) => err.kind === "untrusted");
  assert.equal(ran, false);
});
