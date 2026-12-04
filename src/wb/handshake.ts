import { canRead, LOWEST, parseVersion, Version } from "../version";
import { execProgram, Exec, runWb, WbRefusal, Where } from "./run";

const show = (v: Version) => `${v.major}.${v.minor}.${v.patch}`;

/** `wb --version` first: a `wb` the extension cannot read is said in one line, and nothing more is run. */
export async function handshake(where: Where, exec: Exec = execProgram): Promise<Version> {
  const outcome = await runWb(["--version"], where, exec);
  const version = parseVersion(outcome.stdout);
  if (!version) {
    throw new WbRefusal("unknown-version", "wb --version printed no version this extension knows. Install wb 0.13.0 or later.");
  }
  if (!canRead(version)) {
    throw new WbRefusal(
      "too-old",
      `wb ${show(version)} is too old for this extension. Install wb ${show(LOWEST)} or later.`,
    );
  }
  return version;
}

/**
 * What "Show wb Version" shows: `wb` and its version, from the handshake (#56). It only reads, so it answers in a
 * notification, not in a terminal. A failure is the handshake's.
 */
export async function versionLine(where: Where, exec: Exec = execProgram): Promise<string> {
  return `wb ${show(await handshake(where, exec))}`;
}
