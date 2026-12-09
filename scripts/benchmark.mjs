// Timing of each engine step. A run has at most 36 picks, so the run loop has a fixed upper
// cost; only the preference model, fitted across all runs, grows with the size of the study.
// Usage: node scripts/benchmark.mjs > docs/benchmark.json
import { performance } from "node:perf_hooks";
import os from "node:os";
import { newRun, nextDuel, recordDuel, replayRun, fitFeatureBT, picksToRows, CONFIG } from "../web/engine.js";
import { runSimulation, playRun } from "../sim/simulate.mjs";

function time(fn, reps) {
  for (let i = 0; i < Math.min(5, reps); i++) fn(); // warm-up
  const t0 = performance.now();
  for (let i = 0; i < reps; i++) fn();
  return (performance.now() - t0) / reps;
}

const out = { node: process.version, cpu: os.cpus()[0]?.model ?? "unknown", note: "Single-threaded; mean milliseconds per call after warm-up.", run: {}, model: [] };

// One run: the longest possible (the player never says yes) and a typical one.
const longest = newRun({ seed: 8, question: "home" });
playRun(longest, () => 0, { noise: 1 });
const typical = playRun(newRun({ seed: 3, question: "home" }), () => 0, { noise: 1 });
let seed = 100;
out.run = {
  max_picks: CONFIG.maxDuels,
  typical_picks: typical.picks.length,
  machines_in_typical_run: Object.keys(typical.creatures).length,
  newRun_ms: +time(() => newRun({ seed: seed++, question: "home" }), 200).toFixed(4),
  // Mean cost of one pick over a whole run, including every refit, shelf rebuild and generation.
  recordDuel_ms: +time(() => {
    const r = newRun({ seed: 5, question: "home" });
    playRun(r, () => 0, { noise: 1 });
  }, 50).toFixed(4),
  replay_typical_ms: +time(() => replayRun(typical, typical.picks, typical.answers), 50).toFixed(3),
};
out.run.recordDuel_ms = +(out.run.recordDuel_ms / playRun(newRun({ seed: 5, question: "home" }), () => 0, { noise: 1 }).picks.length).toFixed(4);

// The preference model across runs: cost grows linearly with the number of picks.
for (const players of [5, 10, 20, 40, 80]) {
  const { runs } = runSimulation({ players, runsPerPlayer: 4, seed: 1 });
  const rows = runs.filter((r) => r.question === "home").flatMap((r) => picksToRows(r));
  out.model.push({
    players,
    runs: runs.length,
    picks: runs.reduce((a, r) => a + r.picks.length, 0),
    picks_one_question: rows.length,
    featureBT_ms: +time(() => fitFeatureBT(rows, { lambda: 1 }), 5).toFixed(3),
    replay_all_ms: +time(() => runs.forEach((r) => replayRun(r, r.picks, r.answers)), 2).toFixed(2),
  });
}
console.log(JSON.stringify(out, null, 2));
