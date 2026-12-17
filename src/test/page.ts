/* eslint-disable @typescript-eslint/no-explicit-any -- a made-up page: its objects are what the page's script touches */
import { runInNewContext } from "node:vm";
import { panelHtml } from "../panel/html";

// #66: the page's own script, run in node:vm against a small made-up page of this file's own (Node's standard library
// only): elements with children, classes, attributes, a focus, events that bubble, timers that a test advances, and the
// `vscode` object of a webview. A test posts a reading, presses a key, clicks, moves the pointer, and looks at what is
// drawn, what is kept with `setState` and what is sent with `postMessage`.

/** The most timers one `advance` runs before it says the page loops. */
const MAX_TIMERS = 10_000;

/** The page's clock when it starts, in seconds since 1970: 60 seconds after the `running` example began. */
export const NOW_SECONDS = 1_700_000_060;

/** An event as the page's script reads it. */
export class FakeEvent {
  target: El | null = null;
  defaultPrevented = false;
  stopped = false;
  [k: string]: unknown;
  constructor(
    public type: string,
    init: Record<string, unknown> = {},
    public bubbles = true,
  ) {
    Object.assign(this, init);
  }
  preventDefault(): void {
    this.defaultPrevented = true;
  }
  stopPropagation(): void {
    this.stopped = true;
  }
}

class MouseEvent extends FakeEvent {
  constructor(type: string, init: Record<string, unknown> = {}) {
    super(type, init, init.bubbles === true);
  }
}

/**
 * The links back up the page and across it are not enumerable, so that Node renders an element as the tree of its
 * children alone. Node sees a cycle only along the path it is on: with the links back, the message of one failing
 * assertion on an element walked the page again and again, and on 2026-12-04 grew a test process to 28 GB.
 */
function hide(o: object, ...keys: string[]): void {
  for (const k of keys) Object.defineProperty(o, k, { enumerable: false, writable: true, configurable: true, value: (o as any)[k] });
}

