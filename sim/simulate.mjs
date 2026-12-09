// Simulated players for Mochi. A test harness, not study data.
// Each simulated player has a stated preference function. They play the real engine exactly
// as a volunteer would, through nextDuel, recordDuel and answerSpotlight. The tests then check
// that a run settles on a machine that this preference rates highly, and that the preference
// model recovers the weights from the picks alone.
//
// Usage: node sim/simulate.mjs [outDir] [players] [runsPerPlayer] [seed]
import fs from "node:fs";
import path from "node:path";
import {
  GENES, GENE_INDEX, D, QUESTIONS, newRun, nextDuel, recordDuel, answerSpotlight, rngFor, hashSeed, normal, sigmoid,
  randomGenome, picksCSV, creaturesCSV, runsCSV,
} from "../web/engine.js";

// Stated preference weights per question, on genes centred at 0.5. Genes not listed have weight 0.
// These are assumptions for testing only, chosen to resemble the baby-schema literature.
export const TRUE_WEIGHTS = {
  home: { eyeSize: 2.4, eyeHeight: 1.6, headRoundness: 2.0, blush: 1.2, mouth: 1.4, bodySize: -1.0, lightness: 0.8, saturation: 0.6, pupilSize: 1.0, eyelid: -0.8 },
  trust: { mouth: 2.2, eyeSize: 0.8, facePlate: 1.2, headRoundness: 0.8, lightness: 1.0, saturation: -1.0, antenna: -0.8, eyeHeight: 0.6, eyelid: -1.0, screenFace: -1.0 },
};
export const PLAYER_SPREAD = 0.4; // standard deviation of each player's deviation from the shared weights
export const SIDE_BIAS = 0.15; // small preference for the left machine, in logits

export function weightVector(spec) {
  const w = new Array(D).fill(0);
  for (const [k, v] of Object.entries(spec)) w[GENE_INDEX[k]] = v;
  return w;
}

// Two kinds of stated preference.
//   linear: utility = w . (genes - 0.5). More of a liked feature is always better.
//   ideal:  utility = -sum of a_k (genes_k - m_k)^2. The player has one ideal machine m.
export const linearUtility = (w) => (genes) => genes.reduce((acc, v, k) => acc + w[k] * (v - 0.5), 0);
export const idealUtility = (ideal, a) => (genes) => -genes.reduce((acc, v, k) => acc + a[k] * (v - ideal[k]) ** 2, 0);

// Play one run to the end. noise = 1 is the Bradley-Terry choice rule; noise = 0 always picks
// the machine with the higher utility. The simulated player always answers yes at the Spotlight.
export function playRun(run, utility, { rng = rngFor("play", run.seed), noise = 1, sideBias = 0 } = {}) {
  for (let guard = 0; run.phase !== "done" && guard < 500; guard++) {
    if (run.phase === "spotlight") {
      answerSpotlight(run, true, null);
      continue;
    }
    const d = nextDuel(run);
    const eta = utility(run.creatures[d.left].genes) - utility(run.creatures[d.right].genes) + sideBias;
    const chooseLeft = noise === 0 ? eta >= 0 : rng() < sigmoid(eta / noise);
    recordDuel(run, { left: d.left, right: d.right, chosen: chooseLeft ? d.left : d.right, ms: Math.round(900 + 1800 * rng()), at: null });
  }
  return run;
}

// Share of random machines that a utility rates below the given machine (0 to 1).
export function percentile(utility, genes, seed = 1, n = 4000) {
  const rng = rngFor("percentile", seed);
  const u = utility(genes);
  let below = 0;
  for (let i = 0; i < n; i++) if (utility(randomGenome(rng)) < u) below++;
  return below / n;
}

export function runSimulation({ players = 3, runsPerPlayer = 4, seed = 20261101 } = {}) {
  const people = [];
  for (let r = 0; r < players; r++) {
    const rng = rngFor(seed, "player", r);
    const w = {};
    for (const q of Object.keys(QUESTIONS)) w[q] = weightVector(TRUE_WEIGHTS[q]).map((v) => v + PLAYER_SPREAD * normal(rng));
    people.push({ code: `S${String(r + 1).padStart(2, "0")}`, w });
  }
  const runs = [];
  let runNo = 0;
  for (let s = 0; s < runsPerPlayer; s++) {
    for (const person of people) {
      runNo++;
      // Each simulated player alternates questions, like the study plan.
      const question = (s + people.indexOf(person)) % 2 === 0 ? "home" : "trust";
      const id = `sim-${String(runNo).padStart(3, "0")}`;
      const run = newRun({ seed: hashSeed(seed, id), question, id, participant: person.code });
      run.startedAt = null;
      playRun(run, linearUtility(person.w[question]), { rng: rngFor(seed, "choices", id), sideBias: SIDE_BIAS });
      runs.push(run);
    }
  }
  return { runs, people };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] || "data/sim";
  const players = Number(process.argv[3] || 3);
  const runsPerPlayer = Number(process.argv[4] || 4);
  const seed = Number(process.argv[5] || 20261101);
  const { runs } = runSimulation({ players, runsPerPlayer, seed });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "picks.csv"), picksCSV(runs));
  fs.writeFileSync(path.join(out, "creatures.csv"), creaturesCSV(runs));
  fs.writeFileSync(path.join(out, "runs.csv"), runsCSV(runs));
  const truth = { genes: GENES.map((g) => g.key), side_bias: SIDE_BIAS, rater_spread: PLAYER_SPREAD, weights: {} };
  for (const q of Object.keys(QUESTIONS)) truth.weights[q] = weightVector(TRUE_WEIGHTS[q]);
  fs.writeFileSync(path.join(out, "truth.json"), JSON.stringify(truth, null, 2));
  const picks = runs.reduce((a, r) => a + r.picks.length, 0);
  console.log(`runs=${runs.length} picks=${picks} confirmed=${runs.filter((r) => r.ended === "confirmed").length}`);
}
