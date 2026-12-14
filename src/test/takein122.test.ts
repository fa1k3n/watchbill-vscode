import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPanel, Panel } from "../panel/model";
import {
  addIssueToPlan,
  addJob,
  addSelectionToPlan,
  newPlan,
  openPlans,
  planIssue,
  sendSelection,
  Selected,
  TakeUi,
  TrackerSource,
  Way,
  WAYS,
} from "../panel/takein";
import { issueNumberOf, issueTitleOf, isRequirementId, planArgs, proposeName, readNumbers, sourceCommit, sourceOf } from "../wb/intake";
import { noticeWord, shownWord } from "../wb/quote";
import { TRACKERS } from "../wb/forges";
import { Exec, Io, setCommandLog, WbRefusal } from "../wb/run";
import { parseVersion } from "../version";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #122: a job is taken in from VS Code, not only at the terminal. Every way runs `wb plan -b <plan>` as a process
// through the one module that runs wb, as every action: one argv, no shell, its command line in the Output channel.
// wb needs nothing new: `wb plan -b <plan> (-F <file> | -m <text>... | --from [<tracker>] <number>) [--source <address>]
// [--level <level>]` takes one job a run (fa1k3n/watchbill#520, #655), so two issues are two runs, and a plan that is
// there is one more job of it. The extension decides nothing: the name it proposes is a proposal the person edits, the
// level is the repository's unless the person names one, and wb refuses what it refuses.
//
// The seams: src/wb/intake.ts builds the words and reads the other extension's argument, as pure functions; the flows of
// src/panel/takein.ts ask the person through `TakeUi` (VS Code's quick pick and input box in the extension) and run each
// argv through `runVisible`.

const PLAN = "brake-controller";
const trusted = { trusted: true, flatpak: false, folder: "/work/brake" };
/** The `uri` of a row of the forge's issue view read for the repository the panel shows: a `vscode.Uri`, its `fsPath`. */
const HERE = { scheme: "file", fsPath: "/work/brake" };
/** The remotes of the repository the panel shows, as VS Code's Git extension lists them (f8). */
const REMOTES = ["git@forge.example:acme/brake-controller.git"];
/** A row's own repository, this one: the forge's extension's `remote` of the row (f8). */
const THIS = { remote: { host: "forge.example", owner: "acme", repositoryName: "brake-controller" } };
/** The tracker's word of a made-up tracker, as the setting `watchbill.tracker` holds it before wb 0.15.0. */
const WORD = "acme";

/** Where the tracker's word comes from: wb's version, the setting, and the words stored; how often the version was asked. */
function fakeTracker(version: string, setting?: string) {
  let held = setting;
  const stored: string[] = [];
  let versions = 0;
  const source: TrackerSource = {
    version: async () => {
      versions += 1;
      return parseVersion(version)!;
    },
    setting: () => held,
    store: async (word) => {
      stored.push(word);
      held = word;
    },
  };
  return { source, stored, versions: () => versions };
}

/** A wb before 0.15.0 with the setting `acme`: `--from acme <n>`, nothing asked. */
const ACME = fakeTracker("0.14.0", WORD).source;

// ---------------------------------------------------------------------------------------------------------------------
// The words of `wb plan -b`, one argv word each

test("#122: an issue is one run of wb plan -b <plan> --from <tracker> <number>", () => {
  assert.deepEqual(planArgs(PLAN, { kind: "issue", tracker: WORD, number: "796" }), [
    "plan",
    "-b",
    PLAN,
    "--from",
    WORD,
    "796",
  ]);
});

test("#122: with no tracker's word, an issue is wb plan -b <plan> --from <number>, the repository's own tracker (deviation 6)", () => {
  assert.deepEqual(planArgs(PLAN, { kind: "issue", number: "796" }), ["plan", "-b", PLAN, "--from", "796"]);
});

test("#122: words are -m, each a word of its own, with the source where there is one", () => {
  assert.deepEqual(planArgs(PLAN, { kind: "text", messages: ["Debounce over 3 samples"] }), [
    "plan",
    "-b",
    PLAN,
    "-m",
    "Debounce over 3 samples",
  ]);
  assert.deepEqual(
    planArgs(PLAN, { kind: "text", messages: ["Implement", "| BRK-12 | A reading counts |"], source: "requirements/brake.md:42-43@1a2b3c4" }),
    ["plan", "-b", PLAN, "-m", "Implement", "-m", "| BRK-12 | A reading counts |", "--source", "requirements/brake.md:42-43@1a2b3c4"],
  );
});

test("#122: a file is -F <file>", () => {
  assert.deepEqual(planArgs(PLAN, { kind: "file", path: "/work/brake/notes/debounce.md" }), [
    "plan",
    "-b",
    PLAN,
    "-F",
    "/work/brake/notes/debounce.md",
  ]);
});

test("#122: the level is the repository's, so no --level, unless the person names one", () => {
  const issue = { kind: "issue", tracker: WORD, number: "796" } as const;
  assert.ok(!planArgs(PLAN, issue).includes("--level"));
  assert.ok(!planArgs(PLAN, issue, undefined).includes("--level"));
  assert.deepEqual(planArgs(PLAN, issue, "internal"), ["plan", "-b", PLAN, "--from", WORD, "796", "--level", "internal"]);
});

test("#122: text from a tracker or a selection is passed as it is, one word, never split or quoted for a shell", () => {
  const nasty = "Fix '$(rm -rf ~)'; `reboot` && echo \"done\"\nsecond line";
  const args = planArgs(PLAN, { kind: "text", messages: [nasty], source: "src/a b.c:3@abc" });
  assert.deepEqual(args, ["plan", "-b", PLAN, "-m", nasty, "--source", "src/a b.c:3@abc"]);
});

// ---------------------------------------------------------------------------------------------------------------------
// The source of a selection, the numbers typed, the name proposed

test("#122: the source of a selection is <path>:<lines>@<commit>, lines counted from 1, one line said once", () => {
  assert.equal(sourceOf("requirements/brake.md", 42, 43, "1a2b3c4"), "requirements/brake.md:42-43@1a2b3c4");
  assert.equal(sourceOf("src/brake/sensor.c", 120, 120, "1a2b3c4"), "src/brake/sensor.c:120@1a2b3c4");
});

