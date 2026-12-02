import { handshake } from "../wb/handshake";
import { Exec, execProgram, RefusalKind, WbRefusal, Where } from "../wb/run";
import { readStatus } from "../wb/status";
import { Bar, buildPanel, Panel, statusBar } from "./model";

/** What the panel has read: the panel and the paths to watch, or one line that says why it cannot. */
export type Loaded =
  | { state: "shown"; panel: Panel; watch: string[] }
  | { state: "cannot-read"; kind: RefusalKind; line: string };

/**
 * Asks `wb` its version, then its status, and builds the panel. A refusal of the extension is said in one line;
 * any other error is not swallowed.
 */
export async function loadPanel(where: Where, exec: Exec = execProgram, nowSeconds = Date.now() / 1000): Promise<Loaded> {
  try {
    await handshake(where, exec);
    const status = await readStatus(where, exec);
    return { state: "shown", panel: buildPanel(status, nowSeconds), watch: status.repository.watch };
  } catch (err) {
    if (err instanceof WbRefusal) {
      return { state: "cannot-read", kind: err.kind, line: err.message.replace(/\s*\n\s*/g, " ") };
    }
    throw err;
  }
}

/** The status bar of what was read: the panel's, or `wb: cannot read` with nothing that asks for the person. */
export function statusBarOf(loaded: Loaded): Bar {
  if (loaded.state === "shown") {
    return statusBar(loaded.panel);
  }
  return { text: "wb: cannot read", reasons: [], attention: false, sessions: "", pinned: null };
}
