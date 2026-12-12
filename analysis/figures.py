"""Figures for the report.

    python3 analysis/figures.py <dir with results.json and sim_settle.json> <output dir>
"""
import json
import sys
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
DATA, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
R = json.loads((DATA / "results.json").read_text())
SIM = json.loads((DATA / "sim_settle.json").read_text())
plt.rcParams.update({"font.family": "Liberation Sans", "font.size": 8, "axes.unicode_minus": False, "axes.spines.top": False, "axes.spines.right": False, "axes.edgecolor": "#888888", "axes.linewidth": 0.6,
                     "xtick.color": "#555555", "ytick.color": "#555555", "xtick.major.width": 0.6, "ytick.major.width": 0.6, "axes.labelcolor": "#444444", "text.color": "#191919"})
HOME, TRUST, GREY, INK, GRID = "#257de0", "#f47230", "#8a8a8a", "#191919", "#e6e6e6"
COL = {"home": HOME, "trust": TRUST}
LABEL = {g["key"]: g["label"] for g in R["genes"]}
LABEL.update({"eyeHeight": "Eyes set low", "screenFace": "Screen face", "facePlate": "Face plate", "mouth": "Mouth (smile)", "seams": "Panel seams"})

# ---------------------------------------------------------------- Figure: held-out accuracy
fig, ax = plt.subplots(figsize=(6.5, 2.05), dpi=300)
for i, q in enumerate(["trust", "home"]):
    h = R["h1"][q]; y = i
    rng = np.random.default_rng(3)
    xs = [100 * p["accuracy"] for p in h["per_participant"]]
    ax.scatter(xs, y + rng.uniform(-0.16, 0.16, len(xs)), s=14, color=COL[q], alpha=0.35, linewidths=0, zorder=2)
    ax.plot([100 * h["accuracy_ci"][0], 100 * h["accuracy_ci"][1]], [y, y], color=COL[q], lw=2, zorder=3, solid_capstyle="round")
    ax.scatter([100 * h["accuracy"]], [y], s=46, color=COL[q], edgecolor="white", linewidth=1.2, zorder=4)
    ax.scatter([100 * h["baby_accuracy"]], [y], s=34, marker="D", facecolor="white", edgecolor=INK, linewidth=0.9, zorder=3)
    ax.text(100 * h["accuracy_ci"][1] + 0.8, y + 0.27, f"{100*h['accuracy']:.1f}%", fontsize=8, fontweight="bold", va="center")
ax.axvline(50, color=INK, lw=0.8); ax.axvline(60, color=INK, lw=0.8, ls=(0, (3, 3)))
ax.text(50, 1.62, "chance", ha="center", fontsize=7, color="#444"); ax.text(60, 1.62, "60% target", ha="center", fontsize=7, color="#444")
ax.set_yticks([0, 1]); ax.set_yticklabels(['"Which would\nyou trust?"', '"Which would you\nrather have at home?"'], fontsize=8, color=INK)
ax.set_ylim(-0.55, 1.55); ax.set_xlim(38, 82); ax.set_xlabel("Picks predicted correctly for a participant the model has not seen (%)")
ax.grid(axis="x", color=GRID, lw=0.5); ax.set_axisbelow(True); ax.tick_params(axis="y", length=0)
ax.scatter([], [], s=46, color="#666", edgecolor="white", label="Full model, all held-out picks, with 95% interval")
ax.scatter([], [], s=14, color="#666", alpha=0.4, linewidths=0, label="One participant")
ax.scatter([], [], s=34, marker="D", facecolor="white", edgecolor=INK, linewidth=0.9, label="Baby-schema model (4 features)")
fig.legend(loc="lower center", ncol=3, fontsize=6.8, frameon=False, handletextpad=0.3, columnspacing=1.4, bbox_to_anchor=(0.5, -0.01))
fig.tight_layout(pad=0.4, rect=(0, 0.09, 1, 1)); fig.savefig(OUT / "accuracy.png"); plt.close(fig)

