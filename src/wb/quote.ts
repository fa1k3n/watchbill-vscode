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

/** The line typed for `wb` with `args`: the program, then each value quoted. */
export function commandLine(args: readonly string[]): string {
  return ["wb", ...args.map(quote)].join(" ");
}
