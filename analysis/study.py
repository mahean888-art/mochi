"""The pre-registered analysis of the Mochi study, and the checks added before data were examined.

    python3 analysis/study.py <dir with study.json> [--strict]

Reads study.json (made by analysis/prepare.mjs) and writes results.json beside it.
--strict repeats everything without the participants who had a run excluded by the side rule.
That set was not pre-registered and is reported as a sensitivity check only.
"""
import json
import sys
from pathlib import Path

import numpy as np

SEED = 20261212
DRAWS = 2000
MIN_MS = 300          # picks faster than this are left out (pre-registered)
SIDE_SHARE = 0.90     # a run with this share of picks on one side is left out (pre-registered)
LAMBDA = 1.0          # L2 penalty on the weights, fixed in advance
BABY = ["eyeSize", "eyeHeight", "headRoundness", "bodySize"]
PREDICTED = [("home", "eyeSize", +1), ("home", "eyeHeight", +1), ("home", "headRoundness", +1), ("home", "bodySize", -1), ("trust", "mouth", +1)]
QUESTIONS = ["home", "trust"]
WARMTH = ["happy", "feeling", "social", "organic", "compassionate", "emotional"]


def sigmoid(z):
    return 1.0 / (1.0 + np.exp(-z))


def fit(X, y, lam=LAMBDA, iters=50, tol=1e-9):
    """Bradley-Terry with features: P(left) = sigmoid(b + w.x), x = left genes - right genes.
    Newton's method, L2 penalty on w only. Returns (b, w)."""
    n, d = X.shape
    Z = np.hstack([np.ones((n, 1)), X])
    pen = np.eye(d + 1) * lam
    pen[0, 0] = 0.0
    beta = np.zeros(d + 1)
    for _ in range(iters):
        p = sigmoid(Z @ beta)
        grad = Z.T @ (y - p) - pen @ beta
        H = (Z * (p * (1 - p))[:, None]).T @ Z + pen + 1e-9 * np.eye(d + 1)
        step = np.linalg.solve(H, grad)
        beta += step
        if np.max(np.abs(step)) < tol:
            break
    return beta[0], beta[1:]


def ci(draws, level=0.95):
    lo, hi = np.percentile(draws, [100 * (1 - level) / 2, 100 * (1 + level) / 2], axis=0)
    return lo, hi


def boot_people(people, rng):
    return rng.choice(people, size=len(people), replace=True)


def holm(ps):
    order = np.argsort(ps)
    adj = np.empty(len(ps))
    running = 0.0
    for rank, i in enumerate(order):
        running = max(running, min(1.0, (len(ps) - rank) * ps[i]))
        adj[i] = running
    return adj


