import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { panelHtml } from "../panel/html";
import { buildPanel, Panel } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";

// #75: a row whose action is to answer shows VS Code's question codicon by its gear, and no pill; the gear's menu holds
// Answer… on that row alone, and both do what the pill did. The owner widened it the same day: Start <role> shows play and Accept shows check, in the same place and way; no row keeps a pill.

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
const shown = (names: string[]) => {
  const p = page();
  p.post({ state: "shown", panel: panelOf(names), watch: [], readAt: 1 });
  return p;
};
const A = (kind: string): string => (/^[aeiou]/.test(kind) ? "an" : "a");
// One row of each kind of action, from the golden files of wb.
const KINDS = [
  { kind: "answer", file: "waiting_on_a_person", icon: "question", name: /^Answer \d+ questions?$/, step: /^Answer \d+ questions? \(wb answer \S+\)$/ },
  { kind: "start", file: "in_the_flow", icon: "play", name: /^Start coder$/, step: /^Start the coder \(wb start coder \S+\)$/ },
  { kind: "accept", file: "plan_to_accept", icon: "check", name: /^Accept$/, step: /^Accept the plan \(wb accept \S+\)$/ },
];
const rowOfKind = (p: ReturnType<typeof shown>, icon: string): Node =>
  all(p.root).find((n) => has(n, "row") && all(n).some((c) => has(c, icon)))!;

for (const k of KINDS) {
  test(`${A(k.kind)} ${k.kind} row has the ${k.icon} button, named as the action in words, and no pill`, () => {
    const p = shown([k.file]);
    const row = rowOfKind(p, k.icon);
    assert.ok(row, `the row has a ${k.icon} button`);
    const button = all(row).find((n) => has(n, k.icon))!;
    assert.equal(button.tag, "button");
    assert.match(button.attrs["aria-label"], k.name);
    // #106: its tooltip is the step in words and the command.
    assert.match(button.title as string, k.step);
    assert.equal(all(row).find((n) => has(n, "act")), undefined, "no pill");
    assert.ok(all(button).find((n) => n.tag === "svg"), "the icon is drawn");
  });

  test(`the ${k.icon} button is just left of the gear, or of its ▾ before the gear (#114), and a click does what the pill did`, () => {
    const p = shown([k.file]);
    const row = rowOfKind(p, k.icon);
    const line3 = all(row).find((n) => has(n, "line3"))!;
    // #114: a start is a split button, its ▾ right after the ▶ and before the gear; Show the plan beside the gear (#149).
    const tail = k.kind === "start" ? [k.icon, "roles", "show", "gear"] : [k.icon, "show", "gear"];
    assert.deepEqual(line3.children.map((c) => c.className.split(" ")[0]).slice(-tail.length), tail);
    const button = line3.children.find((c) => has(c, k.icon))!;
    let stopped = false;
    (button.onclick as (e: unknown) => void)({ stopPropagation: () => { stopped = true; } });
    assert.ok(stopped);
    assert.equal(JSON.stringify(p.posted.filter((m) => (m as { type: string }).type === "act")), JSON.stringify([{ type: "act", number: row.dataset.number }]));
  });

  test(`the ${k.kind} row says so in its context, and no other kind of row does`, () => {
    const p = shown(KINDS.map((x) => x.file));
    for (const other of KINDS) {
      const row = rowOfKind(p, other.icon);
      const context = JSON.parse(row.dataset.vscodeContext);
      assert.equal(context.webviewSection, "job");
      assert.equal(context.job, row.dataset.number);
      assert.equal(context.action, other.kind);
    }
  });

  test(`the gear's menu holds the ${k.kind} item on ${A(k.kind)} ${k.kind} row alone, and not in the palette`, () => {
    const command = pkg.contributes.commands.find((c: { command: string }) => c.command === `watchbill.${k.kind}`);
    assert.ok(command, "the command is there");
    assert.match(command.title, k.kind === "answer" ? /^Answer…$/ : k.kind === "start" ? /^Start/ : /^Accept$/);
    const menu = pkg.contributes.menus["webview/context"].find((m: { command: string }) => m.command === `watchbill.${k.kind}`);
    assert.equal(menu?.when, `webviewId == 'watchbill.panel' && webviewSection == 'job' && action == '${k.kind}'`);
    const palette = pkg.contributes.menus.commandPalette.find((m: { command: string }) => m.command === `watchbill.${k.kind}`);
    assert.equal(palette?.when, "false");
  });

  test(`the ${k.kind} command takes the job from the row's context and acts as the icon does, on ${A(k.kind)} ${k.kind} row only`, () => {
    const ext = readFileSync(join(root, "src", "extension.ts"), "utf8");
    assert.ok(ext.includes(`registerCommand("watchbill.${k.kind}", (context?: { job?: unknown }) => panel.${k.kind}(context?.job))`));
    const view = readFileSync(join(root, "src", "panel", "view.ts"), "utf8");
    assert.ok(view.includes(`\n  ${k.kind}(job: unknown): void {\n    this.actOn(job, "${k.kind}");\n  }`));
    const body = /\n {2}private actOn\(job: unknown, kind: Action\["kind"\]\): void \{([\s\S]*?)\n {2}\}/.exec(view)?.[1] ?? "";
    assert.match(body, /this\.loaded/);
    assert.ok(body.includes("row?.action?.kind === kind"));
    assert.match(body, /this\.act\(row\.number\)/);
    assert.doesNotMatch(body, /await|settled|whenFresh/);
  });
}

test("the action buttons are drawn as the gear: 20 by 20, the icon 16, always shown, with the codicon paths and licence", () => {
  const rules = [...html.matchAll(/\n {2}([^\n{@]+?) \{([^}]*)\}/g)].map((m) => [m[1], m[2]]);
  for (const icon of ["question", "play", "check"]) {
    const rule = rules.find(([s]) => s.split(",").map((x) => x.trim()).includes(`.${icon}`));
    assert.ok(rule, `a rule names .${icon}`);
    assert.match(rule[1], /width: 20px; height: 20px/);
    assert.match(rule[1], /color: var\(--vscode-descriptionForeground\)/);
    assert.doesNotMatch(rule[1], /opacity|display: none|visibility/);
    assert.ok(rules.some(([s, b]) => s.includes(`.${icon} svg`) && /width: 16px; height: 16px/.test(b)));
    assert.match(html, new RegExp(`const ${icon.toUpperCase()} = "M`));
    assert.match(html, new RegExp(`microsoft/vscode-codicons[^\\n]*${icon}[^\\n]*CC BY 4\\.0`));
  }
  // What the removed pill's test held: a hover background and a focus ring (and no colour of the button's own).
  for (const [state, token] of [[":hover", "--vscode-toolbar-hoverBackground"], [":focus-visible", "--vscode-focusBorder"]]) {
    const rule = rules.find(([s, b]) => s.includes(`.question${state}`) && b.includes(token));
    assert.ok(rule, state);
    for (const icon of ["play", "check"]) assert.ok(rule[0].split(",").map((x) => x.trim()).includes(`.${icon}${state}`), `${icon}${state}`);
  }
  assert.doesNotMatch(html, /\.act \{/, "no pill is left in the style");
});
