import { strict as assert } from "node:assert";
import { test } from "node:test";
import { doAction, Runtime } from "../panel/commands";
import { WbRefusal } from "../wb/run";
import { JobTerminalLike, JobTerminals } from "../wb/jobterminals";
import { TerminalLike, Terminals } from "../wb/terminals";
import { planOf } from "./golden";

// Answer types a `wb` command into a terminal of the extension's own, through #19's module, each value quoted as one
// word of the shell; Start and Accept no longer do (#79, run79.test.ts). The job a button names is the plan's name, as the example files of wb give it.

class Fake implements TerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

const setup = () => {
  const made: Fake[] = [];
  const terminals = new Terminals(() => {
    const t = new Fake();
    made.push(t);
    return t;
  });
  const io = { log: () => {}, fail: () => {}, progress: <T>(task: () => Promise<T>) => task() };
  // #85: Start types into the job's terminal; Answer never does.
  const jobs = new JobTerminals({
    create: (): JobTerminalLike => assert.fail("no job's terminal"),
    location: "editor",
    folder: () => undefined,
    now: () => new Date(),
    log: () => {},
  });
  const rt: Runtime = { terminals, jobs, io };
  return { made, terminals, rt };
};
const trusted = { trusted: true, flatpak: false };
const sent = (made: Fake[]) => made.flatMap((t) => t.sent);

test("Answer types wb answer <plan>, which asks each question there, until the answer panel is built (#133)", async () => {
  const { made, rt } = setup();
  const plan = planOf("waiting_on_a_person");
  await doAction(rt, trusted, plan.number, { kind: "answer" });
  assert.deepEqual(sent(made), [`wb 'answer' '${plan.number}'`]);
});

test("a job name with a quote, a space or a shell word is typed as one word, never run", async () => {
  const { made, rt } = setup();
  await doAction(rt, trusted, "it's $(rm -rf ~); `x`", { kind: "answer" });
  assert.deepEqual(sent(made), [`wb 'answer' 'it'\\''s $(rm -rf ~); \`x\`'`]);
});

test("a job name with a line break is refused, and nothing is typed", async () => {
  const { made, rt } = setup();
  await assert.rejects(doAction(rt, trusted, "a\nrm -rf ~", { kind: "answer" }));
  assert.deepEqual(sent(made), []);
});

test("in a workspace that is not trusted, nothing is typed", async () => {
  const { made, rt } = setup();
  await assert.rejects(
    doAction(rt, { trusted: false, flatpak: false }, "183", { kind: "answer" }),
    (err: WbRefusal) => err.kind === "untrusted",
  );
  assert.deepEqual(made, []);
});

test("in a Flatpak VS Code, nothing is typed", async () => {
  const { made, rt } = setup();
  await assert.rejects(
    doAction(rt, { trusted: true, flatpak: true }, "183", { kind: "answer" }),
    (err: WbRefusal) => err.kind === "flatpak",
  );
  assert.deepEqual(made, []);
});

test("a command is never typed into a terminal where one runs: the second gets a terminal of its own", async () => {
  const { made, rt } = setup();
  await doAction(rt, trusted, "183", { kind: "answer" });
  await doAction(rt, trusted, "184", { kind: "answer" });
  assert.equal(made.length, 2);
});
