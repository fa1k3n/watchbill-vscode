# The target

These pictures are the extension as it is meant to look, agreed on 2026-11-28. They are a target, not a promise: what is built may differ, and each difference is written into its issue.

- Every figure on them comes from `wb`: `wb status --format json` (fa1k3n/watchbill#378), `wb doctor` and `wb check --format json` (fa1k3n/watchbill#379), `wb log --format json` (fa1k3n/watchbill#380), `wb start -n --format json` (fa1k3n/watchbill#381), `wb answer --show --format json` (fa1k3n/watchbill#383), and the estimates of fa1k3n/watchbill#360. The resources come from a design not yet decided (fa1k3n/watchbill#382).
- Each button runs its `wb` command as VS Code's Git extension runs `git` (#58): see [How each command runs](#how-each-command-runs). The extension decides nothing.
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
| `usage.png` | What it used: a job's turns, tokens and seconds, by session and by model | #39 |

The folder `built/` holds the panel as built, from the made-up data (brake-controller). Each sits beside the target of the same name where there is one.

- `main.png`, `calm.png`: the panel as built at 0.1.0, PR #42.
- `progress-48.png`: the progress view, #48.
- `rows-46.png`, `rows-61.png`: the job and plan rows, #46 and #61.
- `filter-52.png`: the filter, #52.
- `more-54.png`: the more menu, #54.
- `fold-67.png`: the fold-out polish, as built at 7f467ae, #67 (PR #68).
- `top-room-71.png`: the room at the panel's top, as built at 15e3371, #71 (PR #72). The owner looked at it on the NUC on 2026-12-04 and said it looks good.

## The elements

Every element of every picture, where it comes from in `wb`, the issue that builds it, and its state. Decided on 2026-11-29 (#11): no picture is added or redrawn before its elements have rows here.

- **agreed**: `wb` reports it, or a decided issue of `wb` will. Or the extension alone does it, without deciding anything.
- **provisional**: its design in `wb` is still open.
- **no source**: nothing in `wb` reports it. A `wb` issue is filed first, or the element goes.
- **differs**: it contradicts what `wb` decided, and is redrawn.
- **goes**: the owner decided it leaves the picture, and the redraw leaves it out.

| Picture | Element | From | Issue | State |
|---|---|---|---|---|
| all | Sidebar groups: Jobs not planned, Your move, Agents' move, Not read. Each header as the Extensions view's: the name, and a quiet round badge with the count (a light grey, its text quiet); a line between groups. Jobs not planned folded where a job's page is open (`main`, `trust`) | `wb status --format json`: whose move | fa1k3n/watchbill#378, #61 | agreed (2026-12-03, #61) |
| all | The counts: need you, running, not started, not read. They leave the panel, which starts with the filter box and the rows, and are drawn in the status bar beside the branch name, one VS Code status-bar item each, a codicon and the count: `person` need you, `sync` running, `circle-outline` not started, `error` not read, `check` nothing needs you; need you tinted amber and not read red, as a whole, only when they count one or more, the others plain (in `calm`: nothing needs you, running, not started) | `wb status --format json`: whose move, session | fa1k3n/watchbill#378, #61 | agreed (2026-12-03, #61): the strip of pills moves to the status bar |
| all | Count: Waiting for a resource, not drawn while `wb status` has no wait for a resource | the queue of a local resource | fa1k3n/watchbill#391 | provisional |
| all | Filter box, as the Extensions view's search box: "Filter jobs by name, branch or what they wait for", a clear icon, a funnel whose menu filters by the strip's kinds; What's blocking? button | the extension alone: a filter of what `wb` printed | #52 | agreed (2026-12-03) |
| all | A job's row, as a row of the Extensions view, in three calm lines. Line 1: the plan's name in bold (its first job's name where it is named by its hash), and on the right, quiet, a clock and how long it has waited or run, and the fold-out icon. Line 2: what it waits for, in plain words: "Needs you: answer 1 question", "Needs you: accept the plan", "Running: coder, round 1", "Next: fixer, not started", "Not read:" and `wb`'s words, cut with an ellipsis. Line 3, quiet: the stage and the branch; on the right the person's action where there is one (Answer…, Accept) and the gear. On the left an icon for the state, in place of the badge of letters; colour only on the icon of what needs the person (amber) or is not read (red) | `wb status --format json`: `number`, `jobs[].name`; `running[].since`, else the last of `rounds[].time`; `person_move`, `questions`, `running[]`, `waits_for`, `not_read`; `stage`, `branch` | fa1k3n/watchbill#378, #61 | agreed (2026-12-03, #61) |
| all | A running round's meter (34m/50m) | the estimate of a session | fa1k3n/watchbill#360 | agreed (2026-12-03, #61): it leaves the row, which says how long the round has run on line 1; it stays on the page of `calm` |
| all | The hover card of a row | — | #61 | goes (2026-12-03, #61): the fold-out takes its place |
| all | The fold-out icon of a row: VS Code's codicon `chevron-down` while folded, `chevron-up` while open, on the right of line 1 beside the age. Only a click on it folds the row out or in; a click on the row selects it. → or Enter folds the selected row out, ← folds it in | the extension alone | #61 | agreed (2026-12-03, #61) |
| all | The fold-out of a row, a little narrower than the row: the letters of `wb status -s` and what they say; the stage; the rounds by role; the branch and commits not pushed; the jobs, with their hashes; the last session (role, round, model, time); Next, the command of the next step as a link that types it into a terminal. Folded out by its icon, in place, and the rows below move down (`main`, 42-debounce): one block with its row, one background, and hover and selection colour the whole block; no box of its own, its parts parted by thin lines in the quiet border colour, its text from the left edge of the row's name; a guide line from under the row's icon down beside it, grey, solid and 1 px as the lines between its parts, closed by a line across the fold-out's foot in the same grey, so that the two make one "L"; on a row hovered or selected the "L" brightens a little to VS Code's active indent guide colour (`tree.indentGuidesStroke`), and colour stays on the icon alone; selected, in the selection's foreground. On a folded row under the pointer for about half a second, laid over the rows below with a slight shadow, and the rows below do not move (`trust`, 44-can-timeout); above the row where it does not fit below. Hover and open have the same text column, from the name to the row's padding, and the same room: the hover's box has its left edge where the guide line is when open, so that opening a hovered row only takes the box away and draws the guide line. A little room above and below the lines between its parts. A value of parts (the rounds by role, the branch and commits not pushed, a job's name with its hash, the last session) breaks only between its parts, the dot or comma ending the line, and Next only between its words; a part too wide ends with "…" and shows whole on hover, as the name on line 1 does. Right after each job's hash, VS Code's codicon `copy`, 14 px in `descriptionForeground`, brighter under the pointer, always shown: it is the button, as in VS Code's hovers, and the hash is text. A click on it, or Enter or Space on it, copies the whole hash, and the status bar says "Copied" briefly; it runs nothing, and copies nothing where a reading since has put another job there | `wb status --format json`: `stage`, `person_move`, `rounds[]` (`role`, `round`, `model`, `time`), `branch`, `unpushed`, `jobs[]` (`name`, `hash`); Next is the command the row's action types, worked out by the extension; the hash copied is the last reading's | #61, #67 | agreed (2026-12-03, #61, #67; the grey guide line after PR #68) |
| all | The gear of a row, VS Code's codicon `settings-gear`, as the Extensions view draws it: a thin outline, 16 px, in `descriptionForeground`, on the right of line 3. Its menu holds the row's actions, now "Open wb status for this job in a Terminal" (a terminal of its own, since the person asks for one); later pieces add theirs (Answer…, Start…). Drawn open in `calm` | `wb status <plan>` typed in a terminal | #61 | agreed (2026-12-03, #61) |
| all | Status bar: the branch, the counts (above), pinned revision. The "wb: …" item and "2 sessions running" merge into the counts | `wb status --format json`; `wb check --format json` | fa1k3n/watchbill#378, fa1k3n/watchbill#379, #61 | agreed (2026-12-03, #61) |
| all | While `wb` is read: VS Code's progress bar across the top of the panel, and the status bar item spinning (the codicon of need you turns into `sync~spin`). On opening, the last reading is shown at once, its rows and the status bar's counts, with its age said quietly near the top ("read 4 min ago", in `descriptionForeground`, its left edge with the filter box's, gone when the read ends). The panel has about 6 px of room at its top, under the progress bar, so that whatever comes first (the read line, the filter box, or "Reading wb status.") has the same room above it, and none of its own. Each plan's row takes its place as its line of `wb` comes, and the rows the read does not name go when it ends. A read that fails keeps nothing, and the panel shows again what it showed before it. An action on a row (Answer, Accept, Next, the gear's menu, copying a hash) acts at once, also while a read runs: `wb` refuses what no longer holds | the extension alone: it runs `wb`; the last reading is kept in the extension's storage for this workspace, a cache whose loss changes nothing after the next read; the lines as `wb status --format json` writes them (fa1k3n/watchbill#570) | #48, #64, #71 | agreed (2026-12-03, #64; actions at once, 2026-12-04; the room at the top of the panel, 2026-12-04, #71) |
| all | The view's "…" (More Actions) menu: Open wb status in a Terminal, Show wb Version; Collapse All, Expand All. Later pieces add theirs (`wb doctor`, the settings, #3) | `wb status` typed in a terminal; `wb --version`, its answer in an information notification (#56); the extension alone | #54, #56 | agreed |
| main, trust | Jobs not planned at the top of the sidebar, as `jobs.png` has it | `wb status`; `wb add -e`; `wb rm` | fa1k3n/watchbill#364 | agreed (2026-11-29, #13) |
| main, trust | The job's page: branch, change, commits not pushed; no checks of the change | `wb status --format json` | fa1k3n/watchbill#378 | agreed; the change's checks go (2026-11-29) |
| main | Waiting on you: the open question, Answer… | `wb answer --show --format json` | fa1k3n/watchbill#383 | agreed |
| main | The stages of a job, with rounds, under the roles' names: planned, accepted, tested, coded, reviewed, fixed | `wb status` and `wb log --format json` | fa1k3n/watchbill#378, fa1k3n/watchbill#380, fa1k3n/watchbill#406 | agreed; review and fix loop, so not a line |
| main | A round's stamp: model, ran, runner, prompt, signed by, ended | `wb log --format json`; the end stamp | fa1k3n/watchbill#380, fa1k3n/watchbill#415 | agreed |
| main | Prompt parts with their hashes, pinned | `wb prompt` (plumbing) and `wb log` | fa1k3n/watchbill#380 | agreed |
| main | Asked and answered | `wb log --format json` | fa1k3n/watchbill#380 | agreed |
| main | Files touched; the view held 14 of 214 paths | `wb log --format json`; `wb view --in` | fa1k3n/watchbill#380 | agreed |
| main | Terminal: the command typed, run in the foreground | the extension types it | — | agreed |
| answer | The question, why it matters | `wb answer --show --format json` | fa1k3n/watchbill#383 | agreed |
| answer | Context: asked by, files with open diff, earlier answers | `wb answer --show --format json`; `wb log --format json` | fa1k3n/watchbill#383, fa1k3n/watchbill#380 | agreed |
| answer | Choices with the role that answers, the suggestion and its reason | `wb answer --show --format json` | fa1k3n/watchbill#383 | agreed |
| answer | The command, Run in terminal, Take every suggestion | `wb answer <job> <q> <n>`; `wb answer --suggested` | #58 | differs: Run, as a process, not Run in terminal; the command shown, and logged in the Output channel (2026-12-03, #58). Redrawn by #5 |
| start | The start menu: each role, its runner, refused or next and why | `wb start -n --format json` | fa1k3n/watchbill#367, fa1k3n/watchbill#381 | agreed |
| start | Start fix · round 2, with runner and estimate | `wb start -n`; the estimate | fa1k3n/watchbill#381, fa1k3n/watchbill#360 | agreed |
| start | Session: none running; how the last round ended | `wb status --format json`; the end stamp | fa1k3n/watchbill#378, fa1k3n/watchbill#415 | agreed |
| trust | The ref is as wb writes it; each commit, its kind, its signer and role, counts | `wb log --format json` | fa1k3n/watchbill#380 | agreed |
| trust | Verify again | `wb log` run again | — | agreed |
| trust | Check without wb: an allowed-signers file made from `.watchbill/signers` (the `roles` option left out), then `ssh-keygen -Y verify` on each signature; git alone checks no role | the signatures `wb` checks itself (`ssh-keygen -Y find-principals`, `-Y verify`) | #12 | agreed (redrawn by #12, 2026-11-29) |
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
| settings-checks | The checks named as `wb doctor` 0.12.0 prints them, in its order: bubblewrap, user namespaces, git, tools, organisation, default runner, binds, hooks, reach, needs, ports | `wb doctor --format json` | fa1k3n/watchbill#379 | agreed (redrawn by #12, 2026-11-29) |
| settings-checks | Counts of ok, warning and fault; Run wb doctor | added up from `wb doctor --format json`; runs `wb doctor --format json` again, as a process (#58) | fa1k3n/watchbill#379 | agreed |
| settings-checks | One fault and one warning (here: `tools`, `needs`) | `wb doctor --format json`: the line of each check | fa1k3n/watchbill#379 | agreed |
| settings-checks | The check `local runner`, dimmed and not counted | `wb doctor`: a fault where code is classed and no runner is local | fa1k3n/watchbill#390 | planned |
| settings-checks | No check of pin, signers, patterns, remote or git version | not what `wb doctor` checks | #12 | goes (2026-11-29) |
| settings-runners | Each runner: where, model, reach, roles | `wb doctor --format json`: every runner | fa1k3n/watchbill#424, fa1k3n/watchbill#379 | agreed |
| settings-runners | Where: local or web | worked out from `uses` and `reach` | fa1k3n/watchbill#389 | agreed |
| settings-runners | A change to a runner is made in the organisation's file, `/etc/watchbill/organisation.yml`, laid out on each machine by the organisation's own means; the page is read only | README, "Confidentiality": `wb` reads the file from there and from nowhere else | #12 | agreed (redrawn by #12, 2026-11-29; the "pull request" words went) |
| settings-runners | Which runner is yours, which is the default | `wb doctor --format json`: every runner | fa1k3n/watchbill#424 | agreed |
| settings-runners | Reaches: each endpoint of the runner | `wb doctor --format json`: the endpoints it reaches | fa1k3n/watchbill#424 | agreed |
| settings-runners | The note on Where and on Roles: a role the rule table gives no runner runs on the most restrictive | `wb doctor --format json`: the roles no runner may run | fa1k3n/watchbill#424 | agreed |
| settings-trust | The pinned revision; its files match the manifest; the installed wb is it | `wb check --format json`; `wb --version` | fa1k3n/watchbill#379 | agreed |
| settings-trust | Compare with another revision | `wb compare` | — | agreed |
| settings-trust | Signers: name, key, roles, added in | — | — | goes (2026-11-29): the Trust tab of a job shows each commit's signer and role |
| settings-trust | Check it without wb: `sha256sum -c revision.sha256`; for the signatures an allowed-signers file made from `.watchbill/signers` and `ssh-keygen -Y verify`; git alone checks no role | the first holds as it is; the roles are `wb`'s | #12 | agreed (redrawn by #12, 2026-11-29) |
| settings | Navigation: Setup, Checks (1 fault), Runners (3), Trust, Your settings | the extension alone; counts from `wb doctor --format json` | fa1k3n/watchbill#379 | agreed |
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
| usage | Each session: role, round, provider, asked → mapped, turns, sent, new, written, seconds | `wb log <job> --format json`: each session's end stamp | fa1k3n/watchbill#459, fa1k3n/watchbill#380 | agreed |
| usage | Not known, never 0 | the runner's report | fa1k3n/watchbill#459 | agreed |
| usage | The job by model: sessions, turns, tokens, seconds | `wb log <job> --format json`: the sums per model | fa1k3n/watchbill#459 | provisional: the sums per model are proposed on fa1k3n/watchbill#459 |
| usage | The job's total: sessions, turns, seconds; tokens by model only | `wb log <job> --format json`: the job's total | fa1k3n/watchbill#459 | provisional: proposed on fa1k3n/watchbill#459 |
| usage | A round run lower or higher than its role's tier, and who decided it: the organisation, or the person with `--runner` | the end stamp: the tier asked, the tier run, `by` | fa1k3n/watchbill#463, fa1k3n/watchbill#459 | provisional: a higher run is asked on fa1k3n/watchbill#463 |
| usage | How to read them, no price | the extension alone | — | agreed |


## How each command runs

As VS Code's built-in Git extension runs `git` (the owner, 2026-12-03, #58). Every command line is written to the Watchbill Output channel. Every failure is an error notification with "Show Output"; with fa1k3n/watchbill#560 it says `wb`'s reason, and until then that the command failed, and its exit status. In a workspace VS Code does not trust, nothing runs.

| Command | How it runs | The Git extension's way it follows | Issue | State |
|---|---|---|---|---|
| Start a role | A VS Code Task: a terminal of its own, shown and focused, where the session runs in its view | none in Git; a task is VS Code's way to run a command a person watches | #1, #2 | agreed (2026-12-03) |
| Accept | As a process; the button is the act, no modal dialog; the signature is the person's word, its passphrase from `ssh-agent` | Commit | #1, #2, #13 | agreed (2026-12-03) |
| Answer | As a process, from the answer panel; its Run button is the act; every answer given, so `wb` asks nothing | Commit, from the Source Control input | #5 | agreed (2026-12-03) |
| Stop | A ■ on the row; a modal dialog first; as a process | an action that cannot be undone, as Discard Changes | #43 | agreed (2026-12-03) |
| Hold, Release | An input box for the reason; as a process, with the view's progress bar | an input box, as Create Branch | #43 | agreed (2026-12-03) |
| Log, Verify again, doctor, check | Reads: as a process, shown in a view or the settings page | Git's reads, shown in views | #2, #3, #7 | agreed (2026-12-03) |
| Init, upgrade | A modal dialog first; as a process (`wb init --yes`), with a progress notification | Initialize Repository | #3, #59 | agreed (2026-12-03) |
| A repository not set up | A view of its own with VS Code's welcome content (`viewsWelcome`) and an Initialise wb button, in place of the jobs panel; VS Code switches the views | Source Control's "Initialize Repository" | #59 | agreed (2026-12-03) |
| Show wb Version | As a process; its answer in an information notification | a short read | #56 | agreed (2026-12-03) |
| Open wb status in a Terminal | A terminal of its own, since the person asks for one | Open in Terminal | #54 | agreed |

The extension starts in any git repository, and where `.watchbill` is. Its view is hidden where the workspace has no git repository.

## How the pictures are made

These pictures are drawn as HTML in [`src/`](src/): `send.png`, `jobs.png`, `plan.png`, `main.png`, `trust.png`, `calm.png` (since #61), `settings-checks.png`, `settings-runners.png` and `settings-trust.png`. `kit.css` holds the look, and `build.py` writes each screen from one sidebar (or one settings shell), so the screens agree. To change one, edit `build.py`, run it, and take each page at 1440 × 900:

```sh
cd docs/target/src && python3 build.py
google-chrome --headless=new --hide-scrollbars --window-size=1440,900 --screenshot=../send.png "file://$PWD/send.html"
```

Any Chromium will do. One way is the one Playwright installs, `~/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome`, with the same flags. Never pass `--no-sandbox`.

The other pictures of 2026-11-28 (`answer.png`, `start.png`, `blocking.png`, `resources.png`) have no source yet. Each is drawn this way when it is next changed. Until then their sidebar and status bar are laid over from `build.py`, so that every picture shows the same rows and counts (#61): take `side-42.html` and `side-36.html` as the other pages, into `src/`, and run `python3 paste.py` (it needs Pillow).

The owner's screenshot of VS Code's Extensions view, the reference for the rows (#61), is [`reference/extensions-list.png`](reference/extensions-list.png).

## Decisions

- 2026-11-29: how work comes in (#13). Send to wb on any selection, which types `wb add --source` (fa1k3n/watchbill#364); Jobs not planned at the top of the sidebar, where the person picks freely which jobs go into a plan (fa1k3n/watchbill#365); a plan before acceptance with a ✕ on each job (`wb rm`) and on each row of its file (`wb plan edit --drop`, fa1k3n/watchbill#420), and the check (`wb plan accept -n`, fa1k3n/watchbill#401). The new pictures use the roles' new names (fa1k3n/watchbill#406): coder, not build.
- 2026-11-29: three elements go, as they have no source in `wb` and little need of one (#11): the change's CI checks (CI shows them; they come back if a rule of `wb` uses them, fa1k3n/watchbill#403), merges in Since this morning, and the signers card of the trust settings (the Trust tab of a job shows each commit's signer). The runners come from `wb doctor` (fa1k3n/watchbill#424).
- 2026-11-29: `settings-runners.png` redrawn (#12). A runner is changed in the organisation's file, `/etc/watchbill/organisation.yml`, which the organisation lays out on each machine by its own means; never "through a pull request". Where follows fa1k3n/watchbill#389 (local or web), and the runners are what `wb doctor` lists (fa1k3n/watchbill#424).
- 2026-11-29: `trust.png` and `settings-trust.png` redrawn (#12). They no longer say that `git log --show-signature` alone checks the signatures: the check of roles is `wb`'s, or the `ssh-keygen -Y verify` steps against a file made from `.watchbill/signers`. The signers card goes (#11). The change's checks leave the header of the job's page (#11).
- 2026-11-29: `settings-checks.png` redrawn (#12) with exactly the checks `wb doctor` prints today, in its order and under its names, and the planned check `local runner` (fa1k3n/watchbill#390), dimmed. No check of pin, signers, patterns, remote or git version.
- 2026-11-29: `main.png` drawn whole from the HTML kit (#12, #13), with Jobs not planned at the top of the sidebar as `jobs.png` has it, and `trust.png` with it. The roles carry their new names (fa1k3n/watchbill#406).
- 2026-11-30: what a job used (#39), from fa1k3n/watchbill#459: a tab of the job's page, each session and the job summed by model; tokens never summed across models; asked and mapped tier and effort both shown.
- 2026-12-01: a job's row in `main.png` shows the plan's name where it was given one (`wb plan -b`), and its first job's name where the plan is named by its hash (7 or more hex digits alone, which `wb plan` refuses as a name), in place of the tracker's `#42 Debounce …`; the row's source is `wb status --format json`, `jobs` of a plan's line (#1, fa1k3n/watchbill#516). The owner's decision on #1.
- 2026-12-02: two parts of `main.png` that the extension cannot build as drawn, listed so that the difference is not read as an omission (#1). The badge of stage is the stage letter of `wb status -s` (P A T B R F) and then the letter of why the person must move (Q N W P L), so a coder's round shows `B`, not `C`. The activity bar's badge shows the count of what needs the person, and does not pulse: VS Code gives no way to animate it.
- 2026-12-02: the buttons are outline pills, centred in their row (the owner, on #1).
- 2026-12-02: a line between rows, and the groups fold (the owner, on #1)
- 2026-12-03: the rows work as the list of VS Code's Extensions view (the owner, #46). A highlight follows the pointer; a row clicked is selected, solid in the theme's selection colours, one at a time, and the arrow keys move it. Lines go between groups only, not between rows, in place of the line between rows of 2026-12-02. What blocks on the person shows in its badge and chip, never as a fill of the row, so that a fill means the selection alone. Opening the selected job is the job's page (#2).
- 2026-12-03: Refresh is a ↻ in the view's title bar, as in Explorer and Source Control, and not a button in the panel (the owner, #48). VS Code draws its progress bar along the top edge of the view, where the button sat. A function that other extensions show in a standard way is shown that way here.
- 2026-12-03: the filter box is drawn as the search box of the Extensions view (the owner, #52): the text "Filter jobs by name, branch or what they wait for", a clear icon, and a funnel whose menu filters by the kinds of the strip.
- 2026-12-03: the view's "…" (More Actions) menu holds what is not a main action, as in VS Code's own views (the owner, #54). Each entry that runs `wb` types it into a terminal, as the buttons do.
- 2026-12-03: a command that only reads shows its answer in VS Code's own way, not in a terminal (the owner, #56, asked in the review of #55). "Show wb Version" answers in an information notification, such as "wb 0.13.0". A command that changes something is still typed into a terminal, and "Open wb status in a Terminal" still opens one, since the person asks for it.
- 2026-12-03: as `wb` gives git precedence, the extension runs `wb` as VS Code's built-in Git extension runs `git`, wherever it has a way (the owner, #58). A terminal only where the person asks for one, or for a session they watch. How each command runs has its own table above. It replaces the rule of #56.
- 2026-12-03: Accept is the equivalent of Git's Commit: no modal dialog, the button is the act (the owner, #58).
- 2026-12-03: Start a role runs as a VS Code Task, each session in a terminal of its own (the owner, #58).
- 2026-12-03: the extension starts in any git repository, and its view is hidden where there is none (the owner, #58).
- 2026-12-03: a repository not set up shows a view of its own with VS Code's welcome content and an Initialise wb button; the other states with no list of jobs go there later (the owner, #58).
- 2026-12-03: a job's row is drawn as a row of VS Code's Extensions view (the owner asked for it, #61, after the screenshot in `reference/`). Three calm lines, an icon in place of the badge of letters, colour only on the icon of what needs the person, a round count badge on each group header, a hover card and a gear. The letters of `wb status -s` stay in the hover card and for screen readers. What `wb status --format json` does not hold is left off the row: the wait for a resource (the row of `51-can-log` says what `wb status` says, Next: coder), the conflicts of a plan, and the meter of a running round, whose estimate is fa1k3n/watchbill#360. The rows use the plans' names (2026-12-01), as `42-debounce`, with the branch `issue-<plan>`. The owner agreed it on PR #62 (2026-12-03).
- 2026-12-03: a row folds out, in place of the hover card (the owner, #61, after the card built in PR #63): "A fold-out icon, a small chevron (^ when open, ⌄ when folded) on the row, folds it out or in. Only a click on that icon folds, not a click on the row." On hover, after about half a second, the fold-out is laid over the rows below, inset, with a slight shadow, and they do not move; folded out by the icon it is in place, and the rows below move down. "The strip of pills goes from the panel to the status bar at the bottom, beside the branch name"; and "the gear is VS Code's own (the codicon the Extensions view uses)". Drawn in `main` (folded out) and `trust` (on hover); the counts in the status bar of every picture with rows. Next, the command of the next step, is worked out by the extension from the row's action, as `wb status --format json` has no field for it. The owner agreed it on PR #65 (2026-12-03).
- 2026-12-03: the fold-out is one block with its row (the owner, #61, after the build of PR #63 at 19861a2, where a row folded out "just floats"). Folded out in place, it has one background with the row, and hover and selection colour the whole block. It has no box of its own: no border, no darker fill; its parts are parted by thin lines in VS Code's quiet border colour. Its text starts at the left edge of the row's name, and a thin guide line runs from under the row's icon down beside it, as the Explorer's indent guides. Selected, it uses the selection's foreground, its labels a little dimmer. The hover stays as it is. After the build at 37c9dc7 ("much much better"): the guide line takes the colour of the row's icon (amber where it needs the person, red where not read, the icon's usual colour otherwise), is 2 px and dashed, and ends in a short solid foot to the right; a click on the empty area of the list, or Escape with the focus in it, clears the selection, as VS Code's lists do. After the build at 8f7e7db: the guide line closes with a line across the fold-out's foot, solid, 1 px, in the quiet border colour of the lines between its parts, from the guide line to the fold-out's right edge, so that the two make one large "L" that closes the block, and the small foot goes; group counts are quiet badges, a light grey with quiet text, as colour is only on what needs the person; each status-bar count is one item with a codicon, tinted only when it needs the person or is not read (the owner, on #61). Redrawn in `main`, and the status bars and group counts of every picture with them. The owner agreed the build on the NUC at 9fe9cff, with its redrawn pictures (the `[target]` comment on #61). `calm` takes the filter box at the top of the panel, as the counts' row says every panel starts (the answer to the review of PR #63).
- 2026-12-03: the fold-out does not jump from hover to open (the owner, #67, after the build of PR #63 on the NUC, with a recording; the owner's decision on #67). Hover and open have the same text column and width, from the row's name to the row's padding; the hover only adds its box, with its left edge where the guide line is when open, and its text as high as the open fold-out's. A little more room above and below the lines between the fold-out's parts, the same in both. A value of parts breaks only between its parts (at " · "), never inside a date, a time, a hash or a model's name, the dot ending the line; a part too wide ends with "…" and shows whole on hover, as the name on line 1. A click on a job's hash copies the whole hash, and VS Code says "Copied" in the status bar for two seconds. The fold-out's open state is kept across a refresh while `wb` still prints the job. Redrawn in `main` and `trust`.
- 2026-12-03: the guide line beside an open fold-out is grey, solid and 1 px, the same as the lines between the fold-out's parts, so that it and the line across the foot read as one "L" (the owner, #67, after the build of PR #68 at 05817f2 on the NUC, [the `[target]` comment on #67](https://github.com/fa1k3n/watchbill-vscode/issues/67#issuecomment-7389000078)). It brightens a little when the row is hovered or selected, as VS Code's active indent guide does: the "L" takes `tree.indentGuidesStroke`, the colour VS Code draws the guide of the active element in. Colour stays on the icon alone. This replaces the decision on #61 that the guide line takes the icon's colour, 2 px, dashed. Redrawn in `main`.
- 2026-12-03: a copy icon beside each job's hash in the fold-out, VS Code's codicon `copy`, always shown so that it can be found (the owner, #67, a later decision on PR #68). It is the button that copies the hash, as the copy icons beside a value in VS Code's hovers and in GitLens's commit hover; the hash itself is text. Redrawn in `main` and `trust`.
- 2026-12-03: the data reaches the panel as it is read, and the panel shows its last reading at once (the owner's decision on #64). On opening, the rows of the last reading show at once, with their age said quietly, while VS Code's progress bar runs a new read; each plan's row takes its place as its line of `wb` comes, in place, without the list jumping, and the rows the new read does not name go when it ends. The last reading is kept in the extension's storage for this workspace, a cache whose loss changes nothing shown after the next read.
- 2026-12-04: the line that says the age of the last reading ("read 2 min ago") has about 6 px of room above it, so that it does not sit against VS Code's progress bar under the view's title (the owner, #64, after the build of PR #69 on the NUC). Its left edge stays with the filter box below it.
- 2026-12-04: an action on a row acts at once, also while a new read runs (the owner, #64, on the review of PR #69). Answer, Accept, Next and the gear's menu type their `wb` command into the terminal at once, and `wb` itself refuses where the plan has moved on; copying a job's hash is at once. The extension does not wait for the read: it decides nothing that `wb` decides.
- 2026-12-04: the room at the top belongs to the panel, not to the read line (the owner, #71, on the NUC). With no read line, the filter box sat right against VS Code's progress bar under the view's title. Whatever comes first in the panel (the read line, the filter box, or the "Reading wb status." text) has about 6 px of room above it, the same in each case. This replaces the room above the read line of #64.
