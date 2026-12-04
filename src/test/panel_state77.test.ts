import { strict as assert } from "node:assert";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { panelHtml } from "../panel/html";
import { buildPanel, Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { Line, planOf, together } from "./golden";

// #77: each state's icon is VS Code's own codicon, no path of ICONS is drawn by hand; the count of open questions is a
// badge on the icon's corner ("99+" above 99) with a name in words; line 2 of an answer row says "Needs you", while the
// row's accessible name still says the count and the action in words; the running icon spins unless motion is reduced.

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
  const posted: unknown[] = [];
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
  const vscode = { getState: () => saved, setState: () => {}, postMessage: (m: unknown) => posted.push(m) };
  const script = /<script nonce="n">([\s\S]*)<\/script>/.exec(html)![1];
  runInNewContext(script, {
    acquireVsCodeApi: () => vscode,
    document,
    window,
    setInterval: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
  });
  return { root, doc, posted, post: (data: unknown) => listeners.forEach((f) => f({ data })) };
}

const panelOf = (plans: Line[]): Panel => buildPanel(parseStatus(together(plans)), 0);
const shown = (plans: Line[]) => {
  const p = page();
  p.post({ state: "shown", panel: panelOf(plans), watch: [], readAt: 1 });
  return p;
};
const drawn = (plan: Line) => {
  const p = shown([plan]);
  const row = all(p.root).find((n) => has(n, "row"))!;
  const state = all(row).find((n) => has(n, "state"))!;
  return { p, row, state, svg: all(state).find((n) => n.tag === "svg")! };
};
const dOf = (svg: Node): string => all(svg).filter((n) => n.tag === "path").map((n) => n.attrs.d).join(" ");

// The first numbers of each codicon's path, from microsoft/vscode-codicons at 07e1e11163078a39a6bc74db97f3981394e0bd8e.
const KINDS: { icon: string; codicon: string; plan: Line; start: string }[] = [
  { icon: "question", codicon: "comment-unresolved", plan: planOf("waiting_on_a_person"), start: "M8.081 11.203C8.028 11.46" },
  { icon: "accept", codicon: "pass", plan: planOf("plan_to_accept"), start: "M10.6484 5.64648C10.8434 5.45148" },
  { icon: "person", codicon: "person", plan: planOf("needs_a_person"), start: "M9.342 4.53549C9.597" },
  { icon: "look", codicon: "eye", plan: planOf("named_by_its_job"), start: "M2.98444 8.62471L2.98346" },
  { icon: "running", codicon: "sync", plan: planOf("running"), start: "M14 3.5V6.5C14 6.78" },
  { icon: "next", codicon: "circle-outline", plan: planOf("in_the_flow"), start: "M8 12C10.2091 12" },
  { icon: "waits", codicon: "clock", plan: planOf("waits"), start: "M7.99909 3C10.7605 3" },
  { icon: "unread", codicon: "warning", plan: { ...planOf("not_read") }, start: "M14.831 11.965L9.206 1.714" },
  { icon: "other", codicon: "circle-outline", plan: { ...planOf("in_the_flow"), waits_for: null }, start: "M8 12C10.2091 12" },
];

for (const k of KINDS) {
  test(`the ${k.icon} state draws VS Code's codicon ${k.codicon}, as a filled codicon`, () => {
    const { svg } = drawn(k.plan);
    assert.ok(svg, "an icon is drawn");
    assert.equal(svg.attrs.class, k.icon === "running" ? "codicon spin" : "codicon");
    assert.equal(svg.attrs["aria-hidden"], "true");
    assert.ok(dOf(svg).startsWith(k.start), `the path of ${k.codicon}: ${dOf(svg).slice(0, 40)}`);
  });
}

