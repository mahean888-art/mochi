"""UML class diagram of the study records (engine 2.3.0)."""
from uml import *

fig, ax, H = canvas(7.0, 5.04)   # H = 72
text(ax, 1.0, 70.2, "Part 1: four runs", size=7.0, color=SOFT, fontweight="bold")
text(ax, 99.0, 70.2, "Part 2: second visit", size=7.0, color=SOFT, fontweight="bold", ha="right")

P = uml_class(ax, 37.0, 71.0, 22.0, "Participant", ["label: String {P01 to P13}", "first: Question"])
R = uml_class(ax, 1.0, 63.0, 23.0, "Run", ["id: String", "order: Int {1 to 4}", "question: {home, trust}", "seed: Int", "engine: String = \"2.3.0\"", "ended: {confirmed, cap}", "final: Machine.id"])
A = uml_class(ax, 28.0, 59.0, 22.0, "SpotlightAnswer", ["after: Int {picks so far}", "yes: Boolean", "at: Time"])
M = uml_class(ax, 28.0, 42.0, 22.0, "Machine", ["id: String", "gen: Int", "genes: Float[28] {each 0 to 1}", "parents: Machine.id [0..2]", "cell: vault locker {5 × 5}", "strength: Float", "lost: Boolean"], stereo="rebuilt by replay")
K = uml_class(ax, 1.0, 36.0, 23.0, "Pick", ["n: Int {1 to 36}", "phase: {explore, refine, final}", "gen: Int", "left, right: Machine.id", "chosen: Machine.id", "side: {left, right}", "ms: Int", "at: Time", "check: Int {hash of both genomes}"])

V = uml_class(ax, 54.0, 61.0, 23.0, "SecondVisit", ["judge: Participant.label", "first: Question", "seconds: Float"])
RT = uml_class(ax, 80.0, 61.0, 19.0, "Rating", ["kind: {final, match}", "run: Run.id", "warmth: Int[6] {1 to 9}", "trust: Int {1 to 7}", "ms: Int"])
VP = uml_class(ax, 54.0, 42.0, 23.0, "VisitPick", ["n: Int {1 to 24}", "question: Question", "type: {same, cross, model, rank}", "left, right: Shown", "chosen: {left, right}", "ms: Int"])
S = uml_class(ax, 80.0, 36.0, 19.0, "Shown", ["kind: {final, match, model}", "run: Run.id [0..1]", "genes: Float[28]"])

def mult(x, y, s, ha="left"): text(ax, x, y, s, size=5.8, ha=ha)
def lab(x, y, s, ha="center"): text(ax, x, y, s, size=5.8, color=SOFT, ha=ha, style="italic")

yP = 66.7
arrow(ax, [(P[0], yP), (12.0, yP), (12.0, R[3])], head=None)
mult(P[0] - 0.5, yP + 1.1, "1", ha="right"); mult(12.6, R[3] + 1.1, "4"); lab(24.0, yP + 1.2, "plays")
arrow(ax, [(P[2], yP), (65.5, yP), (65.5, V[3])], head=None)
mult(P[2] + 0.5, yP + 1.1, "1"); mult(66.1, V[3] + 1.1, "0..1"); lab(63.0, yP + 1.2, "makes")

# Run composition
arrow(ax, [(12.0, R[1]), (12.0, K[3])], head=None, start="diamond")
mult(12.6, R[1] - 2.6, "1"); mult(12.6, K[3] + 1.1, "25..36 {ordered by n}")
arrow(ax, [(R[2], 54.0), (A[0], 54.0)], head=None, start="diamond")
mult(A[0] - 0.4, 55.2, "1..*", ha="right")
# Run -> Machine by replay
arrow(ax, [(R[2], 46.5), (26.0, 46.5), (26.0, 38.0), (M[0], 38.0)], dashed=True)
lab(26.6, 43.6, "replay", ha="left") if False else None
mult(M[0] - 0.4, 36.8, "32..*", ha="right")
text(ax, 24.6, 48.0, "replay", size=5.8, color=SOFT, style="italic")
# Pick -> Machine
arrow(ax, [(K[2], 28.0), (M[0], 28.0)])
lab(26.0, 29.3, "shows"); mult(M[0] - 0.4, 26.8, "2", ha="right")
# Machine parents (self association on the bottom edge)
ax.plot([45.0, 45.0, 34.0, 34.0], [M[1], M[1] - 3.2, M[1] - 3.2, M[1] - 0.05], color=INK, lw=0.8, zorder=2)
ax.annotate("", xy=(34.0, M[1]), xytext=(34.0, M[1] - 3.2), arrowprops=dict(arrowstyle="-|>", color=INK, lw=0.8, mutation_scale=7, shrinkA=0, shrinkB=0), zorder=5)
lab(39.5, M[1] - 4.6, "parents"); mult(34.6, M[1] - 1.6, "0..2")

# SecondVisit composition
arrow(ax, [(65.5, V[1]), (65.5, VP[3])], head=None, start="diamond")
mult(66.1, V[1] - 2.6, "1"); mult(66.1, VP[3] + 1.1, "24")
arrow(ax, [(V[2], 56.0), (RT[0], 56.0)], head=None, start="diamond")
mult(RT[0] - 0.4, 57.2, "8", ha="right")
# VisitPick -> Shown
arrow(ax, [(VP[2], 31.0), (S[0], 31.0)])
mult(S[0] - 0.4, 32.2, "2", ha="right")

# note
nx0, ny0, nx1, ny1 = 54.0, 3.0, 99.0, 13.4
ax.add_patch(Polygon([(nx0, ny0), (nx1, ny0), (nx1, ny1 - 1.6), (nx1 - 1.6, ny1), (nx0, ny1)], closed=True, fc="#fffdf2", ec=INK, lw=0.7, zorder=3))
text(ax, nx0 + 1.2, (ny0 + ny1) / 2, "Fields named .id hold the id of another record. Only runs, picks,\nanswers and second visits are stored. Replaying a run's seed,\nquestion, picks and answers rebuilds every machine, its strength\nand its locker. In the dataset, nicknames are replaced by labels\nand times are left out.", size=5.8)

fig.savefig(str(__import__("pathlib").Path(__file__).resolve().parents[1] / "figures" / "uml_class_records.png"), dpi=300)
