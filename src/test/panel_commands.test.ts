import { strict as assert } from "node:assert";
import { test } from "node:test";
import { typeAction } from "../panel/commands";
import { WbRefusal } from "../wb/run";
import { TerminalLike, Terminals } from "../wb/terminals";
import { planOf } from "./golden";

// Start, Accept and Answer type a `wb` command into a terminal of the extension's own, through #19's module, each value
// quoted as one word of the shell. The job a button names is the plan's name, as the example files of wb give it.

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
  return { made, terminals };
};
const trusted = { trusted: true, flatpak: false };
const sent = (made: Fake[]) => made.flatMap((t) => t.sent);

test("Start types wb start <role> <job>, each value quoted", () => {
  const { made, terminals } = setup();
  const plan = planOf("in_the_flow");
  typeAction(terminals, trusted, plan.number, { kind: "start", role: plan.waits_for.role });
  assert.deepEqual(sent(made), [`wb 'start' '${plan.waits_for.role}' '${plan.number}'`]);
});

test("Accept types wb accept <job>", () => {
  const { made, terminals } = setup();
  const plan = planOf("plan_to_accept");
  typeAction(terminals, trusted, plan.number, { kind: "accept" });
  assert.deepEqual(sent(made), [`wb 'accept' '${plan.number}'`]);
});

test("Answer types wb answer <job> --show, until the answer panel is built", () => {
  const { made, terminals } = setup();
  const plan = planOf("waiting_on_a_person");
  typeAction(terminals, trusted, plan.number, { kind: "answer" });
  assert.deepEqual(sent(made), [`wb 'answer' '${plan.number}' '--show'`]);
});

test("a job name with a quote, a space or a shell word is typed as one word, never run", () => {
  const { made, terminals } = setup();
  typeAction(terminals, trusted, "it's $(rm -rf ~); `x`", { kind: "accept" });
  assert.deepEqual(sent(made), [`wb 'accept' 'it'\\''s $(rm -rf ~); \`x\`'`]);
});

test("a job name or a role with a line break is refused, and nothing is typed", () => {
  const { made, terminals } = setup();
  assert.throws(() => typeAction(terminals, trusted, "a\nrm -rf ~", { kind: "accept" }));
  assert.throws(() => typeAction(terminals, trusted, "a", { kind: "start", role: "coder\r" }));
  assert.deepEqual(sent(made), []);
});

test("in a workspace that is not trusted, nothing is typed", () => {
  const { made, terminals } = setup();
  assert.throws(
    () => typeAction(terminals, { trusted: false, flatpak: false }, "183", { kind: "accept" }),
    (err: WbRefusal) => err.kind === "untrusted",
  );
  assert.deepEqual(made, []);
});

test("in a Flatpak VS Code, nothing is typed", () => {
  const { made, terminals } = setup();
  assert.throws(
    () => typeAction(terminals, { trusted: true, flatpak: true }, "183", { kind: "start", role: "coder" }),
    (err: WbRefusal) => err.kind === "flatpak",
  );
  assert.deepEqual(made, []);
});

test("a command is never typed into a terminal where one runs: the second gets a terminal of its own", () => {
  const { made, terminals } = setup();
  typeAction(terminals, trusted, "183", { kind: "start", role: "coder" });
  typeAction(terminals, trusted, "184", { kind: "accept" });
  assert.equal(made.length, 2);
});
