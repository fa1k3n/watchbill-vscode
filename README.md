# watchbill-vscode

[![CI](https://github.com/Fa1k3n/watchbill-vscode/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Fa1k3n/watchbill-vscode/actions/workflows/ci.yml)

A VS Code extension for `wb` (Watchbill). It shows where each job stands, what waits for you, and why, and it starts roles in VS Code's terminal.

It meets `wb` as a process only. It reads what `wb` prints in its JSON forms, and it runs each `wb` command as VS Code's Git extension runs `git`: every command line it runs is in the Watchbill Output channel, and a session opens in its job's terminal, a tab in the editor area that every stage of the job shares, where you watch it. It decides nothing itself: `wb` checks every rule, and the extension shows what `wb` says.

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

## Installing

The extension is not on the Marketplace. Each release on GitHub holds a `.vsix` and its `SHA256SUMS`:

```sh
sha256sum -c SHA256SUMS
code --install-extension watchbill-vscode-<version>.vsix
```

It needs `wb` 0.13.0 or later on the machine where the repository is: on a remote machine, there (#14). Until 0.1.0, the extension shows nothing: it runs no `wb` command.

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
