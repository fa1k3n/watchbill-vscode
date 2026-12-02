import { existsSync } from "node:fs";

/** Whether this VS Code runs in Flatpak's sandbox. */
export function isFlatpak(): boolean {
  return Boolean(process.env.FLATPAK_ID) || existsSync("/.flatpak-info");
}

/**
 * The folder `wb` runs in: the first folder of the workspace on the file system whose `.watchbill` is there. The
 * watcher resolves the paths `wb` names against the same folder.
 */
export function pickFolder(
  folders: { scheme: string; path: string }[],
  hasWatchbill: (path: string) => boolean,
): string | undefined {
  return folders.find((f) => f.scheme === "file" && hasWatchbill(f.path))?.path;
}

/** The options of a terminal of the extension's own: `cwd` is the folder that was read. */
export function terminalOptions(where: { folder?: string }): { name: string; cwd: string | undefined } {
  return { name: "wb", cwd: where.folder };
}