# ---------------------------------------------------------------- Figure: weights
feats = {q: {f["key"]: f for f in R["weights"][q]["features"]} for q in ["home", "trust"]}
pred = {(t["question"], t["feature"]): t["predicted"] for t in R["h2_h3"]}
def clear(f): return f["lo"] > 0 or f["hi"] < 0
keys = [k for k in LABEL if k in feats["home"] and (clear(feats["home"][k]) or clear(feats["trust"][k]) or ("home", k) in pred or ("trust", k) in pred)]
keys.sort(key=lambda k: feats["home"][k]["w"] + feats["trust"][k]["w"])
fig, axes = plt.subplots(1, 2, figsize=(6.5, 3.0), dpi=300, sharey=True)
for ax, q, title in zip(axes, ["home", "trust"], ['"Which would you rather have at home?"', '"Which would you trust?"']):
    for y, k in enumerate(keys):
        f = feats[q][k]; strong = clear(f)
        ax.plot([f["lo"], f["hi"]], [y, y], color=COL[q], lw=1.6, alpha=1 if strong else 0.4, solid_capstyle="round", zorder=2)
        ax.scatter([f["w"]], [y], s=30, color=COL[q] if strong else "white", edgecolor=COL[q], linewidth=1.1, zorder=3)
        if (q, k) in pred:
            ax.annotate("predicted positive" if pred[(q, k)] > 0 else "predicted negative", xy=(2.05, y), fontsize=6.3, color="#444", va="center", ha="right", style="italic")
    ax.axvline(0, color=INK, lw=0.8); ax.set_xlim(-2.4, 2.1); ax.set_title(title, fontsize=8.2, color=COL[q], fontweight="bold", loc="left", pad=5)
    ax.grid(axis="x", color=GRID, lw=0.5); ax.set_axisbelow(True); ax.tick_params(axis="y", length=0)
    ax.set_xlabel("Weight (below 0: chosen less, above 0: chosen more)")
axes[0].set_yticks(range(len(keys))); axes[0].set_yticklabels([LABEL[k] for k in keys], fontsize=7.8, color=INK); axes[0].set_ylim(-0.7, len(keys) - 0.3)
fig.tight_layout(pad=0.4, w_pad=1.0); fig.savefig(OUT / "weights.png"); plt.close(fig)
print("weights figure features:", keys)

# ---------------------------------------------------------------- Figure: second visit
fig, (a1, a2) = plt.subplots(1, 2, figsize=(6.5, 2.0), dpi=300, gridspec_kw={"width_ratios": [1.85, 1]})
rows = [("H4  A final against its match,\nunder the question it was built for", R["h4"]["primary"], INK),
        ("H5  A home final against its match,\nasked which to trust", R["h5_picks"]["primary"], HOME),
        ("A trust final against its match,\nasked which to have at home", R["cross_home"]["primary"], TRUST),
        ("The model's machine\nagainst a final", R["model"]["primary"], GREY)]
for i, (lab, v, c) in enumerate(rows):
    y = len(rows) - 1 - i
    a1.plot([100 * v["ci"][0], 100 * v["ci"][1]], [y, y], color=c, lw=2, solid_capstyle="round")
    a1.scatter([100 * v["share"]], [y], s=44, color=c, edgecolor="white", linewidth=1.2, zorder=3)
    a1.text(100 * v["ci"][1] + 1.5, y, f"{100*v['share']:.0f}%  (n = {v['pairs']})", fontsize=7.4, va="center")
