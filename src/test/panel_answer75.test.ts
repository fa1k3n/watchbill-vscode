import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { panelHtml } from "../panel/html";
import { buildPanel, Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";

// #75: a row whose action is to answer shows VS Code's reply codicon by its gear, and no pill; the gear's menu holds
// Answer… on that row alone, and both do what the pill did. Start and Accept keep their pills.

const html = panelHtml("n", "x:");
const root = join(__dirname, "..", "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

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

const panelOf = (names: string[]): Panel => buildPanel(parseStatus(together(names.map(planOf))), 0);
const rowNode = (r: Node, number: string): Node => all(r).find((n) => has(n, "row") && n.dataset.number === number)!;
const shown = (names: string[]) => {
  const p = page();
  p.post({ state: "shown", panel: panelOf(names), watch: [], readAt: 1 });
  return p;
};

test("an answer row has the reply button, named as the action in words, and no pill", () => {
  const p = shown(["waiting_on_a_person"]);
  const row = all(p.root).find((n) => has(n, "row") && has(n, "gear") === false && all(n).some((c) => has(c, "reply")))!;
  assert.ok(row, "the row has a reply button");
  const reply = all(row).find((n) => has(n, "reply"))!;
  assert.equal(reply.tag, "button");
  const name = all(row).find((n) => has(n, "title"))!.text;
  assert.match(name, /^Answer \d+ questions?$/);
  assert.equal(reply.title, name);
  assert.equal(reply.attrs["aria-label"], name);
  assert.equal(all(row).find((n) => has(n, "act")), undefined, "no pill");
  const svg = all(reply).find((n) => n.tag === "svg");
  assert.ok(svg, "the icon is drawn");
});

test("the reply button is just left of the gear, and a click does what the pill did", () => {
  const p = shown(["waiting_on_a_person"]);
  const row = all(p.root).find((n) => has(n, "row"))!;
  const line3 = all(row).find((n) => has(n, "line3"))!;
  const kids = line3.children.map((c) => c.className.split(" ")[0]);
  assert.deepEqual(kids.slice(-2), ["reply", "gear"]);
  const reply = line3.children.find((c) => has(c, "reply"))!;
  let stopped = false;
  (reply.onclick as (e: unknown) => void)({ stopPropagation: () => { stopped = true; } });
  assert.ok(stopped);
  assert.deepEqual(p.posted.filter((m) => (m as { type: string }).type === "act"), [{ type: "act", number: row.dataset.number }]);
});

test("the reply button is drawn as the gear: 20 by 20, the icon 16, always shown", () => {
  const rules = [...html.matchAll(/\n {2}([^\n{@]+?) \{([^}]*)\}/g)].map((m) => [m[1], m[2]]);
  const gear = rules.find(([s]) => s.split(",").map((x) => x.trim()).includes(".reply"));
  assert.ok(gear, "a rule names .reply");
  assert.match(gear[1], /width: 20px; height: 20px/);
  assert.match(gear[1], /color: var\(--vscode-descriptionForeground\)/);
  assert.doesNotMatch(gear[1], /opacity|display: none|visibility/);
  assert.ok(rules.some(([s, b]) => /\.reply svg/.test(s) && /width: 16px; height: 16px/.test(b)));
  assert.match(html, /const REPLY = "M6\.35355 3\.64645/);
  assert.match(html, /microsoft\/vscode-codicons[^\n]*reply[^\n]*CC BY 4\.0/);
});

test("an Accept row keeps its pill and has no reply button; only an answer row says answer in its context", () => {
  const p = shown(["plan_to_accept", "waiting_on_a_person"]);
  const accept = rowNode(p.root, "184");
  assert.equal(all(accept).find((n) => has(n, "reply")), undefined);
  assert.equal(all(accept).find((n) => has(n, "act"))!.text, "Accept");
  assert.equal(JSON.parse(accept.dataset.vscodeContext).answer, undefined);
  const answer = all(p.root).find((n) => has(n, "row") && all(n).some((c) => has(c, "reply")))!;
  const context = JSON.parse(answer.dataset.vscodeContext);
  assert.equal(context.answer, true);
  assert.equal(context.webviewSection, "job");
  assert.equal(context.job, answer.dataset.number);
});

test("the gear's menu holds Answer… on an answer row alone, and not in the palette", () => {
  const command = pkg.contributes.commands.find((c: { command: string }) => c.command === "watchbill.answer");
  assert.equal(command?.title, "Answer…");
  const menu = pkg.contributes.menus["webview/context"].find((m: { command: string }) => m.command === "watchbill.answer");
  assert.equal(menu?.when, "webviewId == 'watchbill.panel' && webviewSection == 'job' && answer");
  const palette = pkg.contributes.menus.commandPalette.find((m: { command: string }) => m.command === "watchbill.answer");
  assert.equal(palette?.when, "false");
});

test("the command takes the job from the row's context and acts as the icon does, on an answer row only", () => {
  const ext = readFileSync(join(root, "src", "extension.ts"), "utf8");
  assert.match(ext, /registerCommand\("watchbill\.answer", \(context\?: \{ job\?: unknown \}\) => panel\.answer\(context\?\.job\)\)/);
  const view = readFileSync(join(root, "src", "panel", "view.ts"), "utf8");
  const body = /\n  answer\(job: unknown\): void \{([\s\S]*?)\n  \}/.exec(view)?.[1] ?? "";
  assert.match(body, /this\.loaded/);
  assert.match(body, /action\?\.kind === "answer"/);
  assert.match(body, /this\.act\(row\.number\)/);
  assert.doesNotMatch(body, /await|settled|whenFresh/);
});