test("#122: one number or several, as typed, are read in order", () => {
  assert.deepEqual(readNumbers("796"), ["796"]);
  assert.deepEqual(readNumbers("796 799"), ["796", "799"]);
  assert.deepEqual(readNumbers("  #796,  #799 "), ["796", "799"]);
});

test("#122: what is not a number of the tracker is not read, and nothing is proposed to run", () => {
  for (const typed of ["", "   ", "79a", "796 x", "-1", "7.5", "$(reboot)"]) {
    assert.equal(readNumbers(typed), undefined, JSON.stringify(typed));
  }
});

test("#122: the name is proposed from the issue's title, as a plan is named", () => {
  assert.equal(proposeName("Person wait"), "person-wait");
  assert.equal(proposeName("  Person   wait! "), "person-wait");
});

test("#122: a proposed name is one wb takes as a plan's: letters, digits, '.', '_' and '-', at most 64, not starting with '.'", () => {
  const titles = [
    "Fix: the brake's ABS timeout (#12)",
    ".hidden start",
    "Bremsflüssigkeit prüfen",
    "x".repeat(200),
    "a — b — c",
  ];
  for (const title of titles) {
    const name = proposeName(title, "796");
    assert.match(name, /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$/, `${title} -> ${name}`);
    assert.ok(name.length <= 64, name);
    assert.ok(!["list", "show", "edit", "remove"].includes(name), name);
  }
});

test("#122: with no title to propose from, the number gives the name; with neither, nothing is proposed", () => {
  assert.equal(proposeName(undefined, "796"), "issue-796");
  assert.equal(proposeName("!!!", "796"), "issue-796");
  assert.equal(proposeName(undefined), "");
});

// ---------------------------------------------------------------------------------------------------------------------
// The argument of the forge's issue view, read defensively

test("#122: the issue number is read from the other extension's object: its number", () => {
  assert.equal(issueNumberOf({ number: 796, title: "Person wait" }), "796");
  assert.equal(issueTitleOf({ number: 796, title: "Person wait" }), "Person wait");
});

test("#122: or from the issue inside it", () => {
  assert.equal(issueNumberOf({ issue: { number: 799, title: "Escalate after red rounds" } }), "799");
  assert.equal(issueTitleOf({ issue: { number: 799, title: "Escalate after red rounds" } }), "Escalate after red rounds");
});

test("#122: an argument whose number cannot be read gives none, and never throws", () => {
  const getterThrows = {
    get number(): number {
      throw new Error("disposed");
    },
  };
  for (const arg of [
    undefined,
    null,
    796,
    "796",
    {},
    { number: "79a" },
    { number: -1 },
    { number: 1.5 },
    { number: Number.NaN },
    { number: "$(reboot)" },
    { issue: null },
    { issue: { number: {} } },
    getterThrows,
  ]) {
    // The message is not JSON.stringify of the getter that throws, which would throw before the assertion.
    assert.equal(issueNumberOf(arg), undefined, arg === getterThrows ? "a getter that throws" : String(JSON.stringify(arg)));
  }
  assert.equal(issueTitleOf({ number: 796, title: 7 }), undefined);
  assert.equal(issueTitleOf(undefined), undefined);
});

// ---------------------------------------------------------------------------------------------------------------------
// The flows, with a made-up UI and a made-up wb

interface Answers {
  way?: Way;
  numbers?: string;
  words?: string;
  file?: string;
  selection?: Selected;
  name?: string | ((proposed: string) => string | undefined);
  level?: string | null;
  plan?: string;
  what?: string;
  tracker?: string;
}

/** A UI that answers as given, and records what it was asked. */
function fakeUi(answers: Answers) {
  const asked: string[] = [];
  const proposed: string[] = [];
  const offered: (readonly string[])[] = [];
  const ways: Way[][] = [];
  const why: (string | undefined)[] = [];
  const ids: (readonly string[] | undefined)[] = [];
  const trackers: (readonly string[])[] = [];
  const ui: TakeUi = {
    pickWay: async (offeredWays) => {
      asked.push("way");
      ways.push(offeredWays.map((w) => w.way));
      return answers.way;
    },
    askNumbers: async (reason?: string) => {
      asked.push("numbers");
      why.push(reason);
      return answers.numbers;
    },
    askWords: async () => {
      asked.push("words");
      return answers.words;
    },
    pickFile: async () => {
      asked.push("file");
      return answers.file;
    },
    selection: () => {
      asked.push("selection");
      return answers.selection;
    },
    askName: async (proposal: string, about?: readonly string[]) => {
      asked.push("name");
      proposed.push(proposal);
      ids.push(about);
      return typeof answers.name === "function" ? answers.name(proposal) : answers.name;
    },
    askLevel: async () => {
      asked.push("level");
      return answers.level === undefined ? null : answers.level;
    },
    pickPlan: async (plans: readonly string[]) => {
      asked.push("plan");
      offered.push(plans);
      return answers.plan;
    },
    askWhat: async (about?: readonly string[]) => {
      asked.push("what");
      ids.push(about);
      return answers.what;
    },
    pickTracker: async (words: readonly string[]) => {
      asked.push("tracker");
      trackers.push(words);
      return answers.tracker;
    },
  };
  return { ui, asked, proposed, offered, ways, why, ids, trackers };
}

/** A wb that ends with `code`, and the runs it was given. */
function fakeIo(code = 0) {
  const runs: { program: string; args: string[]; cwd?: string }[] = [];
  const log: string[] = [];
  const failed: string[] = [];
  let ended = 0;
  const exec: Exec = async (program, args, cwd) => {
    runs.push({ program, args, cwd });
    return { code, stdout: "", stderr: "" };
  };
  const io: Io = {
    log: (line) => log.push(line),
    fail: (message) => failed.push(message),
    progress: (task) => task(),
    exec,
    ended: () => {
      ended += 1;
    },
  };
  return { io, runs, log, failed, ended: () => ended };
}

const argvs = (runs: { args: string[] }[]) => runs.map((r) => r.args);