a1.axvline(50, color=INK, lw=0.8); a1.set_xlim(30, 118); a1.set_xticks([40, 50, 60, 70, 80, 90, 100]); a1.set_ylim(-0.6, len(rows) - 0.4)
a1.set_yticks(range(len(rows))); a1.set_yticklabels([r[0] for r in rows][::-1], fontsize=7.4, color=INK); a1.tick_params(axis="y", length=0)
a1.set_xlabel("Pairs in which it was chosen (%)"); a1.grid(axis="x", color=GRID, lw=0.5); a1.set_axisbelow(True)
a1.set_title("Picks between other players' machines", fontsize=8.2, fontweight="bold", loc="left", pad=5)
rr = R["h5_ratings"]["primary"]
for i, (lab, k) in enumerate([("Warmth\n(1 to 9)", "warmth"), ("Trust\n(1 to 7)", "trust")]):
    v = rr[k]; y = 1 - i
    a2.plot(v["ci"], [y, y], color=HOME, lw=2, solid_capstyle="round"); a2.scatter([v["mean_diff"]], [y], s=44, color=HOME, edgecolor="white", linewidth=1.2, zorder=3)
    a2.text(v["ci"][1] + 0.08, y, f"+{v['mean_diff']:.2f}", fontsize=7.4, va="center")
a2.axvline(0, color=INK, lw=0.8); a2.set_xlim(-0.5, 2.3); a2.set_ylim(-0.6, 1.6); a2.set_yticks([0, 1]); a2.set_yticklabels(["Trust\n(1 to 7)", "Warmth\n(1 to 9)"], fontsize=7.4, color=INK); a2.tick_params(axis="y", length=0)
a2.set_xlabel("Finals minus matches (points)"); a2.grid(axis="x", color=GRID, lw=0.5); a2.set_axisbelow(True)
a2.set_title("H5  Ratings", fontsize=8.2, fontweight="bold", loc="left", pad=5)
fig.tight_layout(pad=0.4, w_pad=1.2); fig.savefig(OUT / "visit.png"); plt.close(fig)

# ---------------------------------------------------------------- Figure: settling
fig, (a1, a2) = plt.subplots(1, 2, figsize=(6.5, 2.0), dpi=300, gridspec_kw={"width_ratios": [1.5, 1]})
rp = R["random_players"]; ks = list(range(25, 37))
real = [100 * rp["hist_real"][str(k)] for k in ks]; rnd = [100 * rp["hist_random"][str(k)] for k in ks]
a1.bar(ks, real, width=0.62, color=HOME, zorder=2, label=f"Participants ({rp['real_n']} runs)")
a1.plot(ks, rnd, color=INK, lw=1.4, marker="o", ms=3.2, zorder=3, label="Simulated players who pick at random (2,000 runs)")
a1.set_xticks(ks); a1.set_xlabel("Picks in the run (25 is the shortest possible, 36 the limit)"); a1.set_ylabel("Runs (%)")
a1.grid(axis="y", color=GRID, lw=0.5); a1.set_axisbelow(True); a1.legend(fontsize=6.8, frameon=False, loc="upper right", borderaxespad=0.1)
a1.set_title("How long a run takes to settle", fontsize=8.2, fontweight="bold", loc="left", pad=5)
fp = R["final_percentile"]
items = [("Participants' finals", 100 * fp["final_mean"], [100 * x for x in fp["final_ci"]], HOME), ("Their matches", 100 * fp["match_mean"], None, GREY), ("Finals of random\nplayers", 100 * fp["random_player_final_mean"], None, INK)]
for i, (lab, m, c, col) in enumerate(items):
    y = 2 - i
    if c: a2.plot(c, [y, y], color=col, lw=2, solid_capstyle="round")
    a2.scatter([m], [y], s=44, color=col, edgecolor="white", linewidth=1.2, zorder=3); a2.text((c[1] if c else m) + 3, y, f"{m:.0f}", fontsize=7.4, va="center")
a2.axvline(50, color=INK, lw=0.8); a2.set_xlim(30, 100); a2.set_ylim(-0.6, 2.6); a2.set_yticks([0, 1, 2]); a2.set_yticklabels([i[0] for i in items][::-1], fontsize=7.4, color=INK); a2.tick_params(axis="y", length=0)
a2.set_xlabel("Percentile among random machines,\nunder the other participants' model"); a2.grid(axis="x", color=GRID, lw=0.5); a2.set_axisbelow(True)
a2.set_title("Where a run ends up", fontsize=8.2, fontweight="bold", loc="left", pad=5)
fig.tight_layout(pad=0.4, w_pad=1.2); fig.savefig(OUT / "settle.png"); plt.close(fig)
