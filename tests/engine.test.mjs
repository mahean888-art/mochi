// Engine tests. Run with: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  D, GENES, GRID, CONFIG, QUESTIONS, renderSVG, randomGenome, rngFor, normal, sigmoid, descriptors, cellOf,
  fitItemBT, fitFeatureBT, predictLeft, newRun, nextDuel, recordDuel, answerSpotlight, liveIds, replayRun,
  runFingerprint, ancestry, creatureName, serialOf, traitWords, picksToRows, picksCSV, creaturesCSV, runsCSV,
} from "../web/engine.js";
import { runSimulation, playRun, percentile, linearUtility, idealUtility, weightVector, TRUE_WEIGHTS } from "../sim/simulate.mjs";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const randomPlayer = () => 0; // utility 0 for every machine: each pick is a coin flip

// Play a run and stop at each Spotlight so the caller decides the answer.
function play(run, rng, answer = () => true) {
  for (let guard = 0; run.phase !== "done" && guard < 500; guard++) {
    if (run.phase === "spotlight") {
      answerSpotlight(run, answer(run));
      continue;
    }
    const d = nextDuel(run);
    recordDuel(run, { left: d.left, right: d.right, chosen: rng() < 0.5 ? d.left : d.right });
  }
  return run;
}

// ---------------------------------------------------------------- genome and drawing
test("genome has 28 genes with valid ranges", () => {
  assert.equal(D, 28);
  for (const g of GENES) assert.ok(g.max > g.min, g.key);
  assert.equal(new Set(GENES.map((g) => g.key)).size, D);
});

test("rendering is deterministic: same genome, same picture", () => {
  const g = randomGenome(rngFor(7));
  assert.equal(renderSVG(g), renderSVG([...g]));
  assert.notEqual(renderSVG(g), renderSVG(randomGenome(rngFor(8))));
  assert.match(renderSVG(g), /^<svg[^>]*viewBox="0 0 200 200"/);
});

test("the shelf grid: every genome maps to a valid cubby and random genomes fill all 25 evenly", () => {
  const rng = rngFor(3);
  const count = {};
  const n = 50000;
  for (let i = 0; i < n; i++) {
    const g = randomGenome(rng);
    for (const v of descriptors(g)) assert.ok(v >= 0 && v <= 1);
    const cell = cellOf(g);
    const [a, b] = cell.split(",").map(Number);
    assert.ok(a >= 0 && a < GRID && b >= 0 && b < GRID);
    count[cell] = (count[cell] || 0) + 1;
  }
  assert.equal(Object.keys(count).length, GRID * GRID);
  for (const c of Object.values(count)) assert.ok(Math.abs(c / n - 0.04) < 0.006, `cubby share ${c / n}`);
});

// ---------------------------------------------------------------- preference models
test("creature-level Bradley-Terry ranks a clearly stronger item first", () => {
  const strengths = { a: 3, b: 1, c: 0.3 };
  const rng = rngFor(11);
  const picks = [];
  const ids = Object.keys(strengths);
  for (let i = 0; i < 3000; i++) {
    const x = ids[Math.floor(rng() * 3)];
    const y = ids[Math.floor(rng() * 3)];
    if (x === y) continue;
    const p = strengths[x] / (strengths[x] + strengths[y]);
    picks.push(rng() < p ? { winner: x, loser: y } : { winner: y, loser: x });
  }
  const s = fitItemBT(ids, picks);
  assert.ok(s.a > s.b && s.b > s.c);
  assert.ok(Math.abs(s.a - s.b - Math.log(3)) < 0.2);
});

test("feature-level Bradley-Terry recovers known weights from generated picks", () => {
  const rng = rngFor(5);
  const w = new Array(D).fill(0);
  w[0] = 2; w[6] = -1.5; w[10] = 1;
  const rows = [];
  for (let i = 0; i < 6000; i++) {
    const xl = randomGenome(rng).map((v) => v - 0.5);
    const xr = randomGenome(rng).map((v) => v - 0.5);
    let eta = 0.2;
    for (let k = 0; k < D; k++) eta += w[k] * (xl[k] - xr[k]);
    rows.push({ xl, xr, y: rng() < sigmoid(eta) ? 1 : 0 });
  }
  const m = fitFeatureBT(rows, { lambda: 0.1 });
  assert.ok(Math.abs(m.weights[0] - 2) < 0.3);
  assert.ok(Math.abs(m.weights[6] + 1.5) < 0.3);
  assert.ok(Math.abs(m.weights[10] - 1) < 0.3);
  assert.ok(Math.abs(m.bias - 0.2) < 0.15);
  const p = predictLeft(m, rows[0].xl, rows[0].xr);
  assert.ok(p > 0 && p < 1);
});

