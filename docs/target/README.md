# The target

These pictures are the extension as it is meant to look, agreed on 2026-11-28. They are a target, not a promise: what is built may differ, and each difference is written into its issue.

- Every figure on them comes from `wb`: `wb status --format json` (fa1k3n/watchbill#378), `wb doctor` and `wb check --format json` (fa1k3n/watchbill#379), `wb log --format json` (fa1k3n/watchbill#380), `wb start -n --format json` (fa1k3n/watchbill#381), `wb answer --show --format json` (fa1k3n/watchbill#383), and the estimates of fa1k3n/watchbill#360. The resources come from a design not yet decided (fa1k3n/watchbill#382).
- Every button types a `wb` command into the terminal. The extension decides nothing.
- The jobs, runners, keys, times and figures on them are made up.

| Picture | What it shows | Issue here |
|---|---|---|
| `main.png` | The jobs, what blocks first, the stages of a job and a round's stamp | #1, #2 |
| `answer.png` | The answer panel | #5 |
| `start.png` | Starting the next role, and the start menu | #2 |
| `trust.png` | The Trust tab of a job | #7 |
| `blocking.png` | What's blocking progress | #6 |
| `resources.png` | Resources and their queues. **Provisional** until fa1k3n/watchbill#382 is decided | #8 |
| `calm.png` | Nothing needs you | #1 |
| `settings-*.png` | Settings: checks, runners, trust | #3, #7 |
| `send.png` | Send to wb: a selection taken in as a job, with its source and level | #13 |
| `jobs.png` | Jobs not planned, at the top of the sidebar; a plan made of the jobs picked | #13 |
| `plan.png` | A plan before acceptance: its jobs, its file, a ✕ on each row, the check | #13 |

## The elements

Every element of every picture, where it comes from in `wb`, the issue that builds it, and its state. Decided on 2026-11-29 (#11): no picture is added or redrawn before its elements have rows here.

- **agreed**: `wb` reports it, or a decided issue of `wb` will. Or the extension alone does it, without deciding anything.
- **provisional**: its design in `wb` is still open.
- **no source**: nothing in `wb` reports it. A `wb` issue is filed first, or the element goes.
- **differs**: it contradicts what `wb` decided, and is redrawn.
- **goes**: the owner decided it leaves the picture, and the redraw leaves it out.

| Picture | Element | From | Issue | State |
|---|---|---|---|---|
| all | Sidebar groups: Your move, Agents' move, Not read, with counts | `wb status --format json`: whose move | fa1k3n/watchbill#378 | agreed |
| all | Chips: Needs you, Running, Not started, Not read | `wb status --format json`: whose move, session | fa1k3n/watchbill#378 | agreed |
| all | Chip: Waiting for a resource | the queue of a local resource | fa1k3n/watchbill#391 | provisional |
| all | Filter box, What's blocking? button | the extension alone: a filter of what `wb` printed | — | agreed |
| all | A job's row: badge of stage, title, what it waits for, for how long | `wb status --format json` | fa1k3n/watchbill#378 | agreed |
| all | A running round's meter (34m/50m) | the estimate of a session | fa1k3n/watchbill#360 | agreed |
| all | Status bar: who needs you, sessions running, pinned revision | `wb status --format json`; `wb check --format json` | fa1k3n/watchbill#378, fa1k3n/watchbill#379 | agreed |
| main | Header: branch, change, commits not pushed | `wb status --format json` | fa1k3n/watchbill#378 | agreed; the change's checks go (2026-11-29) |
| main | Waiting on you: the open question, Answer… | `wb answer --show --format json` | fa1k3n/watchbill#383 | agreed |
| main | The stages of a job, with rounds | `wb status` and `wb log --format json` | fa1k3n/watchbill#378, fa1k3n/watchbill#380 | agreed; names change with fa1k3n/watchbill#406, and review and fix loop, so not a line |
| main | A round's stamp: model, ran, runner, prompt, signed by, ended | `wb log --format json`; the end stamp | fa1k3n/watchbill#380, fa1k3n/watchbill#415 | agreed |
| main | Prompt parts with their hashes, pinned | `wb prompt` (plumbing) and `wb log` | fa1k3n/watchbill#380 | agreed |
| main | Asked and answered | `wb log --format json` | fa1k3n/watchbill#380 | agreed |
| main | Files touched; the view held 14 of 214 paths | `wb log --format json`; `wb view --in` | fa1k3n/watchbill#380 | agreed |
| main | Terminal: the command typed, run in the foreground | the extension types it | — | agreed |
| answer | The question, why it matters | `wb answer --show --format json` | fa1k3n/watchbill#383 | agreed |
| answer | Context: asked by, files with open diff, earlier answers | `wb answer --show --format json`; `wb log --format json` | fa1k3n/watchbill#383, fa1k3n/watchbill#380 | agreed |
| answer | Choices with the role that answers, the suggestion and its reason | `wb answer --show --format json` | fa1k3n/watchbill#383 | agreed |
| answer | The command, Run in terminal, Take every suggestion | `wb answer <job> <q> <n>`; `wb answer --suggested` | — | agreed |
| start | The start menu: each role, its runner, refused or next and why | `wb start -n --format json` | fa1k3n/watchbill#367, fa1k3n/watchbill#381 | agreed |
| start | Start fix · round 2, with runner and estimate | `wb start -n`; the estimate | fa1k3n/watchbill#381, fa1k3n/watchbill#360 | agreed |
| start | Session: none running; how the last round ended | `wb status --format json`; the end stamp | fa1k3n/watchbill#378, fa1k3n/watchbill#415 | agreed |
| trust | The ref is as wb writes it; each commit, its kind, its signer and role, counts | `wb log --format json` | fa1k3n/watchbill#380 | agreed |
| trust | Verify again | `wb log` run again | — | agreed |
| trust | Check with git alone: `git log --show-signature` | nothing: git alone checks no role, and needs an allowed-signers file | #12 | differs: redrawn by #12 |
| blocking | Your answers, your acceptance | `wb status --format json`; `wb answer --show --format json` | fa1k3n/watchbill#378, fa1k3n/watchbill#383 | agreed |
| blocking | Not started: the rule table can move it, next role and runner | `wb start -n --format json` | fa1k3n/watchbill#381 | agreed |
| blocking | Waiting for a resource, next in the queue, about 16 min | the queue of a local resource; a shared one's from the organisation's system | fa1k3n/watchbill#391, fa1k3n/watchbill#392 | provisional |
| blocking | Checks red: the change's checks fail | — | — | goes (2026-11-29): CI's to show; back if a rule of `wb` uses it (fa1k3n/watchbill#403) |
| blocking | Not read | `wb status --format json` | fa1k3n/watchbill#378 | agreed |
| resources | Each resource: holder, capacity, timeline of leases | the records of leases | fa1k3n/watchbill#391, fa1k3n/watchbill#394 | provisional: fa1k3n/watchbill#382 not decided |
| resources | Queue, starts in about 16m | the wait records; a shared one's from the organisation's system | fa1k3n/watchbill#391, fa1k3n/watchbill#392 | provisional |
| resources | Median wait, busy today, waits of 7 days | added up by the extension from `wb log --resource --format json` | fa1k3n/watchbill#394 | provisional |
| calm | Nothing needs you | `wb status --format json` | fa1k3n/watchbill#378 | agreed |
| calm | Next thing that may need you, in about 8 minutes | the estimate of a session, and what can start | fa1k3n/watchbill#360, fa1k3n/watchbill#381 | provisional: "it may ask a question" must not be the extension's guess |
| calm | Running, with meters | `wb status --format json`; the estimate | fa1k3n/watchbill#378, fa1k3n/watchbill#360 | agreed |
| calm | Since this morning: rounds back, answers | added up by the extension from `wb log --format json` of each job | fa1k3n/watchbill#380 | agreed; merges go (2026-11-29) |
| settings-checks | Each check: ok, warning, fault, and why | `wb doctor --format json` | fa1k3n/watchbill#379 | agreed |
| settings-checks | The checks named: tools, runner, pin, signers, view, patterns, git, remote | not what `wb doctor` checks; reach, ports and the local runner are left out | #12, fa1k3n/watchbill#390 | differs: redrawn by #12 |
| settings-runners | Each runner: where, model, reach, roles | `wb doctor --format json`: every runner | fa1k3n/watchbill#424, fa1k3n/watchbill#379 | agreed |
| settings-runners | Where: local or web | worked out from `uses` and `reach` | fa1k3n/watchbill#389 | agreed |
| settings-runners | A change to a runner goes through a pull request | nothing: the organisation's file is on each machine | #12 | differs: redrawn by #12 |
| settings-trust | The pinned revision; its files match the manifest; the installed wb is it | `wb check --format json`; `wb --version` | fa1k3n/watchbill#379 | agreed |
| settings-trust | Compare with another revision | `wb compare` | — | agreed |
| settings-trust | Signers: name, key, roles, added in | — | — | goes (2026-11-29): the Trust tab of a job shows each commit's signer and role |
| settings-trust | Check it without wb: `sha256sum -c`, `git log --show-signature` | the first holds; the second checks nothing alone | #12 | differs: redrawn by #12 |
| send | The box: what should be done, the excerpt, its source | the selection; `wb add --source` | fa1k3n/watchbill#364 | agreed |
| send | The level wb will decide | `wb add -n` | fa1k3n/watchbill#422 | agreed, once fa1k3n/watchbill#422 is decided |
| jobs | Jobs not planned: each with source, level, ✎, ✕; picked freely | `wb status`; `wb add -e`; `wb rm` | fa1k3n/watchbill#364 | agreed |
| jobs | Create plan from the selected, Add to plan | `wb plan <job>... -b <name>` | fa1k3n/watchbill#365 | agreed |
| jobs | The plan's level, and that its planner runs locally | `wb plan -n` | fa1k3n/watchbill#422 | agreed, once fa1k3n/watchbill#422 is decided |
| plan | Its jobs, ✕ takes one out | `wb plan show`; `wb rm` | fa1k3n/watchbill#365 | agreed |
| plan | Its file's rows, ✕ takes one out | `wb plan show`; `wb plan edit --drop` | fa1k3n/watchbill#365, fa1k3n/watchbill#420 | agreed |
| plan | Added by the planner | where each row came from | fa1k3n/watchbill#423 | agreed, once fa1k3n/watchbill#423 is decided |
| plan | A conflict, Resolve | the conflicts of the plan's file | fa1k3n/watchbill#401 | agreed |
| plan | Edit the plan, Check, Accept | `wb plan edit`; `wb plan accept -n`; `wb accept` | fa1k3n/watchbill#401 | agreed |


## How the pictures are made

`send.png`, `jobs.png` and `plan.png` are drawn as HTML in [`src/`](src/): `kit.css` holds the look, and `build.py` writes each screen from one sidebar, so the screens agree. To change one, edit `build.py`, run it, and take each page at 1440 × 900:

```sh
cd docs/target/src && python3 build.py
google-chrome --headless=new --hide-scrollbars --window-size=1440,900 --screenshot=../send.png "file://$PWD/send.html"
```

The pictures of 2026-11-28 have no source yet. Each is drawn this way when it is next changed (#12).

## Decisions

- 2026-11-29: how work comes in (#13). Send to wb on any selection, which types `wb add --source` (fa1k3n/watchbill#364); Jobs not planned at the top of the sidebar, where the person picks freely which jobs go into a plan (fa1k3n/watchbill#365); a plan before acceptance with a ✕ on each job (`wb rm`) and on each row of its file (`wb plan edit --drop`, fa1k3n/watchbill#420), and the check (`wb plan accept -n`, fa1k3n/watchbill#401). The new pictures use the roles' new names (fa1k3n/watchbill#406): coder, not build.
- 2026-11-29: three elements go, as they have no source in `wb` and little need of one (#11): the change's CI checks (CI shows them; they come back if a rule of `wb` uses them, fa1k3n/watchbill#403), merges in Since this morning, and the signers card of the trust settings (the Trust tab of a job shows each commit's signer). The runners come from `wb doctor` (fa1k3n/watchbill#424).
