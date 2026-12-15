import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { actOn, askRoles, Runtime, startRole } from "../panel/commands";
import { loadPanel } from "../panel/load";
import { buildPanel, Panel } from "../panel/model";
import { RoleItem, roleMenu } from "../panel/roles";
import { JobTerminalLike, JobTerminals } from "../wb/jobterminals";
import { Exec, Io, setCommandLog, WbRefusal } from "../wb/run";
import { parseStarts, readStarts, StartLine } from "../wb/start";
import { parseStatus } from "../wb/status";
import { Terminals, TerminalLike } from "../wb/terminals";
import { Line, planOf, together } from "./golden";

// #114: the card's ▶ is a split button, as VS Code's own (Run and Debug's start, Source Control's commit). Its main part
// starts waits_for.role, as before; its ▾ lists every role wb would start now. wb decides, the extension asks: when the ▾
// opens, and never on a reading, the extension runs the dry run of every role of the revision through the one module
// that runs wb, `wb start <plan> -n --format json` (fa1k3n/watchbill#381: the form `start`, one line to a role, in the
// revision's order). So the roles come from wb, with no new field. The next role is first and marked; the others follow
// in wb's order (planner, tester, coder, reviewer, fixer), each that wb refuses greyed in its place, with wb's words as
// its hover (the owner, 2026-12-13: after an acceptance any role may be started). On a host with a launcher each item
// says Enqueue, never Start (#112). Picking one types `wb start <role> <plan>` in the job's terminal, as ▶ does.
//
// The lines of the form `start` are wb's example files (fa1k3n/watchbill tests/golden/start/, copied to test/golden/start/
// at the commit test/golden/WATCHBILL names), with the plan's name, scrubbed to <plan>, put back as brake-controller.
// whole_plan.json is the dry run of a plan just accepted: planner, tester, coder and reviewer would start; the fixer and
// the officer are refused. The plan after a review is made up from its lines, as no example holds one.
//
// wb's status/review_findings_open.json is not that plan: it is a reviewer session that needs a person (needs_person,
// reviewer round 1, waits_for.role "person"), a card under Waiting for you where wb names no role to start, so it has no
// ▶ and no ▾. The Done when's plan is the one after the review has ended, whose next role wb names is the fixer (move
// agent, waits_for fixer); no example file of wb holds it, so it is built here in wb's shape. Whether a card waiting for
// you also offers the ▾ is a new element, for the owner (the review of PR #116, f4).

const PLAN = "brake-controller";
const trusted = { trusted: true, flatpak: false, folder: "/work/brake" };

/** An example file of the form `start`, as text, with the plan named brake-controller. */
const golden = (name: string): string =>
  readFileSync(join(__dirname, "..", "..", "test", "golden", "start", `${name}.json`), "utf8").replaceAll("<plan>", PLAN);
const goldenLines = (name: string): Line[] =>
  golden(name)
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l));

const WHOLE = goldenLines("whole_plan");
const lineOf = (role: string): Line => WHOLE.find((l) => l.role === role)!;

/** One line of `wb start <plan> -n --format json`, from the example's line of that role: a role wb would start, or one it refuses with these words. */
function startLine(role: string, refused: string[] = []): Line {
  const base = lineOf(role);
  return {
    ...base,
    would_start: refused.length === 0,
    blocked: refused.map((words) => ({ check: "prompt", refusal: "limit", flag: null, gate: null, words })),
    view: refused.length === 0 ? "<view>" : null,
  };
}

const text = (lines: Line[]): string => lines.map((l) => JSON.stringify(l)).join("\n") + "\n";

/** wb's words for the fixer before a review, twice in the example (its prompt and its rule), and for the officer. */
const NO_REVIEW = lineOf("fixer").blocked[0].words as string;
const OFFICER = lineOf("officer").blocked[0].words as string;
/** wb's two refusals of blocked.json: the plan's file is not accepted, and a view is kept with work not taken back. */
const [NOT_ACCEPTED, KEPT] = goldenLines("blocked")[0].blocked.map((b: Line) => b.words as string);
/** Made up: no example holds the words of a round with no end for the tester. */
const HELD = "the last stamp of plan brake-controller has no record of its end";

