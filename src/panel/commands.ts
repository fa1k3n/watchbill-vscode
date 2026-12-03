import { checkWhere, Where } from "../wb/run";
import { Terminals } from "../wb/terminals";
import { Action } from "./model";

/** The arguments of `wb` that an action types. Each value is quoted as one word of the shell by the terminals. */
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

/**
 * Types the command of `action` into a terminal of the extension's own, through the module of #19. Refuses, and
 * types nothing, in a workspace that is not trusted, in a Flatpak VS Code, and for a value with a control character.
 */
export function typeAction(terminals: Terminals, where: Where, job: string, action: Action): void {
  checkWhere(where);
  terminals.type(argsOf(job, action));
}

/**
 * Open wb status for this job in a Terminal, the gear's menu of a row (#61): types `wb status <plan>` into a terminal
 * of the extension's own, since the person asks for one. Refuses as `typeAction` does.
 */
export function typeStatus(terminals: Terminals, where: Where, job: string): void {
  checkWhere(where);
  terminals.type(["status", job]);
}
