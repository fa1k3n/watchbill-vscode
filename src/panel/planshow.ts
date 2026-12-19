/**
 * The tab of a plan (#149): what `wb plan show <plan>` printed, in a read-only document of the extension's own scheme,
 * as VS Code shows a file at a commit. Its name is the plan's; the plan and the repository are in its query. It reads
 * no word of what `wb` printed: the text is shown whole, coloured as YAML, the form of the plan's file.
 */

/** The scheme of a plan's tab: a document a content provider gives, which VS Code opens read-only. */
export const PLAN_SCHEME = "watchbill-plan";

/** The language the tab is coloured as. */
export const PLAN_LANGUAGE = "yaml";

/** Which plan a tab shows: the plan as `wb`'s commands take it, the repository it is of, and the name of its tab. */
export interface PlanAddress {
  folder: string | undefined;
  plan: string;
  name: string;
}

/** A slash in a name would make the tab's name its last part alone: it is shown as the division slash. */
const SLASH = "\u2215";

/** The path and query of a plan's tab: the path is its name, as VS Code names a tab by the last part of its path. */
export function tabOf(address: PlanAddress): { path: string; query: string } {
  const query = new URLSearchParams({ plan: address.plan, name: address.name });
  if (address.folder !== undefined) {
    query.set("folder", address.folder);
  }
  return { path: "/" + address.name.split("/").join(SLASH), query: query.toString() };
}

/** The plan a tab shows, from its path and query; `undefined` where the query names no plan. */
export function addressOf(_path: string, query: string): PlanAddress | undefined {
  const q = new URLSearchParams(query);
  const plan = q.get("plan");
  const name = q.get("name");
  if (plan === null || plan === "" || name === null) {
    return undefined;
  }
  return { folder: q.get("folder") ?? undefined, plan, name };
}
