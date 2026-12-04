import { TaskSpec } from "./run";

/** The task's source, as VS Code lists it. */
export const TASK_SOURCE = "Watchbill";

/**
 * VS Code's parts that make a Task, passed in so that a fake can record what they are given. `process` is
 * `new ProcessExecution`: `wb` runs with its argument list and no shell, whatever shell the person's terminal uses.
 */
export interface Kit<T extends { presentationOptions?: unknown }, E, R, P> {
  process(command: string, args: string[], options: { cwd?: string }): E;
  task(definition: TaskSpec["definition"], name: string, source: string, execution: E): T;
  /** `TaskRevealKind.Always`. */
  reveal: R;
  /** `TaskPanelKind.New`: a terminal of its own for each task, never one where a session runs. */
  panel: P;
}

/** The Task for `spec`: shown and focused, in a terminal of its own, its definition holding the role and the job. */
export function makeTask<T extends { presentationOptions?: unknown }, E, R, P>(kit: Kit<T, E, R, P>, spec: TaskSpec): T {
  const execution = kit.process(spec.command, spec.args, { cwd: spec.cwd });
  const task = kit.task(spec.definition, [spec.command, ...spec.args].join(" "), TASK_SOURCE, execution);
  task.presentationOptions = { reveal: kit.reveal, focus: true, panel: kit.panel, clear: false };
  return task;
}
