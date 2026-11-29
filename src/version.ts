/**
 * The version `wb --version` prints, and whether the extension can read that `wb`.
 * The handshake of #19 is built on this; it reads no other output of `wb`.
 */

/** The first `wb` whose JSON forms the extension reads (fa1k3n/watchbill#378, in 0.13.0). */
export const LOWEST: Version = { major: 0, minor: 13, patch: 0 };

export interface Version {
  major: number;
  minor: number;
  patch: number;
}

/** The version in the first line of `wb --version`, as `wb 0.13.0` or `wb 0.13.0 (commit …)`, or none. */
export function parseVersion(output: string): Version | undefined {
  const first = output.split("\n", 1)[0] ?? "";
  const found = /^wb (\d+)\.(\d+)\.(\d+)(?:\s|$)/.exec(first.trim());
  if (!found) {
    return undefined;
  }
  return { major: Number(found[1]), minor: Number(found[2]), patch: Number(found[3]) };
}

/** Whether `version` is `LOWEST` or later. */
export function canRead(version: Version): boolean {
  if (version.major !== LOWEST.major) {
    return version.major > LOWEST.major;
  }
  if (version.minor !== LOWEST.minor) {
    return version.minor > LOWEST.minor;
  }
  return version.patch >= LOWEST.patch;
}