/** After the acceptance, as wb's example: the tester is next; every role but the fixer and the officer may start. */
const afterAcceptance = (): StartLine[] => parseStarts(golden("whole_plan"));

/** After a review with a must: the fixer is next; wb refuses the tester, the coder and the officer. */
const afterReview = (): StartLine[] =>
  parseStarts(
    text([startLine("planner"), startLine("tester", [HELD]), startLine("coder", [KEPT]), startLine("reviewer"), startLine("fixer"), lineOf("officer")]),
  );

// Reading the dry run, through the one module that runs wb

test("#114: the dry run of every role is one run of wb start <plan> -n --format json, in the repository's folder", async () => {
  const calls: { program: string; args: string[]; cwd?: string }[] = [];
  const exec: Exec = async (program, args, cwd) => {
    calls.push({ program, args, cwd });
    return { code: 1, stdout: golden("whole_plan"), stderr: "" };
  };
  const starts = await readStarts(PLAN, trusted, exec);
  assert.deepEqual(calls, [{ program: "wb", args: ["start", PLAN, "-n", "--format", "json"], cwd: "/work/brake" }]);
  assert.deepEqual(
    starts.map((s) => [s.role, s.would_start]),
    [
      ["planner", true],
      ["tester", true],
      ["coder", true],
      ["reviewer", true],
      ["fixer", false],
      ["officer", false],
    ],
  );
});

test("#114: the dry run's command line goes to the Output channel, as every command's", async () => {
  const log: string[] = [];
  setCommandLog((line) => log.push(line));
  try {
    await readStarts(PLAN, trusted, async () => ({ code: 0, stdout: golden("would_start"), stderr: "" }));
  } finally {
    setCommandLog(undefined);
  }
  assert.deepEqual(log, [`wb 'start' '${PLAN}' '-n' '--format' 'json'`]);
});

test("#114: a dry run that ends with 1, as where wb refuses a role, is read: each role keeps its own answer", async () => {
  const starts = await readStarts(PLAN, trusted, async () => ({ code: 1, stdout: golden("whole_plan"), stderr: "" }));
  assert.deepEqual(starts.map((s) => s.role), ["planner", "tester", "coder", "reviewer", "fixer", "officer"]);
  assert.deepEqual(starts[4].blocked.map((b) => b.words), [NO_REVIEW, NO_REVIEW]);
  assert.deepEqual(starts[5].blocked.map((b) => b.words), [OFFICER]);
});

test("#114: a dry run that ends with 2 is a refusal, said in one line, and no role is listed", async () => {
  await assert.rejects(
    readStarts(PLAN, trusted, async () => ({ code: 2, stdout: "", stderr: "wb start: no plan brake-controller\n" })),
    (err: WbRefusal) => err instanceof WbRefusal && err.kind === "not-set-up",
  );
});

test("#114: a dry run that ends with 1 and gives no line of a role is a refusal with wb's own words, and no role is listed", async () => {
  const said = "wb: plan brake-controller: the organisation's file cannot be read";
  await assert.rejects(
    readStarts(PLAN, trusted, async () => ({ code: 1, stdout: "", stderr: `${said}\nmore\n` })),
    (err: WbRefusal) => err instanceof WbRefusal && err.message.includes(said) && err.outcome?.code === 1,
  );
});

/** What the ▾ asks of the parts of a process: what is logged, the failures said, and whether progress was shown. */
function askIo(outcome: { code: number; stdout: string; stderr: string }) {
  const log: string[] = [];
  const failed: string[] = [];
  let progress = 0;
  const io: Io = {
    log: (line) => log.push(line),
    fail: (message) => failed.push(message),
    progress: (task) => {
      progress += 1;
      return task();
    },
    exec: async () => outcome,
  };
  return { io, log, failed, progress: () => progress };
}

