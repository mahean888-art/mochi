"""Shared drawing helpers for the UML figures, in the style of the activity diagram (loopfig.py)."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Rectangle, Polygon

plt.rcParams.update({"font.family": "Liberation Sans", "font.size": 6.6})
INK, SOFT, LOOP = "#191919", "#5a5a5a", "#1a5fb4"
FILLS = {"blue": ("#eaf2fc", "#b9d3f3"), "orange": ("#fdf0e8", "#f6cdb5"), "green": ("#eef7ee", "#bfe0c2"), "grey": ("#f4f4f4", "#d2d2d2"), "yellow": ("#fff6d6", "#f0dc94")}


def canvas(w_in, h_in, w=100):
    fig, ax = plt.subplots(figsize=(w_in, h_in), dpi=300)
    h = w * h_in / w_in
    ax.set_xlim(0, w); ax.set_ylim(0, h); ax.axis("off")
    fig.subplots_adjust(0.004, 0.004, 0.996, 0.996)
    return fig, ax, h


def region(ax, x0, y0, x1, y1, title, colour="blue", stereo=None, size=8.0):
    fc, ec = FILLS[colour]
    ax.add_patch(FancyBboxPatch((x0, y0), x1 - x0, y1 - y0, boxstyle="round,pad=0,rounding_size=1.6", fc=fc, ec=ec, lw=1, zorder=1))
    if stereo:
        ax.text(x0 + 1.6, y1 - 1.9, stereo, fontsize=6.2, style="italic", color=SOFT, va="center", zorder=2)
        ax.text(x0 + 1.6, y1 - 4.4, title, fontsize=size, fontweight="bold", color=INK, va="center", zorder=2)
    else:
        ax.text(x0 + 1.6, y1 - 2.2, title, fontsize=size, fontweight="bold", color=INK, va="center", zorder=2)


STEP = 1.78


def box_height(body=None, stereo=None):
    n = 1 + (1 if stereo else 0) + (len(body.split("\n")) if body else 0)
    return n * STEP + 1.5


def box(ax, x, y, w, h, title, body=None, stereo=None, fc="white", round_=True, size=6.6, body_size=6.0):
    """A white component box: optional stereotype, bold title, then body text, all centred. h=None fits the text."""
    style = "round,pad=0,rounding_size=1.2" if round_ else "square,pad=0"
    if h is None: h = box_height(body, stereo)
    ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle=style, fc=fc, ec=INK, lw=0.8, zorder=3))
    lines = []
    if stereo: lines.append(("«" + stereo + "»", dict(fontsize=5.9, style="italic", color=SOFT)))
    lines.append((title, dict(fontsize=size, fontweight="bold", color=INK)))
    if body:
        for b in body.split("\n"): lines.append((b, dict(fontsize=body_size, color=INK)))
    step = STEP
    top = y + (len(lines) - 1) * step / 2
    for i, (t, kw) in enumerate(lines):
        ax.text(x, top - i * step, t, ha="center", va="center", zorder=4, **kw)
    return (x - w / 2, y - h / 2, x + w / 2, y + h / 2)


def uml_class(ax, x0, y_top, w, name, attrs, stereo=None, row=2.0, fc="white"):
    """A UML class box with a name compartment and an attribute compartment. Returns (x0, y0, x1, y1)."""
    head = 3.6 if not stereo else 5.4
    h = head + row * len(attrs) + 1.0
    y0 = y_top - h
    ax.add_patch(Rectangle((x0, y0), w, h, fc=fc, ec=INK, lw=0.8, zorder=3))
    ax.plot([x0, x0 + w], [y_top - head, y_top - head], color=INK, lw=0.8, zorder=4)
    if stereo:
        ax.text(x0 + w / 2, y_top - 1.6, "«" + stereo + "»", ha="center", va="center", fontsize=5.8, style="italic", color=SOFT, zorder=4)
        ax.text(x0 + w / 2, y_top - 3.7, name, ha="center", va="center", fontsize=7, fontweight="bold", color=INK, zorder=4)
    else:
        ax.text(x0 + w / 2, y_top - head / 2, name, ha="center", va="center", fontsize=7, fontweight="bold", color=INK, zorder=4)
    for i, a in enumerate(attrs):
        ax.text(x0 + 0.9, y_top - head - 0.5 - row * (i + 0.5), a, ha="left", va="center", fontsize=6.0, color=INK, zorder=4)
    return (x0, y0, x0 + w, y_top)


def arrow(ax, points, color=INK, lw=0.8, dashed=False, head="-|>", label=None, at=None, ha="left", va="center", size=6.0, bold=False, start=None):
    xs, ys = zip(*points)
    ax.plot(xs, ys, color=color, lw=lw, ls=(0, (3, 2)) if dashed else "-", solid_capstyle="round", zorder=2)
    if head:
        (x0, y0), (x1, y1) = points[-2], points[-1]
        ax.annotate("", xy=(x1, y1), xytext=(x0, y0), arrowprops=dict(arrowstyle=head, color=color, lw=lw, mutation_scale=7, shrinkA=0, shrinkB=0), zorder=5)
    if start == "diamond":
        (x0, y0), (x1, y1) = points[0], points[1]
        import math
        ang = math.atan2(y1 - y0, x1 - x0); L, W = 1.9, 0.75
        ca, sa = math.cos(ang), math.sin(ang)
        pts = [(x0, y0), (x0 + L / 2 * ca - W * sa, y0 + L / 2 * sa + W * ca), (x0 + L * ca, y0 + L * sa), (x0 + L / 2 * ca + W * sa, y0 + L / 2 * sa - W * ca)]
        ax.add_patch(Polygon(pts, closed=True, fc=INK, ec=INK, lw=0.6, zorder=6))
    if label:
        ax.text(at[0], at[1], label, color=color, fontsize=size, ha=ha, va=va, zorder=6, fontweight="bold" if bold else "normal", linespacing=1.15,
                bbox=dict(boxstyle="square,pad=0.12", fc="white", ec="none", alpha=0.0))


def text(ax, x, y, s, size=6.0, color=INK, ha="left", va="center", **kw):
    ax.text(x, y, s, fontsize=size, color=color, ha=ha, va=va, zorder=6, linespacing=1.15, **kw)
