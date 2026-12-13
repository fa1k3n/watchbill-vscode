/**
 * The words of an intake, `wb plan -b <plan>` with a text (#122, fa1k3n/watchbill#520, #655), and what is read for it:
 * the numbers a person types, the source of a selection, the name proposed, and the issue number of GitHub's Issues view.
 * Pure functions: nothing here runs `wb`, and each value is one word of the argument list, never split or quoted for a
 * shell. The extension decides nothing: the name is a proposal the person edits, and `wb` refuses what it refuses.
 */

/** Where the job's text comes from: an issue of a tracker, words (`-m`, each a word), or a file (`-F`). */
export type Intake =
  | { kind: "issue"; adapter: string; number: string }
  | { kind: "text"; messages: string[]; source?: string }
  | { kind: "file"; path: string };

/**
 * The arguments of `wb plan -b <plan>` for one intake: `--from <adapter> <number>`, `-m <text>` once for each text with
 * `--source` where there is one, or `-F <file>`; `--level` only where the person names one, else the repository's.
 */
export function planArgs(plan: string, intake: Intake, level?: string): string[] {
  const args = ["plan", "-b", plan];
  switch (intake.kind) {
    case "issue":
      args.push("--from", intake.adapter, intake.number);
      break;
    case "text":
      for (const message of intake.messages) {
        args.push("-m", message);
      }
      if (intake.source !== undefined) {
        args.push("--source", intake.source);
      }
      break;
    case "file":
      args.push("-F", intake.path);
      break;
  }
  if (level !== undefined) {
    args.push("--level", level);
  }
  return args;
}

/**
 * The commit a selection's source names: the repository's HEAD, only where the file's lines are those of HEAD. Where the
 * editor holds changes not saved, or git holds changes of the file not committed, none, and the source is
 * `<path>:<lines>` alone, so that it never names lines a commit does not hold (#124, f6).
 */
export function sourceCommit(head: string | undefined, file: { dirty: boolean; changed: boolean }): string | undefined {
  return file.dirty || file.changed ? undefined : head;
}

/**
 * The source of a selection, `<path>:<lines>@<commit>`: its lines counted from 1, one line said once. Without a commit
 * (a file git does not hold), `<path>:<lines>`.
 */
export function sourceOf(path: string, first: number, last: number, commit?: string): string {
  const lines = first === last ? `${first}` : `${first}-${last}`;
  return commit ? `${path}:${lines}@${commit}` : `${path}:${lines}`;
}

/**
 * The issue numbers typed, in order: parted by spaces or commas, each digits only, with or without `#`. Anything else
 * typed reads as nothing, so that nothing is proposed to run.
 */
export function readNumbers(typed: string): string[] | undefined {
  const words = typed.split(/[\s,]+/).filter((w) => w !== "");
  if (words.length === 0) {
    return undefined;
  }
  const numbers: string[] = [];
  for (const word of words) {
    const digits = word.startsWith("#") ? word.slice(1) : word;
    if (!/^[0-9]+$/.test(digits)) {
      return undefined;
    }
    numbers.push(digits);
  }
  return numbers;
}

/** The names `wb plan` keeps for its subcommands. */
const RESERVED = ["list", "show", "edit", "remove"];

/** The most characters of a plan's name, as `wb` takes it. */
const LONGEST = 64;

/**
 * The name proposed for a plan: from the issue's title, as a plan is named (`Person wait` gives `person-wait`), in the
 * letters `wb` takes for a plan's name; else `issue-<number>`; else nothing. Only a proposal: the person edits it, and
 * `wb` refuses a name it does not take.
 */
export function proposeName(title?: string, number?: string): string {
  const fallback = number !== undefined ? `issue-${number}` : "";
  if (title === undefined) {
    return fallback;
  }
  const words = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const name = words.slice(0, LONGEST).replace(/-+$/, "");
  if (name === "" || RESERVED.includes(name)) {
    return fallback;
  }
  // A name of hex digits alone reads to `wb` as a plan's hash.
  if (name.length >= 7 && /^[0-9a-f]+$/.test(name)) {
    return fallback;
  }
  return name;
}

/** A property of an object the extension does not own, read so that nothing it does throws. */
function field(value: unknown, key: string): unknown {
  if (value === null || typeof value !== "object") {
    return undefined;
  }
  try {
    return (value as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}

/** A number of an issue, as digits, where `value` is one: a whole number, 1 or more. */
function numberWord(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return String(value);
  }
  return undefined;
}

/**
 * The issue number of a row of GitHub's Issues view (GitHub.vscode-pull-request-github), read defensively from that
 * extension's object: its `number`, or the `number` of the issue inside it. Nothing where it cannot be read.
 */
export function issueNumberOf(arg: unknown): string | undefined {
  return numberWord(field(arg, "number")) ?? numberWord(field(field(arg, "issue"), "number"));
}

/** The title of a row of GitHub's Issues view, where it is text: its `title`, or that of the issue inside it. */
export function issueTitleOf(arg: unknown): string | undefined {
  const own = field(arg, "title");
  if (typeof own === "string") {
    return own;
  }
  const inner = field(field(arg, "issue"), "title");
  return typeof inner === "string" ? inner : undefined;
}

/**
 * The folder a row of GitHub's Issues view was read for: its `uri` (that extension's `IssueItem.uri`, the root of the
 * folder's repository), or that of the issue inside it, where it is a `file` URI with a path. Nothing where it cannot be
 * read (#124, f1).
 */
export function issueFolderOf(arg: unknown): string | undefined {
  for (const uri of [field(arg, "uri"), field(field(arg, "issue"), "uri")]) {
    const path = field(uri, "fsPath");
    if (field(uri, "scheme") === "file" && typeof path === "string" && path !== "") {
      return path;
    }
  }
  return undefined;
}
