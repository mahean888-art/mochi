# Analysis

The analysis of the study records, as registered in `docs/preregistration.md`.

    node analysis/prepare.mjs <export.json> <dir> <key file>
    python3 analysis/study.py <dir>
    python3 analysis/study.py <dir> --strict
    node analysis/settle.mjs > <dir>/sim_settle.json
    python3 analysis/figures.py <dir> <dir>/fig

`prepare.mjs` reads the JSON exported from the Control room. It replays every run with the engine and checks that the replay ends on the stored machine, replaces nicknames with random labels (P01, P02, ...) and writes `study.json`. The key file links labels to nicknames. Keep it private and outside the repository.

`study.py` applies the registered exclusions and writes `results.json`: held-out accuracy with the baby-schema baseline, feature weights with bootstrap intervals over participants, the Holm correction for the five registered weights, sensitivity in percentage points, the Sort-only refit, random players, and the second-visit shares and rating differences. `--strict` repeats everything without the participants who had a run left out by the side rule and writes `results-strict.json`. That set was not registered.

`settle.mjs` runs simulated players who have a stated preference through the engine. It uses no study records.

Tests: `python3 -m pytest analysis/tests/test_study.py` checks the model fit against scikit-learn, the recovery of known weights and the Holm correction.

The export, `study.json` and the key file contain or link to nicknames and times. They are not in the repository.
