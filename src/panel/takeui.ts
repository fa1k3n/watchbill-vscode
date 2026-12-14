import * as vscode from "vscode";
import { isAbsolute, relative, sep } from "node:path";
import { readNumbers, sourceCommit } from "../wb/intake";
import { ReviewUi } from "./review";
import { Selected, TakeUi } from "./takein";

/**
 * The questions of taking a job in (#122), as VS Code asks them: quick picks and input boxes, each with the flow's
 * title, as Source Control's Create Branch and Git's pickers. Closing one runs nothing.
 */

/** What should be done with a selection, as Send to wb offers it; one's own words are typed in the same box. */
const WHAT = ["Implement", "Fix", "Refactor"];

/** A change git holds of a file, as VS Code's built-in Git extension gives it. */
interface GitChange {
  uri: vscode.Uri;
}

/** A remote of a repository, as VS Code's built-in Git extension gives it. */
interface GitRemote {
  fetchUrl?: string;
  pushUrl?: string;
}

/**
 * The part of VS Code's built-in Git extension (`vscode.git`, its API 1) read here: a file's repository, its commit, the
 * files changed since it, and its remotes.
 */
interface GitApi {
  getRepository(uri: vscode.Uri): {
    rootUri: vscode.Uri;
    state: {
      HEAD?: { commit?: string };
      workingTreeChanges?: GitChange[];
      indexChanges?: GitChange[];
      untrackedChanges?: GitChange[];
      remotes?: GitRemote[];
    };
  } | null;
}

/** The API of VS Code's built-in Git extension, where it is there and enabled; nothing otherwise. */
async function gitApi(): Promise<GitApi | undefined> {
  try {
    const git = vscode.extensions.getExtension<{ getAPI(version: 1): GitApi }>("vscode.git");
    if (!git) {
      return undefined;
    }
    const exports = git.isActive ? git.exports : await git.activate();
    return exports.getAPI(1);
  } catch {
    return undefined;
  }
}

/**
 * The addresses of the remotes of the repository in `folder`, fetch and push, as VS Code's built-in Git extension lists
 * them (#124, f8); none where that extension is not there, or has not opened the repository.
 */
export async function readRemotes(folder: string | undefined): Promise<string[]> {
  if (folder === undefined) {
    return [];
  }
  try {
    const remotes = (await gitApi())?.getRepository(vscode.Uri.file(folder))?.state.remotes ?? [];
    return remotes.flatMap((r) => [r.fetchUrl, r.pushUrl]).filter((u): u is string => typeof u === "string" && u !== "");
  } catch {
    return [];
  }
}

/** The file's path from `root`, with `/`; the whole path where it is not under `root`. */
function pathFrom(root: string | undefined, file: string): string {
  if (root === undefined) {
    return file;
  }
  const rel = relative(root, file);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
    return file;
  }
  return rel.split(sep).join("/");
}

/**
 * The active editor's selection, read when the flow starts: its text, its file from its repository's top, its lines,
 * and the commit VS Code's Git extension says the repository stands at. The commit only where the file's lines are
 * those of that commit: none where the editor holds changes not saved or git holds changes of the file not committed,
 * nor where git has not opened the repository yet (#124). None where nothing is selected.
 */
export async function readSelection(folder: string | undefined): Promise<Selected | undefined> {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.selection.isEmpty) {
    return undefined;
  }
  const { start, end } = editor.selection;
  const text = editor.document.getText(editor.selection);
  if (text.trim() === "") {
    return undefined;
  }
  // A selection that ends at the start of a line does not hold that line.
  const last = end.character === 0 && end.line > start.line ? end.line : end.line + 1;
  // The whole lines, so that a requirement's row selected from within a line is read whole (#122, deviation 8).
  const lines: string[] = [];
  for (let line = start.line; line < last; line++) {
    lines.push(editor.document.lineAt(line).text);
  }
  const uri = editor.document.uri;
  const repository = uri.scheme === "file" ? (await gitApi())?.getRepository(uri) : undefined;
  const file = uri.scheme === "file" ? uri.fsPath : uri.toString();
  const state = repository?.state;
  const changes = [...(state?.workingTreeChanges ?? []), ...(state?.indexChanges ?? []), ...(state?.untrackedChanges ?? [])];
  return {
    text,
    path: pathFrom(repository?.rootUri.fsPath ?? folder, file),
    first: start.line + 1,
    last,
    language: editor.document.languageId,
    lines,
    commit: sourceCommit(state?.HEAD?.commit, {
      dirty: editor.document.isDirty,
      changed: changes.some((c) => c.uri.fsPath === file),
    }),
  };
}