/** An excerpt of prose, not a requirement's row (a row of a Markdown table is one job of its own, deviation 8). */
const SELECTED: Selected = {
  text: "A reading counts only when 3 samples in a row agree,\nwithin 2 bar, at every sample rate down to 100 Hz.",
  path: "requirements/brake.md",
  first: 42,
  last: 43,
  commit: "1a2b3c4",
};

/** The reading shown: brake-controller in the flow, and plan 7 not read. */
function panelShown(): Panel {
  const brake: Line = { ...planOf("in_the_flow"), number: PLAN, branch: `issue-${PLAN}` };
  return buildPanel(parseStatus(together([brake, planOf("not_read")])), 0);
}

test("#122: the ＋ offers where the job comes from, in this order and these words", () => {
  assert.deepEqual(
    WAYS.map((w) => [w.way, w.label]),
    [
      ["issue", "From an issue…"],
      ["selection", "From the selection"],
      ["file", "From a file…"],
      ["words", "Write it…"],
    ],
  );
});

test("#122: New plan… from one issue number runs wb plan -b <name> --from <tracker> <n> once, in the repository's folder", async () => {
  const { ui, asked } = fakeUi({ way: "issue", numbers: "796", name: "person-wait" });
  const { io, runs, failed, ended } = fakeIo();
  await newPlan(ui, trusted, io, ACME);
  assert.deepEqual(runs, [{ program: "wb", args: ["plan", "-b", "person-wait", "--from", WORD, "796"], cwd: "/work/brake" }]);
  assert.deepEqual(failed, []);
  assert.ok(ended() >= 1, "the panel reads wb again after");
  assert.ok(asked.indexOf("numbers") < asked.indexOf("name"), asked.join(","));
});

test("#122: New plan… from two numbers runs wb plan -b once for each issue, in the order typed, into the one plan", async () => {
  const { ui } = fakeUi({ way: "issue", numbers: "796 799", name: "person-wait" });
  const { io, runs } = fakeIo();
  await newPlan(ui, trusted, io, ACME);
  assert.deepEqual(argvs(runs), [
    ["plan", "-b", "person-wait", "--from", WORD, "796"],
    ["plan", "-b", "person-wait", "--from", WORD, "799"],
  ]);
});

test("#122: New plan… from numbers that cannot be read runs nothing", async () => {
  const { ui } = fakeUi({ way: "issue", numbers: "796 x", name: "person-wait" });
  const { io, runs } = fakeIo();
  await newPlan(ui, trusted, io, ACME);
  assert.deepEqual(runs, []);
});

test("#122: New plan… from the selection runs wb plan -b <name> -m <excerpt> --source <path>:<lines>@<commit>", async () => {
  const { ui } = fakeUi({ way: "selection", selection: SELECTED, name: "debounce" });
  const { io, runs } = fakeIo();
  await newPlan(ui, trusted, io, ACME);
  assert.equal(runs.length, 1);
  const args = runs[0].args;
  assert.deepEqual(args.slice(0, 3), ["plan", "-b", "debounce"]);
  assert.ok(!args.includes("--from"));
  const m = args.indexOf(SELECTED.text);
  assert.ok(m > 0 && args[m - 1] === "-m", `the excerpt is one -m word: ${JSON.stringify(args)}`);
  const s = args.indexOf("--source");
  assert.equal(args[s + 1], "requirements/brake.md:42-43@1a2b3c4");
});

test("#122: New plan… from words runs wb plan -b <name> -m <words>", async () => {
  const words = "Debounce the brake sensor over 3 samples.\nSay it in the fault log.";
  const { ui } = fakeUi({ way: "words", words, name: "debounce" });
  const { io, runs } = fakeIo();
  await newPlan(ui, trusted, io, ACME);
  assert.deepEqual(argvs(runs), [["plan", "-b", "debounce", "-m", words]]);
});

test("#122: New plan… from a file runs wb plan -b <name> -F <file>", async () => {
  const { ui } = fakeUi({ way: "file", file: "/work/brake/notes/debounce.md", name: "debounce" });
  const { io, runs } = fakeIo();
  await newPlan(ui, trusted, io, ACME);
  assert.deepEqual(argvs(runs), [["plan", "-b", "debounce", "-F", "/work/brake/notes/debounce.md"]]);
});

test("#122: a level the person names is passed as --level; the repository's passes none", async () => {
  const named = fakeUi({ way: "issue", numbers: "796", name: "person-wait", level: "internal" });
  const a = fakeIo();
  await newPlan(named.ui, trusted, a.io, ACME);
  assert.deepEqual(argvs(a.runs), [["plan", "-b", "person-wait", "--from", WORD, "796", "--level", "internal"]]);
  const left = fakeUi({ way: "issue", numbers: "796", name: "person-wait", level: null });
  const b = fakeIo();
  await newPlan(left.ui, trusted, b.io, ACME);
  assert.deepEqual(argvs(b.runs), [["plan", "-b", "person-wait", "--from", WORD, "796"]]);
});

test("#122: closing the quick pick, or the name, runs nothing", async () => {
  for (const answers of [{}, { way: "issue" as const }, { way: "issue" as const, numbers: "796" }, { way: "words" as const }]) {
    const { ui } = fakeUi(answers);
    const { io, runs } = fakeIo();
    await newPlan(ui, trusted, io, ACME);
    assert.deepEqual(runs, [], JSON.stringify(answers));
  }
});

test("#122: in a workspace that is not trusted, New plan… asks nothing and runs nothing", async () => {
  const { ui, asked } = fakeUi({ way: "issue", numbers: "796", name: "person-wait" });
  const { io, runs } = fakeIo();
  await assert.rejects(newPlan(ui, { trusted: false, flatpak: false }, io, ACME), (err: WbRefusal) => err.kind === "untrusted");
  assert.deepEqual(asked, []);
  assert.deepEqual(runs, []);
});

test("#122: a refusal of wb is said as any failure: an error with Show Output, and the panel reads again", async () => {
  const { ui } = fakeUi({ way: "issue", numbers: "796", name: "person-wait" });
  const { io, failed, ended } = fakeIo(1);
  await newPlan(ui, trusted, io, ACME);
  assert.equal(failed.length, 1);
  assert.ok(failed[0].includes("wb plan -b person-wait"), failed[0]);
  assert.ok(ended() >= 1);
});