/** The kinds of the selectors the script uses: `tag.class.class#id`, joined by spaces or commas. */
function matchesCompound(e: El, sel: string): boolean {
  const re = /([.#]?)([\w-]+|\*)/g;
  let any = false;
  for (let m = re.exec(sel); m; m = re.exec(sel)) {
    any = true;
    if (m[2] === "*") continue;
    if (m[1] === "." && !e.classes().includes(m[2])) return false;
    if (m[1] === "#" && e.id !== m[2]) return false;
    if (m[1] === "" && e.tag !== m[2]) return false;
  }
  return any;
}

export class El {
  children: El[] = [];
  parent: El | null = null;
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  attrs: Record<string, string> = {};
  className = "";
  hidden = false;
  disabled = false;
  tabIndex = -1;
  id = "";
  title = "";
  href = "";
  value = "";
  own = "";
  scrollTop = 0;
  scrollWidth = 0;
  clientWidth = 0;
  /** A test sets what the browser would measure. */
  rect = { left: 0, top: 0, right: 300, bottom: 60, width: 300, height: 60 };
  layoutHeight = 100;
  scrolledIntoView = 0;
  listeners: Record<string, ((e: FakeEvent) => void)[]> = {};
  /** The listeners added with capture: run first, from the document down. */
  captures: Record<string, ((e: FakeEvent) => void)[]> = {};
  [k: string]: unknown;
  constructor(
    public tag: string,
    public doc: Doc | null,
  ) {
    hide(this, "parent", "doc", "listeners", "captures", "classList");
  }
  classes(): string[] {
    return this.className.split(" ").filter((x) => x);
  }
  classList = {
    toggle: (c: string, on?: boolean) => {
      const set = new Set(this.classes());
      if (on ?? !set.has(c)) set.add(c);
      else set.delete(c);
      this.className = [...set].join(" ");
    },
    contains: (c: string) => this.classes().includes(c),
  };
  get textContent(): string {
    return this.own + this.children.map((c) => c.textContent).join("");
  }
  set textContent(s: string) {
    this.children = [];
    this.own = String(s);
  }
  get childElementCount(): number {
    return this.children.filter((c) => c.tag !== "#text").length;
  }
  get offsetHeight(): number {
    return this.hidden ? 0 : this.layoutHeight;
  }
  append(...nodes: (El | string)[]): void {
    for (const n of nodes) {
      const c = typeof n === "string" ? this.doc!.createTextNode(n) : n;
      c.parent?.detach(c);
      c.parent = this;
      this.children.push(c);
    }
  }
  private detach(c: El): void {
    this.children = this.children.filter((x) => x !== c);
  }
  replaceChildren(...nodes: El[]): void {
    // A browser that lays out an empty list scrolls to its top: the page must put the scroll back.
    if (this.children.length > 0 && this.doc) this.doc.scrollingElement.scrollTop = 0;
    for (const c of this.children) c.parent = null;
    this.children = [];
    this.own = "";
    this.append(...nodes);
  }
  remove(): void {
    this.parent?.detach(this);
    this.parent = null;
  }
  setAttribute(k: string, v: string): void {
    if (k === "class") this.className = v;
    else this.attrs[k] = String(v);
  }
  getAttribute(k: string): string | null {
    return k === "class" ? this.className : (this.attrs[k] ?? null);
  }
  removeAttribute(k: string): void {
    delete this.attrs[k];
  }
  attached(): boolean {
    return (this as El) === this.doc || (this.parent?.attached() ?? false);
  }
  focus(): void {
    if (!this.attached()) return;
    this.doc!.focused = this;
    // As a browser does for a frame: focusing an element takes the keyboard from wherever the person is.
    this.doc!.windowFocused = true;
  }
  contains(other: unknown): boolean {
    for (let e = other as El | null; e; e = e.parent) if (e === this) return true;
    return false;
  }
  matches(sel: string): boolean {
    if (/[^\w\s.#,>*-]/.test(sel)) throw new Error(`the made-up page does not know the selector ${sel}`);
    return sel.split(",").some((s) => {
      // `a b` is a descendant, `a > b` a child: the tokens are the compounds and the `>`s between them.
      const parts = s.replace(/>/g, " > ").trim().split(/\s+/);
      if (parts.some((p, i) => p === ">" && (i === 0 || i === parts.length - 1 || parts[i - 1] === ">"))) {
        throw new Error(`the made-up page does not know the selector ${sel}`);
      }
      return this.pathMatches(parts);
    });
  }
  private pathMatches(parts: string[]): boolean {
    const last = parts[parts.length - 1]!;
    if (!matchesCompound(this, last)) return false;
    const rest = parts.slice(0, -1);
    if (rest.length === 0) return true;
    if (rest[rest.length - 1] === ">") return this.parent?.pathMatches(rest.slice(0, -1)) ?? false;
    for (let at = this.parent; at; at = at.parent) if (at.pathMatches(rest)) return true;
    return false;
  }
  closest(sel: string): El | null {
    if (this.tag !== "#text" && this.matches(sel)) return this;
    return this.parent?.closest(sel) ?? null;
  }
  querySelectorAll(sel: string): El[] {
    const out: El[] = [];
    const walk = (e: El) => {
      for (const c of e.children) {
        if (c.tag !== "#text" && c.matches(sel)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel: string): El | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }
  getBoundingClientRect() {
    return this.rect;
  }
  scrollIntoView(): void {
    this.scrolledIntoView++;
  }
  addEventListener(type: string, f: (e: FakeEvent) => void, capture = false): void {
    ((capture ? this.captures : this.listeners)[type] ??= []).push(f);
  }
  /** The handler property of the event first, then the listeners, up the tree where the event bubbles. */
  dispatchEvent(ev: FakeEvent): boolean {
    ev.target = this;
    // The path is fixed when the event starts, as in a browser: a handler that draws the page again does not cut it.
    const path = ancestry(this, ev.bubbles);
    for (const e of ancestry(this, true).reverse()) {
      for (const f of e.captures[ev.type] ?? []) f(ev);
    }
    for (const e of path) {
      if (ev.stopped) break;
      const h = e[`on${ev.type}`];
      if (typeof h === "function") h.call(e, ev);
      for (const f of e.listeners[ev.type] ?? []) f(ev);
    }
    return !ev.defaultPrevented;
  }
}

class Doc extends El {
  focused: El | null = null;
  scrollingElement = new El("html", this);
  /** Whether the page's window has the focus (#130): a test takes it away with `blur`. */
  windowFocused = true;
  /** What has the focus where no element was given it, as in a browser. */
  body: El | null = null;
  hasFocus(): boolean {
    return this.windowFocused;
  }
  constructor() {
    super("#document", null);
    this.doc = this;
    hide(this, "focused", "scrollingElement");
  }
  get activeElement(): El {
    return this.focused && this.focused.attached() ? this.focused : (this.body ?? this);
  }
  createElement(tag: string): El {
    return new El(tag, this);
  }
  createElementNS(_ns: string, tag: string): El {
    return new El(tag, this);
  }
  createTextNode(s: string): El {
    const t = new El("#text", this);
    t.own = s;
    return t;
  }
}

export interface Page {
  /** What the page kept with `setState`, each call, as plain data. */
  states: { folded: string[]; open: string[] }[];
  /** What the page sent with `postMessage`, as plain data. */
  sent: any[];
  /** The contextmenu events that reached the document: what VS Code's own menu is opened by. */
  menus: FakeEvent[];
  doc: Doc;
  /** The page's own timers. */
  advance(ms: number): void;
  post(data: unknown): void;
  $(sel: string): El;
  $$(sel: string): El[];
  /** The element with this accessible name (aria-label), wherever it is drawn. */
  named(label: string): El;
  /** The row of a job, by its number. */
  row(number: string): El;
  click(e: El): FakeEvent;
  key(e: El, key: string): FakeEvent;
  type(text: string): void;
  contextmenu(e: El): FakeEvent;
  hover(e: El): void;
  leave(e: El, to?: El | null): void;
  /** The page's scroll listeners, as the window's `scroll` event. */
  scroll(target?: El): void;
  /** The person goes to another part of VS Code: the page's window loses the focus. */
  blur(): void;
  /** The page's window, for a test that sets its size, or whether text is marked on the page (#106). */
  window: { innerHeight: number; scrollX: number; scrollY: number; selected: boolean };
}

/**
 * Runs the page's script. `saved` is what `vscode.getState()` gives, as when VS Code brings a webview back.
 */
export function page(saved?: unknown): Page {
  const html = panelHtml("n", "x:");
  const script = /<script nonce="n">([\s\S]*)<\/script>/.exec(html)![1];
  const doc = new Doc();
  const body = doc.createElement("body");
  doc.body = body;
  doc.append(body);
  const root = doc.createElement("div");
  root.id = "root";
  body.append(root);
  doc.getElementById = (id: string) => (id === "root" ? root : null);

  const states: Page["states"] = [];
  const sent: any[] = [];
  const messageListeners: ((e: { data: unknown }) => void)[] = [];
  const scrollListeners: ((e: FakeEvent) => void)[] = [];
  const blurListeners: (() => void)[] = [];
  const window = {
    innerHeight: 600,
    scrollX: 0,
    scrollY: 0,
    selected: false,
    getSelection: () => ({ isCollapsed: !window.selected }),
    addEventListener: (type: string, f: any) => {
      if (type === "message") messageListeners.push(f);
      if (type === "scroll") scrollListeners.push(f);
      if (type === "blur") blurListeners.push(f);
    },
  };
  const vscode = {
    getState: () => saved,
    // Copied out of the page's own realm, so that its arrays compare as this one's.
    setState: (s: unknown) => states.push(JSON.parse(JSON.stringify(s))),
    postMessage: (m: unknown) => sent.push(JSON.parse(JSON.stringify(m))),
  };

  let now = 0;
  let nextId = 1;
  const timers = new Map<number, { at: number; f: () => void; every: number | null }>();
  const setTimer = (f: () => void, ms: number, every: number | null) => {
    if (!(ms > 0)) throw new Error(`a timer of ${ms} ms would never let the page's clock move on`);
    const id = nextId++;
    timers.set(id, { at: now + ms, f, every });
    return id;
  };
  const advance = (ms: number) => {
    const end = now + ms;
    for (let ran = 0; ; ran++) {
      if (ran >= MAX_TIMERS) throw new Error(`the page ran ${MAX_TIMERS} timers in ${ms} ms: it loops`);
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [id, t] = due;
      now = t.at;
      if (t.every !== null) t.at += t.every;
      else timers.delete(id);
      t.f();
    }
    now = end;
  };

  runInNewContext(script, {
    acquireVsCodeApi: () => vscode,
    document: doc,
    window,
    MouseEvent,
    Date: { now: () => NOW_SECONDS * 1000 + now },
    setInterval: (f: () => void, ms: number) => setTimer(f, ms, ms),
    setTimeout: (f: () => void, ms: number) => setTimer(f, ms, null),
    clearTimeout: (id: number) => timers.delete(id),
  });

  const menus: FakeEvent[] = [];
  doc.addEventListener("contextmenu", (e) => menus.push(e));

  const $$ = (sel: string) => root.querySelectorAll(sel);
  const $ = (sel: string) => {
    const e = root.querySelector(sel);
    if (!e) throw new Error(`the page has no ${sel}`);
    return e;
  };
  const named = (label: string) => {
    const find = (e: El): El | null => {
      if (e.attrs["aria-label"] === label) return e;
      for (const c of e.children) {
        const f = find(c);
        if (f) return f;
      }
      return null;
    };
    const e = find(root);
    if (!e) throw new Error(`the page has nothing named ${label}`);
    return e;
  };
  const row = (number: string) => {
    const r = $$(".row").find((x) => x.dataset.number === number);
    if (!r) throw new Error(`the page has no row ${number}`);
    return r;
  };
  return {
    named,
    row,
    states,
    sent,
    menus,
    doc,
    advance,
    window,
    post: (data) => messageListeners.forEach((f) => f({ data })),
    $,
    $$,
    click: (e) => {
      const ev = new MouseEvent("click", { bubbles: true });
      e.dispatchEvent(ev);
      return ev;
    },
    key: (e, key) => {
      const ev = new FakeEvent("keydown", { key });
      e.dispatchEvent(ev);
      return ev;
    },
    type: (text) => {
      const input = $("input");
      input.value = text;
      input.dispatchEvent(new FakeEvent("input"));
    },
    contextmenu: (e) => {
      const ev = new MouseEvent("contextmenu", { bubbles: true });
      e.dispatchEvent(ev);
      return ev;
    },
    hover: (e) => void e.dispatchEvent(new FakeEvent("mouseenter", {}, false)),
    leave: (e, to = null) => void e.dispatchEvent(new FakeEvent("mouseleave", { relatedTarget: to }, false)),
    scroll: (target = doc) => {
      const ev = new FakeEvent("scroll", { target });
      scrollListeners.forEach((f) => f(ev));
    },
    blur: () => {
      // As in Chromium, whose frame has no focused element once another frame has the focus.
      doc.windowFocused = false;
      doc.focused = null;
      blurListeners.forEach((f) => f());
    },
  };
}

/** The element and, where the event bubbles, each ancestor up to the document. */
function ancestry(e: El, bubbles: boolean): El[] {
  return bubbles && e.parent ? [e, ...ancestry(e.parent, true)] : [e];
}
