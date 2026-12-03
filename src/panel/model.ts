import { Plan, Status } from "../wb/status";

/**
 * What the side panel shows (#1), as plain data worked out from the lines of `wb status --format json`. It decides
 * nothing: whose move it is, what blocks and what to do are `wb`'s words, only arranged here. Nothing is kept.
 */

export type Category = "needs_you" | "running" | "not_started" | "not_read" | "other";
export type GroupKey = "your_move" | "agents_move" | "not_read";

/** What a button types: `wb start <role> <job>`, `wb accept <job>`, `wb answer <job> --show`. */
export type Action = { kind: "start"; role: string } | { kind: "accept" } | { kind: "answer" };

export interface Row {
  /** The plan's name, which is the job a button names. */
  number: string;
  title: string;
  /** The plan's branch, where it has one. */
  subtitle: string | null;
  category: Category;
  chip: { text: string; blocks: boolean };
  /** What the person is to do, in a word, where the plan blocks: `answer`, `accept`, `needs you`. */
  reason: string | null;
  /** `wb`'s own words, where it could not read the plan. */
  detail: string | null;
  /** How long the plan has waited or run, said; null where no field of `wb` holds a time. */
  waited: string | null;
  action: Action | null;
  /** The wait in seconds, for the order of a group. */
  waitSeconds: number | null;
  /** The second the wait began (since 1970), for the page to count on its own clock; null where none is known. */
  since: number | null;
  /** The stage letter, then why the person must move, as `wb status -s` has them; `**` where not read. */
  badge: string;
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

function titleOf(plan: Plan): string {
  if (isHash(plan.number)) {
    return plan.jobs?.[0]?.name ?? plan.number;
  }
  return plan.number;
}

/** When the plan began to wait or run, in seconds since 1970: a running session's `since`, else its last round's time. */
function sinceOf(plan: Plan): number | null {
  const running = plan.running ?? [];
  if (running.length > 0) {
    return Math.min(...running.map((r) => r.since));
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

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

function rowOf(plan: Plan, now: number): Row {
  const since = sinceOf(plan);
  const base = {
    number: plan.number,
    title: titleOf(plan),
    subtitle: plan.branch,
    detail: null as string | null,
    since,
    badge: badgeOf(plan),
    waited: since === null ? null : formatWait(now - since),
    waitSeconds: since === null ? null : Math.max(0, now - since),
    reason: null as string | null,
    action: null as Action | null,
  };
  const row = (category: Category, text: string, blocks: boolean, more: Partial<Row> = {}): Row => ({
    ...base,
    category,
    chip: { text, blocks },
    ...more,
  });

  if (plan.not_read !== null && plan.not_read !== undefined) {
    return row("not_read", "Not read", false, { detail: plan.not_read, waited: null, waitSeconds: null });
  }
  const questions = plan.questions ?? [];
  if (plan.person_move === "question") {
    return row("needs_you", `Answer ${plural(questions.length, "question", "questions")}`, true, {
      reason: "answer",
      action: { kind: "answer" },
    });
  }
  if (plan.person_move === "accept") {
    return row("needs_you", "Accept the plan", true, { reason: "accept", action: { kind: "accept" } });
  }
  if (plan.person_move === "needs_person") {
    const n = plan.needs_person;
    return row("needs_you", n ? `Needs you: ${n.role}${n.round === null ? "" : ` round ${n.round}`}` : "Needs you", true, { reason: "needs you" });
  }
  const running = plan.running ?? [];
  if (running.length > 0) {
    const r = running[0];
    return row("running", `${r.role} round ${r.round} running`, false);
  }
  if (plan.move === "agent") {
    if (!plan.waits_for) {
      return row("other", "Agents' move", false);
    }
    const role = plan.waits_for.role;
    return row("not_started", `Next: ${role}`, false, { action: { kind: "start", role } });
  }
  if (plan.person_move === "waits" && plan.waits_for) {
    const { reason, name } = plan.waits_for;
    return row("other", `Waits for ${[reason, name].filter((x) => x).join(" ")}`, false);
  }
  // A plan to look at is the person's move: counted in Needs you, though it blocks nothing (#46).
  if (plan.person_move === "look") {
    return row("needs_you", "Look at it", false, { reason: "look at it" });
  }
  return row("other", "Look at it", false);
}

const GROUPS: { key: GroupKey; title: string }[] = [
  { key: "your_move", title: "Your move" },
  { key: "agents_move", title: "Agents' move" },
  { key: "not_read", title: "Not read" },
];

/** The keys of the groups, which Collapse All folds (#54). */
export const GROUP_KEYS: GroupKey[] = GROUPS.map((g) => g.key);

function groupOf(plan: Plan, row: Row): GroupKey {
  if (row.category === "not_read") {
    return "not_read";
  }
  return plan.move === "agent" ? "agents_move" : "your_move";
}

/** The jobs that block first, then the longest wait; a plan with no known wait comes last of its kind. */
function byUrgency(a: Row, b: Row): number {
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

/** A plan is a row where it could not be read, or where it is somebody's move; one that is done is not. */
const isShown = (plan: Plan): boolean =>
  (plan.not_read !== null && plan.not_read !== undefined) || plan.move === "person" || plan.move === "agent";

/** The panel for a status read at `nowSeconds` (seconds since 1970). Lines that are not plans are no rows. */
export function buildPanel(status: Status, nowSeconds: number): Panel {
  const buckets = new Map<GroupKey, Row[]>();
  for (const plan of status.plans) {
    // A plan that is done has no move: it is in no group.
    if (!isShown(plan)) {
      continue;
    }
    const row = rowOf(plan, nowSeconds);
    const key = groupOf(plan, row);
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

/** The one notification: the count needing the person turned from none to some, and the setting is on. */
export function shouldNotify(before: number | null, now: number, enabled: boolean): boolean {
  return enabled && before === 0 && now > 0;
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