test("#122: Add a job… on a plan's card opens the same quick pick and adds to that plan, asking no name", async () => {
  const { ui, asked } = fakeUi({ way: "issue", numbers: "801" });
  const { io, runs } = fakeIo();
  await addJob(ui, trusted, io, panelShown(), PLAN, ACME);
  assert.deepEqual(argvs(runs), [["plan", "-b", PLAN, "--from", WORD, "801"]]);
  assert.ok(asked.includes("way"));
  assert.ok(!asked.includes("name"), asked.join(","));
});

test("#122: Add a job… by words adds -m to that plan", async () => {
  const { ui } = fakeUi({ way: "words", words: "Also flag a stuck sensor." });
  const { io, runs } = fakeIo();
  await addJob(ui, trusted, io, panelShown(), PLAN, ACME);
  assert.deepEqual(argvs(runs), [["plan", "-b", PLAN, "-m", "Also flag a stuck sensor."]]);
});

test("#122: Add a job… on a plan the reading shown has no row of runs nothing, and asks nothing", async () => {
  for (const job of ["no-such-plan", undefined, 7, { job: PLAN }]) {
    const { ui, asked } = fakeUi({ way: "issue", numbers: "801" });
    const { io, runs } = fakeIo();
    await addJob(ui, trusted, io, panelShown(), job, ACME);
    assert.deepEqual(runs, [], String(job));
    assert.deepEqual(asked, [], String(job));
  }
});

test("#122: the open plans offered are the reading's, without a plan wb could not read", () => {
  assert.deepEqual(openPlans(panelShown()), [PLAN]);
  assert.deepEqual(openPlans(undefined), []);
});

// The forge's issue view

test("#122: Plan with wb on an issue row proposes the name from its title and runs wb plan -b <name> --from <tracker> <n>", async () => {
  const { ui, proposed } = fakeUi({ name: (p) => p });
  const { io, runs } = fakeIo();
  await planIssue({ number: 796, title: "Person wait", uri: HERE, ...THIS }, ui, trusted, io, ACME, REMOTES);
  assert.deepEqual(proposed, ["person-wait"]);
  assert.deepEqual(argvs(runs), [["plan", "-b", "person-wait", "--from", WORD, "796"]]);
});

test("#122: Plan with wb reads the number from the issue inside the row's object", async () => {
  const { ui } = fakeUi({ name: "escalate" });
  const { io, runs } = fakeIo();
  await planIssue({ uri: HERE, ...THIS, issue: { number: 799, title: "Escalate after red rounds" } }, ui, trusted, io, ACME, REMOTES);
  assert.deepEqual(argvs(runs), [["plan", "-b", "escalate", "--from", WORD, "799"]]);
});

test("#122: a row whose number cannot be read asks for it instead of failing", async () => {
  const { ui, asked } = fakeUi({ numbers: "796", name: "person-wait" });
  const { io, runs, failed } = fakeIo();
  await planIssue({ something: "else" }, ui, trusted, io, ACME, REMOTES);
  assert.ok(asked.includes("numbers"), asked.join(","));
  assert.deepEqual(argvs(runs), [["plan", "-b", "person-wait", "--from", WORD, "796"]]);
  assert.deepEqual(failed, []);
});

test("#122: a row whose number cannot be read, and none given, runs nothing", async () => {
  const { ui } = fakeUi({ name: "person-wait" });
  const { io, runs } = fakeIo();
  await planIssue(undefined, ui, trusted, io, ACME, REMOTES);
  assert.deepEqual(runs, []);
});

test("#122: Add to plan… on an issue row offers the open plans and adds the issue to the one picked", async () => {
  const { ui, offered, asked } = fakeUi({ plan: PLAN });
  const { io, runs } = fakeIo();
  await addIssueToPlan({ number: 801, title: "Flag a stuck sensor", uri: HERE, ...THIS }, openPlans(panelShown()), ui, trusted, io, ACME, REMOTES);
  assert.deepEqual(offered, [[PLAN]]);
  assert.ok(!asked.includes("name"));
  assert.deepEqual(argvs(runs), [["plan", "-b", PLAN, "--from", WORD, "801"]]);
});

test("#122: Add to plan… with no plan picked runs nothing", async () => {
  const { ui } = fakeUi({});
  const { io, runs } = fakeIo();
  await addIssueToPlan({ number: 801 }, [PLAN], ui, trusted, io, ACME, REMOTES);
  assert.deepEqual(runs, []);
});

test("#122: Add to plan… on a row whose number cannot be read asks for it", async () => {
  const { ui, asked } = fakeUi({ plan: PLAN, numbers: "801" });
  const { io, runs } = fakeIo();
  await addIssueToPlan({}, [PLAN], ui, trusted, io, ACME, REMOTES);
  assert.ok(asked.includes("numbers"));
  assert.deepEqual(argvs(runs), [["plan", "-b", PLAN, "--from", WORD, "801"]]);
});

// Send to wb, on a selection

test("#122: Send to wb, Start a plan: what should be done, then the excerpt, each one -m, and its source", async () => {
  const { ui } = fakeUi({ selection: SELECTED, what: "Implement", name: "debounce" });
  const { io, runs } = fakeIo();
  await sendSelection(ui, trusted, io);
  assert.deepEqual(argvs(runs), [
    ["plan", "-b", "debounce", "-m", "Implement", "-m", SELECTED.text, "--source", "requirements/brake.md:42-43@1a2b3c4"],
  ]);
});

test("#122: Send to wb with one's own words passes them as they are, one word", async () => {
  const own = "Check this against BRK-12's '3 samples' $(and) `nothing` runs";
  const { ui } = fakeUi({ selection: SELECTED, what: own, name: "debounce" });
  const { io, runs } = fakeIo();
  await sendSelection(ui, trusted, io);
  assert.equal(runs[0].args[4], own);
  assert.equal(runs[0].program, "wb");
});