test("#114: the ▾ asks wb with progress on the view and gives its items, saying nothing where wb gives its roles", async () => {
  const { io, failed, progress } = askIo({ code: 1, stdout: golden("whole_plan"), stderr: "" });
  const { items, line } = await askRoles(PLAN, "tester", trusted, io);
  assert.equal(line, null);
  assert.deepEqual(items.map((i) => i.role), ["tester", "planner", "coder", "reviewer", "fixer", "officer"]);
  assert.equal(progress(), 1);
  assert.deepEqual(failed, []);
});

test("#114: a dry run wb refuses with no line of a role is said as any failure of wb: its words in the Output channel and an error with them, and no item", async () => {
  const said = "wb: plan brake-controller: the organisation's file cannot be read";
  const { io, log, failed } = askIo({ code: 1, stdout: "", stderr: `${said}\n` });
  const { items } = await askRoles(PLAN, "tester", trusted, io);
  assert.deepEqual(items, []);
  assert.ok(log.includes(said), JSON.stringify(log));
  assert.equal(failed.length, 1);
  assert.ok(failed[0].includes(said), failed[0]);
});

test("#114: a dry run that ends with 2 is said as any failure of wb, and gives no item", async () => {
  const { io, log, failed } = askIo({ code: 2, stdout: "", stderr: "wb start: no plan brake-controller\n" });
  const { items } = await askRoles(PLAN, "tester", trusted, io);
  assert.deepEqual(items, []);
  assert.ok(log.includes("wb start: no plan brake-controller"), JSON.stringify(log));
  assert.equal(failed.length, 1);
  assert.ok(failed[0].includes("exit status 2"), failed[0]);
});

test("#114: a line of a format the extension does not know is said, and no role is listed", () => {
  assert.throws(
    () => parseStarts(text([{ ...lineOf("planner"), format: 2 }])),
    (err: WbRefusal) => err instanceof WbRefusal && err.kind === "unknown-format",
  );
});

test("#114: in a workspace that is not trusted, no dry run is run", async () => {
  let ran = false;
  await assert.rejects(
    readStarts(PLAN, { trusted: false, flatpak: false }, async () => {
      ran = true;
      return { code: 0, stdout: "", stderr: "" };
    }),
    (err: WbRefusal) => err.kind === "untrusted",
  );
  assert.equal(ran, false);
});

test("#114: a reading of the panel runs no dry run: only wb --version and wb status", async () => {
  const runs: string[][] = [];
  const plans = together([planOf("in_the_flow"), planOf("running")]);
  const exec: Exec = async (_program, args) => {
    runs.push(args);
    return { code: 0, stdout: args[0] === "--version" ? "0.14.0\n" : plans, stderr: "" };
  };
  await loadPanel(trusted, exec, 0);
  assert.equal(runs.length, 2, JSON.stringify(runs));
  assert.equal(runs[0][0], "--version");
  assert.deepEqual(runs[1], ["status", "--format", "json"]);
  assert.ok(!runs.some((a) => a[0] === "start"));
});

// The items of the ▾

test("#114: after an acceptance the ▾ lists the tester first and marked, then every other line wb gives, in wb's order", () => {
  const items = roleMenu(PLAN, "tester", afterAcceptance(), null);
  assert.deepEqual(
    items.map((i) => [i.role, i.next]),
    [
      ["tester", true],
      ["planner", false],
      ["coder", false],
      ["reviewer", false],
      ["fixer", false],
      ["officer", false],
    ],
  );
});

test("#114: a role wb refuses is in its place in wb's order, greyed, with wb's words as its reason, said once where wb says them twice", () => {
  const items = roleMenu(PLAN, "tester", afterAcceptance(), null);
  const fixer = items.find((i) => i.role === "fixer")!;
  assert.equal(items.indexOf(fixer), 4);
  assert.equal(fixer.refused, NO_REVIEW);
  const officer = items.find((i) => i.role === "officer")!;
  assert.equal(items.indexOf(officer), 5);
  assert.equal(officer.refused, OFFICER);
  for (const i of items.filter((x) => x.role !== "fixer" && x.role !== "officer")) {
    assert.equal(i.refused, null, i.role);
  }
});

