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
| `resources.png` | Resources and their queues | #8 |
| `calm.png` | Nothing needs you | #1 |
| `settings-*.png` | Settings: checks, runners, trust | #3, #7 |
| `send.png` | Send to wb: a selection taken in as a job, with its source and level | #13 |
| `jobs.png` | Jobs not planned, at the top of the sidebar; a plan made of the jobs picked | #13 |
| `plan.png` | A plan before acceptance: its jobs, its file, a ✕ on each row, the check | #13 |

## How the pictures are made

`send.png`, `jobs.png` and `plan.png` are drawn as HTML in [`src/`](src/): `kit.css` holds the look, and `build.py` writes each screen from one sidebar, so the screens agree. To change one, edit `build.py`, run it, and take each page at 1440 × 900:

```sh
cd docs/target/src && python3 build.py
google-chrome --headless=new --hide-scrollbars --window-size=1440,900 --screenshot=../send.png "file://$PWD/send.html"
```

The pictures of 2026-11-28 have no source yet. Each is drawn this way when it is next changed (#12).

## Decisions

- 2026-11-29: how work comes in (#13). Send to wb on any selection, which types `wb add --source` (fa1k3n/watchbill#364); Jobs not planned at the top of the sidebar, where the person picks freely which jobs go into a plan (fa1k3n/watchbill#365); a plan before acceptance with a ✕ on each job (`wb rm`) and on each row of its file (`wb plan edit --drop`, fa1k3n/watchbill#420), and the check (`wb plan accept -n`, fa1k3n/watchbill#401). The new pictures use the roles' new names (fa1k3n/watchbill#406): coder, not build.
