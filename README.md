# watchbill-vscode

[![CI](https://github.com/Fa1k3n/watchbill-vscode/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Fa1k3n/watchbill-vscode/actions/workflows/ci.yml)

A VS Code extension for `wb` (Watchbill). It shows where each plan stands, what waits for you, and why, and it starts roles in VS Code's terminal.

It meets `wb` as a process only. It reads what `wb` prints in its JSON forms, and it runs each `wb` command as VS Code's Git extension runs `git`: every command line it runs is in the Watchbill Output channel, and a session opens in its plan's terminal, a tab in the editor area that every stage of the plan shares, where you watch it. It decides nothing itself: `wb` checks every rule, and the extension shows what `wb` says.

The unit is the plan. A job is a text a plan carries, and lives only inside a plan (fa1k3n/watchbill#655).

## What is built

- **The panel.** One row to a plan, from `wb status --format json`: its name, what it waits for, its stage and branch, and an icon for its state, under Waiting for you, Planned, Ready to start, Running or Not read (#108). A row folds out to its rounds, its jobs and the next step. The rows come as `wb` prints them, and the last reading shows at once.
- **The actions.** Start a role, in the plan's terminal; Accept, as a process. Each is an icon by the row's gear, and in the gear's menu. The ▶ of a start has a ▾ beside it that lists every role `wb start <plan> -n` gives, greyed with `wb`'s words where it would not start one (#114).
- **The status bar.** The counts of what needs you, what runs, what is not started and what was not read.
- **The welcome.** Where `wb` is not set up, a welcome with Initialise wb, as Source Control's Initialize Repository.
- **The view's menu.** `wb status` in a terminal, and Show wb Version.

## The target

The pictures below are the target ([docs/target](docs/target/README.md)). Each element has a row there, with the `wb` issue it comes from and the version of `wb` that brings it.

The panel's groups are Waiting for you, Planned, Ready to start, Running and Not read (#108, fa1k3n/watchbill#787).

**The main view.** The plans, what blocks first, a plan's stages, each opening to its rounds and stamps. Its history needs `wb log --format json`, planned for `wb` 0.15.0.

![The main view](docs/target/main.png)

**Answering a question.** The question, its context, the choices with the suggestion picked, and the command it will run. Planned for `wb` 0.16.0 (`wb answer --show --format json`).

![Answering a question](docs/target/answer.png)

**Starting the next role.** The role `wb` names next, its runner, and why the others cannot start.

![Starting the next role](docs/target/start.png)

**Trust.** Every commit on the plan's ref, who signed it, and whether it counts. Planned for `wb` 0.15.0.

![Trust](docs/target/trust.png)

**What's blocking progress.** Every plan that cannot move, by what it waits for.

![What's blocking progress](docs/target/blocking.png)

**Nothing needs you.** What is running, and what came back since this morning, which is planned for `wb` 0.15.0.

![Nothing needs you](docs/target/calm.png)

**A selection starts a plan.** Send to wb takes the selection into a plan, `wb plan -b <name> -m …`, with its source.

![Send to wb](docs/target/send.png)

**A plan before acceptance.** Its jobs, its file, and the check. Its ✕ on a row, the rows added by the planner and the conflicts are planned for `wb` 0.17.0.

![A plan before acceptance](docs/target/plan.png)

**What it used.** A plan's turns, tokens and seconds, by session and by model. Planned for `wb` 0.15.0.

![What it used](docs/target/usage.png)

**Settings.** The checks, the runners, and trust: the pinned revision. The checks are planned for `wb` 0.16.0, the runners for 0.17.0.

![Settings: checks](docs/target/settings-checks.png)
![Settings: runners](docs/target/settings-runners.png)
![Settings: trust](docs/target/settings-trust.png)

The machine's resources, who holds them and who waits, are Bosun's (fa1k3n/bosun), not the extension's: `wb` schedules nothing.

## Installing

The extension is not on the Marketplace. Each release on GitHub holds a `.vsix` and its `SHA256SUMS`:

```sh
sha256sum -c SHA256SUMS
code --install-extension watchbill-vscode-<version>.vsix
```

It needs `wb` 0.14.0 or later on the machine where the repository is: on a remote machine, there (#14).

## On a remote machine

The extension is a workspace extension: VS Code runs it where the repository is, beside the `wb` installed there. Over Remote-SSH, in a dev container or in WSL, it runs on that machine, and its terminals are that machine's. What `wb` needs of a remote machine, and how signing works over SSH, is in `wb`'s README, "Working on a remote machine" (fa1k3n/watchbill).

- **Installing it there.** Connected to the remote machine, run *Extensions: Install from VSIX…*: VS Code installs a workspace extension on the remote side. Installed only on your own machine, it does nothing in a remote window.
- **Remote-SSH** to Enterprise Linux 9 or Fedora: `wb` and its views work as at any terminal of that machine. Start `tmux` in the terminal first, so a session goes on when the connection drops.
- **A dev container** must allow user namespaces, or `wb` can make no view: `wb doctor` says so, and so does the extension. Rootless Podman allows them; Docker does with a profile that allows them.
- **WSL** with a Fedora or Enterprise Linux 9 distribution: as Remote-SSH.
- **A Flatpak VS Code** on your own machine cannot run `wb` in its terminal; a remote window is not affected, since the extension runs on the remote side.
- **Workspace Trust** is asked of the remote folder too, and nothing runs until it is given.

Which of these have been tried, and on what, is recorded in #14.

## Building

```sh
npm ci --ignore-scripts
npm run compile && npm run lint && npm test
npm run package
```

## Licences

The extension is under Apache-2.0. The chevrons, the gear and the copy icon of the panel's rows are paths of VS Code's codicons (microsoft/vscode-codicons), © Microsoft Corporation, under CC BY 4.0.
