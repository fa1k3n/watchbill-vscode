import { isNotSetUp, isWritten, NOT_SET_UP_KEY, WRITTEN_KEY } from "./load";

/** What the view shows: a reading, the line that says why it cannot, or nothing (a move, a failed read with nothing before). */
type Shown = Parameters<typeof isNotSetUp>[0];

/**
 * The welcome's two context keys, worked out from what the view shows each time it changes (#59). Where it shows
 * nothing, both are false, so the welcome of one repository is never shown for another (the review of PR #100, f1).
 * Each key is set only where it changes. `.watchbill` is looked for only where `wb` reports the repository not set up.
 * Nothing here imports VS Code, so that it is tested as it runs.
 */
export class WelcomeKeys {
  private notSetUp = false;
  private written = false;
  private shownFor: string | undefined;

  constructor(
    private readonly set: (key: string, value: boolean) => void,
    private readonly exists: (path: string) => boolean,
  ) {}

  /** The view shows `seen`, read in the repository `folder`; `undefined` where it shows nothing. */
  show(seen: Shown, folder: string | undefined): void {
    const notSetUp = isNotSetUp(seen);
    this.shownFor = notSetUp ? folder : undefined;
    if (notSetUp !== this.notSetUp) {
      this.notSetUp = notSetUp;
      this.set(NOT_SET_UP_KEY, notSetUp);
    }
    const written = isWritten(seen, folder, this.exists);
    if (written !== this.written) {
      this.written = written;
      this.set(WRITTEN_KEY, written);
    }
  }

  /** The repository whose welcome is shown, or `undefined` where none is. */
  get welcome(): string | undefined {
    return this.shownFor;
  }
}
