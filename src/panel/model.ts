import { Plan, Running, Status } from "../wb/status";
import type { TerminalAt } from "../wb/jobterminals";
import { argsOf } from "./commands";

/**
 * What the side panel shows (#1), as plain data worked out from the lines of `wb status --format json`. It decides
 * nothing: whose move it is, what blocks and what to do are `wb`'s words, only arranged here. Nothing is kept.
 */

export type Category = "needs_you" | "running" | "not_started" | "not_read" | "done" | "other";
export type GroupKey = "plans" | "in_the_flow" | "not_read";

/** What a button types: `wb start <role> <job>`, `wb accept <job>`, `wb answer <job>`. */
export type Command = { kind: "start"; role: string } | { kind: "accept" } | { kind: "answer" };

/**
 * What a card's button does: a command of `wb`, the job's terminal brought forward, which runs none (#104), or the menu
 * of roles opened, where the card waits for a person, or its answer is in, and `wb` names no role to start (#157, #158).
 */
export type Action = Command | { kind: "session" } | { kind: "roles" };

export interface Row {
  /** The plan's name, which is the job a button names. */
  number: string;
  /** What line 1 shows: the plan's name where `wb` gives it, else the number, or the first job's name for a hash (#126). */
  title: string;
  /** The plan's name, where `wb` gives one (fa1k3n/watchbill#810, #126); null where it gives the hash alone. */
  name: string | null;
  /** The plan's branch, where it has one: the filter finds a plan by it; the card shows it in its details alone (#155). */
  branch: string | null;
  category: Category;
  chip: { text: string; blocks: boolean };
  /** What the person is to do, in a few words, where the plan blocks: `answer`, `accept`, `needs you`, `exit the session`. */
  reason: string | null;
  /** `wb`'s own words, where it could not read the plan. */
  detail: string | null;
  /** How long the plan has waited or run, said; null where no field of `wb` holds a time. */
  waited: string | null;
  action: Action | null;
  /** The tooltip of the action's button: the step in words and its command (#106); null where there is no action. */
  step: string | null;
  /** The wait in seconds, for the order of a group. */
  waitSeconds: number | null;
  /** The second the wait began (since 1970), for the page to count on its own clock; null where none is known. */
  since: number | null;
  /** The stage letter, then why the person must move, as `wb status -s` has them; `**` where not read. */
  badge: string;
  /** Line 2 of the row: what the plan waits for, in plain words (#61). */
  says: string;
  /** Line 2 as it is read aloud: `says`, and where the badge holds the count, the count and the action in words (#77). */
  said: string;
  /** The count of open questions, shown as a badge on the icon; null where the row waits for no answer (#77). */
  questions: number | null;
  /** The stage in `wb`'s own words, for line 3: Not planned to Fixed, or Done (#126); null where the plan is not read. */
  stage: string | null;
  /** The icon of the state, on the left of the row, in place of the badge of letters (#61). */
  icon: Icon;
  /**
   * The one colour of the row, on its icon: what needs the person, what is not read, or an accepted plan ready to go on,
   * whose stage word is in its colour too (#150); null for none.
   */
  tone: "needs" | "unread" | "ready" | null;
  /** What the row's fold-out shows (#61). */
  foldOut: FoldOut;
  /** Whether `wb status` names a session of the plan under `running` (#85). */
  runs: boolean;
  /**
   * `here` where this window has a terminal of the plan to show, `elsewhere` where a session of the plan runs and not in
   * this window, else null (#140). Not `wb`'s: `withTerminals` sets it, as the page is told.
   */
  terminal?: "here" | "elsewhere" | null;
}

export type Icon = "question" | "accept" | "person" | "look" | "running" | "next" | "ready" | "waits" | "unread" | "done" | "other";

/** What the fold-out of a row shows: only what `wb status --format json` gives, and the command of its action. */
export interface FoldOut {
  /** The letters of `wb status -s`. */
  letters: string;
  /** What the letters say, as `wb`'s README says them: "built, waits for your answer". */
  meaning: string;
  /** The stage in `wb`'s own words, as line 3 says it (#126); null where the plan is not read. */
  stage: string | null;
  /** The plan as `wb`'s commands take it, its `number`: a hash by its first 12 digits, anything else whole (#103). */
  plan: string;
  branch: string | null;
  unpushed: number;
  /** The jobs, each by the first 12 digits of its hash, as `wb` gives a job no name (#103). */
  jobs: string[];
  /** Each role with its last round, in the order the roles first came: ["tester 1", "coder 2"]; null where none ran. */
  rounds: string[] | null;
  /**
   * The last round that does not run, as its parts: its role and round, its model where `wb` gives one, its time; null
   * where there is none (#103).
   */
  last: string[] | null;
  /** The command the row's action types, as it would be typed; null where the row has no action, or one that runs no command. */
  next: string | null;
}

