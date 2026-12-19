import { StartLine } from "../wb/start";

/**
 * The items of a card's ▾ (#114): every role `wb start <plan> -n --format json` gives a line for. The next role
 * (`waits_for.role`) first and marked, the others in the order `wb` gives them, which is the revision's. A role `wb`
 * refuses stays in its place, greyed, with `wb`'s words as its reason. The extension decides nothing: `wb` says which
 * role would start, and refuses again when one is started.
 */
export interface RoleItem {
  /** The plan whose dry run gave it. */
  plan: string;
  role: string;
  /** "Start coder"; "Enqueue coder" on a host with a launcher (#112). */
  label: string;
  /** The role `wb` names next. */
  next: boolean;
  /** `wb`'s words for why it would not start the role, each said once; null where it would start it. */
  refused: string | null;
  /** The command picking it types, as it reads: the launcher, where one is given, then `wb start <role> <plan>`. */
  command: string;
}

/** What the open ▾ is told: its items, or where there are none, one line that says why (#130). */
export interface RolesAnswer {
  items: RoleItem[];
  line: string | null;
}

/** Said where the dry run ended well and gave no line of a role (#130). */
export const NO_ROLE = "wb gave no role for this plan.";

/** Said where `wb` would not start a role and gives no words for it. */
const NO_WORDS = "wb would not start it now";

/**
 * The items of the ▾ of `plan`, from the dry run's lines. `launcher` is the command a host puts before `wb` to queue a
 * session (#112): where one is given, each item says Enqueue. Nothing names a launcher yet, so the panel gives none.
 */
export function roleMenu(plan: string, next: string | null, starts: StartLine[], launcher: string[] | null): RoleItem[] {
  const verb = launcher ? "Enqueue" : "Start";
  const items = starts.map((s): RoleItem => {
    const words = [...new Set(s.blocked.map((b) => b.words).filter((w) => typeof w === "string" && w !== ""))];
    return {
      plan,
      role: s.role,
      label: `${verb} ${s.role}`,
      next: next !== null && s.role === next,
      refused: s.would_start ? null : words.length > 0 ? words.join("\n\n") : NO_WORDS,
      command: [...(launcher ?? []), "wb", "start", s.role, plan].join(" "),
    };
  });
  return [...items.filter((i) => i.next), ...items.filter((i) => !i.next)];
}
