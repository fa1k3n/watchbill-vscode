/* eslint-disable @typescript-eslint/no-explicit-any -- the example lines are read as the JSON they are */
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The example files of wb (fa1k3n/watchbill#387), copied at the commit test/golden/WATCHBILL names. */
const dir = join(__dirname, "..", "..", "test", "golden", "status");

/** One JSON line of an example. */
export type Line = Record<string, any>;

export const example = (name: string): string => readFileSync(join(dir, `${name}.json`), "utf8");

/** The JSON lines of an example, parsed. */
export const lines = (name: string): Line[] =>
  example(name)
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l));

/** The plan line of an example (the second line). */
export const planOf = (name: string): Line => lines(name).find((l) => l.kind === "plan")!;

/** The repository line of one example, then the plan lines given, as `wb status --format json` would print them. */
export function together(plans: Line[], repositoryFrom = "nothing_to_do"): string {
  const repository = lines(repositoryFrom)[0];
  return [repository, ...plans].map((l) => JSON.stringify(l)).join("\n") + "\n";
}

/** The time of the last round of a plan, in seconds since 1970. */
export const lastRoundSeconds = (plan: Line): number =>
  Date.parse(plan.rounds[plan.rounds.length - 1].time) / 1000;
