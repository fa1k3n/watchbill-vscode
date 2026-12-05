import { existsSync } from "node:fs";
import { join } from "node:path";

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

/** The context key the Watchbill view's `when` reads: true where the workspace holds a git repository (#81). */
export const REPOSITORY_KEY = "watchbill.hasRepository";

type Folder = { scheme: string; path: string };

/**
 * The folder `wb` runs in (#81): the first folder on the file system that holds `.watchbill`, else the first that holds
 * `.git`, a directory or, in a worktree or submodule, a file. `exists` says whether a path is there.
 */
export function pickRepository(folders: Folder[], exists: (path: string) => boolean): string | undefined {
  return (
    pickFolder(folders, (p) => exists(join(p, ".watchbill"))) ?? pickFolder(folders, (p) => exists(join(p, ".git")))
  );
}

/** Whether the workspace holds a git repository, or a `.watchbill`, as far as the extension looks (#81). */
export function hasRepository(folders: Folder[], exists: (path: string) => boolean): boolean {
  return pickRepository(folders, exists) !== undefined;
}

/** Sets the context key of the view from the workspace: the view is hidden where there is no repository (#81). */
export async function syncRepositoryContext(
  folders: Folder[],
  exists: (path: string) => boolean,
  setContext: (key: string, value: unknown) => PromiseLike<unknown>,
): Promise<void> {
  await setContext(REPOSITORY_KEY, hasRepository(folders, exists));
}

/** What of a file watcher the extension uses; VS Code's `FileSystemWatcher` fits it. */
export interface RepositoryWatcher {
  onDidCreate(listener: () => void): unknown;
  onDidDelete(listener: () => void): unknown;
  dispose(): void;
}

/**
 * Watches each folder on the file system, at its top level only, for `.git` and `.watchbill` to appear or go (#81), as
 * the Git extension notices a repository made later. `make` builds the watcher of one folder.
 */
export function watchRepository(
  folders: Folder[],
  make: (folder: string) => RepositoryWatcher,
  onChange: () => void,
): { dispose(): void } {
  const watchers = folders.filter((f) => f.scheme === "file").map((f) => make(f.path));
  for (const w of watchers) {
    w.onDidCreate(onChange);
    w.onDidDelete(onChange);
  }
  return { dispose: () => watchers.forEach((w) => w.dispose()) };
}