export interface Group {
  key: GroupKey;
  title: string;
  rows: Row[];
}

export interface StripItem {
  key: "needs_you" | "running" | "not_started" | "not_read";
  label: string;
  count: number;
}

export interface Panel {
  strip: StripItem[];
  groups: Group[];
  /** The one calm line (a headline, then a sentence), where nothing needs the person; null where something does. */
  calm: [string, string] | null;
  /** The sessions running, all plans together. */
  sessions: number;
  /** The revision the repository pins, and whether the installed `wb` is it. */
  pinned: { revision: string | null; installedIsPinned: boolean };
}

export interface Bar {
  text: string;
  reasons: string[];
  attention: boolean;
  /** "2 sessions running"; empty where nothing was read. */
  sessions: string;
  /** "a1b2c3d pinned"; null where nothing was read. */
  pinned: string | null;
  /** True where no folder holds a git repository: nothing of Watchbill shows in the status bar (#81). */
  hidden?: boolean;
}

/** A wait in minutes, then hours and minutes, then days and hours. */
export function formatWait(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) {
    return "<1m";
  }
  const minutes = Math.floor(s / 60);
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ${minutes % 60}m`;
  }
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/** A plan named by its hash: 7 or more hex digits alone, which `wb plan` refuses as a name. */
const isHash = (name: string): boolean => /^[0-9a-f]{7,}$/.test(name);

/** A plan's number as the fold-out shows it: a hash by its first 12 digits, anything else whole. */
export const shortPlan = (number: string): string => (isHash(number) ? number.slice(0, 12) : number);

function titleOf(plan: Plan): string {
  if (typeof plan.name === "string" && plan.name !== "") {
    return plan.name;
  }
  if (isHash(plan.number)) {
    return plan.jobs?.[0]?.name ?? plan.number;
  }
  return plan.number;
}

/**
 * The tooltip of an action's button (#106): the step in words, then its command, from `argsOf` as the one that runs. A
 * plan named by its hash is cut to 7 digits here alone: the fold-out has the command whole. A session that is done has no
 * command to name: its terminal comes forward (#104).
 */
function stepOf(number: string, action: Action, text: string): string {
  if (action.kind === "session") {
    return "Show session";
  }
  if (action.kind === "roles") {
    return "Choose the role to start";
  }
  const words = action.kind === "start" ? `Start the ${action.role}` : action.kind === "accept" ? "Accept the plan" : text;
  const plan = isHash(number) && number.length > 7 ? `${number.slice(0, 7)}…` : number;
  return `${words} (${["wb", ...argsOf(plan, action)].join(" ")})`;
}

/**
 * When the plan began to wait or run, in seconds since 1970: a running session's `since`, else its last round's time. Where
 * sessions run and `wb` gives a time for none of them, it is not known (#103).
 */
function sinceOf(plan: Plan): number | null {
  const running = plan.running ?? [];
  if (running.length > 0) {
    const known = running.map((r) => r.since).filter((s) => s !== null);
    return known.length > 0 ? Math.min(...known) : null;
  }
  const last = plan.rounds?.[plan.rounds.length - 1];
  if (last) {
    const t = Date.parse(last.time);
    if (!Number.isNaN(t)) {
      return t / 1000;
    }
  }
  return null;
}

/** The stage letters and the letters of why a person must move, as `wb status -s` has them (README, "The short form"). */
const STAGE_LETTERS: Record<string, string> = { planned: "P", accepted: "A", tested: "T", built: "B", reviewed: "R", fixed: "F" };
const WHY_LETTERS: Record<string, string> = { question: "Q", needs_person: "N", waits: "W", accept: "P", look: "L" };

function badgeOf(plan: Plan): string {
  if (plan.not_read !== null && plan.not_read !== undefined) {
    return "**";
  }
  return (STAGE_LETTERS[plan.stage ?? ""] ?? "") + (WHY_LETTERS[plan.person_move ?? ""] ?? "");
}

/**
 * The stage in `wb`'s own words (`STEPS` and `DONE` in `src/status.rs` of watchbill, #126): the JSON's word with a capital,
 * Not planned for an open plan with no stage, and Done for a plan that is done. A word the extension does not know is
 * shown as `wb` wrote it. A plan not read has none.
 */
const STAGE_WORDS: Record<string, string> = {
  planned: "Planned",
  accepted: "Accepted",
  tested: "Tested",
  built: "Built",
  reviewed: "Reviewed",
  fixed: "Fixed",
};

/** The stages from Accepted on, in `wb`'s order (`STEPS` in `src/status.rs` of watchbill): a plan the person has accepted. */
const ACCEPTED_STAGES = new Set(["accepted", "tested", "built", "reviewed", "fixed"]);

/** A plan `wb` read whose move is no one's: it is done (`wb`'s JSON lists it last, `done.json`). */
const isDone = (plan: Plan): boolean => (plan.not_read === null || plan.not_read === undefined) && (plan.move === null || plan.move === undefined);

function stageOf(plan: Plan): string | null {
  if (plan.not_read !== null && plan.not_read !== undefined) {
    return null;
  }
  if (isDone(plan)) {
    return "Done";
  }
  if (plan.stage === null || plan.stage === undefined || plan.stage === "") {
    return "Not planned";
  }
  return STAGE_WORDS[plan.stage] ?? plan.stage;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** What the letter of why a person must move says (`wb`'s README, "The short form"); blank is an agent's move. */
const WHY_SAYS: Record<string, string> = {
  question: "waits for your answer",
  needs_person: "a session needs a person",
  waits: "an answer waits for a person",
  accept: "waits for your acceptance",
  look: "a person must look at it",
};

function meaningOf(plan: Plan): string {
  if (plan.not_read !== null && plan.not_read !== undefined) {
    return "not read";
  }
  const why = WHY_SAYS[plan.person_move ?? ""] ?? (plan.move === "agent" ? agentSays(plan) : null);
  return [plan.stage, why].filter((x) => x).join(", ");
}

/** Whether `wb` gives a session of the plan as done, waiting for the person to exit it (#104): its word, never worked out from `quiet`. */
const isSessionDone = (plan: Plan): boolean => (plan.running ?? []).some((r) => r.done === true);

/**
 * What holds of a plan no person must move, in place of the words of move, which go (the owner, fa1k3n/watchbill#787,
 * #108): a session runs, a role is next and ready to start, or no role is next. `wb` keeps the move the agent's while a
 * session that is done waits to be exited (#104).
 */
function agentSays(plan: Plan): string {
  if (isSessionDone(plan)) {
    return "a session is done and waits for you to exit it";
  }
  if ((plan.running ?? []).length > 0) {
    return "running";
  }
  return plan.waits_for?.role ? "ready to start" : "no next role";
}

/** Each role with its last round, in the order the roles first came. */
function roundsOf(plan: Plan): string[] | null {
  const last = new Map<string, number>();
  for (const r of plan.rounds ?? []) {
    last.set(r.role, Math.max(r.round, last.get(r.role) ?? 0));
  }
  return last.size === 0 ? null : [...last].map(([role, round]) => `${role} ${round}`);
}

const two = (n: number): string => String(n).padStart(2, "0");

/** A time of `wb` on the person's clock, as "11-27 10:37"; `wb`'s own text where it is not a time. */
function shortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return iso;
  }
  return `${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** When a session that runs began, on the person's clock: "08:07" today, "12-12 08:07" on another day (#103). */
function sinceTime(since: number, now: number): string {
  const d = new Date(since * 1000);
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  return d.toDateString() === new Date(now * 1000).toDateString() ? time : shortTime(d.toISOString());
}

const sameRound = (a: { role: string; round: number }, b: { role: string; round: number }): boolean =>
  a.role === b.role && a.round === b.round;

/**
 * The last session: the last round `wb` does not name under `running`, or names there as done, which only waits for the
 * person to exit it (#104). `wb` stamps a round as it starts, so `rounds` holds the one that runs too; its `end` does not
 * tell, as it is "unknown" for many a round that has ended (#103).
 */
function lastOf(plan: Plan): string[] | null {
  const ended = (plan.rounds ?? []).filter((r) => !(plan.running ?? []).some((s) => s.done !== true && sameRound(r, s)));
  const r = ended[ended.length - 1];
  if (!r) {
    return null;
  }
  return [`${r.role} round ${r.round}`, r.model, shortTime(r.time)].filter((x): x is string => !!x);
}

/** Line 2 of a running card: the round, its model where `rounds` holds one for it, and since when, where `wb` says (#103). */
function runningSays(plan: Plan, r: Running, now: number): string {
  const model = (plan.rounds ?? []).find((x) => sameRound(x, r))?.model;
  return [`Running: ${r.role} round ${r.round}`, model, r.since === null ? null : `since ${sinceTime(r.since, now)}`].filter((x) => x).join(" · ");
}

/** The values of `waits_for.reason` the extension knows (`wb`'s example files); null and "" are no reason (#91). */
const KNOWN_REASONS = new Set(["accept", "answer", "look", "needs_person", "question"]);

function rowOf(plan: Plan, now: number): Row {
  const since = sinceOf(plan);
  const base = {
    number: plan.number,
    title: titleOf(plan),
    name: typeof plan.name === "string" && plan.name !== "" ? plan.name : null,
    branch: plan.branch,
    detail: null as string | null,
    since,
    badge: badgeOf(plan),
    waited: since === null ? null : formatWait(now - since),
    waitSeconds: since === null ? null : Math.max(0, now - since),
    reason: null as string | null,
    action: null as Action | null,
    runs: (plan.running ?? []).length > 0,
  };
  const row = (
    category: Category,
    text: string,
    blocks: boolean,
    says: string,
    icon: Icon,
    more: Partial<Row> & { asked?: string } = {},
  ): Row => {
    // What the JSON gives of what the person is asked, said before the step on the hover of ▶ (#157). `wb`'s own
    // sentence waits for fa1k3n/watchbill#900.
    const { asked, ...rest } = more;
    const action = rest.action ?? null;
    const foldOut: FoldOut = {
      letters: base.badge,
      meaning: meaningOf(plan),
      stage: stageOf(plan),
      plan: shortPlan(plan.number),
      branch: plan.branch,
      unpushed: plan.unpushed ?? 0,
      jobs: (plan.jobs ?? []).map((j) => j.hash.slice(0, 12)),
      rounds: roundsOf(plan),
      last: lastOf(plan),
      next: action && action.kind !== "session" && action.kind !== "roles" ? ["wb", ...argsOf(plan.number, action)].join(" ") : null,
    };
    const stepped = action ? stepOf(plan.number, action, text) : null;
    const step = stepped !== null && asked ? `${asked}. ${stepped}` : stepped;
    const tone = category === "needs_you" ? "needs" : category === "not_read" ? "unread" : null;
    return { ...base, category, chip: { text, blocks }, says, said: says, questions: null, stage: stageOf(plan), icon, tone, step, foldOut, ...rest };
  };

  if (plan.not_read !== null && plan.not_read !== undefined) {
    return row("not_read", "Not read", false, `Not read: ${plan.not_read}`, "unread", {
      detail: plan.not_read,
      waited: null,
      waitSeconds: null,
    });
  }
  // A plan that is done has no move: it shows its stage, Done, and no action (#126).
  if (isDone(plan)) {
    return row("done", "Done", false, "Done", "done");
  }
  const questions = plan.questions ?? [];
  if (plan.person_move === "question") {
    const count = plural(questions.length, "question", "questions");
    return row("needs_you", `Answer ${count}`, true, "Needs you", "question", {
      reason: "answer",
      action: { kind: "answer" },
      said: `Needs you: answer ${count}`,
      questions: questions.length,
    });
  }
  if (plan.person_move === "accept") {
    return row("needs_you", "Accept the plan", true, "Needs you: accept the plan", "accept", {
      reason: "accept",
      action: { kind: "accept" },
    });
  }
  // A session needs a person: the person acts, then starts a round. The JSON names no role `wb` would start then:
  // `needs_person.role` is the role whose session needed a person, which is not always the next (822, the first look at
  // PR #160, f1). So no role is guessed: ▶ opens the menu of roles, none marked next, until fa1k3n/watchbill#900 (#157).
  if (plan.person_move === "needs_person") {
    const n = plan.needs_person;
    const chip = n ? `Needs you: ${n.role}${n.round === null ? "" : ` round ${n.round}`}` : "Needs you";
    const says = n ? `Needs you: ${n.role}${n.round === null ? "" : `, round ${n.round}`}` : "Needs you";
    return row("needs_you", chip, true, says, "person", { reason: "needs you", action: { kind: "roles" }, asked: says });
  }
  // The session is done and quiet, and its work comes back when the person exits it (#104).
  if (isSessionDone(plan)) {
    return row("needs_you", "Exit the session", true, "Done: exit the session to bring its work back", "person", {
      reason: "exit the session",
      action: { kind: "session" },
    });
  }
  const running = plan.running ?? [];
  if (running.length > 0) {
    const r = running[0];
    return row("running", `${r.role} round ${r.round} running`, false, runningSays(plan, r, now), "running");
  }
  if (plan.move === "agent") {
    if (!plan.waits_for) {
      // No role is next and no session runs: the card says what holds, as the words of move go (#108).
      return row("other", "No next role", false, "No next role", "other");
    }
    const role = plan.waits_for.role;
    // An accepted plan ready to go on: the agent's move, a role next, no round running, nothing for the person (#150).
    const ready = ACCEPTED_STAGES.has(plan.stage ?? "");
    return row("not_started", `Next: ${role}`, false, `Next: ${role}, not started`, ready ? "ready" : "next", {
      action: { kind: "start", role },
      ...(ready ? { tone: "ready" as const } : {}),
    });
  }
  // A reason the extension does not know is the person's move, said by wb's word, with no action guessed for it (#91).
  const reason = plan.waits_for?.reason;
  if (plan.move === "person" && typeof reason === "string" && reason !== "" && !KNOWN_REASONS.has(reason)) {
    return row("needs_you", `Needs you: ${reason}`, false, `Needs you: ${reason}`, "person", { reason });
  }
  if (plan.move === "person" && plan.waits_for?.reason === "answer") {
    return answerRow(plan, row);
  }
  if (plan.person_move === "waits" && plan.waits_for) {
    const { reason, name } = plan.waits_for;
    const waits = `Waits for ${[reason, name].filter((x) => x).join(" ")}`;
    return row("other", waits, false, waits, "waits");
  }
  // A plan to look at is the person's move: counted in Needs you, though it blocks nothing (#46). Where `wb` names a role
  // other than the person (a plan with no file, a stale one, the planner's round after a needs_person), the card offers
  // ▶ for that role, as an agent's move does (fa1k3n/watchbill#810, #126). Where it names the person, the person looks,
  // then starts a round (#157): no role is guessed, and ▶ opens the menu of roles. Where it names no role, no action.
  if (plan.person_move === "look") {
    const role = plan.waits_for?.role;
    if (typeof role === "string" && role !== "" && role !== "person") {
      return row("needs_you", "Look at it", false, "Needs you: look at it", "look", { reason: "look at it", action: { kind: "start", role } });
    }
    if (role !== "person") {
      return row("needs_you", "Look at it", false, "Needs you: look at it", "look", { reason: "look at it" });
    }
    const n = plan.needs_person;
    const who = n && n.role !== "" ? `, ${n.role}${n.round === null ? "" : `, round ${n.round}`}` : "";
    return row("needs_you", "Look at it", false, "Needs you: look at it", "look", {
      reason: "look at it",
      action: { kind: "roles" },
      asked: `Needs you: look at it${who}`,
    });
  }
  return row("other", "Look at it", false, "Look at it", "other");
}

/**
 * A card that waits for the person's answer (#158). The question is named by the last part of `waits_for.name`, "q14",
 * never by the plan's hash before it. Where the answer is not in, the card shows ?, `wb answer <plan>`, whether or not
 * `questions` lists the question. Where `answered` holds it, the answer is in, and the card offers ▷ for the round that
 * folds it in: the role `waits_for` names, or, where it names the person, the card's menu of roles, since `wb status`
 * names no role for that round. The category and the icon stay as before.
 */
function answerRow(plan: Plan, row: (category: Category, text: string, blocks: boolean, says: string, icon: Icon, more?: Partial<Row> & { asked?: string }) => Row): Row {
  const { role, name } = plan.waits_for!;
  const question = questionOf(name);
  const answered = typeof name === "string" && Array.isArray(plan.answered) && plan.answered.includes(name);
  if (answered) {
    const says = question ? `Your answer to ${question} is in` : "Your answer is in";
    const action: Action = typeof role === "string" && role !== "" && role !== "person" ? { kind: "start", role } : { kind: "roles" };
    // The hover says the answer is in, then "Choose the role to start", as the ▶ of a card that waits for a person (#157).
    return row("other", says, false, says, "waits", action.kind === "roles" ? { action, asked: says } : { action });
  }
  const says = question ? `Waits for your answer to ${question}` : "Waits for your answer";
  return row("other", question ? `Answer ${question}` : "Answer", false, says, "waits", { action: { kind: "answer" } });
}

/** The question in a question's name, its last part after a dot: "q14" of "<plan>.q14"; null where there is none. */
function questionOf(name: string | null): string | null {
  if (typeof name !== "string") {
    return null;
  }
  const dot = name.lastIndexOf(".");
  return dot < 0 || dot === name.length - 1 ? null : name.slice(dot + 1);
}

/**
 * The groups, in their order (the owner, 2026-12-19, #159; one group Plans before, 2026-12-14, #126): Plans holds a plan
 * not accepted, or accepted with no round of the flow yet; In the flow an accepted plan with one, and the done plans;
 * Not read those `wb` could not read. A plan's group is by how far it has got, not by whose move it is.
 */
const GROUPS: { key: GroupKey; title: string }[] = [
  { key: "plans", title: "Plans" },
  { key: "in_the_flow", title: "In the flow" },
  { key: "not_read", title: "Not read" },
];

/** The keys of the groups, which Collapse All folds (#54). */
export const GROUP_KEYS: GroupKey[] = GROUPS.map((g) => g.key);

/** The roles of the flow after an acceptance (#159): a round of one of them, ended or running, puts a plan in the flow. */
const FLOW_ROLES = new Set(["tester", "coder", "reviewer", "fixer"]);

/** Whether an accepted plan has had a round of the flow, by `rounds[].role`, or by `running[].role` for one that runs (#159). */
const isInTheFlow = (plan: Plan): boolean =>
  ACCEPTED_STAGES.has(plan.stage ?? "") && [...(plan.rounds ?? []), ...(plan.running ?? [])].some((r) => FLOW_ROLES.has(r.role));

function groupOf(row: Row, plan: Plan): GroupKey {
  if (row.category === "not_read") {
    return "not_read";
  }
  // A done plan is shown at the bottom of In the flow, where Show done plans is on (#159).
  return row.category === "done" || isInTheFlow(plan) ? "in_the_flow" : "plans";
}

/**
 * The jobs that block first, then the longest wait; a plan with no known wait comes last of its kind. A plan that is
 * done comes after every open one (#126).
 */
function byUrgency(a: Row, b: Row): number {
  if ((a.category === "done") !== (b.category === "done")) {
    return a.category === "done" ? 1 : -1;
  }
  if (a.chip.blocks !== b.chip.blocks) {
    return a.chip.blocks ? -1 : 1;
  }
  if (a.waitSeconds === b.waitSeconds) {
    return 0;
  }
  if (a.waitSeconds === null) {
    return 1;
  }
  if (b.waitSeconds === null) {
    return -1;
  }
  return b.waitSeconds - a.waitSeconds;
}

/**
 * Whether a plan is a row: every plan is, one that is done too (#126), unless done plans are hidden, as they are at
 * first, behind Show done plans in the view's title bar.
 */
const isShown = (plan: Plan, showDone: boolean): boolean => showDone || !isDone(plan);

/** What the panel is built with: whether done plans are shown (#126); they are not by default. */
export interface PanelOptions {
  showDone?: boolean;
}

/** The panel for a status read at `nowSeconds` (seconds since 1970). Lines that are not plans are no rows. */
export function buildPanel(status: Status, nowSeconds: number, options: PanelOptions = {}): Panel {
  const buckets = new Map<GroupKey, Row[]>();
  for (const plan of status.plans) {
    if (!isShown(plan, options.showDone === true)) {
      continue;
    }
    const row = rowOf(plan, nowSeconds);
    const key = groupOf(row, plan);
    buckets.set(key, [...(buckets.get(key) ?? []), row]);
  }
  const groups: Group[] = [];
  for (const g of GROUPS) {
    const rows = buckets.get(g.key);
    if (rows && rows.length > 0) {
      groups.push({ ...g, rows: [...rows].sort(byUrgency) });
    }
  }
  const count = (c: Category) => groups.reduce((n, g) => n + g.rows.filter((r) => r.category === c).length, 0);
  const strip: StripItem[] = [
    { key: "needs_you", label: "Needs you", count: count("needs_you") },
    { key: "running", label: "Running", count: count("running") },
    { key: "not_started", label: "Not started", count: count("not_started") },
    { key: "not_read", label: "Not read", count: count("not_read") },
  ];
  const sessions = status.plans.reduce((n, p) => n + (p.running ?? []).length, 0);
  const { revision } = status.repository.pinned;
  const pinned = { revision, installedIsPinned: status.repository.installed_is_pinned };
  return { strip, groups, calm: calmOf(status, strip, groups.length > 0), sessions, pinned };
}

/** What is said where nothing needs the person: "No job yet" only where there is no plan and no job at all. */
function calmOf(status: Status, strip: StripItem[], anyRow: boolean): [string, string] | null {
  const count = (key: StripItem["key"]) => strip.find((s) => s.key === key)?.count ?? 0;
  if (count("needs_you") > 0) {
    return null;
  }
  if (!anyRow) {
    if (status.plans.length > 0) {
      return ["All quiet.", "Every plan is done. Nothing runs and nothing needs you."];
    }
    const jobs = status.skipped.filter((k) => k === "job").length;
    if (jobs > 0) {
      return ["Nothing is planned.", `${plural(jobs, "job is", "jobs are")} added and not planned. Run wb plan in a terminal to plan them.`];
    }
    return ["No job yet.", "A job is a text that wb add takes in. Run wb add in a terminal to add one."];
  }
  return count("running") > 0 ? ["Nothing needs you.", "What runs is listed below."] : ["All quiet.", "Nothing runs and nothing needs you."];
}

/**
 * The plan a click on the copy icon copies (#103): its whole `number`, as `wb`'s commands take it. The webview names the
 * row and the short form it shows; what is copied is of the last reading, never a word of the webview, and only where
 * it starts with the one shown.
 */
export function planToCopy(panel: Panel, number: unknown, shown: unknown): string | null {
  if (typeof number !== "string" || typeof shown !== "string" || shown === "") {
    return null;
  }
  const plan = panel.groups.flatMap((g) => g.rows).find((r) => r.number === number)?.number;
  return plan !== undefined && plan.startsWith(shown) ? plan : null;
}

/**
 * The command of a row's next step, to copy (#106): the last reading's, never the webview's word, and only where it is
 * still the one the webview showed. A plan that moved on since copies none.
 */
export function commandOf(panel: Panel, number: unknown, shown: unknown): string | null {
  const command = panel.groups.flatMap((g) => g.rows).find((r) => r.number === number)?.foldOut.next ?? null;
  return command !== null && command === shown ? command : null;
}

/**
 * The title of a job's terminal (#126): the plan's name where `wb` gives it in the reading shown, else the job, as before.
 * The command typed in it is still built from the job.
 */
export function terminalName(panel: Panel | undefined, job: string): string {
  return panel?.groups.flatMap((g) => g.rows).find((r) => r.number === job)?.name ?? job;
}

/**
 * The mark of a row's terminal (#140), from `wb`'s word on whether a session runs and what this window knows of its own
 * terminals. An idle terminal of a plan whose session runs elsewhere is not offered, since the session is not in it. A
 * session that is done has its own action (#104). Where the session runs, when not here, is not said, as nothing tells.
 */
function terminalOf(row: Row, at: TerminalAt): Row["terminal"] {
  if (row.action?.kind === "session") {
    return null;
  }
  const mayRunHere = at.busy || at.ended;
  if (row.runs && !mayRunHere) {
    return "elsewhere";
  }
  return at.open ? "here" : null;
}

/** The panel with each row's `terminal`, worked out as the page is told, so that it follows the terminals at once (#140). */
export function withTerminals(panel: Panel, at: (job: string) => TerminalAt): Panel {
  const groups = panel.groups.map((g) => ({ ...g, rows: g.rows.map((r) => ({ ...r, terminal: terminalOf(r, at(r.number)) })) }));
  return { ...panel, groups };
}

/** Whether `wb` says a session of `job` runs: its row names one under `running` (#85). */
export function sessionRuns(panel: Panel, job: unknown): boolean {
  if (typeof job !== "string") {
    return false;
  }
  return panel.groups.flatMap((g) => g.rows).find((r) => r.number === job)?.runs === true;
}

/** The rows of one kind of the summary strip, in the order shown. */
export function filterRows(panel: Panel, key: StripItem["key"]): Row[] {
  return panel.groups.flatMap((g) => g.rows).filter((r) => r.category === key);
}

/** The status bar: how many need the person, and why, in the order of the panel. */
export function statusBar(panel: Panel): Bar {
  const rows = filterRows(panel, "needs_you");
  const reasons = rows.map((r) => `${r.number} ${r.reason ?? "needs you"}`);
  const text =
    rows.length === 0 ? "wb: nothing needs you" : rows.length === 1 ? "wb: 1 needs you" : `wb: ${rows.length} need you`;
  const { revision, installedIsPinned } = panel.pinned;
  const sessions =
    panel.sessions === 0 ? "no sessions running" : `${panel.sessions} ${panel.sessions === 1 ? "session" : "sessions"} running`;
  const pinned = revision ? `${revision.slice(0, 7)} pinned${installedIsPinned ? "" : ", installed differs"}` : "not pinned";
  return { text, reasons, attention: rows.length > 0, sessions, pinned };
}

/**
 * A count of the status bar (#61): the strip of pills, moved there, beside the branch. One item, a codicon and the text,
 * tinted as a whole only where it needs the person or is not read, and only when it counts one or more (the owner,
 * 2026-12-03, after the build at 8f7e7db).
 */
export interface Count {
  key: StripItem["key"];
  count: number;
  text: string;
  /** The codicon before the text. */
  icon: string;
  /** The theme colour of the item's foreground; null where it is plain. */
  tint: string | null;
  tooltip: string;
}

/** The codicon of each kind: a person what needs you, the sync of what runs, an empty circle what is not started, the error of what is not read. */
const ICONS: Record<StripItem["key"], string> = {
  needs_you: "person",
  running: "sync",
  not_started: "circle-outline",
  not_read: "error",
};

/** The name of each count's status-bar item, as VS Code lists it in the status bar's menu that hides items. */
const NAMES: Record<StripItem["key"], string> = {
  needs_you: "Watchbill: Needs you",
  running: "Watchbill: Running",
  not_started: "Watchbill: Not started",
  not_read: "Watchbill: Not read",
};

/** The name of the status-bar item of a kind of count, each its own, as Git names its items apart (#61). */
export function statusItemName(key: StripItem["key"]): string {
  return NAMES[key];
}

/** The tint of each kind, where it has one: amber what needs you, red what is not read, as their icons in the panel. */
const TINTS: Record<StripItem["key"], string | null> = {
  needs_you: "editorWarning.foreground",
  running: null,
  not_started: null,
  not_read: "errorForeground",
};

/**
 * The counts of the status bar, in the strip's order: Needs you always, as "nothing needs you" with a check where it is
 * none; each other kind only where it counts one or more. "2 sessions running" merges into the tooltip of Running.
 */
export function statusCounts(panel: Panel): Count[] {
  const bar = statusBar(panel);
  const counts: Count[] = [];
  for (const s of panel.strip) {
    const numbers = filterRows(panel, s.key).map((r) => r.number);
    if (s.key === "needs_you") {
      counts.push(
        s.count === 0
          ? { key: s.key, count: 0, text: "nothing needs you", icon: "check", tint: null, tooltip: "Nothing needs you" }
          : {
              key: s.key,
              count: s.count,
              text: `${s.count} ${s.count === 1 ? "needs" : "need"} you`,
              icon: ICONS[s.key],
              tint: TINTS[s.key],
              tooltip: `Needs you: ${bar.reasons.join(", ")}`,
            },
      );
      continue;
    }
    if (s.count === 0) {
      continue;
    }
    const more = s.key === "running" ? ` · ${bar.sessions}` : "";
    counts.push({
      key: s.key,
      count: s.count,
      text: `${s.count} ${s.label.toLowerCase()}`,
      icon: ICONS[s.key],
      tint: TINTS[s.key],
      tooltip: `${s.label}: ${numbers.join(", ")}${more}`,
    });
  }
  return counts;
}