// ---------------------------------------------------------------- the run loop
test("a run starts with 20 founders in 20 different cubbies and shows each exactly once", () => {
  const run = newRun({ seed: 99, question: "home" });
  const founders = Object.values(run.creatures);
  assert.equal(founders.length, CONFIG.founders);
  assert.equal(new Set(founders.map((c) => c.cell)).size, CONFIG.founders);
  const shown = [];
  const rng = rngFor(1);
  for (let i = 0; i < CONFIG.exploreDuels; i++) {
    const d = nextDuel(run);
    assert.equal(d.phase, "explore");
    shown.push(d.left, d.right);
    recordDuel(run, { left: d.left, right: d.right, chosen: rng() < 0.5 ? d.left : d.right });
  }
  assert.equal(new Set(shown).size, 2 * CONFIG.exploreDuels);
  assert.equal(run.phase, "refine");
});

test("each generation is built from shelf elites, with smaller mutation every time", () => {
  const run = newRun({ seed: 4, question: "trust" });
  const rng = rngFor(4, "t");
  const events = [];
  while (run.phase !== "final") {
    const d = nextDuel(run);
    const shelfBefore = new Set(Object.values(run.archive));
    const { event } = recordDuel(run, { left: d.left, right: d.right, chosen: rng() < 0.5 ? d.left : d.right });
    if (event && event.type === "generation") {
      events.push(event);
      assert.equal(event.children.length, CONFIG.generationDuels);
      for (const id of event.children) {
        const c = run.creatures[id];
        assert.equal(c.gen, event.gen);
        assert.equal(c.parents.length, 2);
        assert.notEqual(c.parents[0], c.parents[1]);
        for (const p of c.parents) assert.ok(Object.values(run.archive).includes(p), "parent is a shelf elite");
        for (const v of c.genes) assert.ok(v >= 0 && v <= 1);
      }
    }
    assert.ok(shelfBefore.size > 0);
  }
  assert.deepEqual(events.map((e) => e.gen), [1, 2, 3]);
  assert.ok(events[0].sigma > events[1].sigma && events[1].sigma > events[2].sigma);
  assert.ok(CONFIG.sigma[CONFIG.sigma.length - 1] > CONFIG.finalSigma);
  assert.equal(run.picks.length, CONFIG.exploreDuels + CONFIG.refineGenerations * CONFIG.generationDuels);
});

test("the stronger machine holds each cubby", () => {
  const run = play(newRun({ seed: 12, question: "home" }), rngFor(12));
  for (const [cell, id] of Object.entries(run.archive)) {
    assert.equal(run.creatures[id].cell, cell);
    const tested = new Set(run.picks.flatMap((p) => [p.left, p.right]));
    for (const other of tested) {
      if (run.creatures[other].cell === cell) assert.ok(run.strength[id] >= run.strength[other]);
    }
  }
});

test("over 300 runs: no pair repeats, a machine that loses never returns, and length stays in bounds", () => {
  const minLength = CONFIG.exploreDuels + CONFIG.refineGenerations * CONFIG.generationDuels + CONFIG.holdToSettle;
  for (let s = 0; s < 300; s++) {
    const run = play(newRun({ seed: s, question: s % 2 ? "home" : "trust" }), rngFor("coin", s));
    const pairs = new Set();
    const lost = new Set();
    for (const p of run.picks) {
      assert.notEqual(p.left, p.right);
      const key = [p.left, p.right].sort().join("~");
      assert.ok(!pairs.has(key), `seed ${s}: repeated pair ${key}`);
      pairs.add(key);
      assert.ok(!lost.has(p.left) && !lost.has(p.right), `seed ${s}: a beaten machine came back`);
      lost.add(p.chosen === p.left ? p.right : p.left);
    }
    assert.ok(run.picks.length >= minLength && run.picks.length <= CONFIG.maxDuels, `seed ${s}: ${run.picks.length} picks`);
    assert.ok(run.ended === "confirmed" || run.ended === "cap");
    assert.ok(run.final && !lost.has(run.final), "the final machine is unbeaten");
  }
});