def main(folder, strict=False):
    S = json.loads((Path(folder) / "study.json").read_text())
    genes = [g["key"] for g in S["genes"]]
    gi = {k: i for i, k in enumerate(genes)}
    rng = np.random.default_rng(SEED)
    R = {"engine": S["engine"], "exported": S["exported"], "strict": strict, "genes": S["genes"]}

    # ------------------------------------------------------------------ exclusions
    runs = S["runs"]
    side_out = {r["run"] for r in runs if max(r["leftShare"], 1 - r["leftShare"]) >= SIDE_SHARE}
    flagged_people = sorted({r["participant"] for r in runs if r["run"] in side_out})
    drop_people = set(flagged_people) if strict else set()
    people_all = sorted({r["participant"] for r in runs})
    keep_runs = [r for r in runs if r["run"] not in side_out and r["participant"] not in drop_people]
    keep_ids = {r["run"] for r in keep_runs}
    picks_all = S["picks"]
    picks_in_kept = [p for p in picks_all if p["run"] in keep_ids]
    picks = [p for p in picks_in_kept if p["ms"] >= MIN_MS]
    people = sorted({p["participant"] for p in picks})
    R["sample"] = {
        "participants": len(people_all), "runs": len(runs), "picks": len(picks_all),
        "runs_confirmed": sum(r["ended"] == "confirmed" for r in runs), "runs_cap": sum(r["ended"] == "cap" for r in runs),
        "keep_looking": sum(1 for r in runs for a in r["answers"] if not a["yes"]), "spotlights": sum(len(r["answers"]) for r in runs),
        "runs_left_out_side_rule": len(side_out), "participants_with_run_left_out": flagged_people,
        "picks_under_300ms_all": sum(p["ms"] < MIN_MS for p in picks_all),
        "picks_under_300ms_in_kept_runs": len(picks_in_kept) - len(picks),
        "participants_dropped_strict": sorted(drop_people),
        "analysed": {"participants": len(people), "runs": len(keep_runs), "picks": len(picks),
                     "per_question": {q: {"runs": sum(r["question"] == q for r in keep_runs), "picks": sum(p["question"] == q for p in picks), "participants": len({p["participant"] for p in picks if p["question"] == q})} for q in QUESTIONS}},
        "picks_per_run": {"mean": float(np.mean([r["picks"] for r in runs])), "min": min(r["picks"] for r in runs), "max": max(r["picks"] for r in runs), "share_25": float(np.mean([r["picks"] == 25 for r in runs]))},
        "run_seconds_median": float(np.median([r["seconds"] for r in runs])),
        "pick_ms_median": float(np.median([p["ms"] for p in picks_all])),
        "per_participant": [{"participant": w, "picks": sum(p["participant"] == w for p in picks_all), "median_ms": float(np.median([p["ms"] for p in picks_all if p["participant"] == w])),
                             "under_300ms": float(np.mean([p["ms"] < MIN_MS for p in picks_all if p["participant"] == w])),
                             "runs_left_out": sum(r["run"] in side_out for r in runs if r["participant"] == w),
                             "picks_analysed": sum(p["participant"] == w for p in picks)} for w in people_all],
    }

    def design(rows, cols=None):
        X = np.array([np.array(p["left"]) - np.array(p["right"]) for p in rows])
        if cols is not None:
            X = X[:, cols]
        return X, np.array([p["y"] for p in rows], dtype=float)

    by_q = {q: [p for p in picks if p["question"] == q] for q in QUESTIONS}
    who = {q: np.array([p["participant"] for p in by_q[q]]) for q in QUESTIONS}
    baby_cols = [gi[k] for k in BABY]

    # ------------------------------------------------------------------ H1 and baselines: leave one participant out
    R["h1"] = {}
    held = {}
    for q in QUESTIONS:
        X, y = design(by_q[q])
        ppl = sorted(set(who[q]))
        per = {}
        for w in ppl:
            test = who[q] == w
            b, wt = fit(X[~test], y[~test])
            full = ((sigmoid(b + X[test] @ wt) > 0.5) == (y[test] == 1))
            b2, w2 = fit(X[~test][:, baby_cols], y[~test])
            baby = ((sigmoid(b2 + X[test][:, baby_cols] @ w2) > 0.5) == (y[test] == 1))
            ll = np.mean(np.log(np.clip(np.where(y[test] == 1, sigmoid(b + X[test] @ wt), 1 - sigmoid(b + X[test] @ wt)), 1e-12, 1)))
            per[w] = {"n": int(test.sum()), "full": int(full.sum()), "baby": int(baby.sum()), "left": int((y[test] == 1).sum()), "loglik": float(ll)}
        held[q] = per
        n = np.array([per[w]["n"] for w in ppl]); f = np.array([per[w]["full"] for w in ppl]); bb = np.array([per[w]["baby"] for w in ppl])
        idx = np.array([rng.integers(0, len(ppl), len(ppl)) for _ in range(DRAWS)])
        acc_d = f[idx].sum(1) / n[idx].sum(1); baby_d = bb[idx].sum(1) / n[idx].sum(1)
        R["h1"][q] = {
            "participants": len(ppl), "picks": int(n.sum()),
            "accuracy": float(f.sum() / n.sum()), "accuracy_ci": [float(v) for v in ci(acc_d)],
            "baby_accuracy": float(bb.sum() / n.sum()), "baby_ci": [float(v) for v in ci(baby_d)],
            "full_minus_baby": float((f.sum() - bb.sum()) / n.sum()), "full_minus_baby_ci": [float(v) for v in ci(acc_d - baby_d)],
            "per_participant": [{"participant": w, "n": per[w]["n"], "accuracy": per[w]["full"] / per[w]["n"], "baby": per[w]["baby"] / per[w]["n"]} for w in ppl],
            "above_half": int(sum(per[w]["full"] / per[w]["n"] > 0.5 for w in ppl)),
            "mean_loglik": float(np.mean([per[w]["loglik"] for w in ppl])), "chance_loglik": float(np.log(0.5)),
        }

    # ------------------------------------------------------------------ weights: all picks, bootstrap over participants
    R["weights"] = {}
    boot_w = {}
    for q in QUESTIONS:
        X, y = design(by_q[q])
        b, w = fit(X, y)
        ppl = sorted(set(who[q]))
        rows_of = {p: np.where(who[q] == p)[0] for p in ppl}
        draws = np.empty((DRAWS, len(genes))); bias = np.empty(DRAWS)
        for k in range(DRAWS):
            rows = np.concatenate([rows_of[p] for p in boot_people(ppl, rng)])
            bias[k], draws[k] = fit(X[rows], y[rows])
        boot_w[q] = draws
        lo, hi = ci(draws)
        sens = sigmoid(0.5 * w) - sigmoid(-0.5 * w)
        sens_d = sigmoid(0.5 * draws) - sigmoid(-0.5 * draws)
        slo, shi = ci(sens_d)
        p_two = np.minimum(1.0, 2 * np.minimum((draws <= 0).mean(0), (draws >= 0).mean(0)) + 1.0 / DRAWS)
        R["weights"][q] = {"bias": float(b), "bias_ci": [float(v) for v in ci(bias)], "picks": int(len(y)), "left_share": float(y.mean()),
                           "features": [{"key": genes[i], "w": float(w[i]), "lo": float(lo[i]), "hi": float(hi[i]), "p": float(p_two[i]), "sens": float(sens[i]), "sens_lo": float(slo[i]), "sens_hi": float(shi[i])} for i in range(len(genes))]}
    tests = []
    for q, key, sign in PREDICTED:
        f = R["weights"][q]["features"][gi[key]]
        tests.append({"question": q, "feature": key, "predicted": sign, "w": f["w"], "lo": f["lo"], "hi": f["hi"], "p": f["p"]})
    for t, a in zip(tests, holm(np.array([t["p"] for t in tests]))):
        t["p_holm"] = float(a)
        t["direction_as_predicted"] = bool(np.sign(t["w"]) == t["predicted"])
        t["supported"] = bool(t["direction_as_predicted"] and a < 0.05)
    R["h2_h3"] = tests
    wh = np.array([f["w"] for f in R["weights"]["home"]["features"]]); wt = np.array([f["w"] for f in R["weights"]["trust"]["features"]])
    corr_d = [np.corrcoef(boot_w["home"][k], boot_w["trust"][k])[0, 1] for k in range(DRAWS)]
    diff_d = boot_w["home"] - boot_w["trust"]; dlo, dhi = ci(diff_d)
    R["home_vs_trust"] = {"weight_correlation": float(np.corrcoef(wh, wt)[0, 1]), "ci": [float(v) for v in ci(np.array(corr_d))],
                          "differences": [{"key": genes[i], "diff": float(wh[i] - wt[i]), "lo": float(dlo[i]), "hi": float(dhi[i])} for i in range(len(genes))]}

    # ------------------------------------------------------------------ robustness: random pairs only (the Sort stage)
    R["sort_only"] = {}
    for q in QUESTIONS:
        rows = [p for p in by_q[q] if p["phase"] == "explore"]
        X, y = design(rows)
        b, w = fit(X, y)
        allw = np.array([f["w"] for f in R["weights"][q]["features"]])
        R["sort_only"][q] = {"picks": len(rows), "correlation_with_all": float(np.corrcoef(w, allw)[0, 1]), "sign_agreement": float(np.mean(np.sign(w) == np.sign(allw))),
                             "features": [{"key": genes[i], "w": float(w[i])} for i in range(len(genes))]}
    R["picks_by_phase"] = {ph: sum(p["phase"] == ph for p in picks) for ph in sorted({p["phase"] for p in picks})}

    # ------------------------------------------------------------------ robustness: players who pick at random
    rnd = np.array([r["picks"] for r in S["random"]]); real = np.array([r["picks"] for r in keep_runs])
    R["random_players"] = {"n": len(rnd), "median": float(np.median(rnd)), "mean": float(rnd.mean()), "share_25": float((rnd == 25).mean()), "share_cap": float(np.mean([r["ended"] == "cap" for r in S["random"]])),
                           "real_median": float(np.median(real)), "real_mean": float(real.mean()), "real_share_25": float((real == 25).mean()), "real_n": len(real),
                           "hist_random": {int(k): float((rnd == k).mean()) for k in range(25, 37)}, "hist_real": {int(k): float((real == k).mean()) for k in range(25, 37)},
                           "real_final_bred": float(np.mean([r["final"]["gen"] > 0 for r in keep_runs])), "random_final_bred": float(np.mean([r["finalGen"] > 0 for r in S["random"]]))}

    # ------------------------------------------------------------------ second visits
    visits = [v for v in S["visits"] if v["judge"] not in drop_people]
    judges = sorted(v["judge"] for v in visits)
    vp = []
    for v in visits:
        for p in v["picks"]:
            fin = [s for s in ("left", "right") if p[s]["kind"] == "final"]
            vp.append({**p, "judge": v["judge"], "finals": fin})
    R["visits"] = {"judges": len(judges), "picks": len(vp), "picks_under_300ms": sum(p["ms"] < MIN_MS for p in vp), "seconds_median": float(np.median([v["seconds"] for v in visits])),
                   "pick_ms_median": float(np.median([p["ms"] for p in vp])), "own_machine_shown": sum(1 for p in vp for s in ("left", "right") if p[s]["owner"] == p["judge"]),
                   "per_judge": [{"judge": v["judge"], "median_ms": float(np.median([p["ms"] for p in v["picks"]])), "under_300ms": float(np.mean([p["ms"] < MIN_MS for p in v["picks"]])), "left_share": float(np.mean([p["chosen"] == "left" for p in v["picks"]])),
                                  "rating_seconds_median": float(np.median([x["ms"] for x in v["ratings"]]) / 1000), "flat_ratings": sum(len({x["values"][k] for k in WARMTH}) == 1 for x in v["ratings"])} for v in visits]}

    def share(rows, win):
        """Share of rows where win(row) is true, with a bootstrap over judges."""
        if not rows:
            return None
        js = sorted({p["judge"] for p in rows})
        k = np.array([sum(win(p) for p in rows if p["judge"] == j) for j in js]); n = np.array([sum(1 for p in rows if p["judge"] == j) for j in js])
        idx = np.array([rng.integers(0, len(js), len(js)) for _ in range(DRAWS)])
        d = k[idx].sum(1) / n[idx].sum(1)
        return {"share": float(k.sum() / n.sum()), "ci": [float(x) for x in ci(d)], "pairs": int(n.sum()), "judges": len(js), "judges_above_half": int(np.sum(k / n > 0.5)), "judges_below_half": int(np.sum(k / n < 0.5))}

    def final_won(p):
        return p["chosen"] == p["finals"][0]

    valid = lambda p: p["ms"] >= MIN_MS
    from_kept = lambda p: all(p[s]["run"] in keep_ids for s in p["finals"])
    sets = {"primary": [p for p in vp if valid(p) and from_kept(p)], "all_pairs": [p for p in vp if valid(p)], "no_exclusions": vp}
    R["h4"], R["h5_picks"], R["cross_home"], R["model"], R["rank"] = {}, {}, {}, {}, {}
    for name, rows in sets.items():
        same = [p for p in rows if p["type"] == "same"]
        R["h4"][name] = share(same, final_won)
        for q in QUESTIONS:
            R["h4"][f"{name}_{q}"] = share([p for p in same if p["question"] == q], final_won)
        R["h5_picks"][name] = share([p for p in rows if p["type"] == "cross" and p["question"] == "trust"], final_won)
        R["cross_home"][name] = share([p for p in rows if p["type"] == "cross" and p["question"] == "home"], final_won)
        R["model"][name] = share([p for p in rows if p["type"] == "model"], lambda p: p[p["chosen"]]["kind"] == "model")
        for q in QUESTIONS:
            R["model"][f"{name}_{q}"] = share([p for p in rows if p["type"] == "model" and p["question"] == q], lambda p: p[p["chosen"]]["kind"] == "model")
    R["visits"]["primary_picks"] = len(sets["primary"])
    R["visits"]["types"] = {t: sum(p["type"] == t for p in vp) for t in ["same", "cross", "model", "rank"]}

    # how each final did across every pair it appeared in (rank pairs included)
    shown, won = {}, {}
    for p in sets["primary"]:
        for s in p["finals"]:
            r = p[s]["run"]; shown[r] = shown.get(r, 0) + 1; won[r] = won.get(r, 0) + (p["chosen"] == s)
    R["finals_record"] = [{"run": r, "shown": shown[r], "won": won[r]} for r in sorted(shown)]

    # ratings: each judge's mean for finals minus their mean for matches
    def rating_diffs(only_kept):
        out = {"warmth": [], "trust": []}; n_f = n_m = 0
        for v in visits:
            rs = [x for x in v["ratings"] if (x["run"] in keep_ids or not only_kept)]
            f = [x for x in rs if x["kind"] == "final"]; m = [x for x in rs if x["kind"] == "match"]
            if not f or not m:
                continue
            n_f += len(f); n_m += len(m)
            warm = lambda x: np.mean([x["values"][k] for k in WARMTH])
            out["warmth"].append(np.mean([warm(x) for x in f]) - np.mean([warm(x) for x in m]))
            out["trust"].append(np.mean([x["values"]["trust"] for x in f]) - np.mean([x["values"]["trust"] for x in m]))
        res = {"ratings_final": n_f, "ratings_match": n_m}
        for k, d in out.items():
            d = np.array(d); bd = np.array([rng.choice(d, len(d)).mean() for _ in range(DRAWS)])
            res[k] = {"mean_diff": float(d.mean()), "ci": [float(x) for x in ci(bd)], "dz": float(d.mean() / d.std(ddof=1)) if d.std(ddof=1) > 0 else None, "judges": len(d), "positive": int((d > 0).sum()), "negative": int((d < 0).sum())}
        return res
    R["h5_ratings"] = {"primary": rating_diffs(True), "all_pairs": rating_diffs(False)}
    allr = [x for v in visits for x in v["ratings"]]
    warm_all = np.array([[x["values"][k] for k in WARMTH] for x in allr], dtype=float)
    k_items = warm_all.shape[1]
    alpha = k_items / (k_items - 1) * (1 - warm_all.var(axis=0, ddof=1).sum() / warm_all.sum(axis=1).var(ddof=1))
    R["ratings"] = {"n": len(allr), "warmth_alpha": float(alpha), "warmth_mean": float(warm_all.mean()), "trust_mean": float(np.mean([x["values"]["trust"] for x in allr])),
                    "warmth_trust_r": float(np.corrcoef(warm_all.mean(1), [x["values"]["trust"] for x in allr])[0, 1]),
                    "by_kind": {k: {"warmth": float(np.mean([np.mean([x["values"][i] for i in WARMTH]) for x in allr if x["kind"] == k])), "trust": float(np.mean([x["values"]["trust"] for x in allr if x["kind"] == k])), "n": sum(x["kind"] == k for x in allr)} for k in ["final", "match"]}}

    # ------------------------------------------------------------------ exploratory
    # do a person's two runs under one question end on similar machines?
    fin = {(r["participant"], r["question"]): [] for r in keep_runs}
    for r in keep_runs:
        fin[(r["participant"], r["question"])].append(np.array(r["final"]["genes"]))
    dist = lambda a, b: float(np.sqrt(np.mean((a - b) ** 2)))
    within = {w: np.mean([dist(*fin[(w, q)]) for q in QUESTIONS if len(fin.get((w, q), [])) == 2]) for w in people if any(len(fin.get((w, q), [])) == 2 for q in QUESTIONS)}
    def between_for(w):
        ds = []
        for q in QUESTIONS:
            for a in fin.get((w, q), []):
                for (w2, q2), lst in fin.items():
                    if w2 != w and q2 == q:
                        ds += [dist(a, b) for b in lst]
        return np.mean(ds)
    ws = sorted(within)
    wv = np.array([within[w] for w in ws]); bv = np.array([between_for(w) for w in ws])
    d = bv - wv; bd = np.array([rng.choice(d, len(d)).mean() for _ in range(DRAWS)])
    cross_q = {w: np.mean([dist(a, b) for a in fin.get((w, "home"), []) for b in fin.get((w, "trust"), [])]) for w in people if fin.get((w, "home")) and fin.get((w, "trust"))}
    R["consistency"] = {"participants": len(ws), "within_mean": float(wv.mean()), "between_mean": float(bv.mean()), "diff": float(d.mean()), "ci": [float(x) for x in ci(bd)], "closer_than_others": int((d > 0).sum()),
                        "random_pair_expected": float(np.sqrt(1 / 6)), "within_person_across_questions": float(np.mean(list(cross_q.values())))}
    R["ms_by_phase"] = {ph: float(np.median([p["ms"] for p in picks if p["phase"] == ph])) for ph in sorted({p["phase"] for p in picks})}
    # finals against their matches on the two descriptors' features, and where finals sit in the vault
    R["finals"] = [{"run": r["run"], "participant": r["participant"], "question": r["question"], "genes": r["final"]["genes"], "gen": r["final"]["gen"], "cell": r["final"]["cell"], "kept": r["run"] in keep_ids, "picks": r["picks"], "match": r["match"]} for r in runs]
    fm = np.array([np.array(r["final"]["genes"]) - 0.5 for r in keep_runs])
    R["final_means"] = {q: [{"key": genes[i], "mean": float(np.mean([r["final"]["genes"][i] for r in keep_runs if r["question"] == q]))} for i in range(len(genes))] for q in QUESTIONS}

    # Where does a final stand under a model fitted on the OTHER participants' picks?
    # The percentile is the share of 4,000 random machines that this model rates below the machine.
    cloud = rng.random((4000, len(genes)))
    def pct(w, g):
        return float(np.mean(cloud @ w < np.dot(np.array(g), w)))
    full_w = {q: np.array([f["w"] for f in R["weights"][q]["features"]]) for q in QUESTIONS}
    rows_pct = []
    for q in QUESTIONS:
        X, y = design(by_q[q])
        for w in sorted({r["participant"] for r in keep_runs if r["question"] == q}):
            other = who[q] != w
            _, wt = fit(X[other], y[other])
            for r in keep_runs:
                if r["participant"] == w and r["question"] == q:
                    rows_pct.append({"run": r["run"], "participant": w, "question": q, "final": pct(wt, r["final"]["genes"]), "match": pct(wt, r["match"])})
    ppl = sorted({x["participant"] for x in rows_pct})
    fm_ = np.array([np.mean([x["final"] for x in rows_pct if x["participant"] == w]) for w in ppl]); mm_ = np.array([np.mean([x["match"] for x in rows_pct if x["participant"] == w]) for w in ppl])
    bf = np.array([rng.choice(fm_, len(fm_)).mean() for _ in range(DRAWS)]); dd = fm_ - mm_; bdm = np.array([rng.choice(dd, len(dd)).mean() for _ in range(DRAWS)])
    rnd_pct = [pct(full_w[r["question"]], r["finalGenes"]) for r in S["random"][:600]]
    R["final_percentile"] = {"runs": rows_pct, "final_mean": float(fm_.mean()), "final_ci": [float(x) for x in ci(bf)], "match_mean": float(mm_.mean()), "diff": float(dd.mean()), "diff_ci": [float(x) for x in ci(bdm)],
                             "participants_final_above_match": int((dd > 0).sum()), "participants": len(ppl), "final_median": float(np.median([x["final"] for x in rows_pct])), "share_above_half": float(np.mean([x["final"] > 0.5 for x in rows_pct])),
                             "random_player_final_mean": float(np.mean(rnd_pct)), "random_player_n": len(rnd_pct)}

    # H3 looked at the mouth gene as a line. A mouth is absent below 0.2, so also: when exactly one
    # machine of a pair has no mouth, how often is the one with a mouth chosen?
    R["mouth_presence"] = {}
    for q in QUESTIONS:
        rows = [p for p in by_q[q] if (p["left"][gi["mouth"]] < 0.2) != (p["right"][gi["mouth"]] < 0.2)]
        js = sorted({p["participant"] for p in rows})
        win = lambda p: (p["y"] == 1) == (p["left"][gi["mouth"]] >= 0.2)
        k = np.array([sum(win(p) for p in rows if p["participant"] == j) for j in js]); n = np.array([sum(1 for p in rows if p["participant"] == j) for j in js])
        idx = np.array([rng.integers(0, len(js), len(js)) for _ in range(DRAWS)])
        R["mouth_presence"][q] = {"pairs": int(n.sum()), "share_with_mouth_chosen": float(k.sum() / n.sum()), "ci": [float(x) for x in ci(k[idx].sum(1) / n[idx].sum(1))]}

    out = Path(folder) / ("results-strict.json" if strict else "results.json")
    out.write_text(json.dumps(R, indent=1))
    return R


