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

// Each codicon whole, path by path with its fill rule, from microsoft/vscode-codicons at 07e1e11163078a39a6bc74db97f3981394e0bd8e.
const WHOLE: Record<string, [string, boolean][]> = {
  "comment-unresolved": [
    [
      "M8.081 11.203C8.028 11.46 8 11.727 8 12V11.999C8 12.1664 8.02354 12.3283 8.04698 12.4896C8.05001 12.5104 8.05303 12.5312 8.056 12.552L5.625 14.679C4.992 15.234 4 14.784 4 13.942V12H3.5C2.119 12 1 10.881 1 9.5V4.5C1 3.119 2.119 2 3.5 2H12.5C13.881 2 15 3.119 15 4.5V9.382C14.714 9.054 14.378 8.777 14 8.556V4.5C14 3.672 13.328 3 12.5 3H3.5C2.672 3 2 3.672 2 4.5V9.5C2 10.328 2.672 11 3.5 11H5V13.898L8.081 11.203Z",
      false
    ],
    [
      "M15 12C15 13.6569 13.6569 15 12 15C10.3431 15 9 13.6569 9 12C9 10.3431 10.3431 9 12 9C13.6569 9 15 10.3431 15 12Z",
      false
    ]
  ],
  "pass": [
    [
      "M10.6484 5.64648C10.8434 5.45148 11.1605 5.45148 11.3555 5.64648C11.5498 5.84137 11.5499 6.15766 11.3555 6.35254L7.35547 10.3525C7.25747 10.4495 7.12898 10.499 7.00098 10.499C6.87299 10.499 6.74545 10.4505 6.64746 10.3525L4.64746 8.35254C4.45247 8.15754 4.45248 7.84148 4.64746 7.64648C4.84246 7.45148 5.15949 7.45148 5.35449 7.64648L7 9.29199L10.6465 5.64648H10.6484Z",
      false
    ],
    [
      "M8 1C11.86 1 15 4.14 15 8C15 11.86 11.86 15 8 15C4.14 15 1 11.86 1 8C1 4.14 4.14 1 8 1ZM8 2C4.691 2 2 4.691 2 8C2 11.309 4.691 14 8 14C11.309 14 14 11.309 14 8C14 4.691 11.309 2 8 2Z",
      true
    ]
  ],
  "person": [
    [
      "M9.342 4.53549C9.597 4.17049 9.75 3.72849 9.75 3.25049C9.75 2.00949 8.74 1.00049 7.5 1.00049C6.26 1.00049 5.25 2.00949 5.25 3.25049C5.25 3.72849 5.402 4.17049 5.658 4.53549C4.719 4.69949 4 5.51549 4 6.50049V9.50049C4 10.0515 4.448 10.5005 5 10.5005V13.5005C5 14.3275 5.673 15.0005 6.5 15.0005H8.5C9.327 15.0005 10 14.3275 10 13.5005V10.5005C10.552 10.5005 11 10.0515 11 9.50049V6.50049C11 5.51449 10.282 4.69849 9.342 4.53549ZM7.5 2.00049C8.189 2.00049 8.75 2.56149 8.75 3.25049C8.75 3.93949 8.189 4.50049 7.5 4.50049C6.811 4.50049 6.25 3.93949 6.25 3.25049C6.25 2.56149 6.811 2.00049 7.5 2.00049ZM10 9.50049H9V13.5005C9 13.7765 8.775 14.0005 8.5 14.0005H8V11.0005C8 10.7245 7.776 10.5005 7.5 10.5005C7.224 10.5005 7 10.7245 7 11.0005V14.0005H6.5C6.225 14.0005 6 13.7765 6 13.5005V9.50049H5V6.50049C5 5.94949 5.448 5.50049 6 5.50049H9C9.552 5.50049 10 5.94949 10 6.50049V9.50049Z",
      false
    ]
  ],
  "eye": [
    [
      "M2.98444 8.62471L2.98346 8.62815C2.91251 8.8948 2.63879 9.05404 2.37202 8.9833C1.94098 8.86907 2.01687 8.37186 2.01687 8.37186L2.03453 8.31047C2.03453 8.31047 2.06063 8.22636 2.08166 8.1653C2.12369 8.04329 2.18795 7.87274 2.27931 7.66977C2.46154 7.26493 2.75443 6.72477 3.19877 6.18295C4.09629 5.08851 5.60509 4 8.00017 4C10.3952 4 11.904 5.08851 12.8016 6.18295C13.2459 6.72477 13.5388 7.26493 13.721 7.66977C13.8124 7.87274 13.8766 8.04329 13.9187 8.1653C13.9397 8.22636 13.9552 8.27541 13.9658 8.31047C13.9711 8.328 13.9752 8.34204 13.9781 8.35236L13.9816 8.365L13.9827 8.36916L13.9832 8.37069L13.9835 8.37186C14.0542 8.63878 13.8952 8.91253 13.6283 8.9833C13.3618 9.05397 13.0885 8.89556 13.0172 8.62937L13.0169 8.62815L13.0159 8.62471L13.0085 8.5997C13.0014 8.57616 12.9898 8.53927 12.9732 8.49095C12.9399 8.39422 12.8866 8.25227 12.8091 8.08023C12.6538 7.73508 12.4041 7.27523 12.0283 6.81706C11.2857 5.9115 10.0445 5 8.00017 5C5.95584 5 4.71464 5.9115 3.97201 6.81706C3.59627 7.27523 3.34655 7.73508 3.19119 8.08023C3.11375 8.25227 3.06047 8.39422 3.02715 8.49095C3.01051 8.53927 2.9989 8.57616 2.99179 8.5997L2.98444 8.62471ZM8.00024 7C6.61953 7 5.50024 8.11929 5.50024 9.5C5.50024 10.8807 6.61953 12 8.00024 12C9.38096 12 10.5002 10.8807 10.5002 9.5C10.5002 8.11929 9.38096 7 8.00024 7ZM6.50024 9.5C6.50024 8.67157 7.17182 8 8.00024 8C8.82867 8 9.50024 8.67157 9.50024 9.5C9.50024 10.3284 8.82867 11 8.00024 11C7.17182 11 6.50024 10.3284 6.50024 9.5Z",
      false
    ]
  ],
  "sync": [
    [
      "M14 3.5V6.5C14 6.78 13.78 7 13.5 7H10.5C10.22 7 9.99999 6.78 9.99999 6.5C9.99999 6.22 10.22 6 10.5 6H12.58C11.78 4.17 10.01 3 7.99999 3C5.77999 3 3.79999 4.5 3.18999 6.64C3.12999 6.86 2.92999 7 2.70999 7C2.65999 7 2.61999 7 2.56999 6.98C2.29999 6.9 2.14999 6.63 2.22999 6.36C2.95999 3.79 5.32999 2 7.99999 2C10.05 2 11.91 3.02 13 4.69V3.5C13 3.22 13.22 3 13.5 3C13.78 3 14 3.22 14 3.5ZM13.42 9.02C13.16 8.95 12.88 9.1 12.8 9.37C12.19 11.51 10.22 13.01 7.98999 13.01C5.97999 13.01 4.20999 11.84 3.40999 10.01H5.48999C5.76999 10.01 5.98999 9.79 5.98999 9.51C5.98999 9.23 5.76999 9.01 5.48999 9.01H2.48999C2.20999 9.01 1.98999 9.23 1.98999 9.51V12.51C1.98999 12.79 2.20999 13.01 2.48999 13.01C2.76999 13.01 2.98999 12.79 2.98999 12.51V11.32C4.07999 12.98 5.93999 14.01 7.98999 14.01C10.66 14.01 13.03 12.22 13.76 9.65C13.84 9.38 13.68 9.11 13.41 9.03L13.42 9.02Z",
      false
    ]
  ],
  "circle": [
    [
      "M8 12C10.2091 12 12 10.2091 12 8C12 5.79086 10.2091 4 8 4C5.79086 4 4 5.79086 4 8C4 10.2091 5.79086 12 8 12ZM10.6093 8C10.6093 9.44108 9.44107 10.6093 8 10.6093C6.55893 10.6093 5.39071 9.44108 5.39071 8C5.39071 6.55893 6.55893 5.39071 8 5.39071C9.44107 5.39071 10.6093 6.55893 10.6093 8Z",
      true
    ]
  ],
  "history": [
    [
      "M7.99909 3C10.7605 3 12.9991 5.23858 12.9991 8C12.9991 10.7614 10.7605 13 7.99909 13C5.39117 13 3.2491 11.003 3.0195 8.45512C2.99471 8.1801 2.75167 7.97723 2.47664 8.00202C2.20161 8.0268 1.99875 8.26985 2.02353 8.54488C2.29916 11.6035 4.86898 14 7.99909 14C11.3128 14 13.9991 11.3137 13.9991 8C13.9991 4.68629 11.3128 2 7.99909 2C6.20656 2 4.59815 2.78613 3.49909 4.03138V2.5C3.49909 2.22386 3.27524 2 2.99909 2C2.72295 2 2.49909 2.22386 2.49909 2.5V5.5C2.49909 5.77614 2.72295 6 2.99909 6H3.08812C3.09498 6.00014 3.10184 6.00014 3.10868 6H5.99909C6.27524 6 6.49909 5.77614 6.49909 5.5C6.49909 5.22386 6.27524 5 5.99909 5H3.99863C4.91128 3.78495 6.36382 3 7.99909 3ZM7.99909 5.5C7.99909 5.22386 7.77524 5 7.49909 5C7.22295 5 6.99909 5.22386 6.99909 5.5V8.5C6.99909 8.77614 7.22295 9 7.49909 9H9.49909C9.77524 9 9.99909 8.77614 9.99909 8.5C9.99909 8.22386 9.77524 8 9.49909 8H7.99909V5.5Z",
      false
    ]
  ],
  "warning": [
    [
      "M14.831 11.965L9.206 1.714C8.965 1.274 8.503 1 8 1C7.497 1 7.035 1.274 6.794 1.714L1.169 11.965C1.059 12.167 1 12.395 1 12.625C1 13.383 1.617 14 2.375 14H13.625C14.383 14 15 13.383 15 12.625C15 12.395 14.941 12.167 14.831 11.965ZM13.625 13H2.375C2.168 13 2 12.832 2 12.625C2 12.561 2.016 12.5 2.046 12.445L7.671 2.195C7.736 2.075 7.863 2 8 2C8.137 2 8.264 2.075 8.329 2.195L13.954 12.445C13.984 12.501 14 12.561 14 12.625C14 12.832 13.832 13 13.625 13ZM8.75 11.25C8.75 11.664 8.414 12 8 12C7.586 12 7.25 11.664 7.25 11.25C7.25 10.836 7.586 10.5 8 10.5C8.414 10.5 8.75 10.836 8.75 11.25ZM7.5 9V5.5C7.5 5.224 7.724 5 8 5C8.276 5 8.5 5.224 8.5 5.5V9C8.5 9.276 8.276 9.5 8 9.5C7.724 9.5 7.5 9.276 7.5 9Z",
      false
    ]
  ]
};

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
    const upstream = WHOLE[k.codicon === "circle-outline" ? "circle" : k.codicon === "clock" ? "history" : k.codicon];
    const paths = all(svg).filter((n) => n.tag === "path");
    assert.deepEqual(
      paths.map((n) => [n.attrs.d, n.attrs["fill-rule"] === "evenodd"]),
      upstream,
      "the whole path and its fill rule",
    );
  });
}

