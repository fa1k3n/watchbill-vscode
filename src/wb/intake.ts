/**
 * The words of an intake, `wb plan -b <plan>` with a text (#122, fa1k3n/watchbill#520, #655), and what is read for it:
 * the numbers a person types, the source of a selection, a requirement's row, the name proposed, the issue number of a
 * row of a forge's issue view, and the repository a remote or a row names. Pure functions: nothing here runs `wb`, and
 * each value is one word of the argument list, never split or quoted for a shell. The extension decides nothing: the
 * name is a proposal the person edits, and `wb` refuses what it refuses. No forge is named here: the forges are in
 * `forges.ts` (#122).
 */

/**
 * Where the job's text comes from: an issue of a tracker (its word given only before `wb` 0.15.0), words (`-m`, each a
 * word; `label` names the job where it is not taken in, as a requirement's ID), or a file (`-F`).
 */
export type Intake =
  | { kind: "issue"; tracker?: string; number: string }
  | { kind: "text"; messages: string[]; source?: string; label?: string }
  | { kind: "file"; path: string };

/**
 * The arguments of `wb plan -b <plan>` for one intake: `--from [<tracker>] <number>`, `-m <text>` once for each text
 * with `--source` where there is one, or `-F <file>`; `--level` only where the person names one, else the repository's.
 */
export function planArgs(plan: string, intake: Intake, level?: string): string[] {
  const args = ["plan", "-b", plan];
  switch (intake.kind) {
    case "issue":
      args.push("--from");
      if (intake.tracker !== undefined) {
        args.push(intake.tracker);
      }
      args.push(intake.number);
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
export function field(value: unknown, key: string): unknown {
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
 * The issue number of a row of a forge's issue view, read defensively from that extension's object: its `number`, or the
 * `number` of the issue inside it. Nothing where it cannot be read.
 */
export function issueNumberOf(arg: unknown): string | undefined {
  return numberWord(field(arg, "number")) ?? numberWord(field(field(arg, "issue"), "number"));
}

/** The title of a row of a forge's issue view, where it is text: its `title`, or that of the issue inside it. */
export function issueTitleOf(arg: unknown): string | undefined {
  const own = field(arg, "title");
  if (typeof own === "string") {
    return own;
  }
  const inner = field(field(arg, "issue"), "title");
  return typeof inner === "string" ? inner : undefined;
}

/**
 * The folder a row of a forge's issue view was read for: its `uri` (a `vscode.Uri`, the root of the folder's
 * repository), or that of the issue inside it, where it is a `file` URI with a path. Nothing where it cannot be read
 * (#124, f1).
 */
export function issueFolderOf(arg: unknown): string | undefined {
  return fileFolder(field(arg, "uri")) ?? fileFolder(field(field(arg, "issue"), "uri"));
}

/** The path of a `vscode.Uri` of the other extension's, where it is a `file` URI with a path; nothing otherwise (#123). */
export function fileFolder(uri: unknown): string | undefined {
  const path = field(uri, "fsPath");
  return field(uri, "scheme") === "file" && typeof path === "string" && path !== "" ? path : undefined;
}

/**
 * A repository on a host, as a remote or a row of a forge's view names it: the host where it is said, and the path
 * (owner and repository, or the groups and the project), each in small letters, as a forge compares them (#124, f8).
 */
export interface Repository {
  host?: string;
  path: string;
}

/** The path of a repository in small letters, without `/` at either end or `.git`; none where it has fewer than two parts. */
export function repositoryPath(path: string): string | undefined {
  const parts = path
    .replace(/\/+$/, "")
    .replace(/\.git$/i, "")
    .split("/")
    .filter((p) => p !== "");
  if (parts.length < 2 || parts.some((p) => p === "." || p === "..")) {
    return undefined;
  }
  return parts.join("/").toLowerCase();
}

/**
 * The repository a remote of git names, in each form git writes it: `<scheme>://[<user>@]<host>[:<port>]/<path>`
 * (`https`, `ssh`, `git`) and `[<user>@]<host>:<path>`. None for a path on this machine, a `file` URL, or what names no
 * repository on a host (#124, f8).
 */
export function remoteRepository(url: string): Repository | undefined {
  const written = url.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(written)) {
    let parsed: URL;
    try {
      parsed = new URL(written);
    } catch {
      return undefined;
    }
    const path = repositoryPath(parsed.pathname);
    if (parsed.protocol === "file:" || parsed.hostname === "" || path === undefined) {
      return undefined;
    }
    return { host: parsed.hostname.toLowerCase(), path };
  }
  const scp = /^(?:[^@/\s]+@)?([^:/\s]+):(.+)$/.exec(written);
  const path = scp ? repositoryPath(scp[2]) : undefined;
  return scp && path !== undefined ? { host: scp[1].toLowerCase(), path } : undefined;
}

/**
 * The one repository a row names, where every way it was read agrees on it; none where none was read, or two differ.
 * A host is taken from the ways that say one.
 */
export function oneRepository(found: readonly Repository[]): Repository | undefined {
  if (found.length === 0) {
    return undefined;
  }
  const path = found[0].path;
  const hosts = [...new Set(found.flatMap((r) => (r.host === undefined ? [] : [r.host])))];
  if (!found.every((r) => r.path === path) || hosts.length > 1) {
    return undefined;
  }
  return hosts.length === 1 ? { host: hosts[0], path } : { path };
}

/** Whether a row's repository is a remote's: the same path, case aside, and the same host where the row says one (#124, f8). */
export function sameRepository(row: Repository, remote: Repository): boolean {
  if (row.path.toLowerCase() !== remote.path.toLowerCase()) {
    return false;
  }
  return row.host === undefined || row.host.toLowerCase() === remote.host?.toLowerCase();
}

/**
 * Whether a word is a requirement's ID: words of capitals and digits, each starting with a capital, joined by `-`, then a
 * number, as `WB-BUILD-252` (#122, deviation 8).
 */
export function isRequirementId(word: string): boolean {
  return /^[A-Z][A-Z0-9]*(-[A-Z][A-Z0-9]*)*-[0-9]+$/.test(word);
}

/** Whether a file is Markdown: its language, as VS Code names it, or its path's ending. */
export function isMarkdown(path: string, language?: string): boolean {
  return language === "markdown" || path.toLowerCase().endsWith(".md");
}

/** A requirement's row of a selection: its ID, its text, the line as written (trimmed), and its line counted from 1. */
export interface RequirementRow {
  id: string;
  text: string;
  row: string;
  line: number;
}

/**
 * The requirements' rows of the lines of a selection, the first counted as `first`: each line of a Markdown table (it
 * starts with `|`) whose first cell is a requirement's ID. Its text is the cell after the ID, a `\|` in it read as `|`;
 * the cells after it, in a requirements table its verification and its status, are left to the row's line (#122,
 * deviation 8).
 */
export function requirementRows(lines: readonly string[], first: number): RequirementRow[] {
  const found: RequirementRow[] = [];
  lines.forEach((line, i) => {
    const row = line.trim();
    if (!row.startsWith("|")) {
      return;
    }
    const cells = row
      .slice(1)
      .split(/(?<!\\)\|/)
      .map((c) => c.replace(/\\\|/g, "|").trim());
    if (cells.length > 1 && cells[cells.length - 1] === "") {
      cells.pop();
    }
    const [id, ...rest] = cells;
    if (id === undefined || !isRequirementId(id)) {
      return;
    }
    found.push({ id, text: rest[0] ?? "", row, line: first + i });
  });
  return found;
}
