import { randomBytes } from "node:crypto";
import { formatWait, GROUP_KEYS } from "./model";

/** A nonce for the page's content security policy: 16 random bytes. */
export function makeNonce(): string {
  return randomBytes(16).toString("base64");
}

/**
 * The page of the side panel. It is given the panel as data by `postMessage` and writes it with `textContent`, never
 * as markup, so that a word from `wb` or a plan's name is never run. A button sends the row's number only: the
 * extension looks up what the row's action is, and the webview never says which command is typed.
 */
export function panelHtml(nonce: string, cspSource: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">
  body { padding: 0 8px 12px; font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); }
  .strip { display: flex; flex-wrap: wrap; gap: 4px; margin: 8px 0; }
  .strip button { border: 1px solid var(--vscode-panel-border); background: transparent; color: inherit; border-radius: 10px; padding: 1px 8px; cursor: pointer; }
  .strip button[aria-pressed="true"] { background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
  .strip .count { font-weight: 600; margin-right: 4px; }
  .strip .needs.on .count { color: var(--vscode-editorWarning-foreground); }
  .search { display: flex; align-items: center; gap: 1px; position: relative; margin-bottom: 6px; padding-right: 2px; background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, transparent); }
  .search:focus-within { border-color: var(--vscode-focusBorder); }
  .search input { flex: 1; min-width: 0; background: transparent; color: var(--vscode-input-foreground); border: 0; outline: none; padding: 3px 6px; font: inherit; }
  .search input::placeholder { color: var(--vscode-input-placeholderForeground); }
  .search .icon { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; border: 1px solid transparent; border-radius: 3px; background: transparent; color: var(--vscode-icon-foreground); cursor: pointer; }
  .search .icon:hover:not(:disabled) { background: var(--vscode-toolbar-hoverBackground); }
  .search .icon:disabled { opacity: .4; cursor: default; }
  .search .icon:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .search .icon.on { background: var(--vscode-inputOption-activeBackground); border-color: var(--vscode-inputOption-activeBorder, transparent); color: var(--vscode-inputOption-activeForeground, var(--vscode-icon-foreground)); }
  .search .icon svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.2; }
  .menu { position: absolute; top: 100%; right: 0; z-index: 2; min-width: 160px; margin-top: 2px; padding: 4px 0; background: var(--vscode-menu-background); color: var(--vscode-menu-foreground); border: 1px solid var(--vscode-menu-border, var(--vscode-widget-border, transparent)); box-shadow: 0 2px 8px var(--vscode-widget-shadow, transparent); }
  .menu button { display: flex; width: 100%; gap: 8px; padding: 3px 10px; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .menu button:hover, .menu button:focus-visible { background: var(--vscode-menu-selectionBackground); color: var(--vscode-menu-selectionForeground); outline: none; }
  .menu .tick { width: 12px; }
  .menu .n { margin-left: auto; opacity: .7; }
  .fold { display: flex; align-items: center; gap: 4px; width: 100%; margin: 8px 0 2px; padding: 3px 0; font: inherit; font-weight: 700; color: inherit; background: transparent; border: 0; cursor: pointer; text-align: left; }
  .fold .chev { flex: none; width: 12px; text-align: center; }
  .fold .tally { margin-left: auto; box-sizing: border-box; min-width: 18px; height: 18px; line-height: 18px; padding: 0 5px; border-radius: 9px; font-size: 11px; font-weight: 400; text-align: center; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
  .fold ~ .fold { border-top: 1px solid var(--vscode-sideBarSectionHeader-border, var(--vscode-panel-border)); padding-top: 8px; }
  .fold:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 1px; }
  .list { outline: none; }
  .row { display: flex; align-items: flex-start; gap: 10px; padding: 6px 6px 6px 8px; cursor: pointer; }
  .row:hover { background: var(--vscode-list-hoverBackground); }
  .row.selected { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
  .list:focus .row.selected { outline: 1px solid var(--vscode-list-focusOutline, var(--vscode-focusBorder)); outline-offset: -1px; }
  .row .body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .row svg { fill: none; stroke: currentColor; stroke-width: 1.2; stroke-linecap: round; stroke-linejoin: round; }
  .state { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 32px; align-self: center; }
  .state svg { width: 22px; height: 22px; }
  .state.needs { color: var(--vscode-editorWarning-foreground); }
  .state.unread { color: var(--vscode-errorForeground); }
  .line1 { display: flex; align-items: baseline; gap: 6px; }
  .title { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .age { flex: none; display: inline-flex; align-items: center; gap: 3px; font-size: 11px; opacity: .7; }
  .age svg, .line3 .where svg { width: 12px; height: 12px; flex: none; }
  .says { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .line3 { display: flex; align-items: center; gap: 6px; min-height: 20px; font-size: 11px; }
  .line3 .where { flex: 1; min-width: 0; display: inline-flex; align-items: center; gap: 3px; opacity: .7; overflow: hidden; white-space: nowrap; }
  .line3 .where span { overflow: hidden; text-overflow: ellipsis; }
  .act { white-space: nowrap; align-self: center; font: inherit; font-size: 11px; cursor: pointer; padding: 1px 10px; border-radius: 999px; background: transparent; border: 1px solid var(--vscode-button-background); color: var(--vscode-button-background); }
  .act:hover { background: var(--vscode-toolbar-hoverBackground); }
  .act:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 1px; }
  .gear { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 3px; background: transparent; color: var(--vscode-icon-foreground); cursor: pointer; }
  .row.selected .gear { color: inherit; }
  .gear:hover { background: var(--vscode-toolbar-hoverBackground); }
  .gear:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .gear svg { width: 16px; height: 16px; }
  .badge { flex: none; display: inline-flex; align-items: center; justify-content: center; align-self: flex-start; box-sizing: border-box; height: 16px; line-height: 16px; min-width: 22px; text-align: center; font-size: 11px; font-weight: 600; padding: 0 4px; border-radius: 4px; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
  .badge.bad { background: transparent; color: var(--vscode-errorForeground); border: 1px solid var(--vscode-errorForeground); }
  .badge.bad .glyph { display: inline-block; transform: translateY(0.2em); }
  .card { position: fixed; z-index: 3; left: 4px; right: 4px; padding: 0; font-size: 12px; background: var(--vscode-editorHoverWidget-background); color: var(--vscode-editorHoverWidget-foreground); border: 1px solid var(--vscode-editorHoverWidget-border); border-radius: 3px; box-shadow: 0 2px 8px var(--vscode-widget-shadow, transparent); }
  .card[hidden] { display: none; }
  .card .head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 6px 8px; }
  .card .head strong { font-weight: 600; }
  .card .head .quiet { opacity: .7; }
  .card dl { display: grid; grid-template-columns: max-content 1fr; gap: 3px 10px; margin: 0; padding: 6px 8px; border-top: 1px solid var(--vscode-editorHoverWidget-border); }
  .card dt { opacity: .7; }
  .card dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .card code { font-family: var(--vscode-editor-font-family); font-size: 11px; padding: 0 3px; border-radius: 3px; background: var(--vscode-textCodeBlock-background); }
  .line { margin: 12px 0; }
</style></head>
<body>
<div id="root"></div>
<script nonce="${nonce}">
(function () {
  const vscode = acquireVsCodeApi();
  const root = document.getElementById("root");
  let data = null, kind = null, text = "";
  let selected = null;
  // Which groups are folded is the one thing kept, in the webview's own state; all start open.
  const saved = vscode.getState();
  const folded = new Set(saved && Array.isArray(saved.folded) ? saved.folded : []);

  function el(tag, cls, content) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content !== undefined && content !== null) e.textContent = content;
    return e;
  }

  function matches(r) {
    if (kind && r.category !== kind) return false;
    const t = text.trim().toLowerCase();
    return !t || [r.number, r.title, r.subtitle, r.says, r.chip.text].some((s) => s && s.toLowerCase().includes(t));
  }

  ${formatWait.toString()}

  // The waits count on this page's own clock from the second each began; nothing here asks wb.
  const tick = () => {
    for (const e of document.querySelectorAll(".waited")) {
      e.textContent = formatWait(Date.now() / 1000 - Number(e.dataset.since));
    }
  };
  setInterval(tick, 60000);

  // The filter box is made once and kept, so that it keeps the focus and the caret while the rows are drawn again (#46).
  // It works as the search box of the Extensions view: a clear icon and a filter icon inside it (#52).
  const top = el("div");
  const input = el("input");
  input.placeholder = "Filter jobs by name, branch or what they wait for";
  input.setAttribute("aria-label", "Filter jobs by name, branch or what they wait for");
  input.oninput = () => { text = input.value; render(); };
  // An icon drawn as a line, in the colour of its text, as VS Code's codicons are; never read aloud.
  function svgOf(path) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", path);
    svg.append(p);
    return svg;
  }
  function icon(label, path) {
    const b = el("button", "icon");
    b.setAttribute("aria-label", label);
    b.title = label;
    b.append(svgOf(path));
    return b;
  }
  // The icon of each state of a row (#61), in place of the badge of letters.
  const CIRCLE = "M8 1.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z";
  const ICONS = {
    question: "M2 2.5h12v8.5H8l-3.5 3v-3H2z M6.3 5.4a1.7 1.7 0 1 1 2.4 1.6c-.5.2-.7.6-.7 1.1 M8 9.6v.1",
    accept: CIRCLE + " M5 8.2l2 2l4-4.2",
    person: "M8 2a2.6 2.6 0 1 0 0 5.2a2.6 2.6 0 1 0 0-5.2z M2.8 14c0-2.7 2.3-4.5 5.2-4.5s5.2 1.8 5.2 4.5",
    look: "M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8z M8 6a2 2 0 1 0 0 4a2 2 0 1 0 0-4z",
    running: "M13.3 6.5A5.5 5.5 0 0 0 3.2 4.6 M2.8 1.8v3.2H6 M2.7 9.5a5.5 5.5 0 0 0 10.1 1.9 M13.2 14.2V11H10",
    next: CIRCLE + " M6.5 5.3v5.4l4.2-2.7z",
    waits: CIRCLE + " M8 4.5V8l2.5 1.6",
    unread: "M8 1.8l6.6 11.7H1.4z M8 6.2v3.6 M8 11.6v.1",
    other: CIRCLE,
  };
  const CLOCK = "M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11z M8 5v3l2 1.3";
  const BRANCH = "M5 2.5v11 M11 2.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z M11 5.5c0 3.5-6 2.5-6 6";
  const GEAR = "M8 5.6a2.4 2.4 0 1 0 0 4.8a2.4 2.4 0 1 0 0-4.8z M8 1.5v2 M8 12.5v2 M1.5 8h2 M12.5 8h2 M3.4 3.4l1.4 1.4 M11.2 11.2l1.4 1.4 M3.4 12.6l1.4-1.4 M11.2 4.8l1.4-1.4";

  // The hover card of a row (#61), made once: what wb status gives of the job, as the Extensions view's hover.
  const card = el("div", "card");
  card.setAttribute("role", "tooltip");
  card.hidden = true;
  let hoverTimer = null;
  function hideCard() { clearTimeout(hoverTimer); hoverTimer = null; card.hidden = true; }
  function showCard(r, row) {
    card.replaceChildren();
    const head = el("div", "head");
    const badge = el("span", "badge" + (r.badge === "**" ? " bad" : ""));
    badge.append(el("span", "glyph", r.badge));
    head.append(el("strong", "", r.title), badge);
    if (r.stage) head.append(el("span", "quiet", r.stage));
    card.append(head);
    const part = (pairs) => {
      const dl = el("dl");
      for (const [name, value] of pairs) {
        if (value === null || value === undefined || value === "") continue;
        const dd = el("dd");
        if (typeof value === "string") dd.textContent = value; else dd.append(value);
        dl.append(el("dt", "", name), dd);
      }
      if (dl.childElementCount > 0) card.append(dl);
    };
    const jobs = el("span");
    for (const j of r.card.jobs) {
      if (jobs.childElementCount > 0) jobs.append(document.createTextNode(", "));
      if (j.name) jobs.append(document.createTextNode(j.name + " "));
      jobs.append(el("code", "", j.hash.slice(0, 12)));
    }
    const branch = r.card.branch ? r.card.branch + " \u00B7 " + r.card.unpushed + " not pushed" : null;
    part([["Branch", branch], ["Jobs", r.card.jobs.length > 0 ? jobs : null]]);
    part([["Rounds", r.card.rounds], ["Last session", r.card.last]]);
    part([["Waits for", r.card.waits], ["Next step", r.card.next ? el("code", "", r.card.next) : null]]);
    card.hidden = false;
    // Below the row where it fits, else above it: a webview cannot draw outside its own view.
    const at = row.getBoundingClientRect();
    const height = card.offsetHeight;
    card.style.top = (at.bottom + height <= window.innerHeight || at.top < height ? at.bottom : at.top - height) + "px";
  }
  card.onmouseleave = hideCard;
  window.addEventListener("scroll", hideCard, true);
  const clear = icon("Clear the filter", "M4 4l8 8M12 4l-8 8");
  function clearText() { input.value = ""; text = ""; render(); input.focus(); }
  clear.onclick = clearText;
  const funnel = icon("Filter by what each job waits for", "M2.5 3.5h11l-4.3 5v4.3l-2.4 1.2V8.5z");
  funnel.setAttribute("aria-haspopup", "menu");
  let menuOpen = false;
  // The item of the menu that has the focus, kept by its key so that a redraw puts the focus back on it.
  let focusKey = null;
  function closeMenu() { menuOpen = false; focusKey = null; render(); funnel.focus(); }
  funnel.onclick = (e) => {
    e.stopPropagation();
    if (menuOpen) { closeMenu(); return; }
    menuOpen = true;
    focusKey = data && data.state === "shown" ? data.panel.strip[0].key : null;
    render();
  };
  const menu = el("div", "menu");
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", "Filter by what each job waits for");
  // As VS Code's menus: Up and Down move between the items, Escape and Tab close the menu.
  menu.onkeydown = (e) => {
    const items = [...menu.querySelectorAll("button")];
    const at = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = items[(at + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length];
      if (next) { focusKey = next.dataset.key; next.focus(); }
    } else if (e.key === "Tab") {
      menuOpen = false; focusKey = null; render();
    }
  };
  input.onkeydown = (e) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    if (menuOpen) { closeMenu(); return; }
    clearText();
  };
  document.addEventListener("click", (e) => { if (menuOpen && !menu.contains(e.target)) { menuOpen = false; focusKey = null; render(); } });
  document.addEventListener("keydown", (e) => { if (menuOpen && e.key === "Escape" && e.target !== input) closeMenu(); });
  const search = el("div", "search");
  search.append(input, clear, funnel);
  const list = el("div", "list");
  list.tabIndex = 0;
  list.setAttribute("role", "listbox");
  // The arrow keys move the selection, as in VS Code's own lists.
  list.onkeydown = (e) => {
    if (e.target !== list || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    const rows = [...list.querySelectorAll(".row")].map((r) => r.dataset.number);
    if (rows.length === 0) return;
    e.preventDefault();
    const at = rows.indexOf(selected);
    const next = e.key === "ArrowDown" ? Math.min(rows.length - 1, at + 1) : Math.max(0, at === -1 ? 0 : at - 1);
    selected = rows[next];
    render();
    const now = list.querySelector(".row.selected");
    if (now) now.scrollIntoView({ block: "nearest" });
  };
  root.append(top, search, list, card);

  function render() {
    hideCard();
    top.replaceChildren();
    list.replaceChildren();
    search.hidden = !data || data.state === "cannot-read";
    if (search.hidden) menuOpen = false;
    clear.disabled = text === "";
    funnel.classList.toggle("on", kind !== null);
    funnel.setAttribute("aria-expanded", String(menuOpen));
    menu.remove();
    menu.replaceChildren();
    if (!data) { top.append(el("p", "line", "Reading wb status.")); return; }
    if (data.state === "cannot-read") { top.append(el("p", "line", data.line)); return; }
    const panel = data.panel;
    const strip = el("div", "strip");
    for (const s of panel.strip) {
      const b = el("button", s.key === "needs_you" ? "needs" + (s.count > 0 ? " on" : "") : "");
      b.setAttribute("aria-pressed", String(kind === s.key));
      b.append(el("span", "count", String(s.count)), document.createTextNode(s.label));
      b.onclick = () => { kind = kind === s.key ? null : s.key; render(); };
      strip.append(b);
    }
    top.append(strip);
    if (menuOpen) {
      search.append(menu);
      // The menu of the funnel: the kinds of the strip, each with its count; the one that filters is ticked.
      for (const s of panel.strip) {
        const item = el("button");
        item.dataset.key = s.key;
        item.tabIndex = -1;
        item.setAttribute("role", "menuitemcheckbox");
        item.setAttribute("aria-checked", String(kind === s.key));
        const tick = el("span", "tick", kind === s.key ? "\u2713" : "");
        tick.setAttribute("aria-hidden", "true");
        item.append(tick, el("span", "", s.label), el("span", "n", String(s.count)));
        item.onclick = (e) => { e.stopPropagation(); kind = kind === s.key ? null : s.key; closeMenu(); };
        menu.append(item);
        if (s.key === focusKey) item.focus();
      }
    }
    const message = panel.calm;
    if (message) { list.append(el("p", "line", message[0] + " " + message[1])); }
    for (const g of panel.groups) {
      const rows = g.rows.filter(matches);
      if (rows.length === 0) continue;
      const head = el("button", "fold");
      head.setAttribute("aria-expanded", String(!folded.has(g.key)));
      head.append(el("span", "chev", folded.has(g.key) ? "\u203A" : "\u2304"), el("span", "", g.title), el("span", "tally", String(rows.length)));
      head.onclick = () => {
        if (folded.has(g.key)) folded.delete(g.key); else folded.add(g.key);
        keepFolded();
        render();
        const again = [...list.querySelectorAll(".fold")].find((b) => b.dataset.key === g.key);
        if (again) again.focus();
      };
      head.dataset.key = g.key;
      list.append(head);
      if (folded.has(g.key)) continue;
      for (const r of rows) {
        const row = el("div", "row" + (selected === r.number ? " selected" : ""));
        row.dataset.number = r.number;
        // VS Code's own menu of the row, on a right click or the gear: it holds the row's commands (#61).
        row.dataset.vscodeContext = JSON.stringify({ webviewSection: "job", job: r.number, preventDefaultContextMenuItems: true });
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", String(selected === r.number));
        // The letters of wb status -s are read with the name, as the icon is not.
        row.setAttribute("aria-label", [r.title + ", " + r.card.letters, r.says, r.stage, r.subtitle].filter((x) => x).join(", "));
        // A click selects this row alone, drawn solid; opening it in the editor is the job's page (#2).
        row.onclick = () => { selected = r.number; render(); list.focus(); };
        row.onmouseenter = () => {
          clearTimeout(hoverTimer);
          hoverTimer = setTimeout(() => showCard(r, row), 500);
        };
        row.onmouseleave = (e) => { if (!card.contains(e.relatedTarget)) hideCard(); };
        const state = el("span", "state" + (r.tone ? " " + r.tone : ""));
        state.append(svgOf(ICONS[r.icon] || ICONS.other));
        row.append(state);
        const body = el("div", "body");
        // Line 1: the name in bold, and on the right, quiet, how long it has waited or run.
        const line1 = el("div", "line1");
        line1.append(el("span", "title", r.title));
        if (r.waited) {
          const age = el("span", "age");
          const w = el("span", "waited", r.waited);
          if (r.since !== null) w.dataset.since = String(r.since);
          age.append(svgOf(CLOCK), w);
          line1.append(age);
        }
        body.append(line1);
        // Line 2: what it waits for, in plain words, cut with an ellipsis.
        body.append(el("div", "says", r.says));
        // Line 3, quiet: the stage and the branch; on the right the person's action and the gear.
        const line3 = el("div", "line3");
        const where = el("span", "where");
        if (r.stage) where.append(el("span", "", r.stage + (r.subtitle ? " \u00B7" : "")));
        if (r.subtitle) where.append(svgOf(BRANCH), el("span", "", r.subtitle));
        line3.append(where);
        if (r.action && r.action.kind !== "start") {
          const b = el("button", "act", r.action.kind === "accept" ? "Accept" : "Answer\u2026");
          b.onclick = (e) => { e.stopPropagation(); vscode.postMessage({ type: "act", number: r.number }); };
          line3.append(b);
        }
        const gear = el("button", "gear");
        gear.setAttribute("aria-label", "Manage " + r.title);
        gear.title = "Manage";
        gear.setAttribute("aria-haspopup", "menu");
        gear.append(svgOf(GEAR));
        // As the Extensions view's gear: VS Code's menu of the row opens under it.
        gear.onclick = (e) => {
          e.stopPropagation();
          hideCard();
          const at = gear.getBoundingClientRect();
          gear.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: at.left, clientY: at.bottom }));
        };
        line3.append(gear);
        body.append(line3);
        row.append(body);
        list.append(row);
      }
    }
  }

  // The groups of the panel, taken from GROUPS of model.ts: Collapse All folds each, even one not shown yet (#54).
  function keepFolded() { vscode.setState({ folded: [...folded] }); }
  const GROUP_KEYS = ${JSON.stringify(GROUP_KEYS)};
  window.addEventListener("message", (e) => {
    if (e.data && e.data.type === "fold") {
      if (e.data.all === "collapse") { for (const key of GROUP_KEYS) folded.add(key); } else if (e.data.all === "expand") { folded.clear(); }
      keepFolded();
      render();
      return;
    }
    data = e.data;
    render();
  });
  render();
  vscode.postMessage({ type: "ready" });
})();
</script></body></html>`;
}