test("#114 done when: after a review with a must, the ▾ lists the fixer first, then the reviewer and the planner that wb allows, and the roles it refuses greyed with their reasons", () => {
  const items = roleMenu(PLAN, "fixer", afterReview(), null);
  assert.deepEqual(
    items.map((i) => [i.role, i.next, i.refused]),
    [
      ["fixer", true, null],
      ["planner", false, null],
      ["tester", false, HELD],
      ["coder", false, KEPT],
      ["reviewer", false, null],
      ["officer", false, OFFICER],
    ],
  );
});

test("#114: a role wb refuses for more than one reason has each of wb's words in its reason", () => {
  const starts = parseStarts(golden("blocked"));
  const [tester] = roleMenu(PLAN, null, starts, null);
  assert.equal(tester.role, "tester");
  assert.ok(tester.refused?.includes(NOT_ACCEPTED), tester.refused ?? "");
  assert.ok(tester.refused?.includes(KEPT), tester.refused ?? "");
});

test("#114: the next role stays first and marked where wb refuses it, greyed with its reason", () => {
  const starts = parseStarts(text([startLine("planner"), startLine("tester", [HELD]), startLine("coder")]));
  const items = roleMenu(PLAN, "tester", starts, null);
  assert.deepEqual(items.map((i) => i.role), ["tester", "planner", "coder"]);
  assert.equal(items[0].next, true);
  assert.equal(items[0].refused, HELD);
});

test("#114: with no next role, the roles stand in wb's order and none is marked", () => {
  const items = roleMenu(PLAN, null, afterAcceptance(), null);
  assert.deepEqual(items.map((i) => i.role), ["planner", "tester", "coder", "reviewer", "fixer", "officer"]);
  assert.ok(items.every((i) => !i.next));
});

test("#114: each item says Start and its role, and the command it types", () => {
  const items = roleMenu(PLAN, "tester", afterAcceptance(), null);
  assert.deepEqual(
    items.map((i) => [i.label, i.command]),
    [
      ["Start tester", `wb start tester ${PLAN}`],
      ["Start planner", `wb start planner ${PLAN}`],
      ["Start coder", `wb start coder ${PLAN}`],
      ["Start reviewer", `wb start reviewer ${PLAN}`],
      ["Start fixer", `wb start fixer ${PLAN}`],
      ["Start officer", `wb start officer ${PLAN}`],
    ],
  );
});

test("#114: on a host with a launcher every item says Enqueue, never Start, and its command has the launcher before wb", () => {
  const launcher = ["bosun", "enqueue", "--"];
  const items = roleMenu(PLAN, "fixer", afterReview(), launcher);
  assert.deepEqual(
    items.map((i) => i.label),
    ["Enqueue fixer", "Enqueue planner", "Enqueue tester", "Enqueue coder", "Enqueue reviewer", "Enqueue officer"],
  );
  for (const i of items) {
    assert.ok(!/\bStart\b/.test(i.label), i.label);
    assert.ok(i.command.startsWith(`bosun enqueue -- wb start ${i.role} ${PLAN}`), i.command);
  }
});

// Picking an item

class JobFake implements JobTerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

class Fake implements TerminalLike {
  sent: string[] = [];
  sendText(text: string): void {
    this.sent.push(text);
  }
  show(): void {}
}

function setup() {
  const made: JobFake[] = [];
  const others: Fake[] = [];
  const log: string[] = [];
  const execs: string[][] = [];
  const io: Io = {
    log: (line) => log.push(line),
    fail: () => {},
    progress: (task) => task(),
    exec: async (_p, args) => {
      execs.push(args);
      return { code: 0, stdout: "", stderr: "" };
    },
  };
  const jobs = new JobTerminals({
    create: () => {
      const t = new JobFake();
      made.push(t);
      return t;
    },
    location: "editor",
    folder: () => "/work/brake",
    now: () => new Date(2026, 11, 13, 10, 5),
    log: (line) => log.push(line),
  });
  const terminals = new Terminals(() => {
    const t = new Fake();
    others.push(t);
    return t;
  });
  const rt: Runtime = { terminals, jobs, io };
  return { rt, made, others, log, execs };
}

