/**
 * Every value typed into a terminal is quoted as one word of the shell (CLAUDE.md). A value with a line break or
 * another control character is refused: typed into a terminal, it would run what follows it.
 */

const CONTROL = /[\u0000-\u001f\u007f]/;

/** `value` as one word of a POSIX shell, in single quotes. Throws on a control character. */
export function quote(value: string): string {
  if (CONTROL.test(value)) {
    throw new Error("a value with a control character cannot be typed safely into a terminal");
  }
  return "'" + value.replace(/'/g, "'\\''") + "'";
}

/** The line typed for `wb` with `args`: the program, then each value quoted. */
export function commandLine(args: readonly string[]): string {
  return ["wb", ...args.map(quote)].join(" ");
}
