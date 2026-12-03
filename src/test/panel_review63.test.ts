import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { panelHtml } from "../panel/html";
import { buildPanel, peekTop } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";

// #61, the answer to the review of PR #63: the list is a tree as VS Code's Explorer is, the row's menu opens from the
// keyboard, a row gone from wb is no longer kept folded out, and the hover fold-out of a low row opens above it.

const html = panelHtml("n", "x:");

test("the list is a tree, as VS Code's Explorer: group headers are treeitems of level 1, rows of level 2", () => {
  assert.match(html, /list\.setAttribute\("role", "tree"\)/);
  assert.doesNotMatch(html, /"listbox"|"option"/);
  assert.match(html, /head\.setAttribute\("role", "treeitem"\)/);
  assert.match(html, /head\.setAttribute\("aria-level", "1"\)/);
  assert.match(html, /row\.setAttribute\("role", "treeitem"\)/);
  assert.match(html, /row\.setAttribute\("aria-level", "2"\)/);
});

test("a row's treeitem says whether it is folded out; the chevron keeps its own name", () => {
  assert.match(html, /row\.setAttribute\("aria-expanded", String\(isOpen\)\)/);
  assert.match(html, /chevron\.setAttribute\("aria-label", \(isOpen \? "Fold in " : "Fold out "\) \+ r\.title\)/);
});

test("the tree names the selected row as its active one, since the focus stays on the tree", () => {
  assert.match(html, /row\.id = "row-" \+ r\.number/);
  assert.match(html, /list\.setAttribute\("aria-activedescendant", "row-" \+ selected\)/);
  assert.match(html, /list\.removeAttribute\("aria-activedescendant"\)/);
});

test("Shift+F10 or the Menu key on the tree, with a row selected, opens the same menu as that row's gear", () => {
  // The gear and the keyboard send the one contextmenu, from the gear of the row.
  assert.match(html, /function openMenu\(gear\) \{/);
  assert.match(html, /gear\.onclick = \(e\) => \{ e\.stopPropagation\(\); openMenu\(gear\); \}/);
  assert.match(
    html,
    /list\.oncontextmenu = \(e\) => \{\s*if \(e\.target !== list \|\| selected === null\) return;\s*const gear = list\.querySelector\("\.row\.selected \.gear"\);\s*if \(!gear\) return;\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*openMenu\(gear\);/,
  );
});

test("the hover fold-out lies under the row where it fits, else above it where it fits there, else under it", () => {
  // peekTop(rowTop, rowBottom, height, viewHeight), in the view's own pixels; it returns the fold-out's top.
  assert.equal(peekTop(100, 160, 120, 600), 160);
  assert.equal(peekTop(400, 460, 140, 600), 460);
  assert.equal(peekTop(400, 460, 160, 600), 240);
  assert.equal(peekTop(300, 360, 300, 600), 0);
  assert.equal(peekTop(100, 160, 500, 600), 160);
});

test("the page places the hover fold-out by that rule, from its own height and the view's", () => {
  assert.match(html, /function peekTop\(/);
  // Below the row it is lifted a little, so that its text lies where the open fold-out's does (#67).
  assert.match(html, /const below = peekTop\(at\.top, at\.bottom, peek\.offsetHeight, window\.innerHeight\);/);
  assert.match(html, /\(below === at\.bottom \? below - PEEK_LIFT : below\) \+ window\.scrollY/);
});

// The page's own script, run against a small made-up page: only what the folding out and its state need.
class Node {
  children: Node[] = [];
  parent: Node | null = null;
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  attrs: Record<string, string> = {};
  className = "";
  textContent = "";
  hidden = false;
  tabIndex = -1;
  id = "";
  offsetHeight = 0;
  [k: string]: unknown;
  classList = {
    toggle: (c: string, on?: boolean) => {
      const set = new Set(this.className.split(" ").filter((x) => x));
      if (on ?? !set.has(c)) set.add(c);
      else set.delete(c);
      this.className = [...set].join(" ");
    },
  };
  get childElementCount(): number {
    return this.children.length;
  }
  append(...nodes: Node[]): void {
    for (const n of nodes) {
      n.parent = this;
      this.children.push(n);
    }
  }
  replaceChildren(): void {
    this.children = [];
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
  }
  setAttribute(k: string, v: string): void {
    this.attrs[k] = v;
  }
  removeAttribute(k: string): void {
    delete this.attrs[k];
  }
  focus(): void {}
  contains(): boolean {
    return false;
  }
  querySelector(): null {
    return null;
  }
  querySelectorAll(): Node[] {
    return [];
  }
  addEventListener(): void {}
}

function page(saved: unknown) {
  const states: { folded: string[]; open: string[] }[] = [];
  const listeners: ((e: { data: unknown }) => void)[] = [];
  const document = {
    getElementById: () => new Node(),
    createElement: () => new Node(),
    createElementNS: () => new Node(),
    createTextNode: () => new Node(),
    addEventListener: () => {},
    querySelectorAll: () => [],
  };
  const window = {
    addEventListener: (type: string, f: (e: { data: unknown }) => void) => {
      if (type === "message") listeners.push(f);
    },
  };
  const vscode = {
    getState: () => saved,
    // Copied out of the page's own realm, so that its arrays compare as this one's.
    setState: (s: { folded: string[]; open: string[] }) => states.push(JSON.parse(JSON.stringify(s))),
    postMessage: () => {},
  };
  const script = /<script nonce="n">([\s\S]*)<\/script>/.exec(html)![1];
  runInNewContext(script, {
    acquireVsCodeApi: () => vscode,
    document,
    window,
    setInterval: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
  });
  return { states, post: (data: unknown) => listeners.forEach((f) => f({ data })) };
}

const shown = (names: string[]) => ({
  state: "shown",
  panel: buildPanel(parseStatus(together(names.map(planOf))), 0),
  watch: [],
});

test("a row folded out and then no longer printed by wb is dropped from what the page keeps", () => {
  const running = planOf("running").number;
  const waiting = planOf("waiting_on_a_person").number;
  const p = page({ folded: [], open: [running, waiting] });
  p.post(shown(["running", "waiting_on_a_person"]));
  assert.deepEqual(p.states.at(-1)?.open.sort(), [running, waiting].sort());
  p.post(shown(["running"]));
  assert.deepEqual(p.states.at(-1)?.open, [running]);
});

test("a row kept folded out from before is dropped on the first reading that does not print it", () => {
  const p = page({ folded: ["agents"], open: ["gone-long-ago"] });
  p.post(shown(["running"]));
  assert.deepEqual(p.states.at(-1), { folded: ["agents"], open: [] });
});

test("the kept state holds only the folded groups and the rows folded out, never the selection or the filter", () => {
  const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "html.ts"), "utf8");
  assert.match(view, /vscode\.setState\(\{ folded: \[\.\.\.folded\], open: \[\.\.\.open\] \}\)/);
});
