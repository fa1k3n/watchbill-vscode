import { checkWhere, Io, runVisible, TaskSpec, taskSpec, Where } from "../wb/run";
import { commandLine } from "../wb/quote";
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

/** What an action needs to run: VS Code's Task, its terminals, and the parts of a process (#79). */
export interface Runtime {
  terminals: Terminals;
  /** Runs `spec` as a VS Code Task. */
  task(spec: TaskSpec): void;
  io: Io;
}

/**
 * Runs `action` as #58 decided (#79). Start is a VS Code Task, a terminal of its own where the session runs in its view,
 * with its command line in the Output channel. Accept is a process with progress on the view. Answer is typed into a
 * terminal until the answer panel of #5. Refuses, and runs nothing, in a workspace that is not trusted, in a Flatpak
 * VS Code, and for a value with a control character.
 */
export async function doAction(rt: Runtime, where: Where, job: string, action: Action): Promise<void> {
  checkWhere(where);
  const args = argsOf(job, action);
  switch (action.kind) {
    case "start": {
      const spec = taskSpec(args, where, { role: action.role, job });
      rt.io.log(commandLine(args));
      rt.task(spec);
      return;
    }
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

/** The modal dialog of Initialise wb: VS Code's `showWarningMessage` with `modal`, as Git's before an action (#59). */
export interface InitUi {
  /** The repository whose welcome is shown, or `undefined` where none is (the review of PR #100, f1). */
  welcome(): string | undefined;
  confirm(message: string, options: { modal?: boolean; detail?: string }, ...buttons: string[]): PromiseLike<string | undefined>;
}

/** The button of the dialog, and of the welcome. */
export const INITIALISE = "Initialise wb";

/**
 * Initialise wb, the welcome's button and the command palette's (#59). Refuses, and asks nothing, where no `wb` runs.
 * Otherwise asks in a modal dialog, then runs `wb init --yes` as a process, with progress, its command line and what
 * `wb` wrote in the Output channel, and a failure said with "Show Output". Closing the dialog runs nothing. Where the
 * welcome shown is not the repository's of `where`, or none is, it asks nothing and runs nothing.
 */
export async function initialise(where: Where, ui: InitUi, io: Io): Promise<void> {
  checkWhere(where);
  // Never on a repository other than the one whose welcome is shown: the editor may have moved since (#88).
  if (where.folder === undefined || ui.welcome() !== where.folder) {
    return;
  }
  const answer = await ui.confirm(
    "Initialise wb in this repository?",
    { modal: true, detail: "This runs wb init --yes: wb writes its files in .watchbill/, taking each answer it proposes." },
    INITIALISE,
  );
  if (answer !== INITIALISE) {
    return;
  }
  await runVisible(["init", "--yes"], where, io);
}
