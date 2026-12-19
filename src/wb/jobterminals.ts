import { commandLine, quote } from "./quote";
import { Io } from "./run";

/**
 * The job's terminal (#85). Each job has one terminal of its own, made in the editor area and named for the job (by the
 * plan's name where `wb` gives one, #126), and
 * every stage of the job runs in it, one after another. A stage is one line typed into the shell: the separator,
 * printed in bold blue, then `wb start <role> <job>`, each value quoted as one word. Shell integration marks it as one
 * command, so each stage has its mark, and its end carries the exit status of `wb`. A Task cannot run in the editor
 * area, so the extension makes the terminal itself.
 */

/** What the extension needs of a job's terminal. VS Code's `Terminal` is one. */
export interface JobTerminalLike {
  sendText(text: string): void;
  /** Brings the tab forward; with `preserveFocus`, the focus stays where it is. */
  show(preserveFocus?: boolean): void;
}

/** What a job's terminal is made with: VS Code's `TerminalOptions`, as far as the extension sets them. */
export interface JobTerminalOptions<L> {
  name: string;
  cwd: string | undefined;
  location: L;
}

/** The printf of a stage's line: its format is fixed here, and the separator is its one argument. */
const PRINTF = String.raw`printf '\033[1;34m%s\033[0m\n'`;

const two = (n: number): string => String(n).padStart(2, "0");

/** The separator before a stage: the role and the local time, never the round (the owner, 2026-12-10). */
export function separator(role: string, at: Date): string {
  return `── ${role} · ${two(at.getHours())}:${two(at.getMinutes())} ──`;
}

/**
 * Refuses a value that a shell or VS Code could read as more than one word: `${`, which VS Code may replace; a control
 * character (C0, DEL or C1), which could end the line or steer the terminal; and a backslash, which fish reads inside
 * single quotes.
 */
function refuse(value: string): void {
  if (value.includes("${") || value.includes("\\")) {
    throw new Error("a value with ${ or a backslash cannot be typed safely into the job's terminal");
  }
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c < 0x20 || (c >= 0x7f && c <= 0x9f)) {
      throw new Error("a value with a control character cannot be typed safely into the job's terminal");
    }
  }
}

/** The line typed for a stage: the separator, printed, then `wb start <role> <job>`. Throws on a value refused. */
export function stageLine(role: string, job: string, at: Date): string {
  refuse(role);
  refuse(job);
  return `${PRINTF} ${quote(separator(role, at))}; ${commandLine(["start", role, job])}`;
}

/** How long a line waits for a shell whose integration never becomes active. */
const READY_WAIT_MS = 3000;

/**
 * Types `line` into `terminal` once its shell reads: where VS Code says its shell integration is active, at once; else
 * when it says so, or after a few seconds for a shell without it; and only once. A line typed into a terminal just
 * made, before its shell reads, is echoed and then drawn again by the shell, with the separator at the end of the echo.
 */
export function typeWhenReady<T extends JobTerminalLike>(
  terminal: T,
  line: string,
  shell: {
    /** `terminal.shellIntegration !== undefined`. */
    active(terminal: T): boolean;
    /** `window.onDidChangeTerminalShellIntegration`. */
    onActive(listener: (terminal: T) => void): { dispose(): void };
    /** `setTimeout`. */
    after(ms: number, f: () => void): void;
  },
): void {
  if (shell.active(terminal)) {
    terminal.sendText(line);
    return;
  }
  let typed = false;
  const type = () => {
    if (typed) {
      return;
    }
    typed = true;
    listening.dispose();
    terminal.sendText(line);
  };
  const listening = shell.onActive((t) => {
    if (t === terminal) {
      type();
    }
  });
  shell.after(READY_WAIT_MS, type);
}

/** A job's terminal, and what the extension knows of it. */
interface Entry<T> {
  terminal: T;
  job: string;
  folder: string | undefined;
  /** From the moment a line is typed, or a command starts, until VS Code says that command ended. */
  busy: boolean;
  /** The stage typed and not yet ended, whose end is #83's to say. */
  stage: { role: string; job: string } | undefined;
}

/** What this window knows of a job's terminal (#140): never where a session without one here runs. */
export interface TerminalAt {
  /** This window has a terminal of the job. */
  open: boolean;
  /** A command runs in it. */
  busy: boolean;
  /** What ran in it ended, or it was closed, and the reading shown may still name its session. */
  ended: boolean;
}

