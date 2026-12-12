"""UML activity diagram of one run (engine 2.3.0)."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Polygon, Circle
plt.rcParams.update({"font.family": "Liberation Sans", "font.size": 7})
INK, LOOP = "#191919", "#1a5fb4"
fig, ax = plt.subplots(figsize=(7.0, 5.0), dpi=300)
ax.set_xlim(0, 100); ax.set_ylim(0, 71.4); ax.axis("off")
lanes = [(0.5, 31.5, "#eaf2fc", "#b9d3f3", "Sort: 10 picks"), (33.5, 65.5, "#fdf0e8", "#f6cdb5", "Build: 3 rounds of 4 picks"), (67.5, 99.5, "#eef7ee", "#bfe0c2", "Final test: 3 or more picks")]
for x0, x1, fill, edge, title in lanes:
    ax.add_patch(FancyBboxPatch((x0, 1), x1 - x0, 64.5, boxstyle="round,pad=0,rounding_size=1.6", fc=fill, ec=edge, lw=1))
    ax.text(x0 + 1.6, 62.6, title, fontsize=8.5, fontweight="bold", color=INK, va="center")

def box(x, y, text, w=22, h=6.6, fc="white"):
    ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle="round,pad=0,rounding_size=1.4", fc=fc, ec=INK, lw=0.9, zorder=3))
    ax.text(x, y, text, ha="center", va="center", color=INK, zorder=4, linespacing=1.15)
def diamond(x, y, text, w=15, h=7, fc="white"):
    ax.add_patch(Polygon([(x, y + h / 2), (x + w / 2, y), (x, y - h / 2), (x - w / 2, y)], closed=True, fc=fc, ec=INK, lw=0.9, zorder=3))
    ax.text(x, y, text, ha="center", va="center", color=INK, zorder=4, linespacing=1.1)
def arrow(points, color=INK, lw=0.9, label=None, lab=None, ha="left"):
    xs, ys = zip(*points)
    ax.plot(xs[:-1] + (xs[-1],), ys, color=color, lw=lw, solid_capstyle="round", solid_joinstyle="round", zorder=2)
    (x0, y0), (x1, y1) = points[-2], points[-1]
    ax.annotate("", xy=(x1, y1), xytext=(x0, y0), arrowprops=dict(arrowstyle="-|>", color=color, lw=lw, mutation_scale=7, shrinkA=0, shrinkB=0), zorder=5)
    if label:
        ax.text(lab[0], lab[1], label, color=color, fontsize=6.6, ha=ha, va="center", zorder=6, fontweight="bold" if color == LOOP else "normal")

# ---- start
ax.add_patch(Circle((16, 69), 1.1, fc=INK, ec=INK, zorder=4))
arrow([(16, 67.9), (16, 59.3)])
# ---- lane 1
box(16, 56, "Draw 20 random founders,\none per vault locker")
box(16, 46, "Show the next two founders")
box(16, 36, "Player picks one\n(the loser never returns)")
box(16, 26, "Refit strengths\n(Bradley-Terry)")
diamond(16, 14, "10 picks?")
for a, b in [(52.7, 49.3), (42.7, 39.3), (32.7, 29.3), (22.7, 17.5)]: arrow([(16, a), (16, b)])
arrow([(8.5, 14), (2.6, 14), (2.6, 46), (5, 46)], color=LOOP, lw=1.3, label="no: loop", lab=(3.2, 16.4))
arrow([(23.5, 14), (32.5, 14), (32.5, 56), (37.5, 56)], label="yes", lab=(25.5, 15.4))
# ---- lane 2
box(49.5, 56, "Update the vault: the stronger\nmachine holds each locker", w=24)
box(49.5, 45.5, "Breed 4 machines, each from two\nlocker holders chosen by strength;\nmix genes; mutate with step σ", w=24, h=8.6)
box(49.5, 35, "Test the next new machine\nagainst a rested, unbeaten one", w=24)
box(49.5, 25.5, "Player picks one;\nrefit strengths", w=24)
diamond(49.5, 16, "4 tested?")
diamond(49.5, 6.5, "3 rounds?")
for a, b in [(52.7, 49.8), (41.2, 38.3), (31.7, 28.8), (22.2, 19.5), (12.5, 10)]: arrow([(49.5, a), (49.5, b)])
ax.text(50.5, 11.3, "yes", fontsize=6.6, color=INK, va="center")
arrow([(42, 16), (36.3, 16), (36.3, 35), (37.5, 35)], color=LOOP, lw=1.3, label="no: loop", lab=(36.8, 18.6))
arrow([(42, 6.5), (34.6, 6.5), (34.6, 57.6), (37.5, 57.6)], color=LOOP, lw=1.3, label="no: loop, smaller σ", lab=(35.2, 2.7))
arrow([(57, 6.5), (66.5, 6.5), (66.5, 56), (73.5, 56)], label="yes", lab=(58.5, 7.9))
# ---- lane 3
box(85.5, 56, "Champion = strongest\nunbeaten machine; streak = 0", w=24)
box(85.5, 45.5, "Challenger: strongest unmet rival or,\nevery second time, a new machine\nbuilt from the champion (small σ)", w=24, h=8.6)
box(85.5, 36.2, "Player picks one", w=24, h=5)
box(85.5, 27.3, "Champion chosen: streak + 1.\nOtherwise the challenger becomes\nchampion and streak = 1", w=24, h=8.6)
diamond(87, 17, "streak = 3?", w=15, h=6.4)
diamond(75.5, 12, "36 picks?", w=11.4, h=6.4)
diamond(87, 6.6, "Is this\nthe one?", w=16, h=7.6, fc="#ffe9a8")
for a, b in [(52.7, 49.8), (41.2, 38.7), (33.7, 31.6)]: arrow([(85.5, a), (85.5, b)])
arrow([(87, 23), (87, 20.2)])
arrow([(79.5, 17), (75.5, 17), (75.5, 15.2)], label="no", lab=(77.2, 18.3))
arrow([(87, 13.8), (87, 10.4)], label="yes", lab=(87.8, 12.2))
arrow([(69.8, 12), (69, 12), (69, 45.5), (73.5, 45.5)], color=LOOP, lw=1.3, label="no:\nloop", lab=(69.6, 19.8))
arrow([(79, 6.6), (75.5, 6.6), (75.5, 8.8)], color=LOOP, lw=1.3, label="keep looking: streak = 0", lab=(69.4, 2.4))
ax.add_patch(Circle((84, 12), 1.2, fc="white", ec=INK, lw=0.9, zorder=4)); ax.add_patch(Circle((84, 12), 0.72, fc=INK, ec=INK, zorder=5))
arrow([(81.2, 12), (82.8, 12)]); ax.text(81.6, 13.4, "yes", fontsize=6.6, ha="center", va="center")
ax.add_patch(Circle((97.4, 6.6), 1.2, fc="white", ec=INK, lw=0.9, zorder=4)); ax.add_patch(Circle((97.4, 6.6), 0.72, fc=INK, ec=INK, zorder=5))
arrow([(95, 6.6), (96.2, 6.6)]); ax.text(97.6, 9.6, "yes:\nkept", fontsize=6.6, ha="center", va="center", linespacing=1.05)
fig.subplots_adjust(0.005, 0.005, 0.995, 0.995)
fig.savefig(str(__import__("pathlib").Path(__file__).resolve().parents[1] / "figures" / "uml_activity_run.png"), dpi=300)