const PRINTF = String.raw`printf '\033[1;34m%s\033[0m\n'`;

/** The panel with the plan of brake-controller after a review with a must: the fixer is next. */
const reviewed = (): Panel =>
  buildPanel(
    parseStatus(
      together([
        {
          ...planOf("in_the_flow"),
          number: PLAN,
          branch: `issue-${PLAN}`,
          stage: "reviewed",
          waits_for: { role: "fixer", reason: null, name: null },
        },
      ]),
    ),
    0,
  );

/** The items of the last dry run of brake-controller after the review, as the view keeps them for the plan. */
const LISTED: RoleItem[] = roleMenu(PLAN, "fixer", afterReview(), null);

test("#114 done when: picking a role types wb start <role> <plan> in the job's terminal, and selects its row", async () => {
  const { rt, made, others, execs } = setup();
  const selected: string[] = [];
  await startRole(rt, trusted, reviewed(), PLAN, "reviewer", LISTED, (job) => selected.push(job));
  assert.equal(made.length, 1);
  assert.deepEqual(made[0].sent, [`${PRINTF} '── reviewer · 10:05 ──'; wb 'start' 'reviewer' '${PLAN}'`]);
  assert.deepEqual(others, [], "no other terminal is used");
  assert.deepEqual(execs, [], "the start is typed, not run as a process");
  assert.deepEqual(selected, [PLAN]);
});

test("#114: picking the next role types what the card's ▶ types for it", async () => {
  const picked = setup();
  await startRole(picked.rt, trusted, reviewed(), PLAN, "fixer", LISTED, () => {});
  const played = setup();
  await actOn(played.rt, trusted, PLAN, { kind: "start", role: "fixer" }, () => {});
  assert.deepEqual(picked.made[0].sent, played.made[0].sent);
});

test("#114: picking a role of a plan the reading shown does not hold types nothing", async () => {
  const { rt, made, log } = setup();
  await startRole(rt, trusted, reviewed(), "not-a-plan-shown", "coder", LISTED, () => {});
  await startRole(rt, trusted, reviewed(), 7, "coder", LISTED, () => {});
  assert.deepEqual(made, []);
  assert.deepEqual(log, []);
});

test("#114: only a role the last dry run listed as one wb would start is typed: a refused one, one not listed, a flag or no word types nothing", async () => {
  const { rt, made } = setup();
  await startRole(rt, trusted, reviewed(), PLAN, "coder", LISTED, () => {});
  await startRole(rt, trusted, reviewed(), PLAN, "officer", LISTED, () => {});
  await startRole(rt, trusted, reviewed(), PLAN, "--take-back", LISTED, () => {});
  await startRole(rt, trusted, reviewed(), PLAN, "coder\nrm -rf ~", LISTED, () => {});
  await startRole(rt, trusted, reviewed(), PLAN, 3, LISTED, () => {});
  assert.deepEqual(made, []);
});

test("#114: with no dry run kept for the plan, a pick types nothing", async () => {
  const { rt, made } = setup();
  await startRole(rt, trusted, reviewed(), PLAN, "reviewer", undefined, () => {});
  await startRole(rt, trusted, reviewed(), PLAN, "reviewer", roleMenu("other-plan", "fixer", afterReview(), null), () => {});
  assert.deepEqual(made, []);
});

test("#114: picking a role in a workspace that is not trusted types nothing", async () => {
  const { rt, made } = setup();
  await assert.rejects(
    startRole(rt, { trusted: false, flatpak: false }, reviewed(), PLAN, "coder", LISTED, () => {}),
    (err: WbRefusal) => err.kind === "untrusted",
  );
  assert.deepEqual(made, []);
});

// The view passes the page's two messages on: the ▾ opened, and a role picked.
test("#114: the view reads the page's roles and start messages", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
  assert.match(view, /m\.type === "roles"/);
  assert.match(view, /m\.type === "start"/);
  assert.match(view, /openRoles\(/);
  assert.match(view, /startRole\(/);
});