/** One quick pick whose typed words are an item of their own, as one's own words: Send to wb's "What should be done?". */
function pickOrType(title: string, placeholder: string, words: string[]): Promise<string | undefined> {
  return new Promise((resolve) => {
    const pick = vscode.window.createQuickPick();
    const base = words.map((label) => ({ label }));
    pick.title = title;
    pick.placeholder = placeholder;
    pick.items = base;
    let done = false;
    pick.onDidChangeValue((value) => {
      const own = value.trim();
      pick.items = own && !words.includes(own) ? [{ label: own, description: "your own words" }, ...base] : base;
    });
    pick.onDidAccept(() => {
      done = true;
      resolve(pick.selectedItems[0]?.label ?? (pick.value.trim() || undefined));
      pick.hide();
    });
    pick.onDidHide(() => {
      if (!done) {
        resolve(undefined);
      }
      pick.dispose();
    });
    pick.show();
  });
}

/**
 * The UI of one flow, titled `title`: "New plan", "Add a job to brake-controller", "Plan with wb", "Send to wb". The
 * selection is the one read when the flow started.
 */
export function takeUi(title: string, folder: string | undefined, selected: Selected | undefined): TakeUi {
  return {
    pickWay: async (ways) =>
      (
        await vscode.window.showQuickPick(
          ways.map((w) => ({ label: w.label, way: w.way })),
          { title, placeHolder: "Where does the job come from?" },
        )
      )?.way,
    askNumbers: async (why) =>
      vscode.window.showInputBox({
        title,
        prompt: why ?? "The issue's number, or several, read by the repository's tracker: 796 799",
        placeHolder: "796",
        validateInput: (value) => (value.trim() === "" || readNumbers(value) ? undefined : "Numbers of issues, parted by spaces"),
      }),
    askWords: async () =>
      vscode.window.showInputBox({ title, prompt: "What should be done, in a few words", placeHolder: "Debounce the brake sensor over 3 samples" }),
    pickFile: async () =>
      (
        await vscode.window.showOpenDialog({
          title,
          canSelectMany: false,
          canSelectFiles: true,
          canSelectFolders: false,
          defaultUri: folder ? vscode.Uri.file(folder) : undefined,
          openLabel: "Take in",
        })
      )?.[0]?.fsPath,
    selection: () => selected,
    askName: async (proposal, ids) =>
      vscode.window.showInputBox({
        title,
        prompt: `${ids ? `The plan of ${ids.join(", ")}. ` : ""}The plan's name: letters, digits, '.', '_' and '-'`,
        value: proposal,
        placeHolder: "person-wait",
      }),
    askLevel: async () => {
      const own = "Name a level…";
      const picked = await vscode.window.showQuickPick(
        [{ label: "The repository's level", description: "no --level" }, { label: own }],
        { title, placeHolder: "The job's level" },
      );
      if (!picked) {
        return undefined;
      }
      if (picked.label !== own) {
        return null;
      }
      const level = await vscode.window.showInputBox({ title, prompt: "The level, as the organisation's file names it", placeHolder: "internal" });
      return level === undefined || level.trim() === "" ? undefined : level.trim();
    },
    pickPlan: async (plans) => {
      if (plans.length === 0) {
        void vscode.window.showInformationMessage("The Plans view shows no open plan to add to. Start one with New plan… or Plan with wb.");
        return undefined;
      }
      return vscode.window.showQuickPick([...plans], { title, placeHolder: "The plan to add the job to" });
    },
    askWhat: (ids) =>
      pickOrType(
        title,
        `What should be done${ids ? ` with ${ids.join(", ")}` : ""}? Implement, Fix, Refactor, or your own words`,
        WHAT,
      ),
    pickTracker: (words) =>
      pickOrType(title, "The repository's tracker, as wb's adapter names it, or your own word: kept in this workspace's settings", [...words]),
  };
}

/**
 * The questions of Review with wb and Fix with wb (#123), titled `title`: the change's number in an input box, where the
 * row gives none of this repository, and the plan in a quick pick, where several plans hold the change.
 */
export function reviewUi(title: string): ReviewUi {
  return {
    askChange: async (why) =>
      vscode.window.showInputBox({
        title,
        prompt: why ?? "The change's number, as wb status lists it in a plan's changes",
        placeHolder: "178",
        validateInput: (value) => (value.trim() === "" || readNumbers(value)?.length === 1 ? undefined : "One change's number"),
      }),
    pickPlan: async (plans) => vscode.window.showQuickPick([...plans], { title, placeHolder: "The plan of the change, as wb status lists it" }),
  };
}
