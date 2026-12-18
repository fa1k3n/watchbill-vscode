/**
 * Every value typed into a terminal is quoted as one word of the shell (CLAUDE.md). A value with a line break or
 * another control character is refused: typed into a terminal, it would run what follows it.
 */

/** Whether `value` holds a character below U+0020, or U+007F. */
function hasControl(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c < 0x20 || c === 0x7f) {
      return true;
    }
  }
  return false;
}

/** `value` as one word of a POSIX shell, in single quotes. Throws on a control character. */
export function quote(value: string): string {
  if (hasControl(value)) {
    throw new Error("a value with a control character cannot be typed safely into a terminal");
  }
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

/** The line typed for `wb` with `args`, or for `program` where it is given (#99): the program, then each value quoted. */
export function commandLine(args: readonly string[], program = "wb"): string {
  return [program, ...args.map(quote)].join(" ");
}

/** A character that would break the one line of a command in the Output channel: a control character, U+2028, U+2029. */
function breaksLine(c: number): boolean {
  return c < 0x20 || c === 0x7f || c === 0x2028 || c === 0x2029;
}

/**
 * `value` as one word of the line written to the Output channel (#122): as `quote` gives it, and where it holds a line
 * break or another control character, in the shell's `$'…'` with each such character escaped, so that a value of several
 * lines is still shown on one line. Only written, never typed into a terminal.
 */
export function shownWord(value: string): string {
  return breaks(value) ? escaped(value) : quote(value);
}

/** `value` as it is where it is one line, else escaped as `shownWord` escapes it: for the words of a notification. */
export function oneLine(value: string): string {
  return breaks(value) ? escaped(value) : value;
}

/** The most characters of a value shown in a notification. */
const NOTICE = 40;

/**
 * `value` as a word of a notification: on one line, as `oneLine` gives it, and cut after its first 40 characters with
 * `…` where it is longer. Only shown: what runs, and the Output channel's line, hold it whole (#124, f7).
 */
export function noticeWord(value: string): string {
  const chars = [...value];
  return oneLine(chars.length > NOTICE ? `${chars.slice(0, NOTICE).join("")}…` : value);
}

/** Whether `value` holds a character that would break its line. */
function breaks(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    if (breaksLine(value.charCodeAt(i))) {
      return true;
    }
  }
  return false;
}

/** `value` in the shell's `$'…'`, each character that would break its line escaped, and `\\` and `'` too. */
function escaped(value: string): string {
  let out = "";
  for (const ch of value) {
    const c = ch.charCodeAt(0);
    if (ch === "\\") {
      out += "\\\\";
    } else if (ch === "'") {
      out += "\\'";
    } else if (ch === "\n") {
      out += "\\n";
    } else if (ch === "\t") {
      out += "\\t";
    } else if (ch === "\r") {
      out += "\\r";
    } else if (c === 0x2028 || c === 0x2029) {
      out += `\\u${c.toString(16)}`;
    } else if (breaksLine(c)) {
      out += `\\x${c.toString(16).padStart(2, "0")}`;
    } else {
      out += ch;
    }
  }
  return `$'${out}'`;
}

/** The line written to the Output channel for `wb` with `args`: one line, whatever the values hold (#122). */
export function logLine(args: readonly string[]): string {
  return ["wb", ...args.map(shownWord)].join(" ");
}
