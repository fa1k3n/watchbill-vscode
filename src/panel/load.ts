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

/** The status bar of what was read: the panel's, or `wb: cannot read` with nothing that asks for the person. */
export function statusBarOf(loaded: { state: "shown"; panel: Panel } | { state: "cannot-read"; kind?: RefusalKind }): Bar {
  if (loaded.state === "shown") {
    return statusBar(loaded.panel);
  }
  const bar: Bar = { text: "wb: cannot read", reasons: [], attention: false, sessions: "", pinned: null };
  // With no git repository nothing of Watchbill shows (#81).
  return loaded.kind === "no-repository" ? { ...bar, hidden: true } : bar;
}
