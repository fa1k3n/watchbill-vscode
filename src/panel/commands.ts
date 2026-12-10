import { checkWhere, Io, runVisible, Where } from "../wb/run";
import { JobTerminals } from "../wb/jobterminals";
import { Terminals } from "../wb/terminals";
import { Action } from "./model";

/** The arguments of `wb` that an action runs. Each value is quoted as one word of the shell. */
export function argsOf(job: string, action: Action): string[] {
  switch (action.kind) {
    case "start":
      return ["start", action.role, job];
    case "accept":
      return ["accept", job];
    case "answer":
      // Until the answer panel of #5 is built.
      return ["answer", job, "--show"];
  }
}

/** What an action needs to run: the terminals of the extension's own, the jobs' terminals, and the parts of a process (#79, #85). */
export interface Runtime {
  terminals: Terminals;
  /** The job's terminal, in the editor area, where each stage of the job runs (#85). */
  jobs: JobTerminals;
  io: Io;
}

/**
 * Runs `action` as #58 decided (#79). Start types its stage into the job's terminal in the editor area, where the session
 * runs in its view, with its command line in the Output channel (#85). Accept is a process with progress on the view.
 * Answer is typed into a terminal until the answer panel of #5. Refuses, and runs nothing, in a workspace that is not
 * trusted, in a Flatpak VS Code, and for a value that cannot be typed safely.
 */
export async function doAction(rt: Runtime, where: Where, job: string, action: Action): Promise<void> {
  checkWhere(where);
  const args = argsOf(job, action);
  switch (action.kind) {
    case "start":
      rt.jobs.start(action.role, job);
      return;
    case "accept":
      await runVisible(args, where, rt.io);
      return;
    case "answer":
      rt.terminals.type(args);
      return;
  }
}

/**
 * Open wb status for this job in a Terminal, the gear's menu of a row (#61): types `wb status <plan>` into a terminal
 * of the extension's own, since the person asks for one. Refuses as `doAction` does.
 */
export function typeStatus(terminals: Terminals, where: Where, job: string): void {
  checkWhere(where);
  terminals.type(["status", job]);
}
