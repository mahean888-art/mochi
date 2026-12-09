# Design freeze

The study design was frozen on 8 December 2026, before any participant played. From this point
the parts listed under "Frozen" do not change, because a change would make later runs
incomparable with earlier ones.

Engine version: 2.3.0

## Frozen

| Part | Where | Pinned by |
|---|---|---|
| The 28 genes and their ranges | `GENES` in `web/engine.js` | test "golden: the 28 gene ranges are frozen" |
| The drawing of a machine from its genes | `renderSVG` | test "golden: the renderer draws the same pictures" |
| The vault grid (two descriptors, 5 by 5, quintile edges) | `descriptors`, `CELL_EDGES`, `cellOf` | test "the shelf grid" |
| The run loop settings | `CONFIG` | test "golden: the loop settings are frozen" |
| The scheduler, the build rounds, the final and the stopping rule | `newRun`, `recordDuel`, `answerSpotlight` | test "golden: a fixed seed and a fixed player always give the same run" |
| The two questions and their wording | `QUESTIONS` | the golden run |
| Four runs per person, each question twice, in mirrored order | `questionFor` in `web/index.src.html` | |

Values at the freeze:

- Loop settings: 20 founders, 10 sort duels, 3 build rounds of 4 machines, mutation standard
  deviation 0.16, 0.11, 0.07 and 0.05 in the final, mutation rate 0.35, selection temperature 0.25,
  three wins in a row to settle, at most 36 duels.
- Vault edges: babyness 0.3747, 0.4621, 0.5379, 0.6253; machineness 0.3887, 0.4663, 0.5337, 0.6113.
- Renderer check (all genes at 0.5), SHA-256:
  `35c1e9b504d0402dfa009042384fb28d0e3495433ed16483213e206ffec59c64`
- Golden run fingerprint: 545914262

Every stored run carries the engine version it was made with. A run made with any other version
is left out of the analysis and listed as such in the Control room.

## Not frozen

- The second visit (`SWAP`, `buildSwap`, `buildRatings`, the rating items). It is closed for
  study codes until the IRB amendment is approved, and it freezes on the day it opens.
- Text and layout that do not change the two machines on the rigs, the question, or what is recorded.
- The analysis package, until the pre-registration is filed.

## Records removed before the freeze

Four runs played by the researcher under the code MM on 8 December 2026 were deleted. They were
made with engine 2.2.0, before the scheduler was changed so that no machine is on a rig in two
duels in a row. No other study records existed.
