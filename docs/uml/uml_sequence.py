"""UML sequence diagram: one pick, from the screen to the database, and how the analysis checks it."""
from uml import *
from matplotlib.patches import Rectangle, Polygon

fig, ax, H = canvas(7.0, 4.75)    # H = 67.9
L = {"player": 5.5, "game": 23.0, "engine": 46.0, "store": 69.0, "db": 89.5}
heads = {"player": ("Player", None), "game": ("Game page", "artifact"), "engine": ("engine.js", "module"), "store": ("Browser storage", None), "db": ("Supabase", "database")}
TOP, BOT = H - 1.0, 2.0
for k, x in L.items():
    name, st = heads[k]
    if k == "player":
        # actor figure
        cy = TOP - 1.6
        ax.add_patch(matplotlib.patches.Circle((x, cy), 1.0, fc="white", ec=INK, lw=0.8, zorder=4))
        ax.plot([x, x], [cy - 1.0, cy - 3.6], color=INK, lw=0.8); ax.plot([x - 1.6, x + 1.6], [cy - 2.0, cy - 2.0], color=INK, lw=0.8)
        ax.plot([x, x - 1.3], [cy - 3.6, cy - 5.2], color=INK, lw=0.8); ax.plot([x, x + 1.3], [cy - 3.6, cy - 5.2], color=INK, lw=0.8)
        text(ax, x, cy - 6.4, name, size=6.6, ha="center", fontweight="bold")
        y_life = cy - 7.6
    else:
        w = 16.5
        ax.add_patch(Rectangle((x - w / 2, TOP - 6.2), w, 6.2, fc="white", ec=INK, lw=0.8, zorder=4))
        if st:
            text(ax, x, TOP - 1.8, "«" + st + "»", size=5.8, ha="center", color=SOFT, style="italic")
            text(ax, x, TOP - 4.2, name, size=6.8, ha="center", fontweight="bold")
        else:
            text(ax, x, TOP - 3.1, name, size=6.8, ha="center", fontweight="bold")
        y_life = TOP - 6.2
    ax.plot([x, x], [y_life, BOT], color=SOFT, lw=0.7, ls=(0, (3, 2)), zorder=1)

def act(k, y0, y1):
    ax.add_patch(Rectangle((L[k] - 0.7, y1), 1.4, y0 - y1, fc="white", ec=INK, lw=0.7, zorder=3))

def msg(a, b, y, label, reply=False, dy=1.1, ha=None):
    xa, xb = L[a] + (0.7 if L[b] > L[a] else -0.7), L[b] + (-0.7 if L[b] > L[a] else 0.7)
    arrow(ax, [(xa, y), (xb, y)], dashed=reply, head="->" if reply else "-|>")
    mid = min(xa, xb) + 1.0
    text(ax, mid, y + dy, label, size=5.9, bbox=dict(boxstyle="square,pad=0.15", fc="white", ec="none"))

def self_msg(k, y, label, h=2.2):
    x = L[k] + 0.7
    ax.plot([x, x + 3.0, x + 3.0], [y, y, y - h], color=INK, lw=0.8, zorder=2)
    ax.annotate("", xy=(x, y - h), xytext=(x + 3.0, y - h), arrowprops=dict(arrowstyle="-|>", color=INK, lw=0.8, mutation_scale=7, shrinkA=0, shrinkB=0), zorder=5)
    text(ax, x + 3.8, y - h / 2, label, size=5.9, bbox=dict(boxstyle="square,pad=0.15", fc="white", ec="none"))

def frame(x0, y0, x1, y1, kind, guard):
    ax.add_patch(Rectangle((x0, y1), x1 - x0, y0 - y1, fc="none", ec=INK, lw=0.7, zorder=2))
    ax.add_patch(Polygon([(x0, y0), (x0 + 5.0, y0), (x0 + 5.0, y0 - 1.6), (x0 + 4.0, y0 - 2.6), (x0, y0 - 2.6)], closed=True, fc="white", ec=INK, lw=0.7, zorder=3))
    text(ax, x0 + 0.8, y0 - 1.3, kind, size=6.0, fontweight="bold")
    text(ax, x0 + 6.0, y0 - 1.3, guard, size=5.9, color=SOFT, bbox=dict(boxstyle="square,pad=0.15", fc="white", ec="none"))

y = TOP - 9.5
msg("game", "engine", y, "nextDuel(run)"); act("engine", y, y - 2.4)
msg("engine", "game", y - 2.4, "{left, right}", reply=True)
y -= 5.4
msg("game", "engine", y, "renderSVG(genes), once for each machine"); act("engine", y, y - 2.4)
msg("engine", "game", y - 2.4, "two drawings", reply=True)
y -= 5.4
msg("game", "player", y, "the question and two machines", reply=True)
y -= 3.6
msg("player", "game", y, "tap or arrow key"); act("game", y, 3.4)
y -= 3.6
y_rec = y
msg("game", "engine", y, "recordDuel(run, {left, right, chosen, ms, at})")
act("engine", y, y - 17.0)
self_msg("engine", y - 1.4, "the pair must be the one the run scheduled")
self_msg("engine", y - 4.6, "store the pick with check = hash of both genomes")
self_msg("engine", y - 7.8, "the loser never returns; refit Bradley-Terry strengths")
frame(43.0, y - 10.8, 99.2, y - 16.0, "alt", "[the stage ends]")
self_msg("engine", y - 13.0, "update the vault; breed, pick a champion or ask \"Is this the one?\"")
y -= 17.0
msg("engine", "game", y, "{pick, event}", reply=True)
y -= 3.4
msg("game", "store", y, "saveStore()")
y -= 3.4
msg("game", "db", y, "mochi_put(pick record, writer token), then the run record")
act("db", y, y - 2.4)
frame(19.0, y - 3.2, 99.2, y - 8.2, "opt", "[the database cannot be reached]")
msg("game", "game", 0, "") if False else None
text(ax, 24.6, y - 6.2, "one retry after a short wait; if that fails, the record stays in this browser and the screen says so", size=5.9, bbox=dict(boxstyle="square,pad=0.15", fc="white", ec="none"))
y -= 9.6
self_msg("game", y + 0.6, "show the next pair, or the stage the event names", h=2.0)

# replay note
nx0, ny0, nx1, ny1 = 34.0, 0.6, 99.2, 4.6
fig.savefig(str(__import__("pathlib").Path(__file__).resolve().parents[1] / "figures" / "uml_sequence_pick.png"), dpi=300)
