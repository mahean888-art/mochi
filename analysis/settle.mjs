// Simulated players with a stated preference, run through the real engine: where a run ends and how long it takes.
//   node analysis/settle.mjs > <dir>/sim_settle.json
// "linear" players follow one weight per gene, "ideal" players an ideal machine inside the space; "noisy" picks follow the logistic rule.
import { newRun, hashSeed, rngFor, randomGenome, D, GENE_INDEX } from "../web/engine.js";
import { TRUE_WEIGHTS, weightVector, linearUtility, idealUtility, playRun, percentile, PLAYER_SPREAD } from "../sim/simulate.mjs";
import { normal } from "../web/engine.js";
const N = 400; const out = {};
for (const [name, noise, kind] of [["linear_noisy", 1, "linear"], ["linear_exact", 0, "linear"], ["ideal_noisy", 1, "ideal"], ["ideal_exact", 0, "ideal"]]) {
  const pc = [], len = [];
  for (let i = 0; i < N; i++) {
    const q = i % 2 ? "trust" : "home";
    const rng = rngFor("simplayer", name, i);
    let u;
    if (kind === "linear") { const w = weightVector(TRUE_WEIGHTS[q]).map((v) => v + PLAYER_SPREAD * normal(rng)); u = linearUtility(w); }
    else { const ideal = randomGenome(rng); const a = new Array(D).fill(0).map(() => 4 + 8 * rng()); u = idealUtility(ideal, a); }
    const run = playRun(newRun({ seed: hashSeed("simrun", name, i), question: q, id: `s${i}`, participant: "sim" }), u, { rng, noise });
    pc.push(percentile(u, run.creatures[run.final].genes, i, 2000)); len.push(run.picks.length);
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length; const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  out[name] = { percentile_mean: mean(pc), percentile_median: med(pc), picks_mean: mean(len), picks_median: med(len), share_25: mean(len.map((l) => +(l === 25))) };
}
console.log(JSON.stringify(out, null, 1));
