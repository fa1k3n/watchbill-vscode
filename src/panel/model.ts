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
}

export interface Bar {
  text: string;
  reasons: string[];
  attention: boolean;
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

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

function rowOf(plan: Plan, now: number): Row {
  const since = sinceOf(plan);
  const base = {
    number: plan.number,
    title: titleOf(plan),
    subtitle: plan.branch,
    detail: null as string | null,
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
    return row("needs_you", n ? `Needs you: ${n.role} round ${n.round}` : "Needs you", true, { reason: "needs you" });
  }
  const running = plan.running ?? [];
  if (running.length > 0) {
    const r = running[0];
    return row("running", `${r.role} round ${r.round} running`, false);
  }
  if (plan.move === "agent") {
    const role = plan.waits_for.role;
    return row("not_started", `Next: ${role}`, false, { action: { kind: "start", role } });
  }
  if (plan.person_move === "waits") {
    const { reason, name } = plan.waits_for;
    return row("other", `Waits for ${[reason, name].filter((x) => x).join(" ")}`, false);
  }
  return row("other", "Look at it", false);
}

const GROUPS: { key: GroupKey; title: string }[] = [
  { key: "your_move", title: "Your move" },
  { key: "agents_move", title: "Agents' move" },
  { key: "not_read", title: "Not read" },
];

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

/** The panel for a status read at `nowSeconds` (seconds since 1970). Lines that are not plans are no rows. */
export function buildPanel(status: Status, nowSeconds: number): Panel {
  const buckets = new Map<GroupKey, Row[]>();
  for (const plan of status.plans) {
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
  return { strip, groups };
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
  return { text, reasons, attention: rows.length > 0 };
}
