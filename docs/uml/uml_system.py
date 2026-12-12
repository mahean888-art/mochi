"""UML deployment diagram of the system as it ran in the study."""
from uml import *

fig, ax, H = canvas(7.0, 4.2)
region(ax, 0.8, 1.0, 30.0, H - 0.8, "Player's phone or laptop", "blue", stereo="device")
region(ax, 40.0, 39.5, 60.0, H - 0.8, "Vercel", "grey", stereo="static hosting")
region(ax, 40.0, 1.0, 60.0, 36.5, "Supabase", "orange", stereo="hosted Postgres")
region(ax, 70.0, 1.0, 99.2, H - 0.8, "Researcher's laptop", "green", stereo="device")

# player's browser
g = box(ax, 16.6, 42.0, 25, None, "Game page", "door (nickname), workshop\n(four runs), second visit\n(24 picks, 8 ratings)", stereo="artifact")
e = box(ax, 16.6, 25.4, 25, None, "engine.js, version 2.3.0", "renderSVG, newRun, nextDuel,\nrecordDuel, answerSpotlight,\nreplayRun, buildSwap,\nfitFeatureBT, modelMachine", stereo="module")
b = box(ax, 16.6, 8.0, 25, None, "Browser storage", "a copy of this player's records;\na random writer token", stereo="local storage")
arrow(ax, [(16.6, g[1]), (16.6, e[3])], dashed=True, label="«use»", at=(17.4, (g[1] + e[3]) / 2))
arrow(ax, [(g[0], g[1] + 2.0), (2.6, g[1] + 2.0), (2.6, b[3] - 2.0), (b[0], b[3] - 2.0)], dashed=True)
text(ax, 2.1, 25.4, "«save»", size=5.8, rotation=90, ha="center")

# vercel
v = box(ax, 50.0, 47.4, 17.0, None, "public/", "/  project website\n/play/  game page", stereo="files")

# supabase
p = box(ax, 50.0, 26.0, 17.0, None, "mochi_put", "saves a record only from\nthe browser that made it", stereo="function")
t = box(ax, 50.0, 15.4, 17.0, None, "mochi_docs", "collection, id, data,\nwriter, times", stereo="table")
w = box(ax, 50.0, 5.6, 17.0, None, "mochi_shared", "all records, no times", stereo="view")
arrow(ax, [(50.0, p[1]), (50.0, t[3])])
arrow(ax, [(50.0, t[1]), (50.0, w[3])], dashed=True)

# researcher
c = box(ax, 84.6, 42.0, 26.0, None, "Control room", "the game page after sign-in:\nruns, second visits,\nJSON and CSV export", stereo="artifact")
a = box(ax, 84.6, 25.0, 26.0, None, "analysis/prepare.mjs", "replays every run with the same\nengine.js and stops if a pick differs;\nnicknames become P01 to P13", stereo="script")
s_ = box(ax, 84.6, 8.0, 26.0, None, "analysis/study.py", "registered tests, results.json;\nanalysis/figures.py, figures", stereo="script")
arrow(ax, [(84.6, c[1]), (84.6, a[3])], label="export JSON", at=(85.4, (c[1] + a[3]) / 2))
arrow(ax, [(84.6, a[1]), (84.6, s_[3])], label="study.json", at=(85.4, (a[1] + s_[3]) / 2))

# links between nodes
arrow(ax, [(v[0], 47.4), (g[2], 47.4)], label="HTTPS", at=(32.0, 48.9))
arrow(ax, [(v[2], 47.4), (c[0], 47.4)], label="HTTPS", at=(62.0, 48.9))
arrow(ax, [(g[2], 39.0), (33.0, 39.0), (33.0, 26.0), (p[0], 26.0)], color=LOOP, lw=1.1, label="each pick,\neach run", at=(33.6, 30.0), bold=True, size=5.8)
arrow(ax, [(w[0], 5.6), (37.0, 5.6), (37.0, 11.5), (b[2], 11.5)], color=LOOP, lw=1.1, dashed=True, label="sync: other\nplayers' finals", at=(29.6, 14.6), bold=True, size=5.8)
arrow(ax, [(t[2], 15.4), (66.0, 15.4), (66.0, 39.0), (c[0], 39.0)], color=LOOP, lw=1.1, dashed=True, label="signed-in\nread", at=(61.0, 19.4), bold=True, size=5.8)

fig.savefig(str(__import__("pathlib").Path(__file__).resolve().parents[1] / "figures" / "uml_deployment.png"), dpi=300)