test("#122: Send to wb, Add to a plan…: the selection is one more job of the plan picked", async () => {
  const { ui, asked } = fakeUi({ selection: SELECTED, what: "Fix", plan: PLAN });
  const { io, runs } = fakeIo();
  await addSelectionToPlan([PLAN], ui, trusted, io);
  assert.ok(!asked.includes("name"));
  assert.deepEqual(argvs(runs), [["plan", "-b", PLAN, "-m", "Fix", "-m", SELECTED.text, "--source", "requirements/brake.md:42-43@1a2b3c4"]]);
});

test("#122: Send to wb with no selection, or what should be done left unsaid, runs nothing", async () => {
  for (const answers of [{ what: "Implement", name: "debounce" }, { selection: SELECTED, name: "debounce" }, { selection: SELECTED, what: "Implement" }]) {
    const { ui } = fakeUi(answers);
    const { io, runs } = fakeIo();
    await sendSelection(ui, trusted, io);
    assert.deepEqual(runs, [], JSON.stringify(Object.keys(answers)));
  }
});

test("#122: an excerpt of several lines runs as one word, and its command line is still written to the Output channel in one line", async () => {
  const lines: string[] = [];
  setCommandLog((line) => lines.push(line));
  try {
    const { ui } = fakeUi({ selection: SELECTED, what: "Implement", name: "debounce" });
    const { io, runs, failed } = fakeIo();
    await sendSelection(ui, trusted, io);
    assert.deepEqual(failed, []);
    assert.equal(runs.length, 1);
    assert.ok(runs[0].args.includes(SELECTED.text));
  } finally {
    setCommandLog(undefined);
  }
  assert.equal(lines.length, 1);
  assert.ok(lines[0].startsWith("wb 'plan' '-b' 'debounce'"), lines[0]);
  assert.ok(!lines[0].includes("\n"), lines[0]);
});

// The review of #124

test("#122: a row of the forge's issue view of another repository's folder runs nothing without the person's number (f1)", async () => {
  const { ui, asked, why } = fakeUi({ name: "other" });
  const { io, runs } = fakeIo();
  await planIssue({ number: 42, title: "Another repository's issue", uri: { scheme: "file", fsPath: "/work/other" } }, ui, trusted, io, ACME, REMOTES);
  assert.deepEqual(runs, []);
  assert.ok(asked.includes("numbers"), asked.join(","));
  assert.match(why[0] ?? "", /another repository/, String(why[0]));
});

test("#122: a row of another repository's folder takes the number the person gives, and proposes no name from the other title (f1)", async () => {
  const { ui, proposed } = fakeUi({ numbers: "796", name: (p) => p });
  const { io, runs } = fakeIo();
  await planIssue({ number: 42, title: "Another repository's issue", uri: { scheme: "file", fsPath: "/work/other" } }, ui, trusted, io, ACME, REMOTES);
  assert.deepEqual(proposed, ["issue-796"]);
  assert.deepEqual(argvs(runs), [["plan", "-b", "issue-796", "--from", WORD, "796"]]);
});

test("#122: a row whose repository cannot be read asks for the number, as one whose number cannot be read (f1)", async () => {
  const getterThrows = {
    number: 42,
    get uri(): unknown {
      throw new Error("disposed");
    },
  };
  for (const arg of [
    { number: 42, title: "Person wait" },
    { number: 42, uri: "/work/brake" },
    { number: 42, uri: { fsPath: 7 } },
    { number: 42, uri: { scheme: "untitled", fsPath: "/work/brake" } },
    getterThrows,
  ]) {
    const { ui, asked } = fakeUi({ name: "person-wait" });
    const { io, runs } = fakeIo();
    await planIssue(arg, ui, trusted, io, ACME, REMOTES);
    assert.deepEqual(runs, [], arg === getterThrows ? "a getter that throws" : JSON.stringify(arg));
    assert.ok(asked.includes("numbers"), asked.join(","));
  }
});

test("#122: a row of the panel's folder is taken without asking, however its path is written (f1)", async () => {
  for (const fsPath of ["/work/brake", "/work/brake/", "/work/./brake"]) {
    const { ui, asked } = fakeUi({ name: "person-wait" });
    const { io, runs } = fakeIo();
    await planIssue({ number: 796, title: "Person wait", uri: { scheme: "file", fsPath }, ...THIS }, ui, trusted, io, ACME, REMOTES);
    assert.ok(!asked.includes("numbers"), fsPath);
    assert.deepEqual(argvs(runs), [["plan", "-b", "person-wait", "--from", WORD, "796"]], fsPath);
  }
});

test("#122: Add to plan… on a row of another repository's folder asks for the number (f1)", async () => {
  const { ui, asked } = fakeUi({ plan: PLAN });
  const { io, runs } = fakeIo();
  await addIssueToPlan({ number: 42, uri: { scheme: "file", fsPath: "/work/other" } }, [PLAN], ui, trusted, io, ACME, REMOTES);
  assert.ok(asked.includes("numbers"), asked.join(","));
  assert.deepEqual(runs, []);
});

test("#122: two numbers, the first refused: one run, one failure, and the Output channel names the issue not taken in (f3)", async () => {
  const { ui } = fakeUi({ way: "issue", numbers: "796 799", name: "person-wait" });
  const { io, runs, failed, log } = fakeIo(1);
  await newPlan(ui, trusted, io, ACME);
  assert.deepEqual(argvs(runs), [["plan", "-b", "person-wait", "--from", WORD, "796"]]);
  assert.equal(failed.length, 1);
  assert.ok(log.some((l) => l.includes("#799") && l.includes("not taken into person-wait")), log.join("\n"));
});

test("#122: a value that would break its line is written in the shell's $'…', each such character escaped (f4)", () => {
  assert.equal(shownWord("a\\b'c\td\ne f g\rh\x01i\x7fj"), "$'a\\\\b\\'c\\td\\ne\\u2028f\\u2029g\\rh\\x01i\\x7fj'");
  assert.equal(shownWord("one line, it's"), "'one line, it'\\''s'");
});

test("#122: the ＋ leaves From the selection out where nothing is selected (f5)", async () => {
  const none = fakeUi({});
  await newPlan(none.ui, trusted, fakeIo().io, ACME);
  assert.deepEqual(none.ways, [["issue", "file", "words"]]);
  const some = fakeUi({ selection: SELECTED });
  await newPlan(some.ui, trusted, fakeIo().io, ACME);
  assert.deepEqual(some.ways, [["issue", "selection", "file", "words"]]);
  const card = fakeUi({});
  await addJob(card.ui, trusted, fakeIo().io, panelShown(), PLAN, ACME);
  assert.deepEqual(card.ways, [["issue", "file", "words"]]);
});

