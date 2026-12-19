# watchbill-vscode

[![CI](https://github.com/Fa1k3n/watchbill-vscode/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Fa1k3n/watchbill-vscode/actions/workflows/ci.yml)

A VS Code extension for `wb` (Watchbill). It shows where each plan stands, what waits for you, and why, and it starts roles in VS Code's terminal.

It meets `wb` as a process only. It reads what `wb` prints in its JSON forms, and it runs each `wb` command as VS Code's Git extension runs `git`: every command line it runs is in the Watchbill Output channel, and a session opens in its plan's terminal, a tab in the editor area that every stage of the plan shares, where you watch it. It decides nothing itself: `wb` checks every rule, and the extension shows what `wb` says.

The unit is the plan. A job is a text a plan carries, and lives only inside a plan (fa1k3n/watchbill#655).

## Its purpose, beside wb and Bosun

Each of the three has one purpose. An idea that fails the test of the tool it is meant for belongs to another of them, or to none. The owner decided these on 2026-12-13; only the owner changes them.

- **`wb` ([fa1k3n/watchbill](https://github.com/fa1k3n/watchbill)), for the team: the rules of the work, on this machine.**
  AI agents can work under a standard because roles, confidentiality and assessment are enforced by a program and recorded in git, in the repository on this machine.
  It enforces the team's revision and the organisation's policy (`/etc/watchbill/organisation.yml`).
  It reaches outside only to read a job in and to push its own records.
  It never schedules, queues or waits, never knows another machine, never notifies, never acts for a person, and infers no process.
  *Test: is it a rule of the work, a record of it, or what holds now, here?*
- **The extension ([fa1k3n/watchbill-vscode](https://github.com/fa1k3n/watchbill-vscode)), for the person at this machine: `wb` at their desk.**
  It shows what `wb` says holds and what waits for the person, and runs `wb` commands for them.
  It decides nothing, reads nothing of `wb` but its JSON forms, and knows nothing beyond this machine: a host's launcher it knows only through `wb`.
  *Test: does `wb` already say it here, and does the extension only show it or run `wb`?*
- **Bosun ([fa1k3n/bosun](https://github.com/fa1k3n/bosun)), run by the IT organisation and used by its teams' people.**
  It decides where and when jobs run on the organisation's machines (queues, slots, backends, resources); connects the services the work comes from and goes to (trackers, the forge, notifications); gives each person a view of their own jobs across every repository and machine (progress, place in the queue, what waits for them); and provides a First Mate that acts for a person while they are away, within the limits the organisation allows.
  It holds no rule of the work, and never decides what a person must: an acceptance, a signature, a merge.
  *Test: is it something the IT organisation provides, or a person's view of their own jobs in it, and does it leave every rule to `wb`?*

`wb` never needs the extension or Bosun: every command works and says the same without them.

## What is built

- **The panel.** One row to a plan, from `wb status --format json`: its name, what it waits for, its stage in `wb`'s words and its branch, and an icon for its state, under Plans until a round of the tester, the coder, the reviewer or the fixer has run, then under In the flow, or Not read where `wb` could not read it (#126, #159). Done plans are hidden, behind Show done plans in the view's title bar, and shown at the bottom of In the flow. A row folds out to its rounds, its jobs and the next step. The rows come as `wb` prints them, and the last reading shows at once.
- **The actions.** Start a role, in the plan's terminal, titled with the plan's name where `wb` gives one; Accept, as a process; Answer, `wb answer <plan>` in a terminal, where `wb` asks each question, until the answer panel (#5) is built. Each is an icon by the row's gear, and in the gear's menu. The ▶ of a start has a ▾ beside it that lists every role `wb start <plan> -n` gives, greyed with `wb`'s words where it would not start one (#114).
- **A plan before it is accepted.** "Show the plan", an icon beside the gear of each card and in its menu, opens what `wb plan show <plan>` prints in a read-only tab named for the plan; ↻ reads it again. Accept on a card whose plan is not open shows it first, and asks "Accept the plan <name> as shown?" (#149).
- **Removing a plan.** Remove plan…, last in a card's menu, asks in a modal dialog, then runs `wb plan remove <plan>` as a process; the row goes at the next read. Before `wb` 0.14.0, which does not push a removal, a notification says it is local and offers the push in a terminal (#99).
- **A plan's terminal.** Selecting a card brings its terminal forward. So does "Show terminal", an icon on the card when it is hovered or selected, with the focus in the terminal. It is there only where this window has a terminal of that plan. A card whose round runs outside this window says "runs in another terminal" (#140).
- **Taking a job in.** New plan…, the ＋ in the view's title bar, takes a job into a new plan from an issue number (or several), the selection, a file or a few words, and Add a job… on a plan's card adds one to that plan: each runs `wb plan -b` as a process (#122). With `wb` 0.15.0 or later an issue is taken from the repository's own tracker; before it, the workspace setting `watchbill.tracker` names its word, asked once where it is empty.
- **The forge's issue view.** Where a forge's extension of the table in `src/wb/forges.ts` is installed (now GitHub Pull Requests and Issues), an issue's row of this repository has Plan with wb and Add to plan…, which run `wb plan -b <plan> --from <number>`, with the tracker's word before `wb` 0.15.0 (#122). The extension never talks to a forge, and needs no other extension.
- **The forge's change view.** There too, a change's row has Review with wb and Fix with wb. The plan is the one whose changes, in `wb status`, hold the change's number. Where `wb` would start the role, `wb start reviewer <plan>` or `wb start fixer <plan>` is typed in the plan's terminal; otherwise `wb`'s reason is said, and nothing runs (#123).
- **Send to wb.** On a selection, the editor's context menu has Send to wb: Start a plan or Add to a plan…, with what should be done, the excerpt and its source, `wb plan -b <plan> -m <what> -m <excerpt> --source <path>:<lines>@<commit>` (#122). A selection of requirements' rows of a Markdown table is one job for each row, its ID in the first line and its line as the source.
- **The status bar.** The counts of what needs you, what runs, what is not started and what was not read.
- **The welcome.** Where `wb` is not set up, a welcome with Initialise wb, as Source Control's Initialize Repository.
- **The view's menu.** `wb status` in a terminal, and Show wb Version.

## The target

The pictures below are the target ([docs/target](docs/target/README.md)). Each element has a row there, with the `wb` issue it comes from and the version of `wb` that brings it.

The panel's groups are Plans, In the flow and Not read (#126, #159), with each plan's stage on its card.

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

The extension is under Apache-2.0. The chevrons, the gear, the copy icon and the terminal icon of the panel's rows are paths of VS Code's codicons (microsoft/vscode-codicons), © Microsoft Corporation, under CC BY 4.0.