/** What a stage's end needs: the Output channel, the failure, and the read after. */
export type StageIo = Pick<Io, "log" | "fail"> & { ended?(): void };

/**
 * The terminals of the jobs: one per job and folder, since the folder `wb` runs in follows the active editor (#88).
 * A Start types its stage only where the job's terminal is idle; where VS Code cannot say a command ended (no shell
 * integration), the terminal stays busy, and the person closes it to start again.
 */
export class JobTerminals<T extends JobTerminalLike = JobTerminalLike, L = unknown> {
  private readonly entries = new Map<T, Entry<T>>();
  /**
   * The jobs, by folder, whose terminal this window made and the person closed: only these are made again on select. A
   * cache: after a reload it is empty, and no tab is made.
   */
  private readonly closedHere = new Set<string>();
  /**
   * The jobs, by folder, whose command here ended, while the reading shown may still name its session (#140); `closed`
   * where it ended as its terminal was closed. Each end is a mark of its own, so that a reading clears only those it knows.
   */
  private readonly endedHere = new Map<string, { folder: string | undefined; closed: boolean }>();

  constructor(
    private readonly kit: {
      /** `window.createTerminal`. */
      create(options: JobTerminalOptions<L>): T;
      /** `TerminalLocation.Editor`. */
      location: L;
      /** The folder a terminal made now is made in: the repository shown (#88). */
      folder(): string | undefined;
      now(): Date;
      /** The Output channel (#58). */
      log(line: string): void;
      /** Types a stage's line into the terminal: `typeWhenReady`, in VS Code; `sendText` where none is given. */
      type?(terminal: T, line: string): void;
      /** The title of the job's terminal when it is made: the plan's name where `wb` gives one (#126); the job where none is given. */
      title?(job: string): string;
      /** A job's terminal was made or closed, or a command in it started or ended: what `at` gives changed (#140). */
      changed?(): void;
    },
  ) {}

  private static key(job: string, folder: string | undefined): string {
    return JSON.stringify([job, folder ?? null]);
  }

  private find(job: string, folder: string | undefined): Entry<T> | undefined {
    return [...this.entries.values()].find((e) => e.job === job && e.folder === folder);
  }

  private make(job: string, folder: string | undefined): Entry<T> {
    const terminal = this.kit.create({ name: this.kit.title?.(job) ?? job, cwd: folder, location: this.kit.location });
    const entry: Entry<T> = { terminal, job, folder, busy: false, stage: undefined };
    this.entries.set(terminal, entry);
    return entry;
  }

  /** What this window knows now of the job's terminal, in the repository shown (#140). */
  at(job: string): TerminalAt {
    const folder = this.kit.folder();
    const entry = this.find(job, folder);
    return { open: entry !== undefined, busy: entry?.busy === true, ended: this.endedHere.has(JobTerminals.key(job, folder)) };
  }

  /**
   * A reading of `wb` begins; call what is given when it is shown, with whether it names a session of a job. It knows of
   * what ended in its repository before it began, so that a session it still names does not run in this window (#140).
   * Where the terminal was closed, `wb` still takes the work back and names the session meanwhile: that mark stays until
   * a reading names none.
   */
  reading(): (runs: (job: string) => boolean) => void {
    const folder = this.kit.folder();
    const before = [...this.endedHere].filter(([, mark]) => mark.folder === folder);
    return (runs) => {
      for (const [key, mark] of before) {
        const [job] = JSON.parse(key) as [string];
        if (this.endedHere.get(key) === mark && !(mark.closed && runs(job))) {
          this.endedHere.delete(key);
        }
      }
    };
  }

  /**
   * Types the stage of `role` into the job's terminal, made where there is none, and brings it forward with the focus.
   * Where the terminal is busy, types nothing, brings it forward and throws. Where a value is refused, makes and types
   * nothing.
   */
  start(role: string, job: string): T {
    const line = stageLine(role, job, this.kit.now());
    const folder = this.kit.folder();
    const found = this.find(job, folder);
    if (found?.busy) {
      found.terminal.show();
      throw new Error(`${job}: a session runs in its terminal already.`);
    }
    const entry = found ?? this.make(job, folder);
    entry.busy = true;
    entry.stage = { role, job };
    this.kit.log(commandLine(["start", role, job]));
    entry.terminal.show();
    if (this.kit.type) {
      this.kit.type(entry.terminal, line);
    } else {
      entry.terminal.sendText(line);
    }
    this.kit.changed?.();
    return entry.terminal;
  }