test("before the final, no machine is on a rig in two duels in a row", () => {
  for (let s = 0; s < 200; s++) {
    const run = play(newRun({ seed: 400 + s, question: s % 2 ? "home" : "trust" }), rngFor("rest", s));
    for (let i = 1; i < run.picks.length; i++) {
      const p = run.picks[i], q = run.picks[i - 1];
      if (p.phase === "final") break;
      assert.ok(![p.left, p.right].some((x) => x === q.left || x === q.right), `seed ${s}: pick ${p.n} repeats a machine from pick ${q.n}`);
    }
  }
});

test("the Spotlight opens only after three wins in a row, and 'keep looking' sends the champion back", () => {
  const run = newRun({ seed: 21, question: "home" });
  const rng = rngFor(21);
  while (run.phase !== "spotlight") {
    const d = nextDuel(run);
    recordDuel(run, { left: d.left, right: d.right, chosen: rng() < 0.5 ? d.left : d.right });
  }
  const last = run.picks.slice(-CONFIG.holdToSettle);
  for (const p of last) assert.equal(p.chosen, run.champion);
  assert.equal(nextDuel(run), null);
  assert.throws(() => recordDuel(run, { left: "x", right: "y", chosen: "x" }));
  const champion = run.champion;
  const at = run.picks.length;
  answerSpotlight(run, false);
  assert.equal(run.phase, "final");
  assert.equal(run.hold, 0);
  const d = nextDuel(run);
  assert.ok(d.left === champion || d.right === champion);
  recordDuel(run, { left: d.left, right: d.right, chosen: champion });
  assert.equal(run.phase, "final", "one more win is not enough after saying no");
  assert.equal(run.picks.length, at + 1);
});

test("a player who never says yes is stopped at the cap", () => {
  const run = play(newRun({ seed: 8, question: "trust" }), rngFor(8), () => false);
  assert.equal(run.ended, "cap");
  assert.ok(run.picks.length <= CONFIG.maxDuels);
  assert.ok(run.final);
});

// ---------------------------------------------------------------- replay
test("replaying the log rebuilds the identical run", () => {
  for (const seed of [123, 124, 125]) {
    const run = play(newRun({ seed, question: "home", id: "r", participant: "P" }), rngFor(seed), (r) => r.answers.length > 0);
    const rebuilt = replayRun(run, run.picks, run.answers);
    assert.equal(runFingerprint(rebuilt), runFingerprint(run));
    assert.deepEqual(rebuilt.creatures, run.creatures);
    assert.deepEqual(rebuilt.archive, run.archive);
    assert.equal(rebuilt.final, run.final);
    assert.equal(rebuilt.ended, run.ended);
  }
});

test("replay works on a run that is still in progress", () => {
  const run = newRun({ seed: 55, question: "trust" });
  const rng = rngFor(55);
  for (let i = 0; i < 13; i++) {
    const d = nextDuel(run);
    recordDuel(run, { left: d.left, right: d.right, chosen: rng() < 0.5 ? d.left : d.right });
  }
  const rebuilt = replayRun(run, run.picks, run.answers);
  assert.deepEqual(nextDuel(rebuilt), nextDuel(run));
});

test("replay rejects a tampered log", () => {
  const run = play(newRun({ seed: 9, question: "home" }), rngFor(9));
  const swapped = run.picks.map((p) => ({ ...p }));
  swapped[12].left = "G0-01";
  swapped[12].right = "G0-02";
  assert.throws(() => replayRun(run, swapped, run.answers));
  const flipped = run.picks.map((p) => ({ ...p }));
  flipped[3].chosen = flipped[3].chosen === flipped[3].left ? flipped[3].right : flipped[3].left;
  assert.throws(() => replayRun(run, flipped, run.answers));
});

