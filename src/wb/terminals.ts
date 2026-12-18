import { commandLine } from "./quote";

/** What the extension needs of a terminal. VS Code's `Terminal` is one. */
export interface TerminalLike {
  sendText(text: string): void;
  show(): void;
}

/**
 * The terminals of the extension's own. A command is typed into one that is idle, never into one where a command
 * runs: a terminal is busy from the moment a command is typed until VS Code says that command ended. Where VS Code
 * cannot say (no shell integration), a terminal stays busy, and each command gets a new one. An idle terminal is used
 * again only for the folder it was made in, since the folder `wb` runs in follows the active editor (#88).
 */
export class Terminals<T extends TerminalLike = TerminalLike> {
  private readonly all = new Set<T>();
  private readonly idle = new Set<T>();
  /** The folder each terminal was made in. */
  private readonly made = new Map<T, string | undefined>();

  constructor(
    /** Makes a terminal in the folder given (#99). */
    private readonly make: (folder: string | undefined) => T,
    /** Where the line of each command typed is written: the Output channel (#58). */
    private readonly log?: (line: string) => void,
    /** The folder a terminal made now is made in: the repository shown (#88). */
    private readonly folder: () => string | undefined = () => undefined,
  ) {}

  /**
   * Types `wb` with `args`, or `program` where it is given, as the push of a plan's removal (#99), each value quoted,
   * and returns the terminal. Types nothing if a value cannot be quoted. It is typed in the repository shown, or in
   * `folder` where it is given: the push goes to the repository the removal ran in (the review of PR #153, f1).
   */
  type(args: string[], program = "wb", folder: string | undefined = this.folder()): T {
    const line = commandLine(args, program);
    let terminal = [...this.idle].find((t) => this.made.get(t) === folder);
    if (!terminal) {
      terminal = this.make(folder);
      this.all.add(terminal);
      this.made.set(terminal, folder);
    }
    this.idle.delete(terminal);
    this.log?.(line);
    terminal.show();
    terminal.sendText(line);
    return terminal;
  }

  /** The command in `terminal` ended. True where the terminal is one of the extension's own. */
  ended(terminal: T): boolean {
    if (this.all.has(terminal)) {
      this.idle.add(terminal);
      return true;
    }
    return false;
  }

  /** The person closed `terminal`. */
  closed(terminal: T): void {
    this.all.delete(terminal);
    this.idle.delete(terminal);
    this.made.delete(terminal);
  }
}