  /** A command started in `terminal`: a job's terminal is busy until it ends. */
  started(terminal: T): void {
    const entry = this.entries.get(terminal);
    if (entry) {
      entry.busy = true;
      this.kit.changed?.();
    }
  }

  /**
   * A command in `terminal` ended. For a stage the extension typed, an exit status other than 0 is a failure, said as
   * Accept's is (#83): the line in the Output channel and the error notification with "Show Output". No exit code is
   * no failure. The panel reads again. False where `terminal` is no job's.
   */
  ended(terminal: T, exitCode: number | undefined, io: StageIo): boolean {
    const entry = this.entries.get(terminal);
    if (!entry) {
      return false;
    }
    const stage = entry.stage;
    entry.busy = false;
    entry.stage = undefined;
    this.endedHere.set(JobTerminals.key(entry.job, entry.folder), { folder: entry.folder, closed: false });
    this.kit.changed?.();
    if (stage && exitCode !== undefined && exitCode !== 0) {
      const line = `wb start ${stage.role} ${stage.job} failed with exit status ${exitCode}.`;
      io.log(line);
      io.fail(line);
    }
    io.ended?.();
    return true;
  }

  /** The person closed `terminal`, which ends its shell and the session in it. False where `terminal` is no job's. */
  closed(terminal: T): boolean {
    const entry = this.entries.get(terminal);
    if (!entry) {
      return false;
    }
    const key = JobTerminals.key(entry.job, entry.folder);
    this.entries.delete(terminal);
    this.closedHere.add(key);
    if (entry.busy) {
      this.endedHere.set(key, { folder: entry.folder, closed: true });
    }
    this.kit.changed?.();
    return true;
  }

  /** The job of `terminal`, where it is a job's terminal of the repository shown; else undefined (#85, f5). */
  jobOf(terminal: T | undefined): string | undefined {
    const entry = terminal === undefined ? undefined : this.entries.get(terminal);
    return entry && entry.folder === this.kit.folder() ? entry.job : undefined;
  }

  /**
   * The job's terminal, brought forward; made again, empty, only where this window made it and the person closed it, and
   * `runs` (`wb` says a session runs). A session started elsewhere (a queue, a shell, ssh) gets no tab here.
   */
  private reveal(job: string, runs: boolean, preserveFocus: boolean): T | undefined {
    const folder = this.kit.folder();
    const again = runs && this.closedHere.has(JobTerminals.key(job, folder));
    const found = this.find(job, folder);
    const entry = found ?? (again ? this.make(job, folder) : undefined);
    if (!entry) {
      return undefined;
    }
    if (!found) {
      this.kit.changed?.();
    }
    entry.terminal.show(preserveFocus ? true : undefined);
    return entry.terminal;
  }

  /** The job's row was selected: its terminal comes forward, and the focus stays in the list, as the Explorer does. */
  select(job: string, runs: boolean): T | undefined {
    return this.reveal(job, runs, true);
  }

  /** "Show session": as `select`, with the focus in the tab. Throws where there is nothing to show. */
  showSession(job: string, runs: boolean): T {
    const terminal = this.reveal(job, runs, false);
    if (!terminal && runs) {
      throw new Error(`${job}: its session runs outside this window, and this window has no terminal of it to show.`);
    }
    if (!terminal) {
      throw new Error(`${job}: no session runs, and it has no terminal to show.`);
    }
    return terminal;
  }

  /** "Show terminal" of a card (#140): the job's terminal, with the focus in it. Makes none; throws where there is none. */
  show(job: string): T {
    const entry = this.find(job, this.kit.folder());
    if (!entry) {
      throw new Error(`${job}: this window has no terminal of it to show.`);
    }
    entry.terminal.show();
    return entry.terminal;
  }

  /**
   * The action of a session that is done (#104): the job's terminal comes forward with the focus, only where something
   * runs in it. An idle tab is not shown and a closed one not made again, since the session is then elsewhere, or was
   * exited after the reading shown; the line thrown holds in both.
   */
  showDone(job: string): T {
    const entry = this.find(job, this.kit.folder());
    if (!entry?.busy) {
      throw new Error(
        `${job}: this window knows no terminal where a session of it runs. If one still runs, exit it in the terminal where it was started.`,
      );
    }
    entry.terminal.show();
    return entry.terminal;
  }
}
