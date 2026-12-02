import { execFile } from "node:child_process";

/**
 * The one module that runs `wb` (#19). Reading runs `wb` as a program with an argument list, never through a shell.
 * Nothing runs in a workspace VS Code does not trust, since `wb` runs the patterns of the repository, nor in a
 * Flatpak VS Code, whose terminal cannot run `wb`'s view.
 */

export interface Outcome {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs a program with an argument list. Rejects with an error whose `code` is `ENOENT` where it is not there. */
export type Exec = (program: string, args: string[], cwd?: string) => Promise<Outcome>;

/** What the extension knows of where it runs. */
export interface Where {
  trusted: boolean;
  flatpak: boolean;
  /** The workspace folder `wb` runs in: the one that holds `.watchbill`. */
  folder?: string;
  /** True where no workspace folder holds `.watchbill`: nothing runs. */
  noRepository?: boolean;
}

export type RefusalKind =
  | "untrusted"
  | "no-repository"
  | "flatpak"
  | "missing"
  | "not-set-up"
  | "too-old"
  | "unknown-version"
  | "unknown-format"
  | "unreadable";

/** Why nothing was run, or nothing can be shown: said to the person in one line. */
export class WbRefusal extends Error {
  constructor(
    readonly kind: RefusalKind,
    message: string,
  ) {
    super(message);
    this.name = "WbRefusal";
  }
}

/** Runs the program with no shell, colour off, and the exit status kept. */
export const execProgram: Exec = (program, args, cwd) =>
  new Promise((resolve, reject) => {
    execFile(
      program,
      args,
      { shell: false, cwd, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, NO_COLOR: "1" } },
      (err, stdout, stderr) => {
        const code = (err as { code?: unknown } | null)?.code;
        if (code === "ENOENT") {
          reject(err);
          return;
        }
        resolve({ code: typeof code === "number" ? code : err ? 1 : 0, stdout: String(stdout), stderr: String(stderr) });
      },
    );
  });

/**
 * Runs `wb` with `args`. Exit statuses 0 and 1 are results (`wb` did it, or said it does not hold); 2 means the
 * repository is not set up or the command was used wrongly, and is said in one line.
 */
export async function runWb(args: string[], where: Where, exec: Exec = execProgram): Promise<Outcome> {
  checkWhere(where);
  let outcome: Outcome;
  try {
    outcome = await exec("wb", args, where.folder);
  } catch (err) {
    if ((err as { code?: unknown }).code === "ENOENT") {
      throw new WbRefusal("missing", "wb is not on PATH. Install the watchbill RPM on the machine of the repository.");
    }
    throw err;
  }
  if (outcome.code === 2) {
    const said = outcome.stderr.split("\n", 1)[0]?.trim() ?? "";
    throw new WbRefusal("not-set-up", `wb says the repository is not set up, or was used wrongly${said ? `: ${said}` : "."}`);
  }
  return outcome;
}

/** Refuses where no `wb` command may run or be typed: a workspace that is not trusted, and a Flatpak VS Code. */
export function checkWhere(where: Where): void {
  if (!where.trusted) {
    throw new WbRefusal(
      "untrusted",
      "This workspace is not trusted, so no wb command runs: wb runs its patterns. The panel reads wb once the workspace is trusted.",
    );
  }
  if (where.noRepository) {
    throw new WbRefusal("no-repository", "No folder of this workspace holds .watchbill, so no wb command runs.");
  }
  if (where.flatpak) {
    throw new WbRefusal(
      "flatpak",
      "This VS Code is a Flatpak, whose terminal cannot run wb or its view. Use a VS Code installed from the distribution.",
    );
  }
}