test("no hand-drawn path is left in ICONS: each of its entries is a codicon constant", () => {
  const block = /const ICONS = \{([\s\S]*?)\n {2}\};/.exec(html)?.[1] ?? "";
  assert.ok(block.length > 0, "ICONS is there");
  assert.doesNotMatch(block, /"M[\d.]/, "no path literal");
  assert.doesNotMatch(block, /CIRCLE/);
  assert.match(html, /at 07e1e11163078a39a6bc74db97f3981394e0bd8e \([^)]*comment-unresolved[^)]*\), \(c\) Microsoft Corporation, CC BY 4\.0/);
  assert.doesNotMatch(html, /const CIRCLE\b/);
  assert.match(html, /state\.append\(codicon\(/);
});

test("the tone still colours the icon: the answer row needs, the unread row is red", () => {
  assert.equal(drawn(planOf("waiting_on_a_person")).state.className, "state needs");
  assert.equal(drawn(planOf("not_read")).state.className, "state unread");
  assert.equal(drawn(planOf("running")).state.className, "state");
});

test("the running icon spins as VS Code's sync~spin, and stops where the person asks for reduced motion", () => {
  assert.match(html, /\.spin \{[^}]*animation: [^;}]*spin[^;}]* infinite/);
  assert.match(html, /@keyframes [\w-]*spin/);
  const reduced = /@media \(prefers-reduced-motion: reduce\) \{([^@]*?)\n {2}\}/.exec(html)?.[1] ?? "";
  assert.match(reduced, /\.spin \{[^}]*animation: none/);
  assert.equal(all(drawn(planOf("in_the_flow")).state).filter((n) => /spin/.test(n.attrs.class ?? "")).length, 0);
});

const withQuestions = (n: number): Line => ({ ...planOf("waiting_on_a_person"), questions: Array.from({ length: n }, (_, i) => `q${i}`) });
const countOf = (state: Node): Node | undefined => all(state).find((n) => has(n, "count"));

test("the count of open questions is a badge on the icon's corner, with a name in words", () => {
  const badge = countOf(drawn(withQuestions(2)).state)!;
  assert.ok(badge, "a badge");
  assert.equal(badge.text, "2");
  assert.equal(badge.attrs.role, "img");
  assert.equal(badge.attrs["aria-label"], "2 questions open");
  assert.equal(countOf(drawn(withQuestions(1)).state)!.attrs["aria-label"], "1 question open");
});

test("a count over 99 shows 99+, and 99 shows 99; the name says the whole count", () => {
  assert.equal(countOf(drawn(withQuestions(99)).state)!.text, "99");
  const over = countOf(drawn(withQuestions(100)).state)!;
  assert.equal(over.text, "99+");
  assert.equal(over.attrs["aria-label"], "100 questions open");
});

test("no other row has a badge", () => {
  for (const k of KINDS.filter((x) => x.icon !== "question")) assert.equal(countOf(drawn(k.plan).state), undefined, k.icon);
});

test("the badge is in the style of VS Code's activity bar badge, at the icon's corner", () => {
  const rule = /\.state \.count \{([^}]*)\}/.exec(html)?.[1] ?? "";
  assert.match(rule, /position: absolute/);
  assert.match(rule, /background: var\(--vscode-activityBarBadge-background\)/);
  assert.match(rule, /color: var\(--vscode-activityBarBadge-foreground\)/);
  assert.match(rule, /border-radius: 1\d+px/);
  assert.match(/\.state \{([^}]*)\}/.exec(html)?.[1] ?? "", /position: relative/);
});

test("line 2 of an answer row says Needs you, and the row's accessible name says the count and the action in words", () => {
  const { row } = drawn(withQuestions(2));
  const says = all(row).find((n) => has(n, "says"))!;
  assert.equal(says.text, "Needs you");
  const name = row.attrs["aria-label"];
  assert.match(name, /Needs you: answer 2 questions/);
  assert.match(drawn(withQuestions(1)).row.attrs["aria-label"], /Needs you: answer 1 question\b/);
});

test("the role stays in words on line 2, with no icon per role", () => {
  assert.equal(all(drawn(planOf("running")).row).find((n) => has(n, "says"))!.text, "Running: coder, round 1".replace("coder", "reviewer"));
  assert.equal(all(drawn(planOf("in_the_flow")).row).find((n) => has(n, "says"))!.text, "Next: coder, not started");
});
