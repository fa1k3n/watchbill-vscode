import { commandLine } from "./quote";

/** What the extension needs of a terminal. VS Code's `Terminal` is one. */
export interface TerminalLike {
  sendText(text: string): void;
  show(): void;
}

/**
 * The terminals of the extension's own. A command is typed into one that is idle, never into one where a command
 * runs: a terminal is busy from the moment a command is typed until VS Code says that command ended. Where VS Code
 * cannot say (no shell integration), a terminal stays busy, and each command gets a new one.
 */
export class Terminals<T extends TerminalLike = TerminalLike> {
  private readonly all = new Set<T>();
  private readonly idle = new Set<T>();

  constructor(
    private readonly make: () => T,
    /** Where the line of each command typed is written: the Output channel (#58). */
    private readonly log?: (line: string) => void,
  ) {}

  /** Types `wb` with `args`, each quoted, and returns the terminal. Types nothing if a value cannot be quoted. */
  type(args: string[]): T {
    const line = commandLine(args);
    let terminal = this.idle.values().next().value as T | undefined;
    if (!terminal) {
      terminal = this.make();
      this.all.add(terminal);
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
  }
}