// ---------------------------------------------------------------- settling on a stated preference
// A simulated player with a stated preference function plays the real loop. The machine the
// run settles on should be one that this preference rates far above a random machine.
test("a run settles on a machine the player's stated preference rates highly", () => {
  const n = 200;
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const finals = { exact: [], noisy: [], ideal: [], coin: [], explore: [] };
  for (let i = 0; i < n; i++) {
    const q = i % 2 ? "home" : "trust";
    const w = weightVector(TRUE_WEIGHTS[q]).map((v, k) => v + 0.4 * normal(rngFor("w", i, k)));
    const u = linearUtility(w);
    const exact = playRun(newRun({ seed: 9000 + i, question: q }), u, { noise: 0 });
    finals.exact.push(percentile(u, exact.creatures[exact.final].genes, i, 1000));
    finals.explore.push(mean(exact.picks.slice(0, CONFIG.exploreDuels).map((p) => percentile(u, exact.creatures[p.chosen].genes, i, 300))));
    const noisy = playRun(newRun({ seed: 9000 + i, question: q }), u, { noise: 1 });
    finals.noisy.push(percentile(u, noisy.creatures[noisy.final].genes, i, 1000));
    const coin = playRun(newRun({ seed: 9000 + i, question: q }), randomPlayer, { noise: 1 });
    finals.coin.push(percentile(u, coin.creatures[coin.final].genes, i, 1000));
    // A player with one ideal machine in the interior of the design space.
    const r = rngFor("ideal", i);
    const ideal = randomGenome(r).map((v) => 0.15 + 0.7 * v);
    const ui = idealUtility(ideal, GENES.map(() => 2 + 6 * r()));
    const run = playRun(newRun({ seed: 9000 + i, question: q }), ui, { noise: 1 });
    finals.ideal.push(percentile(ui, run.creatures[run.final].genes, i, 1000));
  }
  assert.ok(mean(finals.exact) > 0.95, `exact player: ${mean(finals.exact)}`);
  assert.ok(mean(finals.noisy) > 0.85, `noisy player: ${mean(finals.noisy)}`);
  assert.ok(mean(finals.ideal) > 0.9, `ideal-point player: ${mean(finals.ideal)}`);
  assert.ok(mean(finals.exact) > mean(finals.explore) + 0.2, "breeding improves on the first-round winners");
  assert.ok(Math.abs(mean(finals.coin) - 0.5) < 0.08, `a coin-flip player lands anywhere: ${mean(finals.coin)}`);
});

test("the preference model recovers the stated weights from the picks of many runs", () => {
  const { runs } = runSimulation({ players: 20, runsPerPlayer: 4, seed: 7 });
  for (const q of Object.keys(QUESTIONS)) {
    const rows = runs.filter((r) => r.question === q).flatMap((r) => picksToRows(r));
    const m = fitFeatureBT(rows);
    const t = weightVector(TRUE_WEIGHTS[q]);
    const mw = m.weights.reduce((a, b) => a + b) / D;
    const mt = t.reduce((a, b) => a + b) / D;
    let sxy = 0, sxx = 0, syy = 0;
    for (let k = 0; k < D; k++) {
      sxy += (m.weights[k] - mw) * (t[k] - mt);
      sxx += (m.weights[k] - mw) ** 2;
      syy += (t[k] - mt) ** 2;
    }
    assert.ok(sxy / Math.sqrt(sxx * syy) > 0.9, `${q}: r = ${sxy / Math.sqrt(sxx * syy)}`);
  }
});

// ---------------------------------------------------------------- cards and exports
test("a machine's name, serial, traits and family tree are fixed by the run", () => {
  const run = play(newRun({ seed: 31, question: "home" }), rngFor(31));
  const g = run.creatures[run.final].genes;
  assert.equal(creatureName(g), creatureName([...g]));
  assert.match(creatureName(g), /^[A-Z][a-z]{3,8}$/);
  assert.match(serialOf(g), /^MK-[0-9A-F]{4}$/);
  const traits = traitWords(g);
  assert.ok(traits.length >= 3 && traits.length <= 6);
  const tree = ancestry(run, run.final);
  assert.equal(tree[tree.length - 1], run.final);
  for (let i = 1; i < tree.length; i++) assert.ok(run.creatures[tree[i - 1]].gen <= run.creatures[tree[i]].gen);
  for (const id of tree) for (const p of run.creatures[id].parents || []) assert.ok(tree.includes(p));
});

