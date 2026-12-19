import { randomBytes } from "node:crypto";
import { agoOf } from "./last";
import { formatWait, GROUP_KEYS } from "./model";
import { NO_ROLE } from "./roles";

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
  html { scrollbar-gutter: stable; }
  body { padding: 6px 8px 12px; font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); }
  .search { display: flex; align-items: center; gap: 1px; position: relative; margin-bottom: 6px; padding-right: 2px; background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, transparent); }
  [hidden] { display: none !important; }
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
  .fold .tally { margin-left: auto; box-sizing: border-box; min-width: 18px; height: 18px; line-height: 18px; padding: 0 5px; border-radius: 9px; font-size: 11px; font-weight: 400; text-align: center; background: var(--vscode-keybindingLabel-background, rgba(128, 128, 128, .17)); color: var(--vscode-descriptionForeground); }
  .fold ~ .fold { border-top: 1px solid var(--vscode-sideBarSectionHeader-border, var(--vscode-panel-border)); padding-top: 8px; }
  .fold:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 1px; }
  .list { outline: none; }
  .row { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 0 10px; padding: 6px 6px 6px 8px; cursor: pointer; --line: calc(var(--vscode-font-size, 13px) + 5px); }
  .row:hover { background: var(--vscode-list-hoverBackground); }
  .row.selected { background: var(--vscode-list-inactiveSelectionBackground); color: var(--vscode-list-inactiveSelectionForeground, var(--vscode-foreground)); }
  .list:focus-within .row.selected { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
  .list:focus .row.selected { outline: 1px solid var(--vscode-list-focusOutline, var(--vscode-focusBorder)); outline-offset: -1px; }
  .row .body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .row svg, .out svg { fill: none; stroke: currentColor; stroke-width: 1.2; stroke-linecap: round; stroke-linejoin: round; }
  svg.codicon { fill: currentColor; stroke: none; }
  .state { position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center; width: 32px; align-self: flex-start; height: calc(2 * var(--line) + 2px); }
  .state svg { width: 22px; height: 22px; }
  .state .count { position: absolute; top: calc(50% - 17px); left: calc(50% + 2px); box-sizing: border-box; min-width: 16px; height: 16px; padding: 0 4px; border: 1px solid var(--vscode-contrastBorder, transparent); border-radius: 16px; font-size: 9px; font-weight: 600; line-height: 14px; text-align: center; background: var(--vscode-activityBarBadge-background); color: var(--vscode-activityBarBadge-foreground); }
  @keyframes codicon-spin { to { transform: rotate(360deg); } }
  .spin { animation: codicon-spin 1.5s steps(30) infinite; }
  @media (prefers-reduced-motion: reduce) {
    .spin { animation: none; }
  }
  body.vscode-reduce-motion .spin { animation: none; }
  .state.needs { color: var(--vscode-editorWarning-foreground); }
  .state.unread { color: var(--vscode-errorForeground); }
  /* An accepted plan ready to go on, and its stage word: the green of a passed test, the theme's own (#150). */
  .state.ready { color: var(--vscode-testing-iconPassed); }
  .stage.ready { color: var(--vscode-testing-iconPassed); }
  .line1 { display: flex; align-items: center; gap: 6px; height: var(--line); }
  .title { flex: 1; min-width: 0; line-height: var(--line); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .age { flex: none; display: inline-flex; align-items: center; gap: 3px; font-size: 11px; opacity: .7; }
  .age svg { width: 12px; height: 12px; flex: none; }
  .says { line-height: var(--line); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .line3 { display: flex; align-items: center; gap: 6px; min-height: 20px; font-size: 11px; }
  /* The stage is whole at any usual width (#155). As the text of VS Code's rows it gives way, with an ellipsis, only where
     nothing else is left, so that the row's actions stay in the card (the review of PR #156, f4). */
  .line3 .where { flex: 1 1 auto; min-width: 0; overflow: hidden; display: inline-flex; align-items: center; gap: 3px; opacity: .7; white-space: nowrap; }
  .line3 .where > span { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .gear { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 3px; background: transparent; color: var(--vscode-descriptionForeground); cursor: pointer; }
  .question, .play, .check, .terminal { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 3px; background: transparent; color: var(--vscode-descriptionForeground); cursor: pointer; }
  /* The ▶ and its ▾ are one split button, as VS Code's own (Source Control's Commit, Run and Debug's start) (#114). */
  .roles { position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 20px; margin-left: -6px; padding: 0; border: 0; border-radius: 0 3px 3px 0; background: transparent; color: var(--vscode-descriptionForeground); cursor: pointer; }
  /* The line between the two parts, as VS Code's split buttons draw it (the review of PR #116, f6). */
  .roles::before { content: ""; position: absolute; left: 0; top: 4px; bottom: 4px; width: 1px; background: var(--vscode-button-separator, var(--vscode-widget-border, currentColor)); opacity: .6; }
  .roles svg { width: 12px; height: 12px; }
  .row.selected .roles { color: inherit; }
  .roles:hover, .roles[aria-expanded="true"] { background: var(--vscode-toolbar-hoverBackground); }
  .opens[aria-expanded="true"] { background: var(--vscode-toolbar-hoverBackground); }
  .roles:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .rolemenu { position: fixed; z-index: 4; box-sizing: border-box; min-width: 180px; max-height: calc(100vh - 16px); overflow-y: auto; padding: 4px 0; background: var(--vscode-menu-background); color: var(--vscode-menu-foreground); border: 1px solid var(--vscode-menu-border, var(--vscode-widget-border, transparent)); border-radius: 3px; box-shadow: 0 2px 8px var(--vscode-widget-shadow, transparent); }
  .rolemenu[hidden] { display: none; }
  /* While wb is asked, and where it gives no role: one quiet line in the menu's place (#130). */
  .rolemenu .asked { padding: 3px 10px; opacity: .8; overflow-wrap: anywhere; }
  .rolemenu button { display: flex; flex-wrap: wrap; width: 100%; gap: 0 12px; padding: 3px 10px; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .rolemenu button:hover:not(.refused), .rolemenu button:focus-visible { background: var(--vscode-menu-selectionBackground); color: var(--vscode-menu-selectionForeground); outline: none; }
  /* Greyed as VS Code greys a menu's item it cannot do, yet reached by the keys and read (the review of PR #116, f2). */
  .rolemenu button.refused { color: var(--vscode-disabledForeground, inherit); cursor: default; }
  /* wb's reason, under the name of the role it refuses: quieter than a name, and not greyed, so that it is read (#130). */
  .rolemenu .why { flex-basis: 100%; font-size: 11px; color: var(--vscode-descriptionForeground); white-space: pre-line; overflow-wrap: anywhere; }
  .rolemenu button.refused:focus-visible .why { color: inherit; }
  .rolemenu button.next { font-weight: 600; }
  .rolemenu .mark { margin-left: auto; font-weight: 400; opacity: .7; }
  .chevron { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 18px; padding: 0; border: 0; border-radius: 3px; background: transparent; color: var(--vscode-descriptionForeground); cursor: pointer; }
  .row.selected .gear, .row.selected .question, .row.selected .play, .row.selected .check, .row.selected .terminal, .row.selected .chevron { color: inherit; }
  .gear:hover, .question:hover, .play:hover, .check:hover, .terminal:hover, .chevron:hover { background: var(--vscode-toolbar-hoverBackground); }
  .gear:focus-visible, .question:focus-visible, .play:focus-visible, .check:focus-visible, .terminal:focus-visible, .chevron:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .gear svg { width: 16px; height: 16px; }
  .question svg, .play svg, .check svg, .terminal svg { width: 16px; height: 16px; }
  /* Show the plan (#149), drawn as the row's other icons. */
  .show { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 3px; background: transparent; color: var(--vscode-descriptionForeground); cursor: pointer; }
  .row.selected .show { color: inherit; }
  .show:hover { background: var(--vscode-toolbar-hoverBackground); }
  .show:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .show svg { width: 16px; height: 16px; }
  .chevron svg { width: 16px; height: 16px; }
  /* The words of a terminal elsewhere are cut beside the stage, which is not. Show terminal (#140) is always shown on a
     card that has one (#155). */
  .line3 .elsewhere { flex: 0 4 auto; min-width: 0; max-width: 65%; opacity: .7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .badge { flex: none; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; height: 16px; line-height: 16px; min-width: 22px; text-align: center; font-family: var(--vscode-editor-font-family); font-size: 11px; padding: 0 4px; border-radius: 3px; background: var(--vscode-textCodeBlock-background); color: inherit; }
  .badge.bad { background: transparent; color: var(--vscode-errorForeground); border: 1px solid var(--vscode-errorForeground); }
  .badge.bad .glyph { display: inline-block; transform: translateY(0.2em); }
  .out { font-size: 12px; cursor: default; }
  .out .head { display: flex; align-items: center; gap: 8px; padding: 4px 0 8px; }
  .out .quiet { opacity: .8; font-size: 11px; }
  .out dl { display: grid; grid-template-columns: minmax(84px, max-content) 1fr; gap: 3px 8px; margin: 0; padding: 8px 0; }
  .out.inplace { box-sizing: border-box; position: relative; flex-basis: calc(100% - 42px); margin-left: 42px; margin-top: 2px; background: none; border: 0; border-radius: 0; box-shadow: none; color: inherit; }
  .row.open { --guide: var(--vscode-widget-border, var(--vscode-sideBarSectionHeader-border, rgba(128, 128, 128, .35))); }
  .row.open:hover, .row.open.selected { --guide: var(--vscode-tree-indentGuidesStroke, var(--vscode-widget-border, var(--vscode-sideBarSectionHeader-border, rgba(128, 128, 128, .35)))); }
  .out.inplace::before { content: ""; position: absolute; left: -27px; top: 0; bottom: 1px; width: 1px; background: var(--guide); }
  .out.inplace::after { content: ""; position: absolute; left: -27px; right: 0; bottom: 0; height: 1px; background: var(--guide); }
  .row.open .state { position: relative; }
  .row.open .state::after { content: ""; position: absolute; left: calc(50% - 1px); top: calc(50% + 14px); bottom: -2px; width: 1px; background: var(--guide); }
  .row.open .body { position: relative; }
  .row.open .body::before { content: ""; position: absolute; left: -27px; top: calc(2 * var(--line) + 4px); bottom: -2px; width: 1px; background: var(--guide); }
  .out.inplace dl { border-top: 1px solid var(--vscode-widget-border, var(--vscode-sideBarSectionHeader-border, rgba(128, 128, 128, .35))); }
  .row.selected .out.inplace { color: var(--vscode-list-inactiveSelectionForeground, var(--vscode-foreground)); }
  .list:focus-within .row.selected .out.inplace { color: var(--vscode-list-activeSelectionForeground); }
  .row.selected .out.inplace code, .row.selected .out.inplace .badge { background: transparent; }
  .out dt { opacity: .7; }
  .out dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .out dd svg { width: 12px; height: 12px; vertical-align: -1px; margin-right: 3px; }
  .out code { font-family: var(--vscode-editor-font-family); font-size: 11px; padding: 0 3px; border-radius: 3px; background: var(--vscode-textCodeBlock-background); white-space: nowrap; }
  .out .part { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: top; }
  .out .unit { display: inline-flex; max-width: 100%; white-space: nowrap; vertical-align: top; }
  .out .unit .part { min-width: 0; }
  .out .dot { flex: none; }
  .out .copy { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 18px; height: 16px; margin-left: 1px; border-radius: 3px; color: var(--vscode-descriptionForeground); cursor: pointer; vertical-align: top; }
  .out dd .copy svg { width: 14px; height: 14px; margin: 0; vertical-align: 0; }
  .out .copy:hover { color: var(--vscode-foreground); background: var(--vscode-toolbar-hoverBackground); }
  .out .copy:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .row.selected .out.inplace .copy { color: inherit; }
  .out .next { font-family: var(--vscode-editor-font-family); font-size: 11px; }
  .line { margin: 12px 0; }
  .top > .line { margin-top: 0; }
  .read { margin: 0 0 4px; font-size: 11px; color: var(--vscode-descriptionForeground); }
</style></head>
<body>
<div id="root"></div>
<script nonce="${nonce}">
(function () {
  const vscode = acquireVsCodeApi();
  const root = document.getElementById("root");
  let data = null, kind = null, text = "";
  let selected = null;
  // Which groups are folded, and which rows are folded out (#61), are the one thing kept, in the webview's own state;
  // all groups start open, and all rows folded.
  const saved = vscode.getState();
  const folded = new Set(saved && Array.isArray(saved.folded) ? saved.folded : []);
  const open = new Set(saved && Array.isArray(saved.open) ? saved.open : []);

  function el(tag, cls, content) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content !== undefined && content !== null) e.textContent = content;
    return e;
  }

  function matches(r) {
    if (kind && r.category !== kind) return false;
    const t = text.trim().toLowerCase();
    return !t || [r.number, r.title, r.branch, r.says, r.chip.text].some((s) => s && s.toLowerCase().includes(t));
  }

  ${formatWait.toString()}

  ${agoOf.toString()}

  // The waits count on this page's own clock from the second each began; nothing here asks wb.
  const tick = () => {
    for (const e of document.querySelectorAll(".waited")) {
      e.textContent = formatWait(Date.now() / 1000 - Number(e.dataset.since));
    }
    // The age of the last reading shown while a new read runs (#64), on the same clock.
    for (const e of document.querySelectorAll(".read")) {
      e.textContent = agoOf(Date.now() / 1000 - Number(e.dataset.at));
    }
  };
  setInterval(tick, 60000);

  // The filter box is made once and kept, so that it keeps the focus and the caret while the rows are drawn again (#46).
  // It works as the search box of the Extensions view: a clear icon and a filter icon inside it (#52).
  // Whatever comes first has the panel's room above it, under VS Code's progress bar, and none of its own (#71).
  const top = el("div", "top");
  const input = el("input");
  input.placeholder = "Filter plans by name, branch or what they wait for";
  input.setAttribute("aria-label", "Filter plans by name, branch or what they wait for");
  input.oninput = () => { text = input.value; render(); };
  // An icon drawn as a line, in the colour of its text, as VS Code's codicons are; never read aloud. A codicon of
  // several paths is a list; an entry {d, evenodd} is filled by the even-odd rule, as the codicon is.
  function svgOf(path) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("aria-hidden", "true");
    for (const part of [].concat(path)) {
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", typeof part === "string" ? part : part.d);
      if (typeof part !== "string" && part.evenodd) {
        p.setAttribute("fill-rule", "evenodd");
        p.setAttribute("clip-rule", "evenodd");
      }
      svg.append(p);
    }
    return svg;
  }
  function icon(label, path) {
    const b = el("button", "icon");
    b.setAttribute("aria-label", label);
    b.title = label;
    b.append(svgOf(path));
    return b;
  }
  // The state icons are VS Code's own codicons, drawn filled as it draws them (#77), in the order of the state table.
  // Paths from microsoft/vscode-codicons at 07e1e11163078a39a6bc74db97f3981394e0bd8e (comment, pass, person, eye, sync, circle (circle-outline), history (clock), warning), (c) Microsoft Corporation, CC BY 4.0.
  const COMMENT = ["M1 4.5C1 3.11929 2.11929 2 3.5 2H12.5C13.8807 2 15 3.11929 15 4.5V9.5C15 10.8807 13.8807 12 12.5 12H8.68787L5.62533 14.6797C4.99168 15.2342 4 14.7842 4 13.9422V12H3.5C2.11929 12 1 10.8807 1 9.5V4.5ZM3.5 3C2.67157 3 2 3.67157 2 4.5V9.5C2 10.3284 2.67157 11 3.5 11H5V13.8981L8.31213 11H12.5C13.3284 11 14 10.3284 14 9.5V4.5C14 3.67157 13.3284 3 12.5 3H3.5Z"];
  const PASS = ["M10.6484 5.64648C10.8434 5.45148 11.1605 5.45148 11.3555 5.64648C11.5498 5.84137 11.5499 6.15766 11.3555 6.35254L7.35547 10.3525C7.25747 10.4495 7.12898 10.499 7.00098 10.499C6.87299 10.499 6.74545 10.4505 6.64746 10.3525L4.64746 8.35254C4.45247 8.15754 4.45248 7.84148 4.64746 7.64648C4.84246 7.45148 5.15949 7.45148 5.35449 7.64648L7 9.29199L10.6465 5.64648H10.6484Z", { d: "M8 1C11.86 1 15 4.14 15 8C15 11.86 11.86 15 8 15C4.14 15 1 11.86 1 8C1 4.14 4.14 1 8 1ZM8 2C4.691 2 2 4.691 2 8C2 11.309 4.691 14 8 14C11.309 14 14 11.309 14 8C14 4.691 11.309 2 8 2Z", evenodd: true }];
  const PERSON = ["M9.342 4.53549C9.597 4.17049 9.75 3.72849 9.75 3.25049C9.75 2.00949 8.74 1.00049 7.5 1.00049C6.26 1.00049 5.25 2.00949 5.25 3.25049C5.25 3.72849 5.402 4.17049 5.658 4.53549C4.719 4.69949 4 5.51549 4 6.50049V9.50049C4 10.0515 4.448 10.5005 5 10.5005V13.5005C5 14.3275 5.673 15.0005 6.5 15.0005H8.5C9.327 15.0005 10 14.3275 10 13.5005V10.5005C10.552 10.5005 11 10.0515 11 9.50049V6.50049C11 5.51449 10.282 4.69849 9.342 4.53549ZM7.5 2.00049C8.189 2.00049 8.75 2.56149 8.75 3.25049C8.75 3.93949 8.189 4.50049 7.5 4.50049C6.811 4.50049 6.25 3.93949 6.25 3.25049C6.25 2.56149 6.811 2.00049 7.5 2.00049ZM10 9.50049H9V13.5005C9 13.7765 8.775 14.0005 8.5 14.0005H8V11.0005C8 10.7245 7.776 10.5005 7.5 10.5005C7.224 10.5005 7 10.7245 7 11.0005V14.0005H6.5C6.225 14.0005 6 13.7765 6 13.5005V9.50049H5V6.50049C5 5.94949 5.448 5.50049 6 5.50049H9C9.552 5.50049 10 5.94949 10 6.50049V9.50049Z"];
  const EYE = ["M2.98444 8.62471L2.98346 8.62815C2.91251 8.8948 2.63879 9.05404 2.37202 8.9833C1.94098 8.86907 2.01687 8.37186 2.01687 8.37186L2.03453 8.31047C2.03453 8.31047 2.06063 8.22636 2.08166 8.1653C2.12369 8.04329 2.18795 7.87274 2.27931 7.66977C2.46154 7.26493 2.75443 6.72477 3.19877 6.18295C4.09629 5.08851 5.60509 4 8.00017 4C10.3952 4 11.904 5.08851 12.8016 6.18295C13.2459 6.72477 13.5388 7.26493 13.721 7.66977C13.8124 7.87274 13.8766 8.04329 13.9187 8.1653C13.9397 8.22636 13.9552 8.27541 13.9658 8.31047C13.9711 8.328 13.9752 8.34204 13.9781 8.35236L13.9816 8.365L13.9827 8.36916L13.9832 8.37069L13.9835 8.37186C14.0542 8.63878 13.8952 8.91253 13.6283 8.9833C13.3618 9.05397 13.0885 8.89556 13.0172 8.62937L13.0169 8.62815L13.0159 8.62471L13.0085 8.5997C13.0014 8.57616 12.9898 8.53927 12.9732 8.49095C12.9399 8.39422 12.8866 8.25227 12.8091 8.08023C12.6538 7.73508 12.4041 7.27523 12.0283 6.81706C11.2857 5.9115 10.0445 5 8.00017 5C5.95584 5 4.71464 5.9115 3.97201 6.81706C3.59627 7.27523 3.34655 7.73508 3.19119 8.08023C3.11375 8.25227 3.06047 8.39422 3.02715 8.49095C3.01051 8.53927 2.9989 8.57616 2.99179 8.5997L2.98444 8.62471ZM8.00024 7C6.61953 7 5.50024 8.11929 5.50024 9.5C5.50024 10.8807 6.61953 12 8.00024 12C9.38096 12 10.5002 10.8807 10.5002 9.5C10.5002 8.11929 9.38096 7 8.00024 7ZM6.50024 9.5C6.50024 8.67157 7.17182 8 8.00024 8C8.82867 8 9.50024 8.67157 9.50024 9.5C9.50024 10.3284 8.82867 11 8.00024 11C7.17182 11 6.50024 10.3284 6.50024 9.5Z"];
  const SYNC = ["M14 3.5V6.5C14 6.78 13.78 7 13.5 7H10.5C10.22 7 9.99999 6.78 9.99999 6.5C9.99999 6.22 10.22 6 10.5 6H12.58C11.78 4.17 10.01 3 7.99999 3C5.77999 3 3.79999 4.5 3.18999 6.64C3.12999 6.86 2.92999 7 2.70999 7C2.65999 7 2.61999 7 2.56999 6.98C2.29999 6.9 2.14999 6.63 2.22999 6.36C2.95999 3.79 5.32999 2 7.99999 2C10.05 2 11.91 3.02 13 4.69V3.5C13 3.22 13.22 3 13.5 3C13.78 3 14 3.22 14 3.5ZM13.42 9.02C13.16 8.95 12.88 9.1 12.8 9.37C12.19 11.51 10.22 13.01 7.98999 13.01C5.97999 13.01 4.20999 11.84 3.40999 10.01H5.48999C5.76999 10.01 5.98999 9.79 5.98999 9.51C5.98999 9.23 5.76999 9.01 5.48999 9.01H2.48999C2.20999 9.01 1.98999 9.23 1.98999 9.51V12.51C1.98999 12.79 2.20999 13.01 2.48999 13.01C2.76999 13.01 2.98999 12.79 2.98999 12.51V11.32C4.07999 12.98 5.93999 14.01 7.98999 14.01C10.66 14.01 13.03 12.22 13.76 9.65C13.84 9.38 13.68 9.11 13.41 9.03L13.42 9.02Z"];
  const CIRCLE_OUTLINE = [{ d: "M8 12C10.2091 12 12 10.2091 12 8C12 5.79086 10.2091 4 8 4C5.79086 4 4 5.79086 4 8C4 10.2091 5.79086 12 8 12ZM10.6093 8C10.6093 9.44108 9.44107 10.6093 8 10.6093C6.55893 10.6093 5.39071 9.44108 5.39071 8C5.39071 6.55893 6.55893 5.39071 8 5.39071C9.44107 5.39071 10.6093 6.55893 10.6093 8Z", evenodd: true }];
  const HISTORY = ["M7.99909 3C10.7605 3 12.9991 5.23858 12.9991 8C12.9991 10.7614 10.7605 13 7.99909 13C5.39117 13 3.2491 11.003 3.0195 8.45512C2.99471 8.1801 2.75167 7.97723 2.47664 8.00202C2.20161 8.0268 1.99875 8.26985 2.02353 8.54488C2.29916 11.6035 4.86898 14 7.99909 14C11.3128 14 13.9991 11.3137 13.9991 8C13.9991 4.68629 11.3128 2 7.99909 2C6.20656 2 4.59815 2.78613 3.49909 4.03138V2.5C3.49909 2.22386 3.27524 2 2.99909 2C2.72295 2 2.49909 2.22386 2.49909 2.5V5.5C2.49909 5.77614 2.72295 6 2.99909 6H3.08812C3.09498 6.00014 3.10184 6.00014 3.10868 6H5.99909C6.27524 6 6.49909 5.77614 6.49909 5.5C6.49909 5.22386 6.27524 5 5.99909 5H3.99863C4.91128 3.78495 6.36382 3 7.99909 3ZM7.99909 5.5C7.99909 5.22386 7.77524 5 7.49909 5C7.22295 5 6.99909 5.22386 6.99909 5.5V8.5C6.99909 8.77614 7.22295 9 7.49909 9H9.49909C9.77524 9 9.99909 8.77614 9.99909 8.5C9.99909 8.22386 9.77524 8 9.49909 8H7.99909V5.5Z"];
  const WARNING = ["M14.831 11.965L9.206 1.714C8.965 1.274 8.503 1 8 1C7.497 1 7.035 1.274 6.794 1.714L1.169 11.965C1.059 12.167 1 12.395 1 12.625C1 13.383 1.617 14 2.375 14H13.625C14.383 14 15 13.383 15 12.625C15 12.395 14.941 12.167 14.831 11.965ZM13.625 13H2.375C2.168 13 2 12.832 2 12.625C2 12.561 2.016 12.5 2.046 12.445L7.671 2.195C7.736 2.075 7.863 2 8 2C8.137 2 8.264 2.075 8.329 2.195L13.954 12.445C13.984 12.501 14 12.561 14 12.625C14 12.832 13.832 13 13.625 13ZM8.75 11.25C8.75 11.664 8.414 12 8 12C7.586 12 7.25 11.664 7.25 11.25C7.25 10.836 7.586 10.5 8 10.5C8.414 10.5 8.75 10.836 8.75 11.25ZM7.5 9V5.5C7.5 5.224 7.724 5 8 5C8.276 5 8.5 5.224 8.5 5.5V9C8.5 9.276 8.276 9.5 8 9.5C7.724 9.5 7.5 9.276 7.5 9Z"];
  const ICONS = {
    question: COMMENT,
    accept: PASS,
    person: PERSON,
    look: EYE,
    running: SYNC,
    next: CIRCLE_OUTLINE,
    // An accepted plan ready to go on (#150): pass, in the green of a passed test.
    ready: PASS,
    waits: HISTORY,
    unread: WARNING,
    // A plan that is done (#126): pass, VS Code's mark of what is passed or completed.
    done: PASS,
    other: CIRCLE_OUTLINE,
  };
  const CLOCK = "M8 2.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11z M8 5v3l2 1.3";
  const BRANCH = "M5 2.5v11 M11 2.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3z M11 5.5c0 3.5-6 2.5-6 6";
  // The fold-out icon and the gear are VS Code's own codicons, drawn filled as VS Code draws them.
  // Paths from microsoft/vscode-codicons 0.0.46 (chevron-down, chevron-up, settings-gear), (c) Microsoft Corporation, CC BY 4.0.
  const CHEVRON_DOWN = "M3.14598 5.85423L7.64598 10.3542C7.84098 10.5492 8.15798 10.5492 8.35298 10.3542L12.853 5.85423C13.048 5.65923 13.048 5.34223 12.853 5.14723C12.658 4.95223 12.341 4.95223 12.146 5.14723L7.99998 9.29323L3.85398 5.14723C3.65898 4.95223 3.34198 4.95223 3.14698 5.14723C2.95198 5.34223 2.95098 5.65923 3.14598 5.85423Z";
  const CHEVRON_UP = "M3.14603 9.85423C3.34103 10.0492 3.65803 10.0492 3.85303 9.85423L7.99903 5.70823L12.145 9.85423C12.34 10.0492 12.657 10.0492 12.852 9.85423C13.047 9.65923 13.047 9.34223 12.852 9.14723L8.35203 4.64723C8.15703 4.45223 7.84003 4.45223 7.64503 4.64723L3.14503 9.14723C2.95003 9.34223 2.95103 9.65923 3.14603 9.85423Z";
  const GEAR = "M12 9C10.3425 9 9.00002 10.3425 9.00002 12C9.00002 13.6575 10.3425 15 12 15C13.6575 15 15 13.6575 15 12C15 10.3425 13.6575 9 12 9ZM12 13.5C11.172 13.5 10.5 12.828 10.5 12C10.5 11.172 11.172 10.5 12 10.5C12.828 10.5 13.5 11.172 13.5 12C13.5 12.828 12.828 13.5 12 13.5ZM21.8475 14.5725L19.9185 12.942C19.8675 12.8985 19.8195 12.8505 19.776 12.7995C19.332 12.279 19.3965 11.5005 19.9185 11.058L21.8475 9.4275C22.0395 9.2655 22.113 9.0045 22.0365 8.766C21.579 7.3545 20.823 6.06 19.8285 4.962C19.7085 4.83 19.5405 4.758 19.368 4.758C19.2975 4.758 19.227 4.77 19.1595 4.794L16.779 5.6415C16.716 5.664 16.65 5.682 16.584 5.694C16.509 5.7075 16.434 5.715 16.3605 5.715C15.7725 5.715 15.2505 5.298 15.141 4.701L14.6865 2.223C14.6415 1.977 14.451 1.782 14.205 1.7295C13.485 1.5765 12.7485 1.5 12.0015 1.5C11.2545 1.5 10.5165 1.578 9.79652 1.7295C9.55052 1.782 9.36002 1.977 9.31502 2.223L8.86202 4.701C8.85002 4.767 8.83202 4.8315 8.80952 4.8945C8.62802 5.4 8.15102 5.715 7.64102 5.715C7.50302 5.715 7.36202 5.691 7.22402 5.643L4.84352 4.7955C4.77602 4.7715 4.70402 4.7595 4.63502 4.7595C4.46252 4.7595 4.29452 4.8315 4.17452 4.9635C3.17852 6.0615 2.42402 7.356 1.96502 8.7675C1.88702 9.006 1.96202 9.267 2.15402 9.429L4.08302 11.0595C4.13402 11.103 4.18202 11.151 4.22552 11.202C4.66952 11.7225 4.60502 12.501 4.08302 12.9435L2.15402 14.574C1.96202 14.736 1.88852 14.997 1.96502 15.2355C2.42252 16.647 3.17852 17.9415 4.17452 19.0395C4.29452 19.1715 4.46252 19.2435 4.63502 19.2435C4.70552 19.2435 4.77602 19.2315 4.84352 19.2075L7.22402 18.36C7.28702 18.3375 7.35302 18.3195 7.41902 18.3075C7.49402 18.294 7.56902 18.288 7.64252 18.288C8.23052 18.288 8.75252 18.705 8.86202 19.302L9.31502 21.78C9.36002 22.026 9.55052 22.221 9.79652 22.2735C10.5165 22.4265 11.2545 22.503 12.0015 22.503C12.7485 22.503 13.4865 22.425 14.205 22.2735C14.451 22.221 14.6415 22.026 14.6865 21.78L15.141 19.302C15.153 19.236 15.171 19.1715 15.1935 19.1085C15.375 18.603 15.852 18.288 16.362 18.288C16.5 18.288 16.641 18.312 16.779 18.36L19.158 19.2075C19.227 19.2315 19.2975 19.2435 19.3665 19.2435C19.539 19.2435 19.707 19.1715 19.827 19.0395C20.823 17.9415 21.5775 16.647 22.035 15.2355C22.113 14.997 22.038 14.736 21.846 14.574L21.8475 14.5725ZM19.092 17.589L17.2815 16.944C16.9845 16.839 16.6755 16.785 16.362 16.785C15.2085 16.785 14.1705 17.514 13.782 18.5985C13.731 18.738 13.6935 18.882 13.6665 19.029L13.3215 20.9055C12.8865 20.9685 12.444 21 12.0015 21C11.559 21 11.1165 20.9685 10.68 20.904L10.3365 19.0275C10.098 17.727 8.96552 16.7835 7.64252 16.7835C7.48052 16.7835 7.31552 16.7985 7.14902 16.8285C7.00352 16.8555 6.86102 16.893 6.72002 16.9425L4.90952 17.5875C4.35752 16.896 3.91652 16.1385 3.59102 15.321L5.05202 14.0865C5.61152 13.614 5.95202 12.951 6.01202 12.222C6.07202 11.493 5.84252 10.785 5.36702 10.227C5.27102 10.1145 5.16452 10.008 5.05202 9.912L3.59102 8.6775C3.91652 7.86 4.35752 7.101 4.90952 6.411L6.72002 7.056C7.01702 7.161 7.32602 7.215 7.64102 7.215C8.79452 7.215 9.83252 6.486 10.221 5.4015C10.272 5.2605 10.3095 5.1165 10.3365 4.971L10.68 3.0945C11.1165 3.0315 11.559 2.9985 12.0015 2.9985C12.444 2.9985 12.8865 3.03 13.3215 3.093L13.665 4.9695C13.9035 6.27 15.036 7.2135 16.359 7.2135C16.521 7.2135 16.686 7.1985 16.851 7.1685C16.9965 7.1415 17.1405 7.104 17.2815 7.0545L19.092 6.4095C19.644 7.0995 20.085 7.8585 20.4105 8.676L18.951 9.9105C18.3915 10.383 18.0495 11.046 17.991 11.775C17.931 12.504 18.1605 13.2135 18.636 13.77C18.7335 13.884 18.8385 13.989 18.9525 14.085L20.4135 15.3195C20.088 16.137 19.647 16.896 19.095 17.586L19.092 17.589Z";
  // Path from microsoft/vscode-codicons (copy), (c) Microsoft Corporation, CC BY 4.0.
  const COPY = "M3 5V12.73C2.4 12.38 2 11.74 2 11V5C2 2.79 3.79 1 6 1H9C9.74 1 10.38 1.4 10.73 2H6C4.35 2 3 3.35 3 5ZM11 15H6C4.897 15 4 14.103 4 13V5C4 3.897 4.897 3 6 3H11C12.103 3 13 3.897 13 5V13C13 14.103 12.103 15 11 15ZM12 5C12 4.448 11.552 4 11 4H6C5.448 4 5 4.448 5 5V13C5 13.552 5.448 14 6 14H11C11.552 14 12 13.552 12 13V5Z";
  // Paths from microsoft/vscode-codicons at 07e1e11163078a39a6bc74db97f3981394e0bd8e (question, play, check; the tag 0.0.46 is not published), (c) Microsoft Corporation, CC BY 4.0.
  const QUESTION = "M8 11C8.41421 11 8.75 11.3358 8.75 11.75C8.75 12.1642 8.41421 12.5 8 12.5C7.58579 12.5 7.25 12.1642 7.25 11.75C7.25 11.3358 7.58579 11 8 11ZM8 4C9.262 4 10.25 4.988 10.25 6.25C10.25 7.333 9.68352 7.89852 9.22852 8.35352C8.82052 8.76052 8.5 9.082 8.5 9.75C8.5 10.026 8.276 10.25 8 10.25C7.724 10.25 7.5 10.026 7.5 9.75C7.5 8.667 8.06648 8.10148 8.52148 7.64648C8.92948 7.23948 9.25 6.918 9.25 6.25C9.25 5.538 8.712 5 8 5C7.288 5 6.75 5.538 6.75 6.25C6.75 6.526 6.526 6.75 6.25 6.75C5.974 6.75 5.75 6.526 5.75 6.25C5.75 4.988 6.738 4 8 4ZM8 1C11.86 1 15 4.14 15 8C15 11.86 11.86 15 8 15C4.14 15 1 11.86 1 8C1 4.14 4.14 1 8 1ZM8 2C4.691 2 2 4.691 2 8C2 11.309 4.691 14 8 14C11.309 14 14 11.309 14 8C14 4.691 11.309 2 8 2Z";
  const PLAY = "M4.74514 3.06414C4.41183 2.87665 4 3.11751 4 3.49993V12.5002C4 12.8826 4.41182 13.1235 4.74512 12.936L12.7454 8.43601C13.0852 8.24486 13.0852 7.75559 12.7454 7.56443L4.74514 3.06414ZM3 3.49993C3 2.35268 4.2355 1.63011 5.23541 2.19257L13.2357 6.69286C14.2551 7.26633 14.2551 8.73415 13.2356 9.30759L5.23537 13.8076C4.23546 14.37 3 13.6474 3 12.5002V3.49993Z";
  const CHECK = "M13.6572 3.13573C13.8583 2.9465 14.175 2.95614 14.3643 3.15722C14.5535 3.35831 14.5438 3.675 14.3428 3.86425L5.84277 11.8642C5.64597 12.0494 5.33756 12.0446 5.14648 11.8535L1.64648 8.35351C1.45121 8.15824 1.45121 7.84174 1.64648 7.64647C1.84174 7.45121 2.15825 7.45121 2.35351 7.64647L5.50976 10.8027L13.6572 3.13573Z";
  // Path from microsoft/vscode-codicons at 07e1e11163078a39a6bc74db97f3981394e0bd8e (terminal), (c) Microsoft Corporation, CC BY 4.0; drawn on 24 by 24.
  const TERMINAL = "M18.75 1.5H5.25C3.1815 1.5 1.5 3.183 1.5 5.25V18.75C1.5 20.8185 3.1815 22.5 5.25 22.5H18.75C20.8185 22.5 22.5 20.8185 22.5 18.75V5.25C22.5 3.183 20.8185 1.5 18.75 1.5ZM21 18.75C21 19.9905 19.9905 21 18.75 21H5.25C4.0095 21 3 19.9905 3 18.75V5.25C3 4.0095 4.0095 3 5.25 3H18.75C19.9905 3 21 4.0095 21 5.25V18.75ZM10.281 13.281L5.781 17.781C5.634 17.928 5.442 18 5.25 18C5.058 18 4.866 17.9265 4.719 17.781C4.4265 17.4885 4.4265 17.013 4.719 16.7205L8.688 12.7515L4.719 8.7825C4.4265 8.49 4.4265 8.0145 4.719 7.722C5.0115 7.4295 5.487 7.4295 5.7795 7.722L10.2795 12.222C10.572 12.5145 10.572 12.99 10.2795 13.2825L10.281 13.281ZM19.5 17.25C19.5 17.664 19.164 18 18.75 18H11.25C10.836 18 10.5 17.664 10.5 17.25C10.5 16.836 10.836 16.5 11.25 16.5H18.75C19.164 16.5 19.5 16.836 19.5 17.25Z";
  // Path from microsoft/vscode-codicons at 07e1e11163078a39a6bc74db97f3981394e0bd8e (go-to-file), (c) Microsoft Corporation, CC BY 4.0.
  const GO_TO_FILE = [
    { evenodd: true, d: "M8.58594 1.00098C8.98394 1.00098 9.36646 1.15943 9.64746 1.44043L12.5605 4.35352C12.8415 4.63552 13.001 5.01704 13.001 5.41504V13.001C13.001 14.106 12.106 15.001 11.001 15.001H5.00098C3.89599 15.001 3.00098 14.106 3.00098 13.001V6.00098H4.00098V13.001C4.00098 13.553 4.44899 14.001 5.00098 14.001H11.001C11.553 14.001 12.001 13.553 12.001 13.001V6.00098H9.50098C8.67299 6.00096 8.00098 5.32897 8.00098 4.50098V2.00098C7.99198 1.97699 7.98265 1.9527 7.97266 1.92871C7.89674 1.74704 7.78717 1.5812 7.64746 1.44238L7.20605 1.00098H8.58594ZM9 4.5C9 4.776 9.224 5 9.5 5H11.793L9 2.20703V4.5Z" },
    "M4.5 0C4.63299 0 4.75952 0.0534683 4.85352 0.147461L6.85352 2.14746C6.90042 2.19336 6.93789 2.24775 6.96289 2.30859C6.98789 2.36959 7.00097 2.43498 7.00098 2.50098C7.00098 2.56698 6.98789 2.63236 6.96289 2.69336C6.93789 2.75323 6.90043 2.80956 6.85352 2.85547L4.85352 4.85547C4.75956 4.94917 4.63278 5.00195 4.5 5.00195C4.36722 5.00195 4.24044 4.94917 4.14648 4.85547C4.05248 4.76147 3.99902 4.63398 3.99902 4.50098C3.99903 4.36799 4.05249 4.24146 4.14648 4.14746L5.29297 3.00098H2.5C2.10201 3.00098 1.72045 3.15944 1.43945 3.44043C1.15846 3.72242 1.00001 4.10298 1 4.50098V5.50098C1 5.63398 0.947516 5.76147 0.853516 5.85547C0.759563 5.94817 0.632774 6.00098 0.5 6.00098C0.367225 6.00098 0.240437 5.94917 0.146484 5.85547C0.0534844 5.76147 0 5.63398 0 5.50098V4.50098C6.17892e-06 3.83799 0.263427 3.20239 0.732422 2.7334C1.20142 2.26441 1.83701 2.00098 2.5 2.00098H5.29297L4.14648 0.855469C4.05248 0.761469 3.99902 0.633977 3.99902 0.500977C3.99903 0.367985 4.05249 0.241455 4.14648 0.147461C4.24048 0.0534683 4.36701 0 4.5 0Z",
  ];
  // What a card says where its round runs outside this window (#140): never where, as the extension cannot know.
  const ELSEWHERE = "runs in another terminal";
  function codicon(path, size = 16) {
    const svg = svgOf(path);
    svg.setAttribute("viewBox", "0 0 " + size + " " + size);
    svg.setAttribute("class", "codicon");
    return svg;
  }

  // VS Code's codicon copy, always shown, is the button, as in VS Code's hovers: a click on it, or Enter or Space, sends
  // the message (#67, #106). The message says what the page shows, and the extension copies from its last reading.
  function copyButton(name, title, number, key, message) {
    const button = el("span", "copy");
    button.setAttribute("role", "button");
    button.setAttribute("aria-label", name);
    button.title = title;
    button.tabIndex = 0;
    button.append(codicon(COPY));
    const copy = (e) => { e.preventDefault(); e.stopPropagation(); vscode.postMessage(message); };
    button.onclick = copy;
    button.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") copy(e); };
    mark(button, number, key);
    return button;
  }

  // The fold-out of a row (#61): what wb status gives of the job, and Next, the command of its action, as text.
  function fillFoldOut(box, r) {
    const d = r.foldOut;
    const head = el("div", "head");
    if (r.badge) {
      const badge = el("span", "badge" + (r.badge === "**" ? " bad" : ""));
      badge.append(el("span", "glyph", r.badge));
      head.append(badge);
    }
    head.append(el("span", "quiet", d.meaning));
    box.append(head);
    const part = (pairs) => {
      const dl = el("dl");
      for (const [name, value] of pairs) {
        if (value === null || value === undefined || value === "") continue;
        const dd = el("dd");
        if (typeof value === "string") dd.textContent = value; else if (Array.isArray(value)) dd.append(...value); else dd.append(value);
        dl.append(el("dt", "", name), dd);
      }
      if (dl.childElementCount > 0) box.append(dl);
    };
    // The plan as wb's commands take it, and right after it the icon that copies the whole of it (#103): the page names the
    // row and what it shows.
    const plan = el("span", "unit");
    const short = el("code", "part", d.plan);
    cutTitle(short, d.plan);
    plan.append(short, copyButton("Copy plan", "Copy plan", r.number, "copy", { type: "copy", number: r.number, shown: d.plan }));
    // The jobs by their count, as wb gives a job no name: their hashes are only in the hover, as a hash here would be taken
    // for the plan's (#103).
    let jobs = null;
    if (d.jobs.length > 0) {
      jobs = el("span", "part", d.jobs.length + (d.jobs.length === 1 ? " job" : " jobs"));
      jobs.title = d.jobs.join(", ");
    }
    let branch = null;
    if (d.branch) {
      const name = el("span", "part");
      name.append(svgOf(BRANCH), document.createTextNode(d.branch));
      cutTitle(name, d.branch);
      branch = parts([name, d.unpushed + " not pushed"]);
    }
    part([["Plan", plan], ["Stage", d.stage], ["Rounds", d.rounds ? parts(d.rounds, ",") : null], ["Branch", branch], ["Jobs", jobs]]);
    let next = null;
    if (d.next) {
      // Text, to read: the step is started by the icon on the row, its one control (#106). The copy icon is one unit with
      // the last word, so that it never starts a line.
      next = el("span", "next");
      const all = words(d.next);
      const unit = el("span", "unit");
      unit.append(all.pop(), copyButton("Copy command", "Copy command", r.number, "copy command", { type: "copyCommand", number: r.number, shown: d.next }));
      next.append(...all, unit);
    }
    part([["Last session", d.last ? parts(d.last) : null], ["Next", next]]);
  }
  // Text cut with an ellipsis shows whole on hover; text that fits has no tooltip (#67).
  function cutTitle(e, whole) {
    e.onmouseenter = () => { e.title = e.scrollWidth > e.clientWidth ? whole : ""; };
  }
  // A value of parts, as "planner round 4 \u00B7 claude-opus-5-5 \u00B7 12-03 06:34", breaks only between its parts
  // (#67): each part is one unit, cut with an ellipsis where it is wider than the column. The dot, or the comma, is held
  // in one unit with the part before it, so that a line never starts with it, even after a part cut short.
  function parts(list, sep = "\u00A0\u00B7") {
    const out = [];
    list.forEach((p, i) => {
      let e = p;
      if (typeof p === "string") { e = el("span", "part", p); cutTitle(e, p); }
      if (i === list.length - 1) { out.push(e); return; }
      const unit = el("span", "unit");
      unit.append(e, el("span", "dot", sep));
      out.push(unit, document.createTextNode(" "));
    });
    return out;
  }
  // A command breaks only between its words (#67): each word is one part, and the line may break at the space between.
  function words(text) {
    const out = [];
    text.split(" ").forEach((w, i) => {
      if (i > 0) out.push(document.createTextNode(" "));
      const e = el("span", "part", w);
      cutTitle(e, w);
      out.push(e);
    });
    return out;
  }
  function foldOut(r, cls) {
    const box = el("div", cls);
    fillFoldOut(box, r);
    return box;
  }
  function toggle(number) {
    if (open.has(number)) open.delete(number); else open.add(number);
    keepState();
    render();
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
  // The ▾ of a card's ▶ (#114): it asks the extension for the roles when it opens, and only then; the extension runs
  // wb start <plan> -n --format json and posts the items back. That may take many seconds, so the menu opens at the
  // click with a line that wb is asked; the items take its place, or a line that says why there are none (#130).
  const ASKING = "Asking wb\u2026";
  let rolesFor = null, roleItems = null, roleLine = null;
  // Where the page was scrolled when the menu was placed.
  let rolesAt = 0;
  // The control whose menu it is: a card's ▾, or the single ▶ of a card that waits for a person (#157).
  const rolesButtonOf = (number) => [...list.querySelectorAll(".roles, .opens")].find((b) => b.dataset.number === number);
  const roleMenuEl = el("div", "rolemenu");
  roleMenuEl.setAttribute("role", "menu");
  roleMenuEl.hidden = true;
  function closeRoles(refocus) {
    // The rows are not drawn again: a click that closes the menu goes on to its own control (#130).
    const back = rolesFor === null ? undefined : rolesButtonOf(rolesFor);
    rolesFor = null;
    roleItems = null;
    roleLine = null;
    drawRoles(null);
    if (back) back.setAttribute("aria-expanded", "false");
    if (refocus && back) back.focus();
  }
  // As VS Code's menus: Up and Down move over every item, a greyed one too, round the ends; Home and End go to the
  // first and the last; Enter or Space picks the focused item where it can be picked; Escape and Tab close the menu.
  roleMenuEl.onkeydown = (e) => {
    const items = [...roleMenuEl.querySelectorAll("button")];
    const at = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = items[(at + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length];
      if (next) next.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const next = e.key === "Home" ? items[0] : items[items.length - 1];
      if (next) next.focus();
    } else if (e.key === "Enter" || e.key === " ") {
      // Picked here, not by the button's own click, so that a greyed item does nothing by every key.
      e.preventDefault();
      e.stopPropagation();
      if (at >= 0) pickRole(items[at]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeRoles(true);
    } else if (e.key === "Tab") {
      closeRoles(false);
    }
  };
  // Escape closes the ▾'s menu in every state, also while wb is asked, and gives the focus back to the ▾ (the review of
  // PR #116, f2); Tab from the ▾ closes it too, and goes on. The menu's own keys stop Escape before it comes here.
  document.addEventListener("keydown", (e) => { if (rolesFor !== null && e.key === "Escape" && e.target !== input) { e.preventDefault(); closeRoles(true); } });
  document.addEventListener("keydown", (e) => { if (rolesFor !== null && e.key === "Tab") closeRoles(false); });
  // Heard on its way down, since the row's controls stop their clicks; a ▾ opens and closes by its own click.
  document.addEventListener("click", (e) => { if (rolesFor !== null && !roleMenuEl.contains(e.target) && !e.target.closest(".roles, .opens")) closeRoles(false); }, true);
  // As VS Code's menus, it closes when the person goes to another part of the window, whatever it shows, so that roles
  // that come late never take the keyboard; a ▾ opened again waits for the same dry run (the review of PR #131, f1).
  window.addEventListener("blur", () => { if (rolesFor !== null) closeRoles(false); });
  // And when what is under it scrolls (the review of PR #131, f2). A redraw puts the page's scroll back where it was,
  // and the menu's own scroll leaves the page's alone: neither moves the ▾ from its menu.
  window.addEventListener("scroll", () => {
    const scroller = document.scrollingElement;
    if (rolesFor !== null && scroller && scroller.scrollTop !== rolesAt) closeRoles(false);
  }, true);
  // The ▾ of a card opens its menu, or closes it where it is open; so does the ▶ of a card that waits for a person (#157),
  // or whose answer is in (#158).
  function toggleRoles(number) {
    if (rolesFor === number) { closeRoles(false); return; }
    rolesFor = number;
    roleItems = null;
    roleLine = ASKING;
    render();
    // The focus is on the control clicked, as after a click in VS Code, so that the keys reach the menu's line.
    const again = rolesButtonOf(number);
    if (again) again.focus({ preventScroll: true });
    vscode.postMessage({ type: "roles", number });
  }
  // A role is picked only where wb would start it: a greyed item does nothing, and the menu stays open, as VS Code's.
  function pickRole(b) {
    const item = roleItems && roleItems.find((i) => i.role === b.dataset.role);
    if (!item || item.refused) return;
    const number = rolesFor;
    closeRoles(false);
    vscode.postMessage({ type: "start", number, role: item.role });
  }
  function drawRoles(button) {
    // A reading while the menu is open draws it again: the item that had the focus has it after (the review of PR #116, f3).
    const active = document.activeElement;
    const had = active && roleMenuEl.contains(active) && active.dataset ? active.dataset.role : undefined;
    roleMenuEl.replaceChildren();
    if (!button) { roleMenuEl.hidden = true; return; }
    // A menu holds items: while there are none, it is read as a status.
    roleMenuEl.setAttribute("role", roleItems ? "menu" : "status");
    if (roleItems) roleMenuEl.setAttribute("aria-label", "Roles to start"); else roleMenuEl.removeAttribute("aria-label");
    if (!roleItems) roleMenuEl.append(el("div", "asked", roleLine));
    (roleItems || []).forEach((item, i) => {
      const b = el("button", [item.next ? "next" : "", item.refused ? "refused" : ""].filter((c) => c).join(" "));
      b.setAttribute("role", "menuitem");
      b.dataset.role = item.role;
      b.tabIndex = -1;
      b.setAttribute("aria-label", item.label + (item.next ? ", next" : ""));
      b.append(el("span", "", item.label));
      if (item.next) b.append(el("span", "mark", "next"));
      if (item.refused) {
        // Greyed, with wb's words under its name (#130), as its hover and as its description, read where the item is
        // reached: wb would not start it now. Not disabled, which would take it out of the keys, as VS Code's menus keep a greyed item.
        b.setAttribute("aria-disabled", "true");
        b.title = item.refused;
        const why = el("span", "why", item.refused);
        why.id = "role-why-" + i;
        b.append(why);
        b.setAttribute("aria-describedby", why.id);
      } else {
        b.title = item.command;
      }
      b.onclick = (e) => { e.stopPropagation(); pickRole(b); };
      roleMenuEl.append(b);
    });
    roleMenuEl.hidden = false;
    if (had !== undefined) {
      const again = [...roleMenuEl.querySelectorAll("button")].find((b) => b.dataset.role === had);
      if (again) again.focus();
    }
  }
  // Placed once the page's scroll is back where it was, or the menu would stand where the ▾ was while it was drawn.
  function placeRoles() {
    const button = rolesFor === null ? undefined : rolesButtonOf(rolesFor);
    if (!button || roleMenuEl.hidden) return;
    const scroller = document.scrollingElement;
    rolesAt = scroller ? scroller.scrollTop : 0;
    // Under the ▾, its right edge with the ▾'s, as VS Code opens a split button's menu; above it where it does not fit.
    // Where it fits neither way, as with many reasons, it stays within the page, and scrolls past the page's height.
    const at = button.getBoundingClientRect();
    // Measured from the left, as the room of the page's scrollbar is at the right.
    roleMenuEl.style.left = "0px";
    roleMenuEl.style.maxWidth = Math.min(360, at.right - 8) + "px";
    roleMenuEl.style.left = Math.max(8, at.right - roleMenuEl.getBoundingClientRect().width) + "px";
    const high = roleMenuEl.offsetHeight;
    const under = at.bottom + 2, over = at.top - 2 - high;
    const y = under + high <= window.innerHeight ? under : over >= 0 ? over : Math.max(8, window.innerHeight - high - 8);
    roleMenuEl.style.top = y + "px";
  }
  const search = el("div", "search");
  search.append(input, clear, funnel);
  const list = el("div", "list");
  list.tabIndex = 0;
  // A tree, as VS Code's Explorer: the group headers are its items of level 1 and the rows of level 2, and a row's item
  // says whether it is folded out. The focus stays on the tree, which names the selected row as its active one (#61).
  list.setAttribute("role", "tree");
  list.setAttribute("aria-label", "Plans");
  // The arrow keys move the selection, as in VS Code's own lists; Right or Enter folds the selected row out, Left folds
  // it in, as VS Code's trees (#61).
  list.onkeydown = (e) => {
    if (e.target !== list) return;
    // Escape clears the selection, as VS Code's lists do; the arrows then start again from the first row.
    if (e.key === "Escape" && selected !== null) { e.preventDefault(); clearSelection(); return; }
    if ((e.key === "ArrowRight" || e.key === "Enter") && selected !== null) {
      e.preventDefault();
      if (!open.has(selected)) { open.add(selected); keepState(); render(); }
      return;
    }
    if (e.key === "ArrowLeft" && selected !== null) {
      e.preventDefault();
      if (open.has(selected)) { open.delete(selected); keepState(); render(); }
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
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
  // Shift+F10 or the Menu key, with a row selected, opens the same menu as the row's gear, as VS Code's lists do.
  list.oncontextmenu = (e) => {
    if (e.target !== list || selected === null) return;
    const gear = list.querySelector(".row.selected .gear");
    if (!gear) return;
    e.preventDefault();
    e.stopPropagation();
    openMenu(gear);
  };
  // As the Extensions view's gear: VS Code's menu of the row opens under it, from the row's data-vscode-context.
  function openMenu(gear) {
    const at = gear.getBoundingClientRect();
    gear.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: at.left, clientY: at.bottom }));
  }
  root.append(top, search, list, roleMenuEl);
  // A click on the empty area, not on a row, a group header or a control, clears the selection, as the Explorer does.
  // The selection is never kept in the webview's state, so nothing of it survives a clear.
  function clearSelection() { if (selected === null) return; selected = null; render(); }
  document.addEventListener("click", (e) => { if (!e.target.closest(".row, .fold, .out, .search, button, input, a")) clearSelection(); });

  // While wb's lines come, the rows are drawn again for each (#64): the control that had the focus, and the scroll, are
  // put back on the same row's control, so that the list does not jump. A control kept so carries data-keep.
  let keep = null, refocus = null;
  function mark(e, number, key) {
    e.dataset.keep = key;
    if (keep && keep.number === number && keep.key === key) refocus = e;
  }
  function render() {
    const active = document.activeElement;
    const activeRow = active && active.dataset && active.dataset.keep && active.closest ? active.closest(".row") : null;
    keep = activeRow ? { number: activeRow.dataset.number, key: active.dataset.keep } : null;
    refocus = null;
    const scroller = document.scrollingElement;
    const scrolled = scroller ? scroller.scrollTop : 0;
    draw();
    keep = null;
    if (refocus) refocus.focus();
    refocus = null;
    if (scroller) scroller.scrollTop = scrolled;
    placeRoles();
  }

  function draw() {
    let rolesButton = null;
    top.replaceChildren();
    list.replaceChildren();
    if (selected === null) list.removeAttribute("aria-activedescendant"); else list.setAttribute("aria-activedescendant", "row-" + selected);
    search.hidden = !data || data.state === "cannot-read";
    if (search.hidden) menuOpen = false;
    clear.disabled = text === "";
    funnel.classList.toggle("on", kind !== null);
    funnel.setAttribute("aria-expanded", String(menuOpen));
    menu.remove();
    menu.replaceChildren();
    if (!data || data.state === "cannot-read") { rolesFor = null; roleItems = null; drawRoles(null); }
    if (!data) { top.append(el("p", "line", "Reading wb status.")); return; }
    if (data.state === "cannot-read") { top.append(el("p", "line", data.line)); return; }
    // The last reading, shown at once while a new read runs, says its age quietly; it goes when the read ends (#64).
    if (data.readAt) {
      const age = el("p", "read", agoOf(Date.now() / 1000 - data.readAt));
      age.dataset.at = String(data.readAt);
      top.append(age);
    }
    const panel = data.panel;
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
      head.setAttribute("role", "treeitem");
      head.setAttribute("aria-level", "1");
      head.setAttribute("aria-expanded", String(!folded.has(g.key)));
      head.append(el("span", "chev", folded.has(g.key) ? "\u203A" : "\u2304"), el("span", "", g.title), el("span", "tally", String(rows.length)));
      head.onclick = () => {
        if (folded.has(g.key)) folded.delete(g.key); else folded.add(g.key);
        keepState();
        render();
        const again = [...list.querySelectorAll(".fold")].find((b) => b.dataset.key === g.key);
        if (again) again.focus();
      };
      head.dataset.key = g.key;
      list.append(head);
      if (folded.has(g.key)) continue;
      for (const r of rows) {
        const isOpen = open.has(r.number);
        const row = el("div", "row" + (isOpen ? " open" : "") + (selected === r.number ? " selected" : ""));
        row.dataset.number = r.number;
        // VS Code's own menu of the row, on a right click or the gear: it holds the row's commands (#61).
        // A done card offers no action, Add a job… included (#126): its menu reads done.
        row.dataset.vscodeContext = JSON.stringify({ webviewSection: "job", job: r.number, action: r.action ? r.action.kind : "", done: r.category === "done", preventDefaultContextMenuItems: true });
        row.id = "row-" + r.number;
        row.setAttribute("role", "treeitem");
        row.setAttribute("aria-level", "2");
        row.setAttribute("aria-selected", String(selected === r.number));
        // The letters of wb status -s are read with the name, as the icon is not.
        row.setAttribute("aria-label", [r.title + ", " + r.foldOut.letters, r.said, r.terminal === "elsewhere" ? ELSEWHERE : null, r.stage].filter((x) => x).join(", "));
        row.setAttribute("aria-expanded", String(isOpen));
        // A click selects this row alone, drawn solid; opening it in the editor is the job's page (#2).
        // The extension brings the job's terminal forward, as the Explorer brings a file's editor forward (#85).
        row.onclick = () => { selected = r.number; render(); list.focus(); vscode.postMessage({ type: "select", number: r.number }); };
        const state = el("span", "state" + (r.tone ? " " + r.tone : ""));
        const stateIcon = codicon(ICONS[r.icon] || ICONS.other);
        // VS Code's sync~spin: the icon of a session that runs turns, unless the person asks for reduced motion.
        if (r.icon === "running") stateIcon.setAttribute("class", "codicon spin");
        state.append(stateIcon);
        // The count of open questions, a badge on the icon's corner; "99+" above 99, the whole count in its name.
        if (r.questions !== null && r.questions !== undefined) {
          const count = el("span", "count", r.questions > 99 ? "99+" : String(r.questions));
          count.setAttribute("role", "img");
          count.setAttribute("aria-label", r.questions + (r.questions === 1 ? " question open" : " questions open"));
          state.append(count);
        }
        row.append(state);
        const body = el("div", "body");
        // Line 1: the name in bold, and on the right, quiet, how long it has waited or run.
        const line1 = el("div", "line1");
        const title = el("span", "title", r.title);
        cutTitle(title, r.title);
        line1.append(title);
        if (r.waited) {
          const age = el("span", "age");
          const w = el("span", "waited", r.waited);
          if (r.since !== null) w.dataset.since = String(r.since);
          age.append(svgOf(CLOCK), w);
          line1.append(age);
        }
        // The fold-out icon: only a click on it folds the row out or in; a click on the row selects it.
        const chevron = el("button", "chevron");
        chevron.setAttribute("aria-label", (isOpen ? "Fold in " : "Fold out ") + r.title);
        chevron.title = isOpen ? "Fold in" : "Fold out";
        chevron.setAttribute("aria-expanded", String(isOpen));
        chevron.append(codicon(isOpen ? CHEVRON_UP : CHEVRON_DOWN));
        chevron.onclick = (e) => { e.stopPropagation(); toggle(r.number); };
        mark(chevron, r.number, "chevron");
        line1.append(chevron);
        body.append(line1);
        // Line 2: what it waits for, in plain words, cut with an ellipsis; whole on hover (#103).
        const says = el("div", "says", r.says);
        cutTitle(says, r.says);
        body.append(says);
        // Line 3, quiet: the stage alone, so that it is not cut; the branch is in the details (#155). On the right the
        // person's action and the gear.
        const line3 = el("div", "line3");
        const where = el("span", "where");
        if (r.stage) {
          // The stage word alone takes the row's green, where the plan is accepted and ready to go on (#150).
          const stage = el("span", "");
          stage.append(el("span", "stage" + (r.tone === "ready" ? " ready" : ""), r.stage));
          where.append(stage);
        }
        line3.append(where);
        // The plan's terminal in this window (#140), before the action, so that the icons always shown stay in place as
        // it shows. Where its round runs outside this window, words stand in its place.
        if (r.terminal === "here") {
          const tab = el("button", "terminal tab");
          tab.setAttribute("aria-label", "Show terminal");
          tab.title = "Show terminal";
          tab.append(codicon(TERMINAL, 24));
          tab.onclick = (e) => { e.stopPropagation(); vscode.postMessage({ type: "terminal", number: r.number }); };
          mark(tab, r.number, "terminal");
          line3.append(tab);
        } else if (r.terminal === "elsewhere") {
          const words = el("span", "elsewhere", ELSEWHERE);
          cutTitle(words, ELSEWHERE);
          line3.append(words);
        }
        if (r.action) {
          // The action is an icon, drawn as the gear and always shown; its name is the action in words (#75), and its tooltip the step and its command (#106).
          const kind = r.action.kind;
          // A session that is done: its terminal comes forward, where the person exits it (#104).
          const session = kind === "session";
          // A card that waits for a person: wb names no role to start, so its ▶ only opens the menu of roles. With nothing
          // to split, it is a single dropdown button, as VS Code's, with no ▾ (#157; the first look at PR #160, f5).
          const choose = kind === "roles";
          const play = kind === "start" || choose;
          const name = session ? "Show session" : kind === "answer" ? r.chip.text : kind === "start" ? "Start " + r.action.role : choose ? "Choose a role to start" : "Accept";
          const cls = session ? "terminal" : kind === "answer" ? "question" : play ? "play" : "check";
          const b = el("button", cls + (choose ? " opens" : ""));
          b.setAttribute("aria-label", name);
          b.title = r.step;
          b.append(session ? codicon(TERMINAL, 24) : codicon(kind === "answer" ? QUESTION : play ? PLAY : CHECK));
          if (choose) {
            b.dataset.number = r.number;
            b.setAttribute("aria-haspopup", "menu");
            b.setAttribute("aria-expanded", String(rolesFor === r.number));
            b.onclick = (e) => { e.stopPropagation(); toggleRoles(r.number); };
          } else {
            b.onclick = (e) => { e.stopPropagation(); vscode.postMessage({ type: "act", number: r.number }); };
          }
          mark(b, r.number, "act");
          line3.append(b);
          if (choose && rolesFor === r.number) rolesButton = b;
          if (kind === "start") {
            // The ▾ of the split button: every role wb would start now, asked of wb when it opens (#114).
            const more = el("button", "roles");
            more.dataset.number = r.number;
            more.setAttribute("aria-label", "Start another role of " + r.title);
            more.title = "Start another role";
            more.setAttribute("aria-haspopup", "menu");
            more.setAttribute("aria-expanded", String(rolesFor === r.number));
            more.append(codicon(CHEVRON_DOWN));
            more.onclick = (e) => { e.stopPropagation(); toggleRoles(r.number); };
            mark(more, r.number, "roles");
            line3.append(more);
            if (rolesFor === r.number) rolesButton = more;
          }
        }
        // Show the plan (#149): what wb plan show prints, in a read-only tab; beside the gear on every card, always shown.
        const show = el("button", "show");
        show.setAttribute("aria-label", "Show the plan");
        show.title = "Show the plan";
        show.append(codicon(GO_TO_FILE));
        show.onclick = (e) => { e.stopPropagation(); vscode.postMessage({ type: "showPlan", number: r.number }); };
        mark(show, r.number, "show");
        line3.append(show);
        const gear = el("button", "gear");
        gear.setAttribute("aria-label", "Manage " + r.title);
        gear.title = "Manage";
        gear.setAttribute("aria-haspopup", "menu");
        gear.append(codicon(GEAR, 24));
        gear.onclick = (e) => { e.stopPropagation(); openMenu(gear); };
        mark(gear, r.number, "gear");
        line3.append(gear);
        body.append(line3);
        row.append(body);
        // Folded out by its icon: in place, under the row, as one block with it, and the rows below move down.
        if (isOpen) row.append(foldOut(r, "out inplace"));
        list.append(row);
      }
    }
    // The ▾ open is no longer drawn (its row went, or was filtered out or folded): its menu closes.
    if (rolesFor !== null && !rolesButton) { rolesFor = null; roleItems = null; }
    drawRoles(rolesButton);
  }

  // The groups of the panel, taken from GROUPS of model.ts: Collapse All folds each, even one not shown yet (#54).
  function keepState() { vscode.setState({ folded: [...folded], open: [...open] }); }
  const GROUP_KEYS = ${JSON.stringify(GROUP_KEYS)};
  window.addEventListener("message", (e) => {
    if (e.data && e.data.type === "fold") {
      if (e.data.all === "collapse") { for (const key of GROUP_KEYS) folded.add(key); } else if (e.data.all === "expand") { folded.clear(); }
      keepState();
      render();
      return;
    }
    // A count of the status bar filters the panel, as its pill did; again, it clears the filter (#61).
    if (e.data && e.data.type === "filter") {
      kind = kind === e.data.kind ? null : e.data.kind;
      render();
      return;
    }
    // Choose a role to start… of the gear's menu (#158): the menu opens at the card's ▶, as its click opens it, where the card has one.
    if (e.data && e.data.type === "openRoles") {
      if (rolesFor !== e.data.number && [...list.querySelectorAll(".opens")].some((b) => b.dataset.number === e.data.number)) toggleRoles(e.data.number);
      return;
    }
    // The roles of the ▾ that is open, from wb's dry run (#114); an answer for another plan, or none open, draws nothing.
    if (e.data && e.data.type === "roles") {
      if (rolesFor === null || e.data.number !== rolesFor) return;
      // No role to draw: the menu stays open and says why, never nothing (#130).
      if (!Array.isArray(e.data.items) || e.data.items.length === 0) {
        roleItems = null;
        roleLine = e.data.line || ${JSON.stringify(NO_ROLE)};
        render();
        return;
      }
      // The keyboard goes to the roles only from the ▾, or where a redraw lost it to the body, and only in a window
      // that has it: never from where the person went on to (the review of PR #131, f1).
      const at = document.activeElement;
      const waits = document.hasFocus() && (!at || at === document.body || at === rolesButtonOf(rolesFor));
      roleItems = e.data.items;
      render();
      const first = roleMenuEl.querySelector("button");
      if (first && waits) first.focus();
      return;
    }
    // A Start selects its job's row (#85): the focus stays where it is, and it is no reading.
    if (e.data && e.data.type === "select") {
      if (typeof e.data.number === "string") { selected = e.data.number; render(); }
      return;
    }
    data = e.data;
    // A row that is no longer read is no longer kept folded out.
    if (data && data.state === "shown") {
      const shown = new Set(data.panel.groups.flatMap((g) => g.rows.map((r) => r.number)));
      for (const n of [...open]) { if (!shown.has(n)) open.delete(n); }
      keepState();
    }
    render();
  });
  render();
  vscode.postMessage({ type: "ready" });
})();
</script></body></html>`;
}
