import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { FORGES, TRACKERS } from "../wb/forges";

// #122: what VS Code is given, from package.json, and that each command is registered. The ＋ is in the view's title bar
// as Source Control's; Add a job… is on a plan's card, as the card's other items; Plan with wb and Add to plan… hang on
// the issue rows of the forge's extension (an entry of src/wb/forges.ts: its issue view and its row context) by
// `view/item/context`, with the context value that extension's own "Copy Issue Number" uses, so with that extension not
// installed nothing shows; Start a plan and Add to a plan… are on a selection in the editor.

const root = join(__dirname, "..", "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const ext = readFileSync(join(root, "src", "extension.ts"), "utf8");

interface Command {
  command: string;
  title: string;
  icon?: string;
}
interface MenuItem {
  command?: string;
  submenu?: string;
  when?: string;
  group?: string;
}

const commands: Command[] = pkg.contributes.commands;
const menus: Record<string, MenuItem[]> = pkg.contributes.menus;
const menu = (name: string): MenuItem[] => menus[name] ?? [];
const commandOf = (id: string) => commands.find((c) => c.command === id);

/** The forges' extensions of the table (#122, deviation 5). */
const extensions = FORGES.flatMap((f) => (f.extension ? [f.extension] : []));

/** The `when` of an item on the issue rows of an extension of the table, built from its entry: its view and row context. */
const issueRowWhen = (e: { issueView: string; rowContext: string }) =>
  `view == ${e.issueView} && viewItem =~ ${e.rowContext} && watchbill.hasRepository && !watchbill.notSetUp`;

/** The `when` of an item on the change rows of an extension of the table, built from its entry (#123). */
const changeRowWhen = (e: { changeView: string; changeContext: string }) =>
  `view == ${e.changeView} && viewItem =~ ${e.changeContext} && watchbill.hasRepository && !watchbill.notSetUp`;

test("#122: New plan… is a ＋ in the panel's title bar, as Source Control's, beside the ↻", () => {
  assert.equal(commandOf("watchbill.newPlan")?.title, "New plan…");
  assert.equal(commandOf("watchbill.newPlan")?.icon, "$(add)");
  const item = menu("view/title").find((m) => m.command === "watchbill.newPlan");
  assert.ok(item, "watchbill.newPlan is in view/title");
  assert.equal(item.when, "view == watchbill.panel");
  assert.match(item.group ?? "", /^navigation(@\d+)?$/);
});

test("#122: Add a job… is on a plan's card, in the card's menu", () => {
  assert.equal(commandOf("watchbill.addJob")?.title, "Add a job…");
  const item = menu("webview/context").find((m) => m.command === "watchbill.addJob");
  assert.ok(item, "watchbill.addJob is in webview/context");
  // Not on a done card, which offers no action (#126).
  assert.equal(item.when, "webviewId == 'watchbill.panel' && webviewSection == 'job' && !done");
});

test("#122: Plan with wb and Add to plan… are on the issue rows of each forge's extension of the table", () => {
  assert.equal(commandOf("watchbill.planWithWb")?.title, "Plan with wb");
  assert.equal(commandOf("watchbill.addToPlan")?.title, "Add to plan…");
  assert.ok(extensions.length > 0);
  for (const e of extensions) {
    for (const id of ["watchbill.planWithWb", "watchbill.addToPlan"]) {
      // Only where the panel shows a repository that is set up, as Send to wb (#124, f2).
      const item = menu("view/item/context").find((m) => m.command === id && m.when === issueRowWhen(e));
      assert.ok(item, `${id} is in view/item/context with the when of ${e.issueView}`);
    }
  }
});

test("#122: each item of view/item/context has a when built from an entry of the table, and no other (deviation 5)", () => {
  const items = menu("view/item/context");
  assert.ok(items.length > 0);
  for (const item of items) {
    // An issue row's (#122), or a change row's (#123).
    assert.ok(
      extensions.some((e) => item.when === issueRowWhen(e) || item.when === changeRowWhen(e)),
      `${item.command}: ${item.when}`,
    );
  }
});

test("#122: the extension needs no forge's extension: none is a dependency, and nothing is contributed to its views but the two items", () => {
  const deps: string[] = [...(pkg.extensionDependencies ?? []), ...(pkg.extensionPack ?? [])].map((d) => d.toLowerCase());
  for (const e of extensions) {
    assert.ok(!deps.includes(e.id.toLowerCase()), JSON.stringify(deps));
    const onIssues = menu("view/item/context").filter((m) => (m.when ?? "").includes(`view == ${e.issueView} `));
    assert.deepEqual(onIssues.map((m) => m.command).sort(), ["watchbill.addToPlan", "watchbill.planWithWb"]);
  }
});

test("#122: the setting watchbill.tracker has no default, and its description names no forge (deviation 6)", () => {
  const setting = pkg.contributes.configuration.properties["watchbill.tracker"];
  assert.ok(setting, "watchbill.tracker is a setting");
  assert.equal(setting.type, "string");
  assert.ok(!("default" in setting), JSON.stringify(setting));
  const said = String(setting.description ?? setting.markdownDescription ?? "").toLowerCase();
  assert.ok(said.length > 0);
  for (const word of TRACKERS) {
    assert.ok(!said.includes(word.toLowerCase()), said);
  }
});

/** The commands of the editor's context menu, a submenu's items included, each with the `when`s on its way. */
function editorItems(): { command: string; whens: string[] }[] {
  const found: { command: string; whens: string[] }[] = [];
  for (const item of menu("editor/context")) {
    if (item.command) {
      found.push({ command: item.command, whens: [item.when ?? ""] });
    } else if (item.submenu) {
      for (const inner of menu(item.submenu)) {
        if (inner.command) {
          found.push({ command: inner.command, whens: [item.when ?? "", inner.when ?? ""] });
        }
      }
    }
  }
  return found;
}

test("#122: Send to wb is on a selection in the editor: Start a plan and Add to a plan…", () => {
  assert.equal(commandOf("watchbill.startPlan")?.title, "Start a plan");
  assert.equal(commandOf("watchbill.addSelection")?.title, "Add to a plan…");
  const items = editorItems();
  for (const id of ["watchbill.startPlan", "watchbill.addSelection"]) {
    const item = items.find((i) => i.command === id);
    assert.ok(item, `${id} is in the editor's context menu`);
    assert.ok(item.whens.some((w) => w.includes("editorHasSelection")), `${id}: ${item.whens.join(" / ")}`);
  }
  // Where they stand in a submenu, it is named Send to wb.
  const submenus: { id: string; label: string }[] = pkg.contributes.submenus ?? [];
  for (const item of menu("editor/context").filter((m) => m.submenu)) {
    if (menu(item.submenu!).some((m) => m.command === "watchbill.startPlan")) {
      assert.equal(submenus.find((s) => s.id === item.submenu)?.label, "Send to wb");
    }
  }
});

test("#122: each new command is registered by the extension", () => {
  for (const id of ["watchbill.newPlan", "watchbill.addJob", "watchbill.planWithWb", "watchbill.addToPlan", "watchbill.startPlan", "watchbill.addSelection"]) {
    assert.ok(new RegExp(`registerCommand\\("${id.replace(".", "\\.")}"`).test(ext), `${id} is not registered in src/extension.ts`);
  }
});
