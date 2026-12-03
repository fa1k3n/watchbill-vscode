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

/** The status bar's text, with VS Code's spinning icon before it while a read runs. */
export function spinning(text: string, busy: boolean): string {
  return busy ? `$(sync~spin) ${text}` : text;
}
