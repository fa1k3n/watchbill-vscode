# Working rules

A VS Code extension for `wb` (fa1k3n/watchbill). What it is for is in [README.md](README.md). How the work is run is as in fa1k3n/watchbill, `docs/working.md`, unless this file says otherwise.

## What it is

- It meets `wb` as a process only: it reads the JSON forms (`--format json`) and runs `wb` commands. It reads no git ref and no file of `.watchbill/` itself, and no output of `wb` but the JSON forms: the rest is porcelain, whose words may change.
- It decides nothing. Every rule is `wb`'s. What adds up over time for people to look at (waits, utilisation, the feed) is added up here, from what `wb` prints.
- No state is kept, only data. It keeps nothing a person cannot get back by asking `wb` again; a cache is one whose loss changes nothing that is shown after the next read. The owner decided this on 2026-11-28.
- One module runs `wb`, and no other part of the extension does (#19).
- A command that changes something (starts, answers, accepts, stops) is typed into a terminal, where the person sees it run. Never into a terminal where a session runs: each command gets a terminal of its own, or one that is idle. A command that only reads may show its answer in VS Code's own way: a notification for a short answer, the view for a list. It is still run by the one module that runs `wb`. The owner decided this on 2026-12-03 (#56).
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
