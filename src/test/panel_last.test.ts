import { strict as assert } from "node:assert";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { panelHtml } from "../panel/html";
import { buildPanel, Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";

// #64: the page shows the last reading at once with its age said quietly, and takes each new row as its line comes,
// without the list jumping: the selection, the open fold-outs, the scroll and the focus stay.

const html = panelHtml("n", "x:");

/** A small stand-in for the page's DOM: enough to draw the rows and to see the focus and the scroll. */
class Node {
  children: Node[] = [];
  parent: Node | null = null;
  textContent = "";
  className = "";
  dataset: Record<string, string> = {};
  attrs: Record<string, string> = {};
  style: Record<string, string> = {};
  hidden = false;
  disabled = false;
  [k: string]: unknown;
  constructor(public tag: string, private readonly doc: Doc) {}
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
    // A browser that lays out an empty list scrolls to its top: the page must put the scroll back.
    if (this.children.length > 0) this.doc.scrollingElement.scrollTop = 0;
    this.children = [];
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
  }
  setAttribute(k: string, v: string): void {
    this.attrs[k] = v;
  }
  getAttribute(k: string): string | null {
    return this.attrs[k] ?? null;
  }
  removeAttribute(k: string): void {
    delete this.attrs[k];
  }
  focus(): void {
    this.doc.activeElement = this;
  }
  closest(selector: string): Node | null {
    const cls = selector.replace(/^\./, "");
    if (this.className.split(" ").includes(cls)) return this;
    return this.parent ? this.parent.closest(selector) : null;
  }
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
  getBoundingClientRect() {
    return { left: 0, top: 0, bottom: 0, width: 0 };
  }
  get text(): string {
    return this.textContent + this.children.map((c) => c.text).join("");
  }
}
interface Doc {
  activeElement: Node | null;
  scrollingElement: { scrollTop: number };
}
const all = (n: Node): Node[] => [n, ...n.children.flatMap(all)];
const has = (n: Node, cls: string): boolean => n.className.split(" ").includes(cls);

function page(saved: unknown = { folded: [], open: [] }) {
  const listeners: ((e: { data: unknown }) => void)[] = [];
  const doc: Doc = { activeElement: null, scrollingElement: { scrollTop: 0 } };
  const root = new Node("div", doc);
  const document = Object.assign(doc, {
    getElementById: () => root,
    createElement: (tag: string) => new Node(tag, doc),
    createElementNS: (_: string, tag: string) => new Node(tag, doc),
    createTextNode: (text: string) => Object.assign(new Node("#text", doc), { textContent: text }),
    addEventListener: () => {},
    querySelectorAll: () => [],
  });
  const window = {
    addEventListener: (type: string, f: (e: { data: unknown }) => void) => {
      if (type === "message") listeners.push(f);
    },
  };
  const vscode = { getState: () => saved, setState: () => {}, postMessage: () => {} };
  const script = /<script nonce="n">([\s\S]*)<\/script>/.exec(html)![1];
  runInNewContext(script, {
    acquireVsCodeApi: () => vscode,
    document,
    window,
    setInterval: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
  });
  return { root, doc, post: (data: unknown) => listeners.forEach((f) => f({ data })) };
}

const panelOf = (names: string[]): Panel => buildPanel(parseStatus(together(names.map(planOf))), 0);
const rowNode = (root: Node, number: string): Node => all(root).find((n) => has(n, "row") && n.dataset.number === number)!;

test("the last reading is shown with its age, quiet, near the top", () => {
  const p = page();
  p.post({ state: "shown", panel: panelOf(["plan_to_accept"]), watch: [], readAt: Date.now() / 1000 - 4 * 60 - 5 });
  const age = all(p.root).find((n) => has(n, "read"));
  assert.ok(age, "the age is drawn");
  assert.equal(age.text, "read 4 min ago");
  assert.ok(age.dataset.at, "the age counts on the page's own clock, each minute");
  assert.match(html, /\.read \{[^}]*color: var\(--vscode-descriptionForeground\)/);
  assert.ok(rowNode(p.root, "184"), "the rows of the last reading are drawn at once");
});

test("a reading that is not the last reading has no age: it goes when the read ends", () => {
  const p = page();
  p.post({ state: "shown", panel: panelOf(["plan_to_accept"]), watch: [], readAt: Date.now() / 1000 - 300 });
  assert.ok(all(p.root).find((n) => has(n, "read")), "the age is drawn while the read runs");
  p.post({ state: "shown", panel: panelOf(["plan_to_accept"]), watch: [], readAt: null });
  assert.equal(all(p.root).find((n) => has(n, "read")), undefined);
});

test("as each line comes, the selection and the open fold-outs stay, and so does the scroll", () => {
  const p = page({ folded: [], open: ["3"] });
  p.post({ state: "shown", panel: panelOf(["plan_to_accept", "running"]), watch: [], readAt: 1 });
  (rowNode(p.root, "184").onclick as () => void)();
  p.doc.scrollingElement.scrollTop = 120;
  p.post({ state: "shown", panel: panelOf(["plan_to_accept", "running", "waiting_on_a_person"]), watch: [], readAt: 1 });
  assert.ok(has(rowNode(p.root, "184"), "selected"));
  assert.ok(has(rowNode(p.root, "3"), "open"));
  assert.ok(rowNode(p.root, "176"), "the new row is added");
  assert.equal(p.doc.scrollingElement.scrollTop, 120);
});

test("as each line comes, the focus stays on the control of the row that had it", () => {
  const p = page();
  p.post({ state: "shown", panel: panelOf(["plan_to_accept", "running"]), watch: [], readAt: 1 });
  const gear = all(rowNode(p.root, "3")).find((n) => has(n, "gear"))!;
  gear.focus();
  p.post({ state: "shown", panel: panelOf(["plan_to_accept", "running"]), watch: [], readAt: 1 });
  const now = p.doc.activeElement!;
  assert.notEqual(now, gear, "the row was drawn again");
  assert.ok(has(now, "gear"));
  assert.equal(now.closest(".row")?.dataset.number, "3");
  const accept = all(rowNode(p.root, "184")).find((n) => has(n, "check"))!;
  accept.focus();
  p.post({ state: "shown", panel: panelOf(["plan_to_accept", "running"]), watch: [], readAt: null });
  assert.ok(has(p.doc.activeElement!, "check"));
  assert.equal(p.doc.activeElement!.closest(".row")?.dataset.number, "184");
});