test("no hand-drawn path is left in ICONS: each of its entries is a codicon constant", () => {
  const block = /const ICONS = \{([\s\S]*?)\n {2}\};/.exec(html)?.[1] ?? "";
  assert.ok(block.length > 0, "ICONS is there");
  assert.doesNotMatch(block, /"M[\d.]/, "no path literal");
  assert.doesNotMatch(block, /\bCIRCLE\b/);
  assert.match(html, /at 07e1e11163078a39a6bc74db97f3981394e0bd8e \(comment-unresolved, .*\), \(c\) Microsoft Corporation, CC BY 4\.0/);
  assert.doesNotMatch(html, /const CIRCLE\b/);
  assert.match(html, /codicon\(ICONS\[r\.icon\]/);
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

test("the spin stops also where VS Code is asked for reduced motion: body.vscode-reduce-motion", () => {
  assert.match(html, /body\.vscode-reduce-motion \.spin \{[^}]*animation: none/);
});

test("the badge has VS Code's size, 16 px high with 4 px of padding, and its high-contrast border", () => {
  const rule = /\.state \.count \{([^}]*)\}/.exec(html)?.[1] ?? "";
  assert.match(rule, /height: 16px/);
  assert.match(rule, /padding: 0 4px/);
  assert.match(rule, /border: 1px solid var\(--vscode-contrastBorder, transparent\)/);
  assert.match(rule, /box-sizing: border-box/);
});
