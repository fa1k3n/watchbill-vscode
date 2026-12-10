import { join } from "node:path";
import { handshake } from "../wb/handshake";
import { Exec, execProgram, RefusalKind, WbRefusal, Where } from "../wb/run";
import { readStatusLines, Status } from "../wb/status";
import { Kept } from "./last";
import { Bar, buildPanel, Panel, statusBar } from "./model";

/**
 * What the panel has read: the panel and the paths to watch, or one line that says why it cannot. A complete read also
 * holds the status it was built from, and what is kept of it for the next opening (#64); neither is sent to the page.
 */
export type Loaded =
  | { state: "shown"; panel: Panel; watch: string[]; status: Status; kept: Kept }
  | { state: "cannot-read"; kind: RefusalKind; line: string };

/**
 * Asks `wb` its version, then its status, and builds the panel. Where `sofar` is given, it is given the status read so
 * far as each line comes (#64). A refusal of the extension is said in one line; any other error is not swallowed.
 */
export async function loadPanel(
  where: Where,
  exec: Exec = execProgram,
  nowSeconds = Date.now() / 1000,
  sofar?: (status: Status) => void,
  log?: (line: string) => void,
): Promise<Loaded> {
  try {
    const v = await handshake(where, exec);
    const { status, lines } = await readStatusLines(where, exec, sofar);
    const kept: Kept = { version: `${v.major}.${v.minor}.${v.patch}`, at: nowSeconds, lines };
    return { state: "shown", panel: buildPanel(status, nowSeconds), watch: status.repository.watch, status, kept };
  } catch (err) {
    if (err instanceof WbRefusal) {
      if (err.kind === "not-set-up") {
        // The words of `wb` are for the Output channel; the line is the extension's own (#87).
        const said = err.outcome?.stderr.split("\n", 1)[0]?.trim();
        if (said) {
          log?.(said);
        }
        return { state: "cannot-read", kind: err.kind, line: "Watchbill is not set up in this repository. Run wb init." };
      }
      return { state: "cannot-read", kind: err.kind, line: err.message.replace(/\s*\n\s*/g, " ") };
    }
    throw err;
  }
}

/** The context key that shows the welcome view in place of the jobs panel: `wb` reports the repository not set up (#59). */
export const NOT_SET_UP_KEY = "watchbill.notSetUp";

/**
 * True only where `wb` was read and reports the repository not set up (#59). Before the first read, and in every other
 * state, it is false: the welcome is shown only where Initialise wb is what the person can do.
 */
export function isNotSetUp(loaded: { state: "shown" } | { state: "cannot-read"; kind: RefusalKind; line?: string } | undefined): boolean {
  return loaded?.state === "cannot-read" && loaded.kind === "not-set-up";
}

/** The context key of the welcome's second state: `.watchbill` is written, but `wb` does not read it yet (#59). */
export const WRITTEN_KEY = "watchbill.written";

/**
 * True only where `wb` reports the repository not set up and `.watchbill` is at the top of the repository shown (#59):
 * `wb init` wrote it, and it is to be committed. It looks for `.watchbill` only, and reads no file in it. Worked out
 * from what is there each time, so a reload of the window, or a `wb init` run in a terminal, shows the same.
 */
export function isWritten(
  loaded: { state: "shown" } | { state: "cannot-read"; kind: RefusalKind; line?: string } | undefined,
  folder: string | undefined,
  exists: (path: string) => boolean,
): boolean {
  return isNotSetUp(loaded) && folder !== undefined && exists(join(folder, ".watchbill"));
}

/** The view of the welcome, where `wb` is not set up (#59). */
export const WELCOME_ID = "watchbill.welcome";

/**
 * The view a read shows its progress on: the one that is shown (#48, #59). The welcome while it is shown, since VS Code
 * draws no progress on the jobs panel then; the jobs panel otherwise.
 */
export function readingView(loaded: { state: "shown" } | { state: "cannot-read"; kind: RefusalKind; line?: string } | undefined): string {
  return isNotSetUp(loaded) ? WELCOME_ID : "watchbill.panel";
}

/**
 * The status bar of what was read: the panel's, or `wb: cannot read` with nothing that asks for the person. With no git
 * repository, and where `wb` is not set up, nothing of Watchbill shows, as Git shows nothing with no repository (#81, #59).
 */
export function statusBarOf(loaded: { state: "shown"; panel: Panel } | { state: "cannot-read"; kind?: RefusalKind }): Bar {
  if (loaded.state === "shown") {
    return statusBar(loaded.panel);
  }
  const bar: Bar = { text: "wb: cannot read", reasons: [], attention: false, sessions: "", pinned: null };
  return loaded.kind === "no-repository" || loaded.kind === "not-set-up" ? { ...bar, hidden: true } : bar;
}
