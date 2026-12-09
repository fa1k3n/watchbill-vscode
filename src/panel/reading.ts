/**
 * One read of `wb` at a time, each shown as running (#48): it runs inside VS Code's progress on the view, and the
 * status bar spins while it runs. A read asked for while one runs is run once after it, with its own progress.
 * Nothing here imports VS Code, so that it is tested as it is.
 */
export type Progress = <T>(task: () => Promise<T>) => Promise<T>;

export class Reader {
  private reading = false;
  private again = false;

  constructor(
    private readonly progress: Progress,
    private readonly load: () => Promise<void>,
    private readonly busy: (busy: boolean) => void,
    private readonly say: (err: unknown) => void,
  ) {}

  async refresh(): Promise<void> {
    if (this.reading) {
      this.again = true;
      return;
    }
    this.reading = true;
    this.busy(true);
    try {
      await this.progress(this.load);
    } catch (err) {
      this.say(err);
    } finally {
      this.reading = false;
      this.busy(false);
      if (this.again) {
        this.again = false;
        void this.refresh();
      }
    }
  }
}

/**
 * The moves of the repository shown (#88). A read takes `start()` as it begins, and what it read is shown, kept and
 * watched only while that is still current: a read of the repository before is dropped, never shown in the new one.
 */
export class Moves {
  private count = 0;

  /** The repository shown moved. */
  moved(): void {
    this.count++;
  }

  /** A read begins: true while the repository shown has not moved since. */
  start(): () => boolean {
    const at = this.count;
    return () => at === this.count;
  }
}

/**
 * The status bar's text, with VS Code's spinning icon while a read runs: in place of the codicon the text starts with,
 * so that the item stays one icon and its words (#61), else before it.
 */
export function spinning(text: string, busy: boolean): string {
  if (!busy) {
    return text;
  }
  return /^\$\([^)]*\) /.test(text) ? text.replace(/^\$\([^)]*\) /, "$(sync~spin) ") : `$(sync~spin) ${text}`;
}