test("#122: the source names the commit only where the file's lines are those of the commit (f6)", () => {
  assert.equal(sourceCommit("1a2b3c4", { dirty: false, changed: false }), "1a2b3c4");
  assert.equal(sourceCommit("1a2b3c4", { dirty: true, changed: false }), undefined);
  assert.equal(sourceCommit("1a2b3c4", { dirty: false, changed: true }), undefined);
  assert.equal(sourceCommit(undefined, { dirty: false, changed: false }), undefined);
});

test("#122: a long value is shortened in the failure's notification, and runs and is logged whole (f7)", async () => {
  const lines: string[] = [];
  setCommandLog((line) => lines.push(line));
  const long = "x".repeat(500);
  try {
    const { ui } = fakeUi({ selection: { ...SELECTED, text: long }, what: "Implement", name: "debounce" });
    const { io, runs, failed } = fakeIo(1);
    await sendSelection(ui, trusted, io);
    assert.ok(runs[0].args.includes(long));
    assert.equal(failed.length, 1);
    assert.ok(failed[0].includes("wb plan -b debounce -m Implement -m xxx"), failed[0]);
    assert.ok(failed[0].length < 200, failed[0]);
  } finally {
    setCommandLog(undefined);
  }
  assert.ok(lines[0].includes(long));
  assert.equal(noticeWord("short"), "short");
  assert.equal(noticeWord("y".repeat(100)), `${"y".repeat(40)}…`);
  assert.equal(noticeWord("a\nb"), "$'a\\nb'");
});

// ---------------------------------------------------------------------------------------------------------------------
// The third round: the tracker's word (deviation 6)

test("#122: with wb 0.15.0 or later, From an issue runs --from <number> alone and asks no tracker, whatever the setting", async () => {
  for (const setting of [undefined, WORD]) {
    const { ui, asked } = fakeUi({ way: "issue", numbers: "796", name: "person-wait" });
    const { io, runs } = fakeIo();
    const t = fakeTracker("0.15.0", setting);
    await newPlan(ui, trusted, io, t.source);
    assert.deepEqual(argvs(runs), [["plan", "-b", "person-wait", "--from", "796"]], String(setting));
    assert.ok(!asked.includes("tracker"), asked.join(","));
    assert.deepEqual(t.stored, []);
  }
  const later = fakeTracker("1.2.0");
  const { ui } = fakeUi({ way: "issue", numbers: "796", name: "person-wait" });
  const { io, runs } = fakeIo();
  await newPlan(ui, trusted, io, later.source);
  assert.deepEqual(argvs(runs), [["plan", "-b", "person-wait", "--from", "796"]]);
});

test("#122: before wb 0.15.0, the setting's word is passed: --from x 796, and nothing is asked", async () => {
  const { ui, asked } = fakeUi({ way: "issue", numbers: "796", name: "person-wait" });
  const { io, runs } = fakeIo();
  const t = fakeTracker("0.14.0", "x");
  await newPlan(ui, trusted, io, t.source);
  assert.deepEqual(argvs(runs), [["plan", "-b", "person-wait", "--from", "x", "796"]]);
  assert.ok(!asked.includes("tracker"), asked.join(","));
  assert.deepEqual(t.stored, []);
});

test("#122: before wb 0.15.0 with no setting, the tracker is asked once from the table's words, stored, then run", async () => {
  for (const setting of [undefined, "", "   "]) {
    const { ui, asked, trackers } = fakeUi({ way: "issue", numbers: "796 799", name: "person-wait", tracker: "x" });
    const { io, runs } = fakeIo();
    const t = fakeTracker("0.14.0", setting);
    await newPlan(ui, trusted, io, t.source);
    assert.deepEqual(trackers, [TRACKERS], JSON.stringify(setting));
    assert.equal(asked.filter((a) => a === "tracker").length, 1);
    assert.deepEqual(t.stored, ["x"]);
    assert.deepEqual(argvs(runs), [
      ["plan", "-b", "person-wait", "--from", "x", "796"],
      ["plan", "-b", "person-wait", "--from", "x", "799"],
    ]);
  }
});

test("#122: the tracker's question closed runs nothing and stores nothing", async () => {
  const { ui } = fakeUi({ way: "issue", numbers: "796", name: "person-wait" });
  const { io, runs } = fakeIo();
  const t = fakeTracker("0.14.0");
  await newPlan(ui, trusted, io, t.source);
  assert.deepEqual(runs, []);
  assert.deepEqual(t.stored, []);
});

test("#122: a second intake does not ask the tracker again: the word stored is the setting", async () => {
  const t = fakeTracker("0.14.0");
  const first = fakeUi({ way: "issue", numbers: "796", name: "person-wait", tracker: "x" });
  const a = fakeIo();
  await newPlan(first.ui, trusted, a.io, t.source);
  const second = fakeUi({ way: "issue", numbers: "799", tracker: "y" });
  const b = fakeIo();
  await addJob(second.ui, trusted, b.io, panelShown(), PLAN, t.source);
  assert.ok(!second.asked.includes("tracker"), second.asked.join(","));
  assert.deepEqual(t.stored, ["x"]);
  assert.deepEqual(argvs(b.runs), [["plan", "-b", PLAN, "--from", "x", "799"]]);
});

test("#122: a job not from an issue asks wb no version and no tracker", async () => {
  const t = fakeTracker("0.14.0");
  const { ui, asked } = fakeUi({ way: "words", words: "Debounce", name: "debounce" });
  const { io, runs } = fakeIo();
  await newPlan(ui, trusted, io, t.source);
  assert.equal(t.versions(), 0);
  assert.ok(!asked.includes("tracker"));
  assert.deepEqual(argvs(runs), [["plan", "-b", "debounce", "-m", "Debounce"]]);
});