test("CSV exports have one row per pick, per machine and per run", () => {
  const { runs } = runSimulation({ players: 2, runsPerPlayer: 2, seed: 1 });
  const picks = runs.reduce((a, r) => a + r.picks.length, 0);
  const machines = runs.reduce((a, r) => a + Object.keys(r.creatures).length, 0);
  assert.equal(picksCSV(runs).split("\n").length, picks + 1);
  assert.equal(picksCSV(runs).split("\n")[0].split(",").length, 13 + 2 * D);
  assert.equal(creaturesCSV(runs).split("\n").length, machines + 1);
  assert.equal(runsCSV(runs).split("\n").length, runs.length + 1);
  assert.equal(new Set(picksCSV(runs).split("\n").slice(1).map((l) => l.split(",")[0])).size, picks);
});

test("the simulation is reproducible for a fixed seed", () => {
  const a = runSimulation({ players: 2, runsPerPlayer: 2, seed: 77 }).runs;
  const b = runSimulation({ players: 2, runsPerPlayer: 2, seed: 77 }).runs;
  assert.equal(picksCSV(a), picksCSV(b));
});

test("normal draws have mean near 0 and sd near 1", () => {
  const rng = rngFor(2);
  const xs = Array.from({ length: 20000 }, () => normal(rng));
  const m = xs.reduce((a, b) => a + b) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
  assert.ok(Math.abs(m) < 0.03 && Math.abs(sd - 1) < 0.03);
});

// ---------------------------------------------------------------- golden tests
// These pin the frozen study design (engine 2.3.0). Any change to a gene's range, the drawing,
// the loop settings or the scheduler changes one of these values and fails here.
test("golden: the 28 gene ranges are frozen", () => {
  const frozen = [["headWidth",0.72,1.15],["headHeight",0.72,1.08],["headRoundness",0.15,1],["earShape",0,1],["earSize",0.45,1.2],["earSpread",-0.15,0.35],["eyeSize",5,17],["eyeSpacing",17,33],["eyeHeight",-14,12],["eyeShine",0,1],["mouth",0,1],["mouthWidth",6,22],["blush",0,1],["bodySize",0.62,1.18],["limbLength",0,1],["antenna",0,1],["facePlate",0,1],["hue",8,318],["saturation",0.14,0.6],["lightness",0.36,0.7],["pupilSize",0,1],["eyelid",0,1],["armLength",0,1],["chestPanel",0,1],["chestLight",0,1],["gloss",0,1],["screenFace",0,1],["seams",0,1]];
  assert.deepEqual(GENES.map((g) => [g.key, g.min, g.max]), frozen);
});

test("golden: the loop settings are frozen", () => {
  assert.deepEqual(CONFIG, {
    founders: 20, exploreDuels: 10, generationDuels: 4, refineGenerations: 3, sigma: [0.16, 0.11, 0.07],
    finalBuildEvery: 2, finalCross: 0.3, finalSigma: 0.05, mutationRate: 0.35, selectionTemperature: 0.25, holdToSettle: 3, maxDuels: 36,
  });
});

test("golden: the renderer draws the same pictures as when the design was frozen", () => {
  assert.equal(sha(renderSVG(new Array(D).fill(0.5))), "35c1e9b504d0402dfa009042384fb28d0e3495433ed16483213e206ffec59c64");
  assert.equal(sha(renderSVG(randomGenome(rngFor(7)))), "e89b8682fd2711551998713984cb18399f7ed88452ac6b59a9a6627ec0bedc65");
});

test("golden: a fixed seed and a fixed player always give the same run", () => {
  const run = playRun(newRun({ seed: 20261101, question: "home", id: "golden" }), linearUtility(weightVector(TRUE_WEIGHTS.home)), { noise: 0 });
  assert.equal(runFingerprint(run), 545914262);
  assert.equal(sha(picksCSV([run])), "c17934833a85281d57e137812ccd89c595347ace9821eab750dcba8014f5640d");
});

// ---------------------------------------------------------------- the second visit (the swap)
import { SWAP, RATING_ITEMS, matchFor, modelMachine, buildSwap, buildRatings, swapRecord, swapPicksCSV, ratingsCSV } from "../web/engine.js";

