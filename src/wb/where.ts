import { existsSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";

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

/** Whether `path` is `dir` or inside it: a folder whose name only starts as `dir`'s does is not. */
function inside(path: string, dir: string): boolean {
  const rel = relative(dir, path);
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/** Whether a folder holds `.git` or `.watchbill`, as #81 counts the top of a workspace folder. */
function holdsRepository(dir: string, exists: (path: string) => boolean): boolean {
  return exists(join(dir, ".git")) || exists(join(dir, ".watchbill"));
}

/** The folders Git does not look in, as its default `git.repositoryScanIgnoredFolders`. */
const IGNORED = ["node_modules"];

/**
 * The repositories, as VS Code's Git finds them (#88): for each workspace folder on the file system, in order, the
 * folder itself and its subfolders one level down by name, each that holds `.git` or `.watchbill`; then the repository
 * of each file open in an editor, however deep, in the order given. Each once. `list` gives the names in a folder.
 */
export function findRepositories(
  folders: Folder[],
  exists: (path: string) => boolean,
  list: (dir: string) => string[],
  open: string[],
): string[] {
  const found: string[] = [];
  const add = (dir: string | undefined) => {
    if (dir !== undefined && !found.includes(dir)) {
      found.push(dir);
    }
  };
  for (const f of folders.filter((f) => f.scheme === "file")) {
    if (holdsRepository(f.path, exists)) {
      add(f.path);
    }
    for (const name of [...list(f.path)].sort()) {
      const dir = join(f.path, name);
      if (!IGNORED.includes(name) && holdsRepository(dir, exists)) {
        add(dir);
      }
    }
  }
  for (const file of open) {
    add(repositoryOf(file, folders, exists));
  }
  return found;
}

/**
 * The repository of a file (#88): the nearest folder above it that holds `.git`, a directory or a file, looking no higher
 * than the workspace folder that holds it. A file outside every folder on the file system has none.
 */
export function repositoryOf(file: string, folders: Folder[], exists: (path: string) => boolean): string | undefined {
  const top = folders
    .filter((f) => f.scheme === "file" && file !== f.path && inside(file, f.path))
    .map((f) => f.path)
    .sort((a, b) => a.length - b.length)[0];
  if (top === undefined) {
    return undefined;
  }
  for (let dir = dirname(file); inside(dir, top); dir = dirname(dir)) {
    if (exists(join(dir, ".git"))) {
      return dir;
    }
    if (dir === top || dirname(dir) === dir) {
      break;
    }
  }
  return undefined;
}

/**
 * The repository the panel and the status bar show (#88): the deepest of the list that holds the active editor's file;
 * else, with no file open or a file outside them all, the first that holds `.watchbill`, else the first that holds `.git`.
 */
export function pickShown(repositories: string[], active: string | undefined, exists: (path: string) => boolean): string | undefined {
  if (active !== undefined) {
    const holding = repositories.filter((r) => inside(active, r)).sort((a, b) => b.length - a.length)[0];
    if (holding !== undefined) {
      return holding;
    }
  }
  return repositories.find((r) => exists(join(r, ".watchbill"))) ?? repositories.find((r) => exists(join(r, ".git")));
}

/**
 * The repository shown, as it follows the active editor (#88). `move` works it out again from the repositories found now
 * and the active editor's file, and is true only when it changed, so that `wb status` is read again only then. Where the
 * active editor is not a file (Settings, a webview, an untitled file) while files are open, the repository shown stays,
 * as Source Control's does, if it is still found.
 */
export class ShownRepository {
  private now: string | undefined;

  constructor(
    private readonly repositories: () => string[],
    private readonly exists: (path: string) => boolean,
  ) {
    this.now = pickShown(repositories(), undefined, exists);
  }

  get shown(): string | undefined {
    return this.now;
  }

  move(active: string | undefined, filesOpen = false): boolean {
    const found = this.repositories();
    const keep = active === undefined && filesOpen && this.now !== undefined && found.includes(this.now);
    const next = keep ? this.now : pickShown(found, active, this.exists);
    const moved = next !== this.now;
    this.now = next;
    return moved;
  }
}

/**
 * The editors seen last (#88): the active file and the set of open files. A tab that turns dirty, is pinned or moves
 * changes neither, so nothing is worked out again for it.
 */
export class EditorsSeen {
  private last: string | undefined;

  /** True where the active file or the set of open files differs from the last time. */
  changed(active: string | undefined, open: string[]): boolean {
    const key = JSON.stringify([active ?? null, [...new Set(open)].sort()]);
    const changed = key !== this.last;
    this.last = key;
    return changed;
  }
}

/** The view's title (#88): it names the folder of the repository shown where more than one repository is found. */
export function viewTitle(repositories: string[], shown: string | undefined): string {
  return repositories.length > 1 && shown !== undefined ? `Plans · ${basename(shown)}` : "Plans";
}

/**
 * Where the watchers look for `.git` and `.watchbill` to appear or go (#88): the top and one level down of each folder on
 * the file system, and each repository found deeper, as that of a file open in an editor.
 */
export function watchPlaces(folders: Folder[], repositories: string[]): { base: string; glob: string }[] {
  const tops = folders.filter((f) => f.scheme === "file").map((f) => f.path);
  return [
    ...tops.map((base) => ({ base, glob: "{.git,.watchbill,*/.git,*/.watchbill}" })),
    ...repositories
      .filter((r) => !tops.includes(r) && !tops.includes(dirname(r)))
      .map((base) => ({ base, glob: "{.git,.watchbill}" })),
  ];
}