test("#122: a row of the forge's extension takes its tracker's word the same way (deviation 6)", async () => {
  const now = fakeTracker("0.15.0");
  const a = fakeUi({ name: "person-wait" });
  const ra = fakeIo();
  await planIssue({ number: 796, title: "Person wait", uri: HERE, ...THIS }, a.ui, trusted, ra.io, now.source, REMOTES);
  assert.deepEqual(argvs(ra.runs), [["plan", "-b", "person-wait", "--from", "796"]]);
  const before = fakeTracker("0.14.0");
  const b = fakeUi({ plan: PLAN, tracker: "x" });
  const rb = fakeIo();
  await addIssueToPlan({ number: 801, uri: HERE, ...THIS }, [PLAN], b.ui, trusted, rb.io, before.source, REMOTES);
  assert.deepEqual(argvs(rb.runs), [["plan", "-b", PLAN, "--from", "x", "801"]]);
  assert.deepEqual(before.stored, ["x"]);
  const closed = fakeUi({ plan: PLAN });
  const rc = fakeIo();
  await addIssueToPlan({ number: 801, uri: HERE, ...THIS }, [PLAN], closed.ui, trusted, rc.io, fakeTracker("0.14.0").source, REMOTES);
  assert.deepEqual(rc.runs, []);
});

// ---------------------------------------------------------------------------------------------------------------------
// The third round: a row of the forge's view of another repository (f8)

test("#122: a row of this folder whose own repository is another asks for the number, and proposes no name from its title (f8)", async () => {
  for (const other of [
    { remote: { host: "forge.example", owner: "other", repositoryName: "x" } },
    { html_url: "https://forge.example/other/x/issues/42" },
    { issue: { html_url: "https://forge.example/other/x/issues/42" } },
    { html_url: "https://elsewhere.example/acme/brake-controller/issues/42" },
  ]) {
    const none = fakeUi({ name: (p) => p });
    const a = fakeIo();
    await planIssue({ number: 42, title: "Another repository's issue", uri: HERE, ...other }, none.ui, trusted, a.io, ACME, REMOTES);
    assert.deepEqual(a.runs, [], JSON.stringify(other));
    assert.ok(none.asked.includes("numbers"), JSON.stringify(other));
    assert.match(none.why[0] ?? "", /another repository/);
    const typed = fakeUi({ numbers: "796", name: (p) => p });
    const b = fakeIo();
    await planIssue({ number: 42, title: "Another repository's issue", uri: HERE, ...other }, typed.ui, trusted, b.io, ACME, REMOTES);
    assert.deepEqual(typed.proposed, ["issue-796"], JSON.stringify(other));
    assert.deepEqual(argvs(b.runs), [["plan", "-b", "issue-796", "--from", WORD, "796"]]);
  }
});

test("#122: a row of this folder and of this repository is taken without asking, in each form a remote is written (f8)", async () => {
  for (const [row, remotes] of [
    [THIS, REMOTES],
    [{ html_url: "https://forge.example/acme/brake-controller/issues/796" }, REMOTES],
    [{ issue: { html_url: "https://forge.example/Acme/Brake-Controller/issues/796" } }, ["https://forge.example/acme/brake-controller.git"]],
    [THIS, ["/srv/git/mirror.git", "ssh://git@forge.example/acme/brake-controller"]],
  ] as const) {
    const { ui, asked } = fakeUi({ name: (p) => p });
    const { io, runs } = fakeIo();
    await planIssue({ number: 796, title: "Person wait", uri: HERE, ...row }, ui, trusted, io, ACME, remotes);
    assert.ok(!asked.includes("numbers"), JSON.stringify(row));
    assert.deepEqual(argvs(runs), [["plan", "-b", "person-wait", "--from", WORD, "796"]], JSON.stringify(row));
  }
});

test("#122: where no remote of this repository can be read, or the row's repository cannot be, the number is asked (f8)", async () => {
  for (const [row, remotes] of [
    [THIS, []],
    [THIS, ["/srv/git/mirror.git"]],
    [{}, REMOTES],
  ] as const) {
    const { ui, asked } = fakeUi({ name: "person-wait" });
    const { io, runs } = fakeIo();
    await planIssue({ number: 796, title: "Person wait", uri: HERE, ...row }, ui, trusted, io, ACME, remotes);
    assert.ok(asked.includes("numbers"), JSON.stringify([row, remotes]));
    assert.deepEqual(runs, []);
  }
});

test("#122: Add to plan… on a row of another repository asks for the number (f8)", async () => {
  const { ui, asked } = fakeUi({ plan: PLAN });
  const { io, runs } = fakeIo();
  await addIssueToPlan({ number: 42, uri: HERE, html_url: "https://forge.example/other/x/issues/42" }, [PLAN], ui, trusted, io, ACME, REMOTES);
  assert.ok(asked.includes("numbers"), asked.join(","));
  assert.deepEqual(runs, []);
});

// ---------------------------------------------------------------------------------------------------------------------
// The third round: a requirement's row (deviation 8)

const ROW_12 = "| BRK-SENSE-12 | A reading counts only when 3 samples in a row agree. Issue: #449. | T | Draft |";
const ROW_13 = "| BRK-SENSE-13 | A stuck sensor is flagged within 50 ms. | T | Draft |";

/** A selection of lines of a requirements file, from line `first`, of HEAD's commit. */
function rows(lines: string[], first = 219, more: Partial<Selected> = {}): Selected {
  return {
    text: lines.join("\n"),
    lines,
    path: "requirements/brake.md",
    first,
    last: first + lines.length - 1,
    commit: "1a2b3c4",
    language: "markdown",
    ...more,
  };
}

test("#122: a requirement's ID is words of capitals and digits joined by '-', then a number (deviation 8)", () => {
  for (const id of ["WB-BUILD-252", "BRK-12", "A-1", "BRK2-SENSE-12"]) {
    assert.ok(isRequirementId(id), id);
  }
  for (const id of ["ID", "---", "brk-12", "BRK", "BRK-", "-12", "BRK-12a", "12-BRK", "BRK--12", "BRK-1-2"]) {
    assert.ok(!isRequirementId(id), id);
  }
});

