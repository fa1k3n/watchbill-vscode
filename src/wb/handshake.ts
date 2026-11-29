import { canRead, LOWEST, parseVersion, Version } from "../version";
import { execProgram, Exec, runWb, WbRefusal, Where } from "./run";

const show = (v: Version) => `${v.major}.${v.minor}.${v.patch}`;

/** `wb --version` first: a `wb` the extension cannot read is said in one line, and nothing more is run. */
export async function handshake(where: Where, exec: Exec = execProgram): Promise<Version> {
  const outcome = await runWb(["--version"], where, exec);
  const version = parseVersion(outcome.stdout);
  if (!version) {
    throw new WbRefusal("unknown-version", "wb --version printed no version the extension knows.");
  }
  if (!canRead(version)) {
    throw new WbRefusal(
      "too-old",
      `wb ${show(version)} is older than ${show(LOWEST)}, the first whose JSON forms the extension reads.`,
    );
  }
  return version;
}
