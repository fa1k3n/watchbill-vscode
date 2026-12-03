import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { panelHtml } from "../panel/html";
import { buildPanel, hashOf } from "../panel/model";
import { parseStatus } from "../wb/status";
import { planOf, together } from "./golden";

// #67, the owner on 2026-12-03 after the build of PR #63 on the NUC: the fold-out does not jump from hover to open,
// has more room between its groups, breaks a value only between its parts, and copies a job's hash on a click.

const html = panelHtml("n", "x:");
const view = readFileSync(join(__dirname, "..", "..", "src", "panel", "view.ts"), "utf8");
const rule = (selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\n {2}${escaped} \\{([^}]*)\\}`).exec(html)?.[1] ?? "";
};
/** A number the page holds, or NaN where it holds none, so that each test that needs it fails alone. */
const num = (re: RegExp, text: string): number => Number(re.exec(text)?.[1] ?? Number.NaN);
/** The four sides of a padding: "4px 0 8px" is top 4, right 0, bottom 8, left 0. */
const sides = (block: string): number[] => {
  const v = (/(?:^|[ ;])padding: ([^;]+);/.exec(block)?.[1] ?? "").split(" ").map((s) => Number(s.replace("px", "")));
  const [t, r = t, b = t, l = r] = v;
  return [t, r, b, l];
};

// The row: its padding, the icon's width, the gap; the fold-out in place: its margin and the guide line's left.
const rowPad = sides(rule(".row"));
const stateWidth = num(/(?:^|[ ;])width: (\d+)px/, rule(".state"));
const gap = num(/gap: 0 (\d+)px/, rule(".row"));
const inplaceLeft = num(/margin-left: (\d+)px/, rule(".out.inplace"));
const guideLeft = num(/left: -(\d+)px/, rule(".out.inplace::before"));
// The hover's box: its offset from the row's left and right edges, its border, its padding.
const peekLeft = num(/const PEEK_LEFT = (\d+);/, html);
const peekRight = num(/const PEEK_RIGHT = (\d+);/, html);
const peekBorder = num(/border: (\d+)px solid var\(--vscode-editorHoverWidget-border\)/, rule(".out.peek"));
const peekPad = sides(rule(".out.peek"));

test("hover and open start their text at the same x: the left edge of the row's name", () => {
  const name = rowPad[3] + stateWidth + gap;
  assert.equal(rowPad[3] + inplaceLeft, name);
  assert.equal(peekLeft + peekBorder + peekPad[3], name);
});

test("the hover's box has its left edge where the guide line is when the row is open", () => {
  assert.equal(peekLeft, rowPad[3] + inplaceLeft - guideLeft);
  assert.match(html, /peek\.style\.left = \(at\.left \+ window\.scrollX \+ PEEK_LEFT\) \+ "px"/);
});

test("hover and open have the same width of text: both end where the row's padding begins", () => {
  // Open: the row's content less the margin, so its right edge is the row's right less its padding.
  assert.match(rule(".out.inplace"), new RegExp(`flex-basis: calc\\(100% - ${inplaceLeft}px\\)`));
  assert.equal(peekRight + peekBorder + peekPad[1], rowPad[1]);
  assert.match(html, /peek\.style\.width = Math\.max\(0, at\.width - PEEK_LEFT - PEEK_RIGHT\) \+ "px"/);
});

test("hover and open lay out their parts alike: the padding of the head and the parts is shared, never the box's own", () => {
  assert.notEqual(rule(".out .head"), "");
  assert.notEqual(rule(".out dl"), "");
  for (const s of [".out.peek .head", ".out.peek dl", ".out.inplace .head", ".out.inplace dl"]) {
    assert.doesNotMatch(rule(s), /padding/, s);
  }
  // The hover's box has no padding of its own above or below: its text starts as high as the open fold-out's.
  assert.equal(peekPad[0], 0);
  assert.equal(peekPad[2], 0);
});

test("below the row, the hover's box is lifted so that its text lies where the open fold-out's does", () => {
  const lift = num(/const PEEK_LIFT = (\d+);/, html);
  // Open, the fold-out starts its margin below the row's text; folded, the row ends its padding below it.
  const marginTop = num(/margin-top: (\d+)px/, rule(".out.inplace"));
  assert.equal(lift, rowPad[2] - marginTop + peekBorder);
  assert.match(html, /const below = peekTop\(at\.top, at\.bottom, peek\.offsetHeight, window\.innerHeight\);/);
  assert.match(html, /peek\.style\.top = \(below === at\.bottom \? below - PEEK_LIFT : below\) \+ window\.scrollY \+ "px"/);
});

test("more room above and below the lines between the fold-out's groups, the same in hover and open", () => {
  const head = sides(rule(".out .head"));
  const part = sides(rule(".out dl"));
  assert.ok(head[2] >= 7 && head[2] <= 8, `head bottom ${head[2]}`);
  assert.ok(part[0] >= 7 && part[0] <= 8, `part top ${part[0]}`);
  assert.ok(part[2] >= 7 && part[2] <= 8, `part bottom ${part[2]}`);
  assert.equal(part[1], 0);
  assert.equal(part[3], 0);
});

test("a part of a value is one unit that does not break, and ends with an ellipsis where it is too wide", () => {
  const p = rule(".out .part");
  assert.match(p, /display: inline-block/);
  assert.match(p, /white-space: nowrap/);
  assert.match(p, /max-width: 100%/);
  assert.match(p, /overflow: hidden/);
  assert.match(p, /text-overflow: ellipsis/);
  // A part and the dot after it are one unit, which may be as wide as the column; the part gives way, never the dot.
  const u = rule(".out .unit");
  assert.match(u, /display: inline-flex/);
  assert.match(u, /white-space: nowrap/);
  assert.match(u, /max-width: 100%/);
  assert.match(rule(".out .unit .part"), /min-width: 0/);
  assert.match(rule(".out .dot"), /flex: none/);
  // A hash does not break either.
  assert.match(rule(".out code"), /white-space: nowrap/);
});

// The page's own script, run against a small made-up page that keeps its tree, so that what is drawn can be read.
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
  offsetHeight = 0;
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
  /** The text as it reads: its own, then its children's. */
  get text(): string {
    return this.textContent + this.children.map((c) => c.text).join("");
  }
}
const all = (n: Node): Node[] => [n, ...n.children.flatMap(all)];
const has = (n: Node, cls: string): boolean => n.className.split(" ").includes(cls);

function page(saved: unknown) {
  const posted: unknown[] = [];
  const listeners: ((e: { data: unknown }) => void)[] = [];
  const root = new Node("div");
  const document = {
    getElementById: () => root,
    createElement: (tag: string) => new Node(tag),
    createElementNS: (_: string, tag: string) => new Node(tag),
    createTextNode: (text: string) => Object.assign(new Node("#text"), { textContent: text }),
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
    setState: () => {},
    // Copied out of the page's own realm, so that its objects compare as this one's.
    postMessage: (m: unknown) => posted.push(JSON.parse(JSON.stringify(m))),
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
  return { root, posted, post: (data: unknown) => listeners.forEach((f) => f({ data })) };
}

const HASH = "3f9a1c2b7e01aa55aa55aa55aa55aa55aa55aa55";
const plan = {
  ...planOf("waiting_on_a_person"),
  number: "42-debounce",
  branch: "issue-42-debounce",
  jobs: [
    { name: "debounce", hash: HASH },
    { name: "filter", hash: "a41f3c07be92aa55aa55aa55aa55aa55aa55aa55" },
  ],
  rounds: [
    { role: "tester", round: 1, model: "claude-opus-5-5", ran: null, time: "2026-12-03T06:00:00Z" },
    { role: "planner", round: 4, model: "claude-opus-5-5", ran: null, time: "2026-12-03T06:34:00Z" },
  ],
};
const panel = buildPanel(parseStatus(together([plan])), 0);
const row = panel.groups.flatMap((g) => g.rows).find((r) => r.number === "42-debounce")!;

function openRow() {
  const p = page({ folded: [], open: ["42-debounce"] });
  p.post({ state: "shown", panel, watch: [] });
  const out = all(p.root).find((n) => has(n, "inplace"))!;
  assert.ok(out, "the row is drawn folded out");
  return { ...p, out };
}
const ddOf = (out: Node, label: string): Node => {
  const dt = all(out).find((n) => n.tag === "dt" && n.textContent === label)!;
  assert.ok(dt, label);
  return dt.parent!.children[dt.parent!.children.indexOf(dt) + 1];
};

test("the last session is drawn as its parts, each a unit of its own, joined by a dot that never starts a line", () => {
  const { out } = openRow();
  const dd = ddOf(out, "Last session");
  const parts = all(dd).filter((n) => has(n, "part"));
  // The model gives the parts as a list, and the page draws them as they are, never splitting a string again.
  assert.deepEqual(
    parts.map((n) => n.text),
    row.foldOut.last,
  );
  assert.equal(parts.length, 3);
  assert.doesNotMatch(html, /\.split\(" \\u00B7 "\)/);
  // Each part but the last is held in one unit with the dot after it, behind a space that does not break; the line
  // may break at the space between the units.
  const units = dd.children.filter((n) => has(n, "unit"));
  assert.equal(units.length, 2);
  for (const u of units) {
    assert.ok(has(u.children[0], "part"));
    assert.equal(u.children[1].text, "\u00A0\u00B7");
  }
  assert.deepEqual(
    dd.children.filter((n) => n.tag === "#text").map((n) => n.text),
    [" ", " "],
  );
  assert.equal(dd.text, row.foldOut.last!.join("\u00A0\u00B7 "));
});

test("the branch and its commits not pushed are two parts", () => {
  const { out } = openRow();
  const parts = all(ddOf(out, "Branch")).filter((n) => has(n, "part"));
  assert.deepEqual(
    parts.map((n) => n.text),
    ["issue-42-debounce", "0 not pushed"],
  );
});

test("a part cut with an ellipsis shows its whole text on hover; a part that fits has no tooltip", () => {
  const { out } = openRow();
  const [first, second] = all(ddOf(out, "Last session")).filter((n) => has(n, "part"));
  Object.assign(first, { scrollWidth: 200, clientWidth: 120 });
  (first.onmouseenter as () => void)();
  assert.equal(first.title, first.text);
  Object.assign(second, { scrollWidth: 80, clientWidth: 80 });
  (second.onmouseenter as () => void)();
  assert.equal(second.title, "");
});

test("the job's name on line 1, cut with an ellipsis, shows its whole name on hover", () => {
  const { root } = openRow();
  const title = all(root).find((n) => has(n, "title"))!;
  Object.assign(title, { scrollWidth: 300, clientWidth: 150 });
  (title.onmouseenter as () => void)();
  assert.equal(title.title, row.title);
  Object.assign(title, { scrollWidth: 150, clientWidth: 150 });
  (title.onmouseenter as () => void)();
  assert.equal(title.title, "");
});

// The owner, 2026-12-03, a later decision on PR #68: a copy icon beside each job's hash, VS Code's codicon `copy`, always
// shown. As in VS Code's hovers and GitLens's commit hover, the icon beside the value is the button; the hash is text.

const COPY_PATH = "M3 5V12.73C2.4 12.38 2 11.74 2 11V5C2 2.79 3.79 1 6 1H9C9.74 1 10.38 1.4 10.73 2H6C4.35 2 3 3.35 3 5ZM11 15H6C4.897 15 4 14.103 4 13V5C4 3.897 4.897 3 6 3H11C12.103 3 13 3.897 13 5V13C13 14.103 12.103 15 11 15ZM12 5C12 4.448 11.552 4 11 4H6C5.448 4 5 4.448 5 5V13C5 13.552 5.448 14 6 14H11C11.552 14 12 13.552 12 13V5Z";

test("beside each job's hash, right after it, is VS Code's codicon copy, always shown", () => {
  const { out } = openRow();
  const dd = ddOf(out, "Jobs");
  const units = dd.children.filter((n) => has(n, "unit"));
  for (const u of units) {
    const at = u.children.findIndex((c) => has(c, "hash"));
    const icon = u.children[at + 1];
    assert.ok(icon && has(icon, "copy"), "the copy icon follows the hash");
    const svg = icon.children[0];
    assert.equal(svg.tag, "svg");
    assert.equal(svg.attrs.class, "codicon");
    assert.equal(svg.children[0].attrs.d, COPY_PATH);
    assert.equal(icon.hidden, false);
  }
  assert.ok(html.includes(`const COPY = "${COPY_PATH}";`));
  // Never hidden until the pointer comes: no rule shows it on hover alone.
  assert.doesNotMatch(rule(".out .copy"), /display: none|visibility: hidden|opacity: 0/);
});

test("the copy icon is the button: role button, says Copy hash, can take the focus; the hash is text", () => {
  const { out } = openRow();
  const icons = all(out).filter((n) => has(n, "copy"));
  assert.equal(icons.length, 2);
  const [c] = icons;
  assert.equal(c.attrs.role, "button");
  assert.equal(c.title, "Copy hash");
  assert.equal(c.attrs["aria-label"], "Copy hash " + HASH.slice(0, 12));
  assert.equal(c.tabIndex, 0);
  const [h] = all(out).filter((n) => has(n, "hash"));
  assert.equal(h.tag, "code");
  assert.equal(h.text, HASH.slice(0, 12));
  assert.equal(h.attrs.role, undefined);
  assert.equal(h.onclick, undefined);
  assert.notEqual(h.tabIndex, 0);
});

test("a click on the copy icon sends the row's number, the job's index and the short hash it shows, never the whole hash", () => {
  const { out, posted } = openRow();
  const icons = all(out).filter((n) => has(n, "copy"));
  let stopped = false;
  (icons[1].onclick as (e: unknown) => void)({ preventDefault: () => {}, stopPropagation: () => (stopped = true) });
  assert.deepEqual(posted.at(-1), { type: "copy", number: "42-debounce", job: 1, shown: "a41f3c07be92" });
  assert.ok(stopped, "the click does not also select the row");
  assert.ok(!JSON.stringify(posted).includes(HASH.slice(0, 13)));
});

test("Enter or Space on the copy icon with the focus copies as a click does; another key does not", () => {
  const { out, posted } = openRow();
  const c = all(out).find((n) => has(n, "copy"))!;
  const key = (k: string) => (c.onkeydown as (e: unknown) => void)({ key: k, preventDefault: () => {}, stopPropagation: () => {} });
  key("Enter");
  key(" ");
  key("a");
  assert.deepEqual(
    posted.filter((m) => (m as { type: string }).type === "copy"),
    [
      { type: "copy", number: "42-debounce", job: 0, shown: HASH.slice(0, 12) },
      { type: "copy", number: "42-debounce", job: 0, shown: HASH.slice(0, 12) },
    ],
  );
});

test("the copy icon is 14 to 16 px, in descriptionForeground, brighter under the pointer, outlined with the focus", () => {
  const c = rule(".out .copy");
  assert.match(c, /color: var\(--vscode-descriptionForeground\)/);
  assert.match(c, /cursor: pointer/);
  assert.match(c, /flex: none/);
  const size = Number(/(?:^|[ ;])width: (\d+)px/.exec(rule(".out dd .copy svg"))?.[1]);
  assert.ok(size >= 14 && size <= 16, String(size));
  assert.match(rule(".out .copy:hover"), /color: var\(--vscode-foreground\)/);
  assert.match(rule(".out .copy:focus-visible"), /outline: 1px solid var\(--vscode-focusBorder\)/);
  // The hash is no longer a thing to click.
  assert.equal(rule(".out .hash:hover"), "");
});

test("the extension looks the hash up in its last reading, by the row's number and the job's index", () => {
  assert.equal(hashOf(panel, "42-debounce", 0, HASH.slice(0, 12)), HASH);
  assert.equal(hashOf(panel, "42-debounce", 1, "a41f3c07be92"), "a41f3c07be92aa55aa55aa55aa55aa55aa55aa55");
  for (const bad of [2, -1, 0.5, "0", null, undefined, Number.NaN]) {
    assert.equal(hashOf(panel, "42-debounce", bad, HASH.slice(0, 12)), null, String(bad));
  }
  assert.equal(hashOf(panel, "43-other", 0, HASH.slice(0, 12)), null);
});

test("the extension copies the hash only where the reading's hash at that place starts with the one the page showed", () => {
  // A refresh between the drawing and the click may have put another job at that index: then nothing is copied.
  assert.equal(hashOf(panel, "42-debounce", 0, "a41f3c07be92"), null);
  assert.equal(hashOf(panel, "42-debounce", 1, HASH.slice(0, 12)), null);
  // The page must say what it showed: nothing, an empty word or another type copies nothing.
  for (const bad of [undefined, null, "", 3, ["3f9a1c2b7e01"]]) {
    assert.equal(hashOf(panel, "42-debounce", 0, bad), null, String(bad));
  }
  // The value copied is still the reading's, never the page's word.
  assert.equal(hashOf(panel, "42-debounce", 0, "3f9a"), HASH);
});

test("the extension writes the hash to the clipboard and says Copied with its short hash, for two seconds", () => {
  assert.match(view, /m\.type === "copy"/);
  assert.match(view, /this\.copy\(m\.number, m\.job, m\.shown\)/);
  assert.match(view, /hashOf\(this\.loaded\.panel, number, job, shown\)/);
  assert.match(view, /vscode\.env\.clipboard\.writeText\(hash\)/);
  assert.match(view, /vscode\.window\.setStatusBarMessage\(`Copied \$\{hash\.slice\(0, 12\)\}`, 2000\)/);
});

// The review of PR #68 at 05817f2.

test("the Next command breaks only between its words: each word is one unit that does not break (#67, review 1)", () => {
  const { out } = openRow();
  const a = all(ddOf(out, "Next")).find((n) => n.tag === "a")!;
  const next = row.foldOut.next!;
  assert.ok(next.includes(" "), next);
  const words = a.children.filter((n) => has(n, "part"));
  assert.deepEqual(
    words.map((n) => n.text),
    next.split(" "),
  );
  // Between the words a plain space, where the line may break; the link reads as the command.
  assert.deepEqual(
    a.children.filter((n) => n.tag === "#text").map((n) => n.text),
    next.split(" ").slice(1).map(() => " "),
  );
  assert.equal(a.text, next);
  // A word wider than the column is cut with an ellipsis and shows whole on hover, as a part does.
  Object.assign(words[0], { scrollWidth: 90, clientWidth: 40 });
  (words[0].onmouseenter as () => void)();
  assert.equal(words[0].title, words[0].text);
  // A word is an inline block, which takes no underline from the link unless it is asked to.
  assert.match(rule(".out .next .part"), /text-decoration: inherit/);
});

test("Rounds are drawn as parts, one a role with its round, each comma held to the part before it (#67, review 2)", () => {
  const { out } = openRow();
  const dd = ddOf(out, "Rounds");
  const parts = all(dd).filter((n) => has(n, "part"));
  assert.deepEqual(
    parts.map((n) => n.text),
    ["tester 1", "planner 4"],
  );
  const units = dd.children.filter((n) => has(n, "unit"));
  assert.equal(units.length, 1);
  assert.equal(units[0].children[1].text, ",");
  assert.equal(dd.text, "tester 1, planner 4");
});

test("a job's name is kept with its hash in one unit, and the comma after it with them (#67, review 2)", () => {
  const { out } = openRow();
  const dd = ddOf(out, "Jobs");
  const units = dd.children.filter((n) => has(n, "unit"));
  assert.equal(units.length, 2);
  assert.deepEqual(
    units.map((u) => u.children.map((c) => (has(c, "part") ? "part" : has(c, "hash") ? "hash" : has(c, "copy") ? "copy" : c.text))),
    [
      ["part", "\u00A0", "hash", "copy", ","],
      ["part", "\u00A0", "hash", "copy"],
    ],
  );
  assert.deepEqual(
    dd.children.filter((n) => n.tag === "#text").map((n) => n.text),
    [" "],
  );
  assert.equal(dd.text, `debounce\u00A0${HASH.slice(0, 12)}, filter\u00A0a41f3c07be92`);
  // The name gives way before the hash does.
  assert.match(rule(".out .unit code"), /flex: none/);
});

test("the row sets no text size or spacing of its own, which the hover, a child of the page, would not share (#67, review 3)", () => {
  // The hover's fold-out inherits its text from the page's body, the open one from the row: a font size, line height or
  // spacing set on the row, its body, the list or one fold-out alone would make the two lay out their text apart, while
  // the tests of their geometry still passed. Text sizes are set on the parts of the fold-out, which both share.
  const own = /(?:^|[ ;])(font|font-size|font-family|line-height|letter-spacing|word-spacing): /;
  for (const s of [".list", ".row", ".row:hover", ".row.selected", ".row.open", ".row .body", ".out.peek", ".out.inplace", ".row.open:hover, .row.open.selected"]) {
    assert.doesNotMatch(rule(s), own, s);
  }
  assert.notEqual(rule(".row"), "");
  assert.notEqual(rule(".row .body"), "");
});

test("the page keeps room for a scroll bar, so that one appearing does not narrow the fold-out's column (#67, review 4)", () => {
  assert.match(rule("html"), /scrollbar-gutter: stable/);
});