// A pool of finished runs by several simulated players, as the game builds it.
function swapPool(players = 8, seed = 3) {
  const { runs } = runSimulation({ players, runsPerPlayer: 4, seed });
  return { runs, pool: runs.map((r) => ({ run: r.id, owner: r.participant, question: r.question, genes: r.creatures[r.final].genes, match: matchFor(r) })) };
}

test("the match for a final sits in the same vault locker, is a different machine and is reproducible", () => {
  const { runs } = swapPool(3);
  for (const r of runs) {
    const m = matchFor(r);
    assert.equal(cellOf(m), r.creatures[r.final].cell);
    assert.notDeepEqual(m, r.creatures[r.final].genes);
    assert.deepEqual(m, matchFor(r));
    assert.ok(!Object.values(r.creatures).some((c) => c.genes.join() === m.join()), "the match was never in the run");
  }
});

test("the model's machine points along the fitted weights and reaches the edge of the design space", () => {
  const rng = rngFor(41);
  const w = new Array(D).fill(0);
  w[6] = 2.5; w[2] = 1.2; w[21] = -1.8;
  const rows = [];
  for (let i = 0; i < 4000; i++) {
    const xl = randomGenome(rng).map((v) => v - 0.5);
    const xr = randomGenome(rng).map((v) => v - 0.5);
    let eta = 0;
    for (let k = 0; k < D; k++) eta += w[k] * (xl[k] - xr[k]);
    rows.push({ xl, xr, y: rng() < sigmoid(eta) ? 1 : 0 });
  }
  const m = modelMachine(rows);
  assert.equal(m.picks, 4000);
  for (const v of m.genes) assert.ok(v >= 0 && v <= 1);
  assert.ok(m.genes[6] > 0.95, "the strongest liked feature is at its limit");
  assert.ok(m.genes[2] > 0.62 && m.genes[2] < 0.9);
  assert.ok(m.genes[21] < 0.25, "a disliked feature is pushed down");
  assert.ok(Math.abs(m.genes[10] - 0.5) < 0.12, "a feature with no weight stays near the middle");
  assert.ok(Math.max(...m.genes.map((v) => Math.abs(v - 0.5))) === 0.5);
});

test("a visit is 24 pairs in two question blocks with the planned mix of pair types", () => {
  const { pool } = swapPool();
  const models = { home: { genes: new Array(D).fill(0.7) }, trust: { genes: new Array(D).fill(0.3) } };
  for (const first of ["home", "trust"]) {
    const duels = buildSwap({ seed: 9, judge: "S01", pool, models, first });
    assert.equal(duels.length, 24);
    assert.deepEqual(duels.map((d) => d.n), Array.from({ length: 24 }, (_, i) => i + 1));
    assert.ok(duels.slice(0, 12).every((d) => d.question === first));
    assert.ok(duels.slice(12).every((d) => d.question !== first));
    for (const block of [duels.slice(0, 12), duels.slice(12)]) {
      const count = (t) => block.filter((d) => d.type === t).length;
      assert.deepEqual([count("same"), count("cross"), count("model"), count("rank")], [SWAP.perCell, SWAP.perCell, SWAP.modelPairs, SWAP.rankPairs]);
      for (const d of block) {
        const kinds = [d.left.kind, d.right.kind].sort().join("+");
        if (d.type === "same" || d.type === "cross") {
          assert.equal(kinds, "final+match");
          assert.equal(d.left.run, d.right.run, "a final meets its own match");
          assert.equal(d.left.built === d.question, d.type === "same");
        } else if (d.type === "model") {
          assert.equal(kinds, "final+model");
          assert.ok([d.left, d.right].every((m) => m.built === d.question));
        } else {
          assert.equal(kinds, "final+final");
          assert.notEqual(d.left.run, d.right.run);
          assert.ok([d.left, d.right].every((m) => m.built === d.question));
        }
      }
    }
  }
  const noModel = buildSwap({ seed: 9, judge: "S01", pool, models: {} });
  assert.equal(noModel.filter((d) => d.type === "model").length, 0);
  assert.equal(noModel.filter((d) => d.type === "rank").length, 2 * (SWAP.modelPairs + SWAP.rankPairs));
});