if __name__ == "__main__":
    res = main(sys.argv[1], "--strict" in sys.argv)
    s = res["sample"]
    print("analysed:", s["analysed"]["participants"], "participants,", s["analysed"]["runs"], "runs,", s["analysed"]["picks"], "picks; left out:", s["runs_left_out_side_rule"], "runs,", s["picks_under_300ms_in_kept_runs"], "fast picks")
    for q in QUESTIONS:
        h = res["h1"][q]
        print(f"H1 {q}: accuracy {h['accuracy']:.3f} [{h['accuracy_ci'][0]:.3f}, {h['accuracy_ci'][1]:.3f}], baby {h['baby_accuracy']:.3f}, n={h['picks']}, above half {h['above_half']}/{h['participants']}")
    for t in res["h2_h3"]:
        print(f"  {t['question']:5s} {t['feature']:14s} w={t['w']:+.2f} [{t['lo']:+.2f}, {t['hi']:+.2f}] p={t['p']:.3f} holm={t['p_holm']:.3f} {'SUPPORTED' if t['supported'] else ''}")
    for k in ["h4", "h5_picks", "cross_home", "model"]:
        for name in ["primary", "all_pairs", "no_exclusions"]:
            v = res[k][name]
            print(f"{k:9s} {name:14s} {v['share']:.3f} [{v['ci'][0]:.3f}, {v['ci'][1]:.3f}] pairs={v['pairs']} judges={v['judges']} (+{v['judges_above_half']}/-{v['judges_below_half']})")
    for name in ["primary", "all_pairs"]:
        for k in ["warmth", "trust"]:
            v = res["h5_ratings"][name][k]
            print(f"ratings {name:10s} {k:7s} diff {v['mean_diff']:+.2f} [{v['ci'][0]:+.2f}, {v['ci'][1]:+.2f}] dz={v['dz']:.2f} judges={v['judges']} (+{v['positive']}/-{v['negative']})")
    print("sort only:", {q: (res["sort_only"][q]["picks"], round(res["sort_only"][q]["correlation_with_all"], 2)) for q in QUESTIONS})
    rp = res["random_players"]; print("random players: median", rp["median"], "mean", round(rp["mean"], 1), "share 25:", round(rp["share_25"], 2), "| real median", rp["real_median"], "mean", round(rp["real_mean"], 1), "share 25:", round(rp["real_share_25"], 2), "final bred real/random", round(rp["real_final_bred"], 2), round(rp["random_final_bred"], 2))
    c = res["consistency"]; print("consistency: within", round(c["within_mean"], 3), "between", round(c["between_mean"], 3), "diff", round(c["diff"], 3), [round(x, 3) for x in c["ci"]], "closer", c["closer_than_others"], "/", c["participants"], "across questions", round(c["within_person_across_questions"], 3))
    print("home vs trust weight r:", round(res["home_vs_trust"]["weight_correlation"], 2), [round(x, 2) for x in res["home_vs_trust"]["ci"]])
    fp = res["final_percentile"]; print("final percentile (others' model):", round(fp["final_mean"], 3), [round(x, 3) for x in fp["final_ci"]], "match", round(fp["match_mean"], 3), "diff", round(fp["diff"], 3), [round(x, 3) for x in fp["diff_ci"]], fp["participants_final_above_match"], "/", fp["participants"], "share>0.5", round(fp["share_above_half"], 2), "random players", round(fp["random_player_final_mean"], 3))
    print("mouth presence:", res["mouth_presence"])
    print("alpha", round(res["ratings"]["warmth_alpha"], 2), res["ratings"]["by_kind"], "ms by phase", res["ms_by_phase"], res["picks_by_phase"])
