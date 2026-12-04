import { strict as assert } from "node:assert";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { panelHtml } from "../panel/html";
import { buildPanel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";

// #73, the owner on 2026-12-04 on the NUC: a row folded out in place while its hover fold-out shows left the hover
// laid over the rows below, so the same lines showed twice. Folding a row out closes its hover; a row folded out
// shows none; folded in again, the hover comes back the next time the pointer rests on the row.

const html = panelHtml("n", "x:");

// The page's own script, run against a small made-up page that keeps its tree and its timers.
class Node {
  children: Node[] = [];
  parent: Node | null = null;
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  attrs: Record<string, string> = {};
  className = "";
  textContent = "";
  title = "";
  hidden = false;
  tabIndex = -1;
  id = "";
  offsetHeight = 40;
  scrollWidth = 0;
  clientWidth = 0;
  [k: string]: unknown;
  constructor(public tag: string) {}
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
  getAttribute(k: string): string | null {
    return this.attrs[k] ?? null;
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
  scrollIntoView(): void {}
  getBoundingClientRect() {
    return { left: 0, top: 100, bottom: 160, width: 300 };
  }
}
const all = (n: Node): Node[] => [n, ...n.children.flatMap(all)];
const has = (n: Node, cls: string): boolean => n.className.split(" ").includes(cls);

type Handler = (e?: unknown) => void;

function page() {
  const listeners: ((e: { data: unknown }) => void)[] = [];
  const root = new Node("div");
  const timers = new Map<number, () => void>();
  let next = 1;
  const document = {
    getElementById: () => root,
    createElement: (tag: string) => new Node(tag),
    createElementNS: (_: string, tag: string) => new Node(tag),
    createTextNode: (text: string) => Object.assign(new Node("#text"), { textContent: text }),
    addEventListener: () => {},
    querySelectorAll: () => [],
  };
  const window = {
    scrollX: 0,
    scrollY: 0,
    innerHeight: 600,
    addEventListener: (type: string, f: (e: { data: unknown }) => void) => {
      if (type === "message") listeners.push(f);
    },
  };
  const vscode = { getState: () => ({ folded: [], open: [] }), setState: () => {}, postMessage: () => {} };
  const script = /<script nonce="n">([\s\S]*)<\/script>/.exec(html)![1];
  runInNewContext(script, {
    acquireVsCodeApi: () => vscode,
    document,
    window,
    setInterval: () => 0,
    setTimeout: (f: () => void) => {
      timers.set(next, f);
      return next++;
    },
    clearTimeout: (id: number) => {
      timers.delete(id);
    },
  });
  const post = (data: unknown) => listeners.forEach((f) => f({ data }));
  /** Half a second passes: each timer still set runs. */
  const rest = () => {
    const due = [...timers.values()];
    timers.clear();
    due.forEach((f) => f());
  };
  const peek = () => all(root).find((n) => has(n, "peek"))!;
  const list = () => all(root).find((n) => has(n, "list"))!;
  const row = () => all(root).find((n) => has(n, "row") && n.dataset.number === "42-debounce")!;
  const chevron = () => all(row()).find((n) => has(n, "chevron"))!;
  const hoverShows = () => !peek().hidden;
  const inPlace = () => all(row()).some((n) => has(n, "inplace"));
  const stop = { stopPropagation: () => {}, preventDefault: () => {} };
  /** The pointer comes onto the row and rests there. */
  const enter = () => (row().onmouseenter as Handler)();
  const hover = () => {
    enter();
    rest();
  };
  const click = () => (chevron().onclick as Handler)(stop);
  const key = (k: string) => (list().onkeydown as Handler)({ ...stop, key: k, target: list() });
  return { post, rest, row, enter, hover, click, key, hoverShows, inPlace };
}

const plan = { ...planOf("waiting_on_a_person"), number: "42-debounce", branch: "issue-42-debounce" };
const panel = buildPanel(parseStatus(together([plan])), 0);

function shown() {
  const p = page();
  p.post({ state: "shown", panel, watch: [] });
  assert.ok(p.row(), "the row is drawn");
  return p;
}

test("folding a row out with its icon closes its hover fold-out", () => {
  const p = shown();
  p.hover();
  assert.ok(p.hoverShows(), "the hover fold-out shows on a folded row");
  p.click();
  assert.ok(p.inPlace(), "the row is folded out in place");
  assert.ok(!p.hoverShows(), "the hover fold-out has closed");
});

test("folding the selected row out with Enter or the right arrow closes its hover fold-out", () => {
  for (const k of ["Enter", "ArrowRight"]) {
    const p = shown();
    (p.row().onclick as Handler)();
    p.hover();
    assert.ok(p.hoverShows(), k);
    p.key(k);
    assert.ok(p.inPlace(), k);
    assert.ok(!p.hoverShows(), k);
  }
});

test("a row folded out in place shows no hover fold-out while the pointer rests on it", () => {
  const p = shown();
  p.hover();
  p.click();
  p.hover();
  p.rest();
  assert.ok(!p.hoverShows());
  // A redraw, as when wb's lines come, does not bring it back either.
  p.post({ state: "shown", panel, watch: [] });
  p.rest();
  assert.ok(!p.hoverShows());
});

test("folded in again, the hover fold-out comes back the next time the pointer rests on the row", () => {
  const p = shown();
  p.hover();
  p.click();
  p.click();
  assert.ok(!p.inPlace(), "the row is folded in");
  assert.ok(!p.hoverShows(), "not at once on the fold-in");
  p.hover();
  assert.ok(p.hoverShows(), "on the next rest of the pointer");
});

test("a hover still waiting for the pointer to rest does not show once the row is folded out", () => {
  for (const how of ["icon", "Enter"]) {
    const p = shown();
    if (how === "Enter") (p.row().onclick as Handler)();
    // The pointer comes onto the row, and the row is folded out before half a second has passed.
    p.enter();
    if (how === "icon") p.click();
    else p.key("Enter");
    assert.ok(p.inPlace(), how);
    p.rest();
    assert.ok(!p.hoverShows(), how);
  }
});
