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
  .fold { display: flex; align-items: center; gap: 4px; width: 100%; margin: 12px 0 4px; padding: 2px 0; font: inherit; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: inherit; background: transparent; border: 0; cursor: pointer; text-align: left; }
  .fold .chev { flex: none; width: 12px; text-align: center; }
  .fold ~ .fold { border-top: 1px solid var(--vscode-sideBarSectionHeader-border, var(--vscode-panel-border)); padding-top: 8px; }
  .fold:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 1px; }
  .list { outline: none; }
  .row { display: flex; align-items: flex-start; gap: 6px; padding: 5px 6px 5px 8px; cursor: pointer; }
  .row:hover { background: var(--vscode-list-hoverBackground); }
  .row.selected { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
  .list:focus .row.selected { outline: 1px solid var(--vscode-list-focusOutline, var(--vscode-focusBorder)); outline-offset: -1px; }
  .row .body { flex: 1; min-width: 0; }
  .title { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sub, .detail { opacity: .7; font-size: 11px; overflow-wrap: anywhere; }
  .chip { display: inline-block; margin-top: 2px; padding: 0 6px; border-radius: 8px; font-size: 11px; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); opacity: .85; }
  .row.blocks .chip { opacity: 1; background: var(--vscode-editorWarning-foreground); color: var(--vscode-editor-background); }
  .row.blocks:not(.seen) .chip { animation: pulse 2s ease-in-out infinite; }
  .badge { flex: none; display: inline-flex; align-items: center; justify-content: center; align-self: flex-start; box-sizing: border-box; height: 16px; line-height: 16px; min-width: 22px; text-align: center; font-size: 11px; font-weight: 600; padding: 0 4px; border-radius: 4px; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
  .row.blocks .badge { background: var(--vscode-editorWarning-foreground); color: var(--vscode-editor-background); }
  .badge.bad { background: transparent; color: var(--vscode-errorForeground); border: 1px solid var(--vscode-errorForeground); }
  .badge.bad .glyph { display: inline-block; transform: translateY(0.2em); }
  .waited { margin-left: 6px; font-size: 11px; opacity: .7; }
  .act { white-space: nowrap; align-self: center; font: inherit; font-size: 11px; cursor: pointer; padding: 1px 10px; border-radius: 999px; background: transparent; border: 1px solid var(--vscode-button-background); color: var(--vscode-button-background); }
  .act:hover { background: var(--vscode-toolbar-hoverBackground); }
  .act:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 1px; }
  .row.blocks .act { border-color: var(--vscode-editorWarning-foreground); color: var(--vscode-editorWarning-foreground); }
  .line { margin: 12px 0; }
  @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: .45; } }
  @media (prefers-reduced-motion: reduce) {
    .row.blocks:not(.seen) .chip { animation: none; outline: 2px solid var(--vscode-editorWarning-foreground); outline-offset: 1px; }
  }
</style></head>
<body>
<div id="root"></div>
<script nonce="${nonce}">
(function () {
  const vscode = acquireVsCodeApi();
  const root = document.getElementById("root");
  const seen = new Set();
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
    return !t || [r.number, r.title, r.subtitle, r.chip.text].some((s) => s && s.toLowerCase().includes(t));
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
  function icon(label, path) {
    const b = el("button", "icon");
    b.setAttribute("aria-label", label);
    b.title = label;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", path);
    svg.append(p);
    b.append(svg);
    return b;
  }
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
  root.append(top, search, list);

  function render() {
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
      head.append(el("span", "chev", folded.has(g.key) ? "\u203A" : "\u2304"), el("span", "", g.title + " (" + rows.length + ")"));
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
        const row = el("div", "row" + (r.chip.blocks ? " blocks" : "") + (seen.has(r.number) ? " seen" : "") + (selected === r.number ? " selected" : ""));
        row.dataset.number = r.number;
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", String(selected === r.number));
        // A click selects this row alone, drawn solid; opening it in the editor is the job's page (#2).
        row.onclick = () => { seen.add(r.number); selected = r.number; render(); list.focus(); };
        const badge = el("span", "badge" + (r.badge === "**" ? " bad" : ""));
        badge.append(el("span", "glyph", r.badge));
        row.append(badge);
        const body = el("div", "body");
        body.append(el("div", "title", r.title));
        if (r.subtitle) body.append(el("div", "sub", r.subtitle));
        const chip = el("span", "chip", r.chip.text);
        const line = el("div");
        line.append(chip);
        if (r.waited) {
          const w = el("span", "waited", r.waited);
          if (r.since !== null) w.dataset.since = String(r.since);
          line.append(w);
        }
        body.append(line);
        if (r.detail) body.append(el("div", "detail", r.detail));
        row.append(body);
        if (r.action) {
          const label = r.action.kind === "start" ? "Start " + r.action.role : r.action.kind === "accept" ? "Accept" : "Answer";
          const b = el("button", "act", label);
          b.onclick = (e) => { e.stopPropagation(); seen.add(r.number); vscode.postMessage({ type: "act", number: r.number }); };
          row.append(b);
        }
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