test("a judge never sees their own machines, and no final appears twice in a block", () => {
  const { pool } = swapPool(10);
  for (const judge of ["S01", "S04", "S10"]) {
    const duels = buildSwap({ seed: 5, judge, pool, models: { home: { genes: new Array(D).fill(0.6) } } });
    for (const d of duels) for (const m of [d.left, d.right]) assert.notEqual(m.owner, judge);
    for (const block of [duels.slice(0, 12), duels.slice(12)]) {
      const finals = block.flatMap((d) => [d.left, d.right]).filter((m) => m.kind === "final").map((m) => m.run);
      assert.equal(new Set(finals).size, finals.length);
    }
    for (const m of buildRatings({ seed: 5, judge, pool })) assert.notEqual(m.owner, judge);
  }
});

test("the plan is fixed by its seed, and screen sides are mixed", () => {
  const { pool } = swapPool();
  const a = buildSwap({ seed: 77, judge: "S02", pool });
  assert.deepEqual(a, buildSwap({ seed: 77, judge: "S02", pool }));
  assert.notDeepEqual(a, buildSwap({ seed: 78, judge: "S02", pool }));
  let finalLeft = 0, n = 0;
  for (let seed = 0; seed < 40; seed++) {
    for (const d of buildSwap({ seed, judge: "S02", pool })) {
      if (d.type === "same" || d.type === "cross") { n++; if (d.left.kind === "final") finalLeft++; }
    }
  }
  assert.ok(Math.abs(finalLeft / n - 0.5) < 0.06, `finals on the left: ${finalLeft / n}`);
});

test("exposure is spread: across many visits every final is shown about equally often", () => {
  const { pool } = swapPool(10);
  const usage = {};
  for (let j = 1; j <= 10; j++) {
    const judge = `S${String(j).padStart(2, "0")}`;
    for (const d of buildSwap({ seed: 100 + j, judge, pool, usage })) {
      for (const m of [d.left, d.right]) if (m.kind === "final") usage[m.run] = (usage[m.run] || 0) + 1;
    }
  }
  const counts = pool.map((p) => usage[p.run] || 0);
  assert.ok(Math.min(...counts) > 0, "every final was shown");
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 3, `spread ${Math.min(...counts)} to ${Math.max(...counts)}`);
});

test("the rated machines are four home finals, each with its match", () => {
  const { pool } = swapPool();
  const rated = buildRatings({ seed: 4, judge: "S03", pool });
  assert.equal(rated.length, 2 * SWAP.rated);
  assert.ok(rated.every((m) => m.built === "home"));
  const finals = rated.filter((m) => m.kind === "final").map((m) => m.run).sort();
  assert.deepEqual(rated.filter((m) => m.kind === "match").map((m) => m.run).sort(), finals);
  assert.equal(new Set(finals).size, SWAP.rated);
  assert.equal(RATING_ITEMS.length, 7);
});

test("second-visit records export one row per pick and per rating, and a final's record adds up", () => {
  const { pool } = swapPool();
  const session = { id: "v1", participant: "S01", duels: buildSwap({ seed: 1, judge: "S01", pool }), rated: buildRatings({ seed: 1, judge: "S01", pool }), picks: [], ratings: [] };
  session.duels.forEach((d, i) => session.picks.push({ n: d.n, chosen: i % 3 ? "left" : "right", ms: 900, at: null }));
  session.rated.forEach((m) => session.ratings.push({ n: m.n, values: Object.fromEntries(RATING_ITEMS.map((it) => [it.key, 1 + (m.n % it.max)])), ms: 4000, at: null }));
  const picks = swapPicksCSV([session]).split("\n");
  assert.equal(picks.length, 25);
  assert.equal(picks[0].split(",").length, 17 + 2 * D);
  assert.equal(picks[1].split(",").length, 17 + 2 * D);
  const ratings = ratingsCSV([session]).split("\n");
  assert.equal(ratings.length, 2 * SWAP.rated + 1);
  assert.equal(ratings[1].split(",").length, 7 + RATING_ITEMS.length + 2 + D);
  let shown = 0, won = 0;
  for (const p of pool) { const r = swapRecord([session], p.run); shown += r.shown; won += r.won; assert.ok(r.won <= r.shown); }
  const finalsShown = session.duels.flatMap((d) => [d.left, d.right]).filter((m) => m.kind === "final").length;
  assert.equal(shown, finalsShown);
  assert.ok(won > 0 && won < shown);
});
