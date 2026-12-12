// Turns the Control room's "Everything (JSON)" export into the tables the analysis reads.
//   node analysis/prepare.mjs <export.json> <outDir> <keyFile>
// 1. Every run is rebuilt from its seed and picks with the frozen engine. A run that does not
//    replay is reported and left out.
// 2. Nicknames are replaced by labels P01, P02, ... in random order. The key that links a label
//    to a nickname is written to <keyFile>, which stays private and out of the repository.
// 3. The match of each final machine is drawn again from the run's seed (matchFor), so a final
//    and its match can be compared on features.
// It also simulates players who pick at random, for the pre-registered check on settling.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  ENGINE_VERSION, GENES, QUESTIONS, replayRun, picksToRows, matchFor, cellOf, descriptors, newRun, nextDuel, recordDuel,
  answerSpotlight, rngFor, hashSeed,
} from "../web/engine.js";

const [, , exportFile, outDir, keyFile] = process.argv;
if (!exportFile || !outDir || !keyFile) throw new Error("usage: node analysis/prepare.mjs <export.json> <outDir> <keyFile>");
const raw = JSON.parse(fs.readFileSync(exportFile, "utf8"));
if (raw.engine !== ENGINE_VERSION) throw new Error(`export is from engine ${raw.engine}, this is ${ENGINE_VERSION}`);
fs.mkdirSync(outDir, { recursive: true });

// ---- labels
let key;
if (fs.existsSync(keyFile)) key = JSON.parse(fs.readFileSync(keyFile, "utf8"));
else {
  const names = [...new Set(raw.runs.map((r) => r.participant))];
  for (let i = names.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [names[i], names[j]] = [names[j], names[i]]; }
  key = Object.fromEntries(names.map((n, i) => [n, `P${String(i + 1).padStart(2, "0")}`]));
  fs.writeFileSync(keyFile, JSON.stringify(key, null, 2) + "\n");
}
const label = (name) => { if (name === null || name === undefined) return null; if (!key[name]) throw new Error(`no label for a participant`); return key[name]; };

// ---- runs and picks
const runs = [], picks = [], failed = [];
const runLabel = {};
const byPerson = {};
for (const r of [...raw.runs].sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)))) {
  let run;
  try { run = replayRun({ seed: r.seed, question: r.question, id: r.id, participant: r.participant }, r.picks, r.answers); }
  catch (e) { failed.push({ id: r.id, why: e.message }); continue; }
  if (run.final !== r.final || run.ended !== r.ended) { failed.push({ id: r.id, why: "replay ends differently" }); continue; }
  const who = label(r.participant);
  const order = (byPerson[who] = (byPerson[who] || 0) + 1);
  const id = `${who}-R${order}`;
  runLabel[r.id] = id;
  const final = run.creatures[run.final];
  const left = r.picks.filter((p) => p.side === "left").length;
  runs.push({
    run: id, participant: who, order, question: r.question, picks: r.picks.length, ended: r.ended,
    answers: r.answers.map((a) => ({ after: a.after, yes: a.yes })), leftShare: left / r.picks.length,
    seconds: (Date.parse(r.endedAt) - Date.parse(r.startedAt)) / 1000,
    final: { id: run.final, gen: final.gen, genes: final.genes, cell: cellOf(final.genes), descriptors: descriptors(final.genes) },
    match: matchFor(run), machines: Object.keys(run.creatures).length,
  });
  const rows = picksToRows(run);
  r.picks.forEach((p, i) => picks.push({
    run: id, participant: who, question: r.question, n: p.n, phase: p.phase, gen: p.gen, side: p.side, ms: p.ms,
    y: rows[i].y, left: run.creatures[p.left].genes, right: run.creatures[p.right].genes,
  }));
}

// ---- second visits
const visits = [];
for (const v of raw.secondVisits) {
  const side = (m) => ({ kind: m.kind, run: m.run ? runLabel[m.run] ?? null : null, owner: label(m.owner), built: m.built ?? null, genes: m.genes });
  visits.push({
    judge: label(v.participant), first: v.first, standins: v.standins,
    seconds: (Date.parse(v.endedAt) - Date.parse(v.startedAt)) / 1000,
    modelPicks: Object.fromEntries(Object.entries(v.models || {}).map(([q, m]) => [q, m ? m.picks : null])),
    picks: v.picks.map((p) => { const d = v.duels[p.n - 1]; return { n: p.n, question: d.question, type: d.type, left: side(d.left), right: side(d.right), chosen: p.chosen, ms: p.ms }; }),
    ratings: v.ratings.map((x) => { const m = v.rated[x.n - 1]; return { n: x.n, ...side(m), values: x.values, ms: x.ms }; }),
  });
}

// ---- players who pick at random, through the same engine
const random = [];
for (let i = 0; i < 2000; i++) {
  const question = i % 2 ? "trust" : "home";
  const run = newRun({ seed: hashSeed("random-player", i), question, id: `sim${i}`, participant: "sim" });
  const rng = rngFor("random-choices", i);
  for (let guard = 0; run.phase !== "done" && guard < 500; guard++) {
    if (run.phase === "spotlight") { answerSpotlight(run, true, null); continue; }
    const d = nextDuel(run);
    recordDuel(run, { left: d.left, right: d.right, chosen: rng() < 0.5 ? d.left : d.right, ms: 1000, at: null });
  }
  random.push({ question, picks: run.picks.length, ended: run.ended, finalGen: run.creatures[run.final].gen, finalGenes: run.creatures[run.final].genes });
}

const out = { engine: raw.engine, exported: raw.exported.slice(0, 10), genes: GENES.map((g) => ({ key: g.key, label: g.label, group: g.group })), questions: Object.fromEntries(Object.entries(QUESTIONS).map(([k, q]) => [k, q.text])), runs, picks, visits, random, failed };
fs.writeFileSync(path.join(outDir, "study.json"), JSON.stringify(out));
console.log(`${runs.length} runs, ${picks.length} picks, ${visits.length} second visits, ${failed.length} runs that do not replay`, failed);
