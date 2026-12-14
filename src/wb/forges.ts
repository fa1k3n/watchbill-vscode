import { field, fileFolder, issueFolderOf, issueNumberOf, issueTitleOf, oneRepository, Repository, repositoryPath } from "./intake";

/**
 * The forges (#122, the owner's comment of 2026-12-13, forge-neutral; the [session] Deviation 5): the one place in
 * `src/` where a forge's name is written. `package.json`'s `when` of each `view/item/context` item, which VS Code reads
 * as written, is built from an entry here, and a test holds it to the table. The integration with a forge is `wb`'s
 * adapter: the extension never talks to a forge, it only reads the rows another extension gives it.
 */

/**
 * A forge's extension for VS Code, where its issue view allows item menus: its id, its issue view and its change view,
 * the context value of its issue rows and of its change rows (as a `when` clause's `=~` writes it), and how a row's
 * number, title, folder and repository are read from the row's own object, each defensively: nothing where it cannot be
 * read, and never a throw. A change row is read by `changeOf` (#123).
 */
export interface ForgeExtension {
  id: string;
  issueView: string;
  changeView: string;
  rowContext: string;
  changeContext: string;
  numberOf(row: unknown): string | undefined;
  titleOf(row: unknown): string | undefined;
  folderOf(row: unknown): string | undefined;
  repositoryOf(row: unknown): Repository | undefined;
  /** A row of the change view: the change's number, the folder it was listed for, and its own repository. */
  changeOf(row: unknown): ForgeRow;
}

/** A tracker `wb` may have an adapter of, by its word, and its forge's extension where there is one. */
export interface Forge {
  tracker: string;
  extension?: ForgeExtension;
}

/**
 * The repository of an issue's web address, `https://<host>/<owner>/<repo>/issues/<n>`, as GitHub's `html_url` holds it;
 * none where it is not such an address.
 */
function webRepository(url: unknown): Repository | undefined {
  if (typeof url !== "string") {
    return undefined;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  const parts = parsed.pathname.split("/").filter((p) => p !== "");
  const path = parts.length >= 2 ? repositoryPath(`${parts[0]}/${parts[1]}`) : undefined;
  if (!/^https?:$/.test(parsed.protocol) || parsed.hostname === "" || path === undefined) {
    return undefined;
  }
  return { host: parsed.hostname.toLowerCase(), path };
}

/** The repository of GitHub's `Remote` of an issue: its `owner` and `repositoryName`, and its `host` where it says one. */
function remoteOf(remote: unknown): Repository | undefined {
  const owner = field(remote, "owner");
  const name = field(remote, "repositoryName");
  const host = field(remote, "host");
  if (typeof owner !== "string" || typeof name !== "string") {
    return undefined;
  }
  const path = repositoryPath(`${owner}/${name}`);
  if (path === undefined) {
    return undefined;
  }
  return typeof host === "string" && host !== "" ? { host: host.toLowerCase(), path } : { path };
}

/**
 * The repository a row of GitHub's Issues view is of (#124, f8): its `remote` (IssueModel's), or its `html_url`, on the
 * row or on the issue inside it. That extension gives every row of a query the folder's `uri`, whatever repository the
 * search returned, so the row's own repository is read too. None where none can be read, or two ways differ.
 */
function githubRepository(row: unknown): Repository | undefined {
  const found: Repository[] = [];
  for (const item of [row, field(row, "issue")]) {
    for (const read of [remoteOf(field(item, "remote")), webRepository(field(item, "html_url"))]) {
      if (read !== undefined) {
        found.push(read);
      }
    }
  }
  return oneRepository(found);
}

/**
 * A row of GitHub's Pull Requests view (#123): its tree node, which gives the pull request's model as `pullRequestModel`
 * (its `number`, `remote` and `html_url`, as an issue's) and the git repository of the folder it was listed for as
 * `repository` (its `rootUri`). A model given alone is read as well. Each part is none where it cannot be read.
 */
function githubChange(row: unknown): ForgeRow {
  const model = field(row, "pullRequestModel") ?? row;
  const number = field(model, "number");
  return {
    number: typeof number === "number" ? issueNumberOf({ number }) : undefined,
    folder: fileFolder(field(field(row, "repository"), "rootUri")),
    repository: githubRepository(model),
  };
}

/**
 * The table. GitHub Pull Requests and Issues lists issues in its view `issues:github`, each row with a context value
 * matching `/^(link)?(current|continue)?issue/`, where its own "Copy Issue Number" hangs, and pull requests in its view
 * `pr:github`, each row with a context value matching `/pullrequest/`, where its own "Open Pull Request on GitHub"
 * hangs (#123). GitLab Workflow's views declare no issue or merge request view with item menus (checked 2026-12-13), so
 * GitLab is a tracker word alone.
 */
export const FORGES: readonly Forge[] = [
  {
    tracker: "github",
    extension: {
      id: "GitHub.vscode-pull-request-github",
      issueView: "issues:github",
      changeView: "pr:github",
      rowContext: "/^(link)?(current|continue)?issue/",
      changeContext: "/pullrequest/",
      numberOf: issueNumberOf,
      titleOf: issueTitleOf,
      folderOf: issueFolderOf,
      repositoryOf: githubRepository,
      changeOf: githubChange,
    },
  },
  { tracker: "gitlab" },
];

/** The tracker words of the table, in its order: the items of the tracker's question (#122, deviation 6). */
export const TRACKERS: readonly string[] = FORGES.map((f) => f.tracker);

/** What is read of a row of a forge's issue view: each part where it can be read. */
export interface ForgeRow {
  number?: string;
  title?: string;
  folder?: string;
  repository?: Repository;
}

/**
 * A row of a forge's issue view, read by the first extension of the table that reads a number from it. The menu items
 * hang on each extension's own view, so a row is that extension's; nothing is read where no extension reads a number.
 */
export function readRow(row: unknown): ForgeRow {
  for (const forge of FORGES) {
    const ext = forge.extension;
    const number = ext?.numberOf(row);
    if (ext && number !== undefined) {
      return { number, title: ext.titleOf(row), folder: ext.folderOf(row), repository: ext.repositoryOf(row) };
    }
  }
  return {};
}

/**
 * A row of a forge's change view (#123), read by the first extension of the table that reads a number from it, as
 * `readRow`; nothing where none does.
 */
export function readChange(row: unknown): ForgeRow {
  for (const forge of FORGES) {
    const read = forge.extension?.changeOf(row);
    if (read?.number !== undefined) {
      return read;
    }
  }
  return {};
}
