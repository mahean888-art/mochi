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
import matplotlib.transforms as mtransforms
fig, ax = plt.subplots(figsize=(6.5, 2.55), dpi=300)
rows = {"home": (3.05, 2.3), "trust": (1.05, 0.3)}
QTEXT = {"home": "\u201CWhich would you rather have at home?\u201D", "trust": "\u201CWhich would you trust?\u201D"}
QNAME = {"home": "Home question", "trust": "Trust question"}
ax.axvspan(38, 50, color="#f3f3f3", zorder=0, lw=0)
ax.axvline(50, color=INK, lw=0.8, zorder=1); ax.axvline(60, color=INK, lw=0.7, ls=(0, (3, 2.5)), zorder=1)
ax.text(44, 3.92, "below chance", ha="center", fontsize=6.6, color="#777")
ax.text(50.4, 3.92, "chance", ha="left", fontsize=6.6, color="#444"); ax.text(60.4, 3.92, "target", ha="left", fontsize=6.6, color="#444")
lab = mtransforms.blended_transform_factory(ax.transAxes, ax.transData)
for q, (yf, yb) in rows.items():
    h = R["h1"][q]; c = COL[q]
    rng = np.random.default_rng(7)
    xs = [100 * p["accuracy"] for p in h["per_participant"]]
    ax.scatter(xs, yf + 0.36 + rng.uniform(-0.07, 0.07, len(xs)), s=11, color=c, alpha=0.45, linewidths=0, zorder=2)
    ax.plot([100 * h["accuracy_ci"][0], 100 * h["accuracy_ci"][1]], [yf, yf], color=c, lw=2.4, solid_capstyle="round", zorder=3)
    ax.scatter([100 * h["accuracy"]], [yf], s=52, color=c, edgecolor="white", linewidth=1.3, zorder=4)
    ax.plot([100 * h["baby_ci"][0], 100 * h["baby_ci"][1]], [yb, yb], color=GREY, lw=1.4, solid_capstyle="round", zorder=3)
    ax.scatter([100 * h["baby_accuracy"]], [yb], s=34, facecolor="white", edgecolor=GREY, linewidth=1.3, zorder=4)
    # left labels
    ax.text(-0.012, yf + 0.62, QNAME[q], transform=lab, ha="right", va="center", fontsize=7.6, fontweight="bold", color=c)
    ax.text(-0.012, yf + 0.27, QTEXT[q], transform=lab, ha="right", va="center", fontsize=6.4, color="#555")
    ax.text(-0.012, yf - 0.12, "All 28 features", transform=lab, ha="right", va="center", fontsize=7, color=INK)
    ax.text(-0.012, yb, "Baby schema only (4)", transform=lab, ha="right", va="center", fontsize=7, color=INK)
    # right values
    ax.text(1.012, yf, f"{100*h['accuracy']:.1f}%  [{100*h['accuracy_ci'][0]:.1f}, {100*h['accuracy_ci'][1]:.1f}]", transform=lab, ha="left", va="center", fontsize=7, fontweight="bold", color=INK)
    ax.text(1.012, yb, f"{100*h['baby_accuracy']:.1f}%  [{100*h['baby_ci'][0]:.1f}, {100*h['baby_ci'][1]:.1f}]", transform=lab, ha="left", va="center", fontsize=7, color="#555")
    d, dl, dh = (100 * h["full_minus_baby"], 100 * h["full_minus_baby_ci"][0], 100 * h["full_minus_baby_ci"][1])
    ax.text(1.012, (yf + yb) / 2, f"difference {d:+.1f} [{dl:.1f}, {dh:.1f}]".replace("-", "\u2212").replace("+", "+"), transform=lab, ha="left", va="center", fontsize=6.3, color="#777", style="italic")
ax.text(1.012, 3.92, "Accuracy [95% interval]", transform=lab, ha="left", va="center", fontsize=6.4, color="#555")
ax.set_ylim(-0.15, 4.12); ax.set_xlim(38, 80); ax.set_yticks([])
ax.set_xticks(range(40, 81, 5)); ax.set_xlabel("Picks predicted correctly for a participant left out of the fit (%)", fontsize=7.2)
ax.spines["left"].set_visible(False); ax.grid(axis="x", color=GRID, lw=0.5); ax.set_axisbelow(True)
ax.tick_params(axis="x", labelsize=7)
ax.text(69.0, 3.7, "one dot per participant", fontsize=6.0, color="#777", ha="left", va="center")
fig.subplots_adjust(left=0.27, right=0.80, top=0.98, bottom=0.17)
fig.savefig(OUT / "accuracy.png"); plt.close(fig)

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