test("#122: Start a plan on one requirement's row: the ID in the box, the name from it, and the row's own line as the source (deviation 8)", async () => {
  const { ui, proposed, ids } = fakeUi({ selection: rows([ROW_12]), what: "Implement", name: (p) => p });
  const { io, runs } = fakeIo();
  await sendSelection(ui, trusted, io);
  assert.deepEqual(ids, [["BRK-SENSE-12"], ["BRK-SENSE-12"]]);
  assert.deepEqual(proposed, ["brk-sense-12"]);
  assert.deepEqual(argvs(runs), [
    [
      "plan",
      "-b",
      "brk-sense-12",
      "-m",
      "Implement BRK-SENSE-12: A reading counts only when 3 samples in a row agree. Issue: #449.",
      "-m",
      ROW_12,
      "--source",
      "requirements/brake.md:219@1a2b3c4",
    ],
  ]);
});

test("#122: two requirements' rows are two jobs, in order, each with its own line; the header and the rule of the table are left (deviation 8)", async () => {
  const selected = rows(["| ID | Requirement | Ver | Status |", "|---|---|---|---|", ROW_12, ROW_13], 217);
  const { ui, ids } = fakeUi({ selection: selected, what: "Fix", name: "sensor" });
  const { io, runs } = fakeIo();
  await sendSelection(ui, trusted, io);
  assert.deepEqual(ids[0], ["BRK-SENSE-12", "BRK-SENSE-13"]);
  assert.deepEqual(argvs(runs), [
    ["plan", "-b", "sensor", "-m", "Fix BRK-SENSE-12: A reading counts only when 3 samples in a row agree. Issue: #449.", "-m", ROW_12, "--source", "requirements/brake.md:219@1a2b3c4"],
    ["plan", "-b", "sensor", "-m", "Fix BRK-SENSE-13: A stuck sensor is flagged within 50 ms.", "-m", ROW_13, "--source", "requirements/brake.md:220@1a2b3c4"],
  ]);
});

test("#122: Add to a plan… on two requirements' rows adds two jobs to the plan picked (deviation 8)", async () => {
  const { ui, asked } = fakeUi({ selection: rows([ROW_12, ROW_13]), what: "Implement", plan: PLAN });
  const { io, runs } = fakeIo();
  await addSelectionToPlan([PLAN], ui, trusted, io);
  assert.ok(!asked.includes("name"));
  assert.deepEqual(
    argvs(runs).map((a) => [a[2], a[a.length - 1]]),
    [
      [PLAN, "requirements/brake.md:219@1a2b3c4"],
      [PLAN, "requirements/brake.md:220@1a2b3c4"],
    ],
  );
});

test("#122: requirements' rows stop at the first refusal, and the Output channel names the rows not taken in (deviation 8)", async () => {
  const { ui } = fakeUi({ selection: rows([ROW_12, ROW_13]), what: "Implement", name: "sensor" });
  const { io, runs, failed, log } = fakeIo(1);
  await sendSelection(ui, trusted, io);
  assert.equal(runs.length, 1);
  assert.equal(failed.length, 1);
  assert.ok(log.some((l) => l.includes("BRK-SENSE-13") && l.includes("not taken into sensor")), log.join("\n"));
});

test("#122: a requirement's row without a commit names its line alone; a cell's escaped '|' is kept as '|'; an empty text leaves the ID alone (deviation 8)", async () => {
  const piped = "| BRK-SENSE-14 | Either a \\| b holds | T |";
  const bare = "| BRK-SENSE-15 |  | T |";
  const { ui } = fakeUi({ selection: rows([piped, bare], 300, { commit: undefined }), what: "Implement", name: "sensor" });
  const { io, runs } = fakeIo();
  await sendSelection(ui, trusted, io);
  assert.deepEqual(argvs(runs), [
    ["plan", "-b", "sensor", "-m", "Implement BRK-SENSE-14: Either a | b holds", "-m", piped, "--source", "requirements/brake.md:300"],
    ["plan", "-b", "sensor", "-m", "Implement BRK-SENSE-15", "-m", bare, "--source", "requirements/brake.md:301"],
  ]);
});

test("#122: a requirement's row is read in a file of language markdown, or whose path ends .md (deviation 8)", async () => {
  for (const more of [{ language: "plaintext" }, { path: "notes/REQUIREMENTS", language: "markdown" }, { language: undefined }]) {
    const { ui } = fakeUi({ selection: rows([ROW_12], 219, more), what: "Implement", name: "sensor" });
    const { io, runs } = fakeIo();
    await sendSelection(ui, trusted, io);
    assert.equal(runs[0].args[4], "Implement BRK-SENSE-12: A reading counts only when 3 samples in a row agree. Issue: #449.", JSON.stringify(more));
  }
});

test("#122: a selection with no requirement's row stays the ordinary excerpt (deviation 8)", async () => {
  for (const selected of [
    rows(["| ID | Requirement | Ver | Status |", "|---|---|---|---|"]),
    rows(["| Brake | A reading counts | T |"]),
    rows([ROW_12], 219, { path: "src/brake/sensor.c", language: "c" }),
    rows(["BRK-SENSE-12 is the reading's requirement."]),
  ]) {
    const { ui, ids, proposed } = fakeUi({ selection: selected, what: "Implement", name: (p) => p || "plain" });
    const { io, runs } = fakeIo();
    await sendSelection(ui, trusted, io);
    assert.deepEqual(ids, [undefined, undefined], selected.text);
    assert.deepEqual(proposed, [""]);
    assert.deepEqual(argvs(runs), [["plan", "-b", "plain", "-m", "Implement", "-m", selected.text, "--source", `${selected.path}:${selected.first}${selected.last > selected.first ? `-${selected.last}` : ""}@1a2b3c4`]]);
  }
});

test("#122: a requirement's row is read from the whole lines of the selection, where the selection starts within a line (deviation 8)", async () => {
  const selected = rows([ROW_12], 219, { text: "SENSE-12 | A reading counts" });
  const { ui } = fakeUi({ selection: selected, what: "Implement", name: "sensor" });
  const { io, runs } = fakeIo();
  await sendSelection(ui, trusted, io);
  assert.deepEqual(argvs(runs)[0].slice(3, 7), ["-m", "Implement BRK-SENSE-12: A reading counts only when 3 samples in a row agree. Issue: #449.", "-m", ROW_12]);
});
