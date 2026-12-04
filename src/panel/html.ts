import { randomBytes } from "node:crypto";
import { agoOf } from "./last";
import { formatWait, GROUP_KEYS, peekTop } from "./model";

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
  .row { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 0 10px; padding: 6px 6px 6px 8px; cursor: pointer; }
  .row:hover { background: var(--vscode-list-hoverBackground); }
  .row.selected { background: var(--vscode-list-inactiveSelectionBackground); color: var(--vscode-list-inactiveSelectionForeground, var(--vscode-foreground)); }
  .list:focus-within .row.selected { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
  .list:focus .row.selected { outline: 1px solid var(--vscode-list-focusOutline, var(--vscode-focusBorder)); outline-offset: -1px; }
  .row .body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .row svg, .out svg { fill: none; stroke: currentColor; stroke-width: 1.2; stroke-linecap: round; stroke-linejoin: round; }
  svg.codicon { fill: currentColor; stroke: none; }
  .state { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 32px; align-self: stretch; }
  .state svg { width: 22px; height: 22px; }
  .state.needs { color: var(--vscode-editorWarning-foreground); }
  .state.unread { color: var(--vscode-errorForeground); }
  .line1 { display: flex; align-items: center; gap: 6px; }
  .title { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .age { flex: none; display: inline-flex; align-items: center; gap: 3px; font-size: 11px; opacity: .7; }
  .age svg, .line3 .where svg { width: 12px; height: 12px; flex: none; }
  .says { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .line3 { display: flex; align-items: center; gap: 6px; min-height: 20px; font-size: 11px; }
  .line3 .where { flex: 1; min-width: 0; display: inline-flex; align-items: center; gap: 3px; opacity: .7; overflow: hidden; white-space: nowrap; }
  .line3 .where span { overflow: hidden; text-overflow: ellipsis; }
  .gear { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 3px; background: transparent; color: var(--vscode-descriptionForeground); cursor: pointer; }
  .reply, .play, .check { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 3px; background: transparent; color: var(--vscode-descriptionForeground); cursor: pointer; }
  .chevron { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 18px; padding: 0; border: 0; border-radius: 3px; background: transparent; color: var(--vscode-descriptionForeground); cursor: pointer; }
  .row.selected .gear, .row.selected .reply, .row.selected .play, .row.selected .check, .row.selected .chevron { color: inherit; }
  .gear:hover, .reply:hover, .play:hover, .check:hover, .chevron:hover { background: var(--vscode-toolbar-hoverBackground); }
  .gear:focus-visible, .reply:focus-visible, .play:focus-visible, .check:focus-visible, .chevron:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .gear svg { width: 16px; height: 16px; }
  .reply svg, .play svg, .check svg { width: 16px; height: 16px; }
  .chevron svg { width: 16px; height: 16px; }
  .badge { flex: none; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; height: 16px; line-height: 16px; min-width: 22px; text-align: center; font-family: var(--vscode-editor-font-family); font-size: 11px; padding: 0 4px; border-radius: 3px; background: var(--vscode-textCodeBlock-background); color: inherit; }
  .badge.bad { background: transparent; color: var(--vscode-errorForeground); border: 1px solid var(--vscode-errorForeground); }
  .badge.bad .glyph { display: inline-block; transform: translateY(0.2em); }
  .out { font-size: 12px; cursor: default; }
  .out .head { display: flex; align-items: center; gap: 8px; padding: 4px 0 8px; }
  .out .quiet { opacity: .8; font-size: 11px; }
  .out dl { display: grid; grid-template-columns: minmax(84px, max-content) 1fr; gap: 3px 8px; margin: 0; padding: 8px 0; }
  .out.peek { box-sizing: border-box; position: absolute; z-index: 3; margin: 0; padding: 0 4px 0 26px; background: var(--vscode-editorHoverWidget-background); color: var(--vscode-editorHoverWidget-foreground); border: 1px solid var(--vscode-editorHoverWidget-border); border-radius: 3px; box-shadow: 0 2px 8px var(--vscode-widget-shadow, transparent); }
  .out.peek[hidden] { display: none; }
  .out.peek dl { border-top: 1px solid var(--vscode-editorHoverWidget-border); }
  .out.inplace { box-sizing: border-box; position: relative; flex-basis: calc(100% - 42px); margin-left: 42px; margin-top: 2px; background: none; border: 0; border-radius: 0; box-shadow: none; color: inherit; }
  .row.open { --guide: var(--vscode-widget-border, var(--vscode-sideBarSectionHeader-border, rgba(128, 128, 128, .35))); }
  .row.open:hover, .row.open.selected { --guide: var(--vscode-tree-indentGuidesStroke, var(--vscode-widget-border, var(--vscode-sideBarSectionHeader-border, rgba(128, 128, 128, .35)))); }
  .out.inplace::before { content: ""; position: absolute; left: -27px; top: 0; bottom: 1px; width: 1px; background: var(--guide); }
  .out.inplace::after { content: ""; position: absolute; left: -27px; right: 0; bottom: 0; height: 1px; background: var(--guide); }
  .row.open .state { position: relative; }
  .row.open .state::after { content: ""; position: absolute; left: calc(50% - 1px); top: calc(50% + 14px); bottom: -2px; width: 1px; background: var(--guide); }
  .out.inplace dl { border-top: 1px solid var(--vscode-widget-border, var(--vscode-sideBarSectionHeader-border, rgba(128, 128, 128, .35))); }
  .row.selected .out.inplace { color: var(--vscode-list-inactiveSelectionForeground, var(--vscode-foreground)); }
  .list:focus-within .row.selected .out.inplace { color: var(--vscode-list-activeSelectionForeground); }
  .row.selected .out.inplace code, .row.selected .out.inplace .badge { background: transparent; }
  .row.selected .out.inplace .next { color: inherit; text-decoration: underline; }
  .out dt { opacity: .7; }
  .out dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .out dd svg { width: 12px; height: 12px; vertical-align: -1px; margin-right: 3px; }
  .out code { font-family: var(--vscode-editor-font-family); font-size: 11px; padding: 0 3px; border-radius: 3px; background: var(--vscode-textCodeBlock-background); white-space: nowrap; }
  .out .part { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: top; }
  .out .unit { display: inline-flex; max-width: 100%; white-space: nowrap; vertical-align: top; }
  .out .unit .part { min-width: 0; }
  .out .unit code { flex: none; }
  .out .dot { flex: none; }
  .out .copy { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 18px; height: 16px; margin-left: 1px; border-radius: 3px; color: var(--vscode-descriptionForeground); cursor: pointer; vertical-align: top; }
  .out dd .copy svg { width: 14px; height: 14px; margin: 0; vertical-align: 0; }
  .out .copy:hover { color: var(--vscode-foreground); background: var(--vscode-toolbar-hoverBackground); }
  .out .copy:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .row.selected .out.inplace .copy { color: inherit; }
  .out .next { font-family: var(--vscode-editor-font-family); font-size: 11px; color: var(--vscode-textLink-foreground); text-decoration: none; cursor: pointer; }
  .out .next .part { text-decoration: inherit; }
  .out .next:hover { color: var(--vscode-textLink-activeForeground); text-decoration: underline; }
  .out .next:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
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
    return !t || [r.number, r.title, r.subtitle, r.says, r.chip.text].some((s) => s && s.toLowerCase().includes(t));
  }

  ${formatWait.toString()}

  ${agoOf.toString()}

  ${peekTop.toString()}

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
  // The fold-out icon and the gear are VS Code's own codicons, drawn filled as VS Code draws them.
  // Paths from microsoft/vscode-codicons 0.0.46 (chevron-down, chevron-up, settings-gear), (c) Microsoft Corporation, CC BY 4.0.
  const CHEVRON_DOWN = "M3.14598 5.85423L7.64598 10.3542C7.84098 10.5492 8.15798 10.5492 8.35298 10.3542L12.853 5.85423C13.048 5.65923 13.048 5.34223 12.853 5.14723C12.658 4.95223 12.341 4.95223 12.146 5.14723L7.99998 9.29323L3.85398 5.14723C3.65898 4.95223 3.34198 4.95223 3.14698 5.14723C2.95198 5.34223 2.95098 5.65923 3.14598 5.85423Z";
  const CHEVRON_UP = "M3.14603 9.85423C3.34103 10.0492 3.65803 10.0492 3.85303 9.85423L7.99903 5.70823L12.145 9.85423C12.34 10.0492 12.657 10.0492 12.852 9.85423C13.047 9.65923 13.047 9.34223 12.852 9.14723L8.35203 4.64723C8.15703 4.45223 7.84003 4.45223 7.64503 4.64723L3.14503 9.14723C2.95003 9.34223 2.95103 9.65923 3.14603 9.85423Z";
  const GEAR = "M12 9C10.3425 9 9.00002 10.3425 9.00002 12C9.00002 13.6575 10.3425 15 12 15C13.6575 15 15 13.6575 15 12C15 10.3425 13.6575 9 12 9ZM12 13.5C11.172 13.5 10.5 12.828 10.5 12C10.5 11.172 11.172 10.5 12 10.5C12.828 10.5 13.5 11.172 13.5 12C13.5 12.828 12.828 13.5 12 13.5ZM21.8475 14.5725L19.9185 12.942C19.8675 12.8985 19.8195 12.8505 19.776 12.7995C19.332 12.279 19.3965 11.5005 19.9185 11.058L21.8475 9.4275C22.0395 9.2655 22.113 9.0045 22.0365 8.766C21.579 7.3545 20.823 6.06 19.8285 4.962C19.7085 4.83 19.5405 4.758 19.368 4.758C19.2975 4.758 19.227 4.77 19.1595 4.794L16.779 5.6415C16.716 5.664 16.65 5.682 16.584 5.694C16.509 5.7075 16.434 5.715 16.3605 5.715C15.7725 5.715 15.2505 5.298 15.141 4.701L14.6865 2.223C14.6415 1.977 14.451 1.782 14.205 1.7295C13.485 1.5765 12.7485 1.5 12.0015 1.5C11.2545 1.5 10.5165 1.578 9.79652 1.7295C9.55052 1.782 9.36002 1.977 9.31502 2.223L8.86202 4.701C8.85002 4.767 8.83202 4.8315 8.80952 4.8945C8.62802 5.4 8.15102 5.715 7.64102 5.715C7.50302 5.715 7.36202 5.691 7.22402 5.643L4.84352 4.7955C4.77602 4.7715 4.70402 4.7595 4.63502 4.7595C4.46252 4.7595 4.29452 4.8315 4.17452 4.9635C3.17852 6.0615 2.42402 7.356 1.96502 8.7675C1.88702 9.006 1.96202 9.267 2.15402 9.429L4.08302 11.0595C4.13402 11.103 4.18202 11.151 4.22552 11.202C4.66952 11.7225 4.60502 12.501 4.08302 12.9435L2.15402 14.574C1.96202 14.736 1.88852 14.997 1.96502 15.2355C2.42252 16.647 3.17852 17.9415 4.17452 19.0395C4.29452 19.1715 4.46252 19.2435 4.63502 19.2435C4.70552 19.2435 4.77602 19.2315 4.84352 19.2075L7.22402 18.36C7.28702 18.3375 7.35302 18.3195 7.41902 18.3075C7.49402 18.294 7.56902 18.288 7.64252 18.288C8.23052 18.288 8.75252 18.705 8.86202 19.302L9.31502 21.78C9.36002 22.026 9.55052 22.221 9.79652 22.2735C10.5165 22.4265 11.2545 22.503 12.0015 22.503C12.7485 22.503 13.4865 22.425 14.205 22.2735C14.451 22.221 14.6415 22.026 14.6865 21.78L15.141 19.302C15.153 19.236 15.171 19.1715 15.1935 19.1085C15.375 18.603 15.852 18.288 16.362 18.288C16.5 18.288 16.641 18.312 16.779 18.36L19.158 19.2075C19.227 19.2315 19.2975 19.2435 19.3665 19.2435C19.539 19.2435 19.707 19.1715 19.827 19.0395C20.823 17.9415 21.5775 16.647 22.035 15.2355C22.113 14.997 22.038 14.736 21.846 14.574L21.8475 14.5725ZM19.092 17.589L17.2815 16.944C16.9845 16.839 16.6755 16.785 16.362 16.785C15.2085 16.785 14.1705 17.514 13.782 18.5985C13.731 18.738 13.6935 18.882 13.6665 19.029L13.3215 20.9055C12.8865 20.9685 12.444 21 12.0015 21C11.559 21 11.1165 20.9685 10.68 20.904L10.3365 19.0275C10.098 17.727 8.96552 16.7835 7.64252 16.7835C7.48052 16.7835 7.31552 16.7985 7.14902 16.8285C7.00352 16.8555 6.86102 16.893 6.72002 16.9425L4.90952 17.5875C4.35752 16.896 3.91652 16.1385 3.59102 15.321L5.05202 14.0865C5.61152 13.614 5.95202 12.951 6.01202 12.222C6.07202 11.493 5.84252 10.785 5.36702 10.227C5.27102 10.1145 5.16452 10.008 5.05202 9.912L3.59102 8.6775C3.91652 7.86 4.35752 7.101 4.90952 6.411L6.72002 7.056C7.01702 7.161 7.32602 7.215 7.64102 7.215C8.79452 7.215 9.83252 6.486 10.221 5.4015C10.272 5.2605 10.3095 5.1165 10.3365 4.971L10.68 3.0945C11.1165 3.0315 11.559 2.9985 12.0015 2.9985C12.444 2.9985 12.8865 3.03 13.3215 3.093L13.665 4.9695C13.9035 6.27 15.036 7.2135 16.359 7.2135C16.521 7.2135 16.686 7.1985 16.851 7.1685C16.9965 7.1415 17.1405 7.104 17.2815 7.0545L19.092 6.4095C19.644 7.0995 20.085 7.8585 20.4105 8.676L18.951 9.9105C18.3915 10.383 18.0495 11.046 17.991 11.775C17.931 12.504 18.1605 13.2135 18.636 13.77C18.7335 13.884 18.8385 13.989 18.9525 14.085L20.4135 15.3195C20.088 16.137 19.647 16.896 19.095 17.586L19.092 17.589Z";
  // Path from microsoft/vscode-codicons (copy), (c) Microsoft Corporation, CC BY 4.0.
  const COPY = "M3 5V12.73C2.4 12.38 2 11.74 2 11V5C2 2.79 3.79 1 6 1H9C9.74 1 10.38 1.4 10.73 2H6C4.35 2 3 3.35 3 5ZM11 15H6C4.897 15 4 14.103 4 13V5C4 3.897 4.897 3 6 3H11C12.103 3 13 3.897 13 5V13C13 14.103 12.103 15 11 15ZM12 5C12 4.448 11.552 4 11 4H6C5.448 4 5 4.448 5 5V13C5 13.552 5.448 14 6 14H11C11.552 14 12 13.552 12 13V5Z";
  // Paths from microsoft/vscode-codicons at 07e1e11163078a39a6bc74db97f3981394e0bd8e (reply, play, check; the tag 0.0.46 is not published), (c) Microsoft Corporation, CC BY 4.0.
  const REPLY = "M6.35355 3.64645C6.54882 3.84171 6.54882 4.15829 6.35355 4.35355L3.70711 7H8.5C11.5376 7 14 9.46243 14 12.5C14 12.7761 13.7761 13 13.5 13C13.2239 13 13 12.7761 13 12.5C13 10.0147 10.9853 8 8.5 8H3.70711L6.35355 10.6464C6.54882 10.8417 6.54882 11.1583 6.35355 11.3536C6.15829 11.5488 5.84171 11.5488 5.64645 11.3536L2.14645 7.85355C1.95118 7.65829 1.95118 7.34171 2.14645 7.14645L5.64645 3.64645C5.84171 3.45118 6.15829 3.45118 6.35355 3.64645Z";
  const PLAY = "M4.74514 3.06414C4.41183 2.87665 4 3.11751 4 3.49993V12.5002C4 12.8826 4.41182 13.1235 4.74512 12.936L12.7454 8.43601C13.0852 8.24486 13.0852 7.75559 12.7454 7.56443L4.74514 3.06414ZM3 3.49993C3 2.35268 4.2355 1.63011 5.23541 2.19257L13.2357 6.69286C14.2551 7.26633 14.2551 8.73415 13.2356 9.30759L5.23537 13.8076C4.23546 14.37 3 13.6474 3 12.5002V3.49993Z";
  const CHECK = "M13.6572 3.13573C13.8583 2.9465 14.175 2.95614 14.3643 3.15722C14.5535 3.35831 14.5438 3.675 14.3428 3.86425L5.84277 11.8642C5.64597 12.0494 5.33756 12.0446 5.14648 11.8535L1.64648 8.35351C1.45121 8.15824 1.45121 7.84174 1.64648 7.64647C1.84174 7.45121 2.15825 7.45121 2.35351 7.64647L5.50976 10.8027L13.6572 3.13573Z";
  function codicon(path, size = 16) {
    const svg = svgOf(path);
    svg.setAttribute("viewBox", "0 0 " + size + " " + size);
    svg.setAttribute("class", "codicon");
    return svg;
  }

  // The fold-out of a row (#61): what wb status gives of the job, and Next, the command of its action, as a link.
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
    // Each job is one unit: its name, cut where it is too wide, held to its hash, and the comma after them (#67).
    const jobs = [];
    d.jobs.forEach((j, i) => {
      // VS Code's codicon copy, right after the hash and always shown, is the button, as in VS Code's hovers: a click
      // on it, or Enter or Space, copies the whole hash (#67). The page names the row, the job's index and the short
      // hash it shows, and the extension takes the hash from its last reading.
      const short = j.hash.slice(0, 12);
      const hash = el("code", "hash", short);
      const button = el("span", "copy");
      button.setAttribute("role", "button");
      button.setAttribute("aria-label", "Copy hash " + short);
      button.title = "Copy hash";
      button.tabIndex = 0;
      button.append(codicon(COPY));
      const copy = (e) => { e.preventDefault(); e.stopPropagation(); vscode.postMessage({ type: "copy", number: r.number, job: i, shown: short }); };
      button.onclick = copy;
      button.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") copy(e); };
      mark(button, r.number, "copy " + i);
      const unit = el("span", "unit");
      if (j.name) {
        const name = el("span", "part", j.name);
        cutTitle(name, j.name);
        unit.append(name, el("span", "dot", "\u00A0"));
      }
      unit.append(hash, button);
      if (i < d.jobs.length - 1) {
        unit.append(el("span", "dot", ","));
        jobs.push(unit, document.createTextNode(" "));
      } else {
        jobs.push(unit);
      }
    });
    let branch = null;
    if (d.branch) {
      const name = el("span", "part");
      name.append(svgOf(BRANCH), document.createTextNode(d.branch));
      cutTitle(name, d.branch);
      branch = parts([name, d.unpushed + " not pushed"]);
    }
    part([["Stage", d.stage], ["Rounds", d.rounds ? parts(d.rounds, ",") : null], ["Branch", branch], ["Jobs", d.jobs.length > 0 ? jobs : null]]);
    let link = null;
    if (d.next) {
      // The page sends the row's number alone: the extension types the row's action, from what wb printed.
      const next = el("a", "next");
      next.append(...words(d.next));
      next.href = "#";
      next.onclick = (e) => { e.preventDefault(); e.stopPropagation(); vscode.postMessage({ type: "act", number: r.number }); };
      mark(next, r.number, "next");
      link = next;
    }
    part([["Last session", d.last ? parts(d.last) : null], ["Next", link]]);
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
  // On a folded row under the pointer for half a second, the same fold-out is laid over the rows below, and they do not
  // move. It is made once, and goes when the pointer leaves. Its text lies where the open fold-out's does, from the
  // row's name to the row's padding, and its box's left edge where the guide line is when open: opening it only takes
  // the box away and draws the guide line (#67).
  const PEEK_LEFT = 23;
  const PEEK_RIGHT = 1;
  // Below the row, lifted so that its text starts as high as the open fold-out's.
  const PEEK_LIFT = 5;
  const peek = el("div", "out peek");
  peek.hidden = true;
  let hoverTimer = null, peekNumber = null;
  function hidePeek() { clearTimeout(hoverTimer); hoverTimer = null; peek.hidden = true; }
  function showPeek(r, row) {
    // A row folded out in place shows no hover: folding it out closes the hover, and a redraw does not bring it back (#73).
    if (open.has(r.number)) return;
    peekNumber = r.number;
    peek.replaceChildren();
    fillFoldOut(peek, r);
    const at = row.getBoundingClientRect();
    peek.style.left = (at.left + window.scrollX + PEEK_LEFT) + "px";
    peek.style.width = Math.max(0, at.width - PEEK_LEFT - PEEK_RIGHT) + "px";
    peek.hidden = false;
    // Under the row where it fits, else above it, as the card was; measured once it is laid out at its width.
    const below = peekTop(at.top, at.bottom, peek.offsetHeight, window.innerHeight);
    peek.style.top = (below === at.bottom ? below - PEEK_LIFT : below) + window.scrollY + "px";
  }
  peek.onmouseleave = hidePeek;
  window.addEventListener("scroll", hidePeek, true);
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
  const search = el("div", "search");
  search.append(input, clear, funnel);
  const list = el("div", "list");
  list.tabIndex = 0;
  // A tree, as VS Code's Explorer: the group headers are its items of level 1 and the rows of level 2, and a row's item
  // says whether it is folded out. The focus stays on the tree, which names the selected row as its active one (#61).
  list.setAttribute("role", "tree");
  list.setAttribute("aria-label", "Jobs");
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
    hidePeek();
    const at = gear.getBoundingClientRect();
    gear.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: at.left, clientY: at.bottom }));
  }
  root.append(top, search, list, peek);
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
    const peekWas = peek.hidden ? null : peekNumber;
    let peekAgain = null;
    draw((r, row) => { if (r.number === peekWas) peekAgain = [r, row]; });
    keep = null;
    if (refocus) refocus.focus();
    refocus = null;
    if (scroller) scroller.scrollTop = scrolled;
    if (peekAgain) showPeek(peekAgain[0], peekAgain[1]);
  }

  function draw(drawn) {
    hidePeek();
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
        row.dataset.vscodeContext = JSON.stringify({ webviewSection: "job", job: r.number, action: r.action ? r.action.kind : "", preventDefaultContextMenuItems: true });
        row.id = "row-" + r.number;
        row.setAttribute("role", "treeitem");
        row.setAttribute("aria-level", "2");
        row.setAttribute("aria-selected", String(selected === r.number));
        // The letters of wb status -s are read with the name, as the icon is not.
        row.setAttribute("aria-label", [r.title + ", " + r.foldOut.letters, r.says, r.stage, r.subtitle].filter((x) => x).join(", "));
        row.setAttribute("aria-expanded", String(isOpen));
        // A click selects this row alone, drawn solid; opening it in the editor is the job's page (#2).
        row.onclick = () => { selected = r.number; render(); list.focus(); };
        row.onmouseenter = () => {
          clearTimeout(hoverTimer);
          if (open.has(r.number)) return;
          hoverTimer = setTimeout(() => showPeek(r, row), 500);
        };
        row.onmouseleave = (e) => { if (!peek.contains(e.relatedTarget)) hidePeek(); };
        const state = el("span", "state" + (r.tone ? " " + r.tone : ""));
        state.append(svgOf(ICONS[r.icon] || ICONS.other));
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
        // Line 2: what it waits for, in plain words, cut with an ellipsis.
        body.append(el("div", "says", r.says));
        // Line 3, quiet: the stage and the branch; on the right the person's action and the gear.
        const line3 = el("div", "line3");
        const where = el("span", "where");
        if (r.stage) where.append(el("span", "", r.stage + (r.subtitle ? " \u00B7" : "")));
        if (r.subtitle) where.append(svgOf(BRANCH), el("span", "", r.subtitle));
        line3.append(where);
        if (r.action) {
          // The action is an icon, drawn as the gear and always shown; its name is the action in words (#75).
          const kind = r.action.kind;
          const name = kind === "answer" ? r.chip.text : kind === "start" ? "Start " + r.action.role : "Accept";
          const cls = kind === "answer" ? "reply" : kind === "start" ? "play" : "check";
          const b = el("button", cls);
          b.setAttribute("aria-label", name);
          b.title = name;
          b.append(codicon(kind === "answer" ? REPLY : kind === "start" ? PLAY : CHECK));
          b.onclick = (e) => { e.stopPropagation(); vscode.postMessage({ type: "act", number: r.number }); };
          mark(b, r.number, "act");
          line3.append(b);
        }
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
        drawn(r, row);
      }
    }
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
