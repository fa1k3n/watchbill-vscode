import { spawn } from "node:child_process";
import { LOWEST, showVersion } from "../version";
import { logLine, noticeWord } from "./quote";

/**
 * The one module that runs `wb` (#19). Reading runs `wb` as a program with an argument list, never through a shell.
 * Nothing runs in a workspace VS Code does not trust, since `wb` runs the patterns of the repository, nor in a
 * Flatpak VS Code, whose terminal cannot run `wb`'s view.
 */

export interface Outcome {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Runs a program with an argument list. Rejects with an error whose `code` is `ENOENT` where it is not there, and with
 * an error where it is killed by a signal or stopped at the cap of its output: it has not ended what it writes, so its
 * output is not a result (the review of PR #69). Where
 * `onLine` is given, each line of standard output may be given to it as it comes, without its line break (#64); a line
 * not given so is given by `runWb` when the program ends.
 */
export type Exec = (program: string, args: string[], cwd?: string, onLine?: (line: string) => void) => Promise<Outcome>;

/** What the extension knows of where it runs. */
export interface Where {
  trusted: boolean;
  flatpak: boolean;
  /** The workspace folder `wb` runs in: the one that holds `.watchbill`, else a git repository (#81). */
  folder?: string;
  /** True where no workspace folder holds a git repository: nothing runs. */
  noRepository?: boolean;
}

export type RefusalKind =
  | "untrusted"
  | "no-repository"
  | "flatpak"
  | "missing"
  | "not-set-up"
  | "too-old"
  | "unknown-version"
  | "unknown-format"
  | "unreadable"
  | "refused";

/** Why nothing was run, or nothing can be shown: said to the person in one line. */
export class WbRefusal extends Error {
  constructor(
    readonly kind: RefusalKind,
    message: string,
    /**
     * What `wb` wrote, kept so that all of it can be logged. Two refusals carry it: `not-set-up`, exit status 2, and
     * `refused`, exit status 1 of a dry run that gave no line of a role (#114).
     */
    readonly outcome?: Outcome,
  ) {
    super(message);
    this.name = "WbRefusal";
  }
}

/** The most standard output kept of one run, as `execFile`'s buffer was: past it the program is stopped. */
const MAX_OUTPUT = 16 * 1024 * 1024;

/**
 * Runs the program with no shell, colour off, and the exit status kept; its standard output is read as it comes. A
 * program killed by a signal, or stopped at the cap, is a failure, never exit status 1.
 */
export const execProgram: Exec = (program, args, cwd, onLine) =>
  new Promise((resolve, reject) => {
    const child = spawn(program, args, { shell: false, stdio: ["ignore", "pipe", "pipe"], cwd, env: { ...process.env, NO_COLOR: "1" } });
    let stdout = "";
    let stderr = "";
    let rest = "";
    let failed = false;
    let capped = false;
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      if (capped) {
        return;
      }
      if (stdout.length + chunk.length > MAX_OUTPUT) {
        capped = true;
        child.kill();
        return;
      }
      stdout += chunk;
      if (!onLine) {
        return;
      }
      rest += chunk;
      for (let at = rest.indexOf("\n"); at >= 0; at = rest.indexOf("\n")) {
        const line = rest.slice(0, at);
        rest = rest.slice(at + 1);
        onLine(line);
      }
    });
    child.stderr.on("data", (chunk: string) => {
      if (stderr.length < MAX_OUTPUT) {
        stderr += chunk;
      }
    });
    child.on("error", (err: NodeJS.ErrnoException) => {
      failed = true;
      if (err.code === "ENOENT") {
        reject(err);
        return;
      }
      resolve({ code: 1, stdout, stderr });
    });
    child.on("close", (code, signal) => {
      if (failed) {
        return;
      }
      if (capped) {
        reject(new Error(`${program} wrote more than 16 MiB and was stopped, so nothing of this run is read.`));
      } else if (typeof code !== "number") {
        reject(new Error(`${program} was stopped by ${signal ?? "a signal"} before it ended, so nothing of this run is read.`));
      } else {
        resolve({ code, stdout, stderr });
      }
    });
  });

let commandLog: ((line: string) => void) | undefined;

/** Where the line of every command `runWb` runs is written: the Watchbill Output channel (#58). */
export function setCommandLog(sink: ((line: string) => void) | undefined): void {
  commandLog = sink;
}

/**
 * Runs `wb` with `args`. Exit statuses 0 and 1 are results (`wb` did it, or said it does not hold); 2 means the
 * repository is not set up or the command was used wrongly, and is said in one line.
 */
export async function runWb(
  args: string[],
  where: Where,
  exec: Exec = execProgram,
  onLine?: (line: string) => void,
): Promise<Outcome> {
  checkWhere(where);
  // A value of several lines is shown escaped, so that the command stays one line of the Output channel (#122).
  commandLog?.(logLine(args));
  let outcome: Outcome;
  // The lines given as they came; the rest are given when `wb` ends, as a `wb` before fa1k3n/watchbill#570 writes them.
  let given = 0;
  const each = onLine
    ? (line: string) => {
        given += 1;
        onLine(line);
      }
    : undefined;
  try {
    outcome = await exec("wb", args, where.folder, each);
  } catch (err) {
    if ((err as { code?: unknown }).code === "ENOENT") {
      throw new WbRefusal("missing", `wb is not on PATH. Install the watchbill RPM, ${showVersion(LOWEST)} or later, on the machine of the repository.`);
    }
    throw err;
  }
  if (outcome.code === 2) {
    const said = outcome.stderr.split("\n", 1)[0]?.trim() ?? "";
    throw new WbRefusal("not-set-up", `wb says the repository is not set up, or was used wrongly${said ? `: ${said}` : "."}`, outcome);
  }
  if (onLine) {
    const lines = outcome.stdout.split("\n");
    if (lines[lines.length - 1] === "") {
      lines.pop();
    }
    lines.slice(given).forEach((line) => onLine(line));
  }
  return outcome;
}

/** Refuses where no `wb` command may run or be typed: a workspace that is not trusted, and a Flatpak VS Code. */
export function checkWhere(where: Where): void {
  // No repository comes first, whatever else holds: nothing of Watchbill shows then (#81).
  if (where.noRepository) {
    throw new WbRefusal("no-repository", "No folder of this workspace holds a git repository, so no wb command runs.");
  }
  if (!where.trusted) {
    throw new WbRefusal(
      "untrusted",
      "This workspace is not trusted, so no wb command runs: wb runs its patterns. The panel reads wb once the workspace is trusted.",
    );
  }
  if (where.flatpak) {
    throw new WbRefusal(
      "flatpak",
      "This VS Code is a Flatpak, whose terminal cannot run wb or its view. Use a VS Code installed from the distribution.",
    );
  }
}

/** What a command run as a process needs of VS Code: the Output channel, the failure, the view's progress, and the read after. */
export interface Io {
  /** One line to the one Watchbill Output channel. */
  log(line: string): void;
  /** Says that the command failed: an error notification with "Show Output" (`reportFailure`). */
  fail(message: string): void;
  /** Runs `task` with the progress bar of the view. */
  progress<T>(task: () => Promise<T>): Promise<T>;
  exec?: Exec;
  /** The process ended, well or not: the panel reads `wb status` again. */
  ended?(): void;
}

/**
 * Runs `wb` with `args` as a process through `runWb`, as VS Code's Git extension runs `git` (#58, #79): its command line
 * and what it wrote go to the Output channel, the view shows progress while it runs, and a failure (any exit status but
 * 0, `wb` not on PATH, a signal) is said by `io.fail`. Refuses, and writes nothing, where no command may run. The
 * panel reads again after, whatever the outcome. True where `wb` ended with 0.
 */
export async function runVisible(args: string[], where: Where, io: Io): Promise<boolean> {
  checkWhere(where);
  // One line, as the Output channel's: a value of several lines is shown escaped (#122), and a long one cut short; the
  // Output channel holds the whole line (#124).
  const words = `wb ${args.map(noticeWord).join(" ")}`;
  const logOutput = (outcome: Outcome) => {
    for (const text of [outcome.stdout, outcome.stderr]) {
      text
        .split("\n")
        .filter((l, i, all) => l !== "" || i < all.length - 1)
        .forEach((l) => io.log(l));
    }
  };
  try {
    // The command line is written by `runWb`, as every other.
    const outcome = await io.progress(() => runWb(args, where, io.exec));
    logOutput(outcome);
    if (outcome.code !== 0) {
      io.fail(`${words} failed with exit status ${outcome.code}.`);
      return false;
    }
    return true;
  } catch (err) {
    const said = err instanceof Error ? err.message : String(err);
    if (err instanceof WbRefusal && err.outcome) {
      logOutput(err.outcome);
    } else {
      io.log(said);
    }
    io.fail(err instanceof WbRefusal && err.kind === "not-set-up" ? `${words} failed with exit status 2. ${said}` : `${words} failed. ${said}`);
    return false;
  } finally {
    io.ended?.();
  }
}

/** What a failure notification needs of VS Code. */
export interface FailureUi {
  error(message: string, ...buttons: string[]): PromiseLike<string | undefined>;
  showOutput(): void;
}

/** A failure is an error notification with a "Show Output" button, as the Git extension's (#58). */
export async function reportFailure(message: string, ui: FailureUi): Promise<void> {
  if ((await ui.error(message, "Show Output")) === "Show Output") {
    ui.showOutput();
  }
}
