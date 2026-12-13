# Working rules

A VS Code extension for `wb` (fa1k3n/watchbill). What it is for is in [README.md](README.md). How the work is run is as in fa1k3n/watchbill, `docs/working.md`, unless this file says otherwise.

## What it is

- Every issue is held to the extension's purpose and its test, in [README.md](README.md#its-purpose-beside-wb-and-bosun): one that fails it goes to `wb` or Bosun, or is closed. Only the owner changes the purpose (#118).
- It meets `wb` as a process only: it reads the JSON forms (`--format json`) and runs `wb` commands. It reads no git ref and no file of `.watchbill/` itself, and no output of `wb` but the JSON forms: the rest is porcelain, whose words may change.
- It decides nothing. Every rule is `wb`'s. What adds up over time of a plan, for people to look at (its rounds, its answers, what it used), is added up here, from what `wb` prints. The machine's utilisation and waits are Bosun's (fa1k3n/bosun, 2026-12-09), not the extension's.
- No state is kept, only data. It keeps nothing a person cannot get back by asking `wb` again; a cache is one whose loss changes nothing that is shown after the next read. The owner decided this on 2026-11-28.
- One module runs `wb`, and no other part of the extension does (#19).
- Where VS Code's built-in Git extension has a way of running `git`, the extension runs `wb` the same way: as a process, through the one module that runs `wb`, with progress on the view, every command line in the one Watchbill Output channel, a failure as an error notification with "Show Output", and a modal dialog before an action that cannot be undone. A terminal is used only where the person asks for one, where `wb` runs something a person watches (a session in its view), or where `wb` would ask the person something. A terminal is never one where a session runs: each command gets a terminal of its own, or one that is idle. How each command runs is in [docs/target](docs/target/README.md), "How each command runs". The owner decided this on 2026-12-03 (#58), as `wb` gives git precedence; it replaces the rule of #56.
- Every value typed into a terminal is quoted as one word of the shell. Text from a tracker or a person is never run.
- In a workspace VS Code does not trust, it runs no `wb` command, since `wb` runs the patterns of the repository.
- It reads `format` and the version of `wb` first. A format it does not know is said, and nothing is shown.
- It is a workspace extension: it runs where the repository and `wb` are, over Remote-SSH, in a dev container and in WSL as on the person's own machine (#14).

## The target

- The pictures in [docs/target](docs/target/README.md) are the target, agreed on the dates they carry. Each element has a row in the table of elements there: what it shows, the `wb` field or command it comes from, the issue, and its state (agreed, provisional, differs, goes).
- No picture is added or redrawn before its elements have rows in that table. An element with no source in `wb` gets a `wb` issue first, or goes.
- Each issue says on its Target line which picture it builds, and whether it matches.
- A session that finds the work cannot match the target does not choose. It writes one comment whose first line starts with `[target]`: what differs, why, and the choices (change the work, or change the target). Then it stops.
- Where VS Code or its common extensions show a function in a standard way, the extension shows it that way, wherever VS Code allows it. Examples are a refresh as a ↻ in the view's title bar, a progress bar on the view while it works, and rows that work as VS Code's lists, with hover and selection. A picture that differs from the standard is redrawn, or the difference is a dated decision of the owner. A review counts a standard missed as a finding. The owner decided this on 2026-12-03.
- The owner decides. A change of the target redraws the picture and adds a dated line to the decisions in `docs/target/README.md`, with the issue.
- A review counts a difference from the target with no `[target]` decision as blocking.
- Each pull request that changes what is seen shows a screenshot beside the picture it builds, made from the same made-up data (brake-controller).
- At each release of `wb`, a person walks the table of elements and marks each element built, planned or differs.

## The contract

- The tests read the example files of `wb` (fa1k3n/watchbill, `tests/golden/`, fa1k3n/watchbill#387), copied to `test/golden/` at one commit of `wb`, which `test/golden/WATCHBILL` names.
- A field the extension needs that the files do not hold is not built here. It is a `wb` issue first, and this issue depends on it.

## The work

- Each piece of work is an issue, and the issue is the spec. An issue starts with its Run line and its Target line. A change reaches `main` only through a pull request, from a branch `issue-<number>-<words>`.
- Tests first. Every new test is red before the code.
- The review, `[review]`, `[ready]` and the merge are as in fa1k3n/watchbill: a fresh session one model level up, at most two looks, and the owner merges with a squash. A change to this file is the owner's to review and merge.
- Documents are short, plain sentences, British spelling.
