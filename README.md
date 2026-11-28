# watchbill-vscode

A VS Code extension for `wb` (Watchbill). It shows where each job stands, what waits for you, and why, and it starts roles in VS Code's terminal.

It meets `wb` as a process only. It reads what `wb` prints in its JSON forms, and every button types a `wb` command into the terminal, where you see it run. It decides nothing itself: `wb` checks every rule, and the extension shows what `wb` says.

Nothing is built yet. The pictures below are the target, agreed on 2026-11-28 ([docs/target](docs/target/README.md)).

## The target

**The main view.** The jobs, grouped by whose move it is, with what blocks first. A job's stages, each opening to its rounds and stamps.

![The main view](docs/target/main.png)

**Answering a question.** The question, its context, the choices with the suggestion picked, and the command it will run.

![Answering a question](docs/target/answer.png)

**Starting the next role.** The role `wb` names next, its runner, and why the others cannot start.

![Starting the next role](docs/target/start.png)

**Trust.** Every commit on the job's ref, who signed it, and whether it counts.

![Trust](docs/target/trust.png)

**What's blocking progress.** Every job that cannot move, by what it waits for.

![What's blocking progress](docs/target/blocking.png)

**Resources.** Who holds each shared resource, who waits, and how long.

![Resources](docs/target/resources.png)

**Nothing needs you.** What is moving, and when something may need you next.

![Nothing needs you](docs/target/calm.png)

**Settings.** The checks, the runners, and trust: the pinned revision and the signers.

![Settings: checks](docs/target/settings-checks.png)
![Settings: runners](docs/target/settings-runners.png)
![Settings: trust](docs/target/settings-trust.png)
