#!/usr/bin/env python3
"""Writes timepix/draft.json, the Scienced draft of "How a Timepix chip sees single particles".

    python3 build_draft.py            → draft.json beside this file
    python3 build_draft.py --stats    → also prints part, motion and toggle counts

The scene is generated because most of it is arrays (bump bonds, grids, timed paths). Step titles,
bodies, facts, the summary and the sources come from text.json beside this file when it exists
({"summary", "sources", "steps": {"<id>": {"title", "body", "facts"}}}); otherwise they are "TODO".
"""
import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent

parts, motions, steps = [], [], []


def r4(v):
    if isinstance(v, (list, tuple)):
        return [r4(x) for x in v]
    if isinstance(v, float):
        return round(v, 4)
    return v


def P(id, shape, **kw):
    part = {"id": id, "shape": shape}
    part.update({k: r4(v) for k, v in kw.items() if v is not None})
    parts.append(part)
    return id


def M(id, duration, tracks):
    motions.append({"id": id, "duration": duration, "tracks": tracks})


def travel(part, path, mode="loop", straight=True, cycles=1):
    assert 2 <= len(path) <= 32, (part, len(path))
    t = {"kind": "travel", "part": part, "path": r4([list(p) for p in path]), "mode": mode, "straight": straight}
    if cycles != 1:
        t["cycles"] = cycles
    return t


def pulse(part, to, cycles=1):
    return {"kind": "pulse", "part": part, "to": to, "cycles": cycles}


def add(a, b):
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]


def sub(a, b):
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]


def mul(a, k):
    return [a[0] * k, a[1] * k, a[2] * k]


def dist(a, b):
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


def lerp(a, b, t):
    return [x + (y - x) * t for x, y in zip(a, b)]


def laid(frm, to):
    """An arrow from `frm` to `to`, drawn along its own y axis and turned into place.

    Scienced pins a label to the top of a part's own box, so this arrow's label sits on its tail
    rather than beside the middle of a slanted box. Returns the part's fields.
    """
    length = dist(frm, to)
    u = mul(sub(frm, to), 1 / length)  # where the part's +y must point
    turn = [math.degrees(math.atan2(u[2], u[1])), 0, -math.degrees(math.asin(u[0]))]
    return {"at": lerp(frm, to, 0.5), "turn": turn, "from": [0, length / 2, 0], "to": [0, -length / 2, 0]}


def timeline(start, segs):
    """A straight travel path that keeps a schedule.

    Scienced moves a part along its path at constant speed, so time is distance. A ("move", point,
    share) segment covers its distance; a ("hold", amplitude vector, share) segment spends its share of
    the loop shuttling by at most that vector and back, which is how a part waits (hidden inside a
    solid, or by a hair's breadth when it is in view). Shares add up to 1.
    """
    move_len, move_share, cur = 0.0, 0.0, list(start)
    for seg in segs:
        if seg[0] == "move":
            move_len += dist(cur, seg[1])
            move_share += seg[2]
            cur = list(seg[1])
    total = move_len / move_share
    path, cur = [list(start)], list(start)
    for seg in segs:
        if seg[0] == "move":
            cur = list(seg[1])
            path.append(cur)
        else:
            amp, share = seg[1], seg[2]
            length = share * total
            reach = math.sqrt(sum(x * x for x in amp))
            trips = max(1, math.ceil(length / (2 * reach) - 1e-9))
            step = mul(amp, length / (2 * trips) / reach)
            for _ in range(trips):
                path.append(add(cur, step))
                path.append(list(cur))
    assert len(path) <= 32, len(path)
    return path


GLASS_C = "graphite"  # the silicon sensor, where it must be seen through
BEAD_F = "gloss"  # glow washes a colour out; gloss keeps cobalt cobalt
LIT_F = "satin"


def comb(lines, lo, hi, place):
    """One straight tube that draws parallel lines: down one, along the edge, back up the next."""
    path = []
    for i, c in enumerate(lines):
        a, b = (lo, hi) if i % 2 == 0 else (hi, lo)
        path += [place(c, a), place(c, b)]
    assert len(path) <= 32, len(path)
    return path


# ───────────────────────────── the module: chip on a board ─────────────────────────────
# 1 mm of the real module is 0.125 m here: the 14.08 mm pixel matrix is 1.76 m across.
BOARD_TOP = 0.12
CHIP_TOP = BOARD_TOP + 0.09
P("module", "group")  # shown in every step but the one-pixel inset's, whose wide frame it would cut into
P("board", "box", parent="module", size=[3.0, 0.12, 3.4], at=[0, 0.06, 0.35], color="bone", finish="matte")
P("chip", "box", parent="module", size=[1.76, 0.09, 2.02], at=[0, BOARD_TOP + 0.045, 0.03], color="graphite", finish="satin")
MX0, MX1, MZ0, MZ1 = -0.88, 0.88, -0.98, 0.78  # the pixel matrix on the chip
cells = [MX0 + 0.11 * i for i in range(1, 16)]
P("chip_grid_a", "tube", parent="module", path=comb(cells, MZ0, MZ1, lambda c, a: [c, CHIP_TOP, a]), radius=0.005,
  straight=True, color="bone", finish="matte")
P("chip_grid_b", "tube", parent="module", path=comb([MZ0 + 0.11 * i for i in range(1, 16)], MX0, MX1, lambda c, a: [a, CHIP_TOP, c]),
  radius=0.005, straight=True, color="bone", finish="matte")
P("chip_pads", "box", parent="module", size=[1.4, 0.012, 0.07], at=[0, CHIP_TOP + 0.004, 0.93], color="brass", finish="metal")
P("board_pads", "box", parent="module", size=[1.5, 0.014, 0.09], at=[0, BOARD_TOP + 0.005, 1.3], color="brass", finish="metal")
bonds = []
for i in range(8):
    x = -0.56 + 0.16 * i
    arch = [[x, CHIP_TOP - 0.02, 0.93], [x, CHIP_TOP + 0.13, 0.99], [x, CHIP_TOP + 0.09, 1.18], [x, BOARD_TOP - 0.03, 1.3]]
    bonds += arch if i % 2 == 0 else arch[::-1]
P("wire_bonds", "tube", parent="module", path=bonds, radius=0.011, straight=True, color="copper", finish="metal")
P("traces", "tube", parent="module",
  path=comb(list(range(16)), 0, 1, lambda c, a: [(-0.675 + 0.09 * c) if a == 0 else (-0.45 + 0.06 * c), BOARD_TOP, 1.31 if a == 0 else 1.7]),
  radius=0.009, straight=True, color="copper", finish="metal")
P("connector", "box", parent="module", size=[1.2, 0.2, 0.34], at=[0, BOARD_TOP + 0.1, 1.8], color="graphite", finish="satin")
# the matrix is 14 mm across: a dimension bar beside it
DX = -1.2
P("dim_14", "tube", parent="module", straight=True, radius=0.009, color="ink", finish="matte",
  path=[[DX - 0.07, BOARD_TOP + 0.01, MZ0], [DX + 0.07, BOARD_TOP + 0.01, MZ0], [DX, BOARD_TOP + 0.01, MZ0],
        [DX, BOARD_TOP + 0.01, MZ1], [DX - 0.07, BOARD_TOP + 0.01, MZ1], [DX + 0.07, BOARD_TOP + 0.01, MZ1]])

SENSOR_Y = CHIP_TOP + 0.012 + 0.0225
LIFT = 1.15
for name, lift in (("mod_closed", 0.0), (None, LIFT)):
    if name:
        P(name, "group")
    tag = "on" if lift == 0 else "up"  # sensor_up, the lifted one, is shown on its own
    P(f"sensor_{tag}", "box", parent=name, size=[1.84, 0.045, 1.84], at=[0, SENSOR_Y + lift, -0.1], color="steel", finish="metal")
    top = SENSOR_Y + lift + 0.0225
    if lift == 0:  # the bias wire to the sensor's back; the lifted sensor is shown without it
        P("bias_wire", "tube", parent=name, radius=0.012, color="ink", finish="satin",
          path=[[1.25, BOARD_TOP - 0.01, -0.85], [1.2, top + 0.16, -0.84], [0.8, top + 0.004, -0.8]])
M("sensor_lowers", 5.0, [{"kind": "bob", "part": "sensor_up", "offset": [0, -LIFT, 0], "cycles": 1}])

# the magnified patch stands for this spot of the matrix
HL = [0.715, CHIP_TOP + 0.004, 0.395]
P("zoomg", "group")
P("hl_chip", "box", parent="zoomg", size=[0.06, 0.008, 0.06], at=HL, color="paper", finish="matte")

# ───────────────────────────── the magnified patch: 5 × 5 pixels of the stack ─────────────────────────────
PX, PZ = 4.4, 0.0  # patch centre
N = 5
PITCH = 0.3  # 55 µm
W = N * PITCH
UM = PITCH / 55.0
Y_CHIP0 = 0.7
Y_CHIP1 = Y_CHIP0 + 0.3
R_BUMP = 15 * UM  # 30 µm across
Y_BUMP = Y_CHIP1 + R_BUMP
Y_PLATE0 = Y_CHIP1 + 2 * R_BUMP
PLATE_T = 0.02
Y_SENS0 = Y_PLATE0 + PLATE_T
SENS_T = 300 * UM
Y_SENS1 = Y_SENS0 + SENS_T
col = lambda i: (i - (N - 1) / 2) * PITCH

P("patch", "group", at=[PX, 0, PZ])
# a label sits at the top of its part's own box: the chip is turned so that top is the face toward the reader
P("p_chip", "box", parent="patch", size=[W, W, Y_CHIP1 - Y_CHIP0], at=[0, (Y_CHIP0 + Y_CHIP1) / 2, 0], turn=[90, 0, 0], color="graphite", finish="satin")
edges = [-W / 2 + PITCH * i for i in range(N + 1)]
P("p_chip_grid_a", "tube", parent="patch", path=comb(edges, -W / 2, W / 2, lambda c, a: [c, Y_CHIP1, a]), radius=0.008,
  straight=True, color="bone", finish="matte")
P("p_chip_grid_b", "tube", parent="patch", path=comb(edges, -W / 2, W / 2, lambda c, a: [a, Y_CHIP1, c]), radius=0.008,
  straight=True, color="bone", finish="matte")
for j in range(N):
    for i in range(N):
        P(f"bump_{i}{j}", "sphere", parent="patch", radius=R_BUMP, at=[col(i), Y_BUMP, col(j)], color="brass", finish="metal")
Y_PLATE = Y_PLATE0 + PLATE_T / 2
P("p_plate", "box", parent="patch", size=[W, PLATE_T, W], at=[0, Y_PLATE, 0], color="paper", finish="satin")
P("p_plate_grid_a", "tube", parent="patch", path=comb(edges, -W / 2, W / 2, lambda c, a: [c, Y_PLATE, a]), radius=0.014,
  straight=True, color="ink", finish="matte")
P("p_plate_grid_b", "tube", parent="patch", path=comb(edges, -W / 2, W / 2, lambda c, a: [a, Y_PLATE, c]), radius=0.014,
  straight=True, color="ink", finish="matte")
ZD = W / 2 + 0.12
P("dim_55", "tube", parent="patch", straight=True, radius=0.009, color="ink", finish="matte",
  path=[[col(4) - PITCH / 2, Y_PLATE - 0.06, ZD], [col(4) - PITCH / 2, Y_PLATE + 0.06, ZD], [col(4) - PITCH / 2, Y_PLATE, ZD],
        [col(4) + PITCH / 2, Y_PLATE, ZD], [col(4) + PITCH / 2, Y_PLATE - 0.06, ZD], [col(4) + PITCH / 2, Y_PLATE + 0.06, ZD]])

P("p_sensor", "group", parent="patch")
P("p_glass", "box", parent="p_sensor", size=[W, SENS_T, W], at=[0, (Y_SENS0 + Y_SENS1) / 2, 0], color=GLASS_C, finish="glass")
h = W / 2
XD = h + 0.14
P("dim_300", "tube", parent="p_sensor", straight=True, radius=0.009, color="ink", finish="matte",
  path=[[XD - 0.06, Y_SENS0, h], [XD + 0.06, Y_SENS0, h], [XD, Y_SENS0, h], [XD, Y_SENS1, h], [XD - 0.06, Y_SENS1, h], [XD + 0.06, Y_SENS1, h]])
P("p_backside", "tube", parent="p_sensor", straight=True, radius=0.022, color="steel", finish="metal",
  path=[[-h, Y_SENS1, -h], [h, Y_SENS1, -h], [h, Y_SENS1, h], [-h, Y_SENS1, h], [-h, Y_SENS1, -h]])

# zoom lines from the spot on the chip to the patch's near face
s = add(HL, [0, 0.004, 0])
A, B = [PX - h, Y_CHIP0, PZ - h], [PX - h, Y_SENS0, PZ - h]
C, D = [PX - h, Y_SENS0, PZ + h], [PX - h, Y_CHIP0, PZ + h]
P("zoom", "tube", parent="zoomg", straight=True, radius=0.007, color="ink", finish="matte", path=[A, s, D, C, s, B])

# the particle: enters the sensor's top over column 1, leaves its bottom over column 3, in row 3
ROW = col(4)
T_TOP, T_BOT = [-0.36, Y_SENS1, ROW], [0.30, Y_SENS0, ROW]
slope = (T_BOT[0] - T_TOP[0]) / (T_TOP[1] - T_BOT[1])
on_track = lambda y: [T_TOP[0] + slope * (Y_SENS1 - y), y, ROW]
P("particle", "group", parent="patch")
A0, A1 = on_track(Y_SENS1 + 0.85), on_track(0.22)
P("p_path", "arrow", parent="particle", **{"from": A0, "to": A1}, radius=0.028, color="vermilion", finish="satin")
P("p_bead", "sphere", parent="particle", radius=0.085, at=on_track(Y_SENS1 + 0.5), color="vermilion", finish=BEAD_F)
M("particle_crosses", 2.4, [travel("p_bead", [on_track(Y_SENS1 + 0.5), on_track(0.5)])])

P("charge", "group", parent="patch")
R_Q = 0.055
tracks_q = []
for k, f in enumerate([0.1, 0.26, 0.42, 0.58, 0.74, 0.9]):
    born = on_track(Y_SENS1 - f * SENS_T)
    land = [born[0], Y_SENS0 + R_Q, ROW]
    P(f"q_{k}", "sphere", parent="charge", radius=R_Q, at=born, color="cobalt", finish=BEAD_F)
    tracks_q.append(travel(f"q_{k}", [born, land]))
for k, f in enumerate([0.3, 0.66]):
    born = on_track(Y_SENS1 - f * SENS_T)
    P(f"hole_{k}", "sphere", parent="charge", radius=0.042, at=born, color="sky", finish=BEAD_F)
    tracks_q.append(travel(f"hole_{k}", [born, [born[0], Y_SENS1 - 0.04, ROW]]))
M("charge_drifts", 3.2, tracks_q)
for k, i in enumerate([1, 2]):
    # where the drift is heading: a thin arrow beside each column of charge
    x = col(i) + 0.1
    y0 = Y_SENS1 - (x - T_TOP[0]) / slope - 0.12
    P(f"drift_{k}", "arrow", parent="charge", **{"from": [x, y0, ROW + 0.11], "to": [x, Y_SENS0 + 0.05, ROW + 0.11]}, radius=0.012,
      color="cobalt", finish="satin")
for k, i in enumerate([1, 2, 3]):
    P(f"hit_{k}", "box", parent="charge", size=[PITCH - 0.04, PLATE_T + 0.01, PITCH - 0.04], at=[col(i), Y_PLATE, ROW], color="amber", finish=LIT_F)

P("bump_sig", "group", parent="patch")
for k, i in enumerate([1, 2, 3]):
    P(f"cell_{k}", "box", parent="bump_sig", size=[PITCH - 0.05, 0.02, PITCH - 0.05], at=[col(i), Y_CHIP1 + 0.004, ROW], color="amber", finish=LIT_F)
M("bump_pulse", 1.6, [pulse(f"bump_{i}4", 1.22, 2) for i in (1, 2, 3)])

# ───────────────────────────── one pixel's electronics ─────────────────────────────
QX, QZ = -6.6, 0.4
P("px", "group", at=[QX, 0, QZ])
SL = 0.2  # slab top
AX = SL + 0.3  # the signal line's height
P("px_cell", "box", parent="px", size=[3.9, SL, 2.9], at=[0, SL / 2, -0.2], color="graphite", finish="satin")
P("px_bump", "sphere", parent="px", radius=0.3, at=[-1.5, AX, 0], color="brass", finish="metal")
P("px_amp", "cone", parent="px", radius=0.3, height=0.56, at=[-0.6, AX, 0], turn=[0, 0, -90], color="bone", finish="satin")
P("px_comp", "cone", parent="px", radius=0.3, height=0.56, at=[0.42, AX, 0], turn=[0, 0, -90], color="bone", finish="satin")
P("px_thr", "box", parent="px", size=[0.42, 0.3, 0.42], at=[-0.1, SL + 0.15, 0.85], color="paper", finish="satin")
P("px_counter", "box", parent="px", size=[0.8, 0.6, 0.7], at=[1.35, SL + 0.3, 0], color="paper", finish="satin")
for k in range(3):
    P(f"px_bit_{k}", "box", parent="px", size=[0.16, 0.05, 0.16], at=[1.13 + 0.22 * k, SL + 0.62, 0.18], color="amber", finish=LIT_F)
P("px_line", "tube", parent="px", straight=True, radius=0.03, color="copper", finish="metal", path=[[-1.5, AX, 0], [1.3, AX, 0]])
P("px_thr_line", "tube", parent="px", straight=True, radius=0.025, color="copper", finish="metal",
  path=[[-0.1, SL + 0.2, 0.85], [-0.1, AX, 0.5], [-0.1, AX, 0.16], [0.2, AX, 0.16]])
P("px_out", "tube", parent="px", straight=True, radius=0.03, color="copper", finish="metal", path=[[1.7, AX, 0], [2.75, AX, 0]])
P("px_q", "sphere", parent="px", radius=0.075, at=[-1.02, AX, 0], color="cobalt", finish=BEAD_F)
P("px_sig", "sphere", parent="px", radius=0.075, at=[0.9, AX, 0], color="amber", finish=BEAD_F)
M("signal_flows", 3.6, [
    travel("px_q", timeline([-1.2, AX, 0], [("move", [-0.72, AX, 0], 0.35), ("hold", [0.1, 0, 0], 0.65)])),
    travel("px_sig", timeline([-0.72, AX, 0], [("hold", [0.1, 0, 0], 0.35), ("move", [1.2, AX, 0], 0.65)])),
    pulse("px_bit_0", 1.5, 1), pulse("px_bit_1", 1.5, 1), pulse("px_bit_2", 1.5, 1),
])

# the pulse on a panel behind the cell
P("graph", "group", parent="px", at=[0, 0, -1.3])
G0, G1 = -1.55, 1.55
YB = 1.7  # baseline
ZG = 0.03
P("g_panel", "box", parent="graph", size=[3.9, 2.9, 0.1], at=[0, SL + 1.45, -0.05], color="graphite", finish="matte")
P("g_axes", "tube", parent="graph", straight=True, radius=0.011, color="bone", finish="matte",
  path=[[G0, YB + 1.3, ZG], [G0, YB - 0.07, ZG], [G1 + 0.1, YB - 0.07, ZG]])
TH = 0.24
P("g_thr", "tube", parent="graph", straight=True, radius=0.009, color="paper", finish="matte", path=[[G0, YB + TH, ZG], [G1 + 0.1, YB + TH, ZG]])
FALL = 0.52  # both pulses fall at one rate: the pixel discharges at a constant current


def pulse_shape(peak, t0=-1.1):
    top = t0 + 0.3
    end = top + 0.1 + peak / FALL
    pts = [[t0 - 0.25, 0], [t0, 0], [t0 + 0.1, peak * 0.12], [t0 + 0.18, peak * 0.6], [t0 + 0.26, peak * 0.96], [top + 0.08, peak]]
    n = 4
    for k in range(1, n + 1):
        x = top + 0.1 + (end - top - 0.1) * k / n
        pts.append([x, max(peak - FALL * (x - top - 0.1), 0)])
    pts += [[end + 0.12, 0], [min(end + 0.5, G1), 0]]
    return pts


def crossing(pts, level):
    xs = []
    for a, b in zip(pts, pts[1:]):
        if (a[1] - level) * (b[1] - level) < 0:
            xs.append(a[0] + (b[0] - a[0]) * (level - a[1]) / (b[1] - a[1]))
    return xs[0], xs[-1]


big, small = pulse_shape(1.12), pulse_shape(0.52)
P("g_big", "tube", parent="graph", radius=0.024, color="amber", finish=LIT_F, path=[[x, YB + y, ZG] for x, y in big])
P("g_small", "tube", parent="graph", radius=0.016, color="bone", finish="satin", path=[[x, YB + y, ZG + 0.03] for x, y in small[1:]])
b0, b1 = crossing(big, TH)
s0, s1 = crossing(small, TH)
P("g_tot_big", "box", parent="graph", size=[b1 - b0, 0.07, 0.04], at=[(b0 + b1) / 2, YB - 0.24, ZG], color="amber", finish=LIT_F)
P("g_tot_small", "box", parent="graph", size=[s1 - s0, 0.07, 0.04], at=[(s0 + s1) / 2, YB - 0.4, ZG], color="bone", finish="satin")
CK0, CK1 = YB - 0.86, YB - 0.66
period = (G1 - G0) / 8
clock = []
for k in range(8):
    x = G0 + period * k
    clock += [[x, CK0, ZG], [x, CK1, ZG], [x + period / 2, CK1, ZG], [x + period / 2, CK0, ZG]]
P("g_clock", "tube", parent="graph", straight=True, radius=0.012, color="paper", finish="matte", path=clock)
P("g_pulse_bead", "sphere", parent="graph", radius=0.055, at=[big[5][0], YB + big[5][1], ZG], color="amber", finish="glow")
P("g_clock_bead", "sphere", parent="graph", radius=0.04, at=clock[5], color="amber", finish="glow")
M("pixel_pulse", 3.2, [travel("g_pulse_bead", [[x, YB + y, ZG] for x, y in big], straight=False)])
M("clock_ticks", 4.0, [travel("g_clock_bead", clock)] + [pulse(f"px_bit_{k}", 1.5, 8) for k in range(3)])

P("toa", "group", parent="px")
P("toa_mark", "tube", parent="toa", straight=True, radius=0.013, color="amber", finish=LIT_F,
  path=[[b0, YB + TH + 0.12, -1.3 + ZG + 0.02], [b0, CK0 - 0.1, -1.3 + ZG + 0.02]])
P("packet", "box", parent="toa", size=[0.24, 0.15, 0.15], at=[1.95, AX, 0], color="amber", finish=LIT_F)
M("packet_leaves", 2.0, [travel("packet", [[1.8, AX, 0], [2.7, AX, 0]])])

# ───────────────────────────── the frame: what the chip records ─────────────────────────────
P("frame", "group", at=[0, 2.15, -2.7], turn=[-10, 0, 0])
FC = 0.15
FH = 8 * FC
P("f_panel", "box", parent="frame", size=[2 * FH + 0.3, 2 * FH + 0.3, 0.14], at=[0, 0, -0.07], color="graphite", finish="matte")
flines = [-FH + FC * i for i in range(1, 16)]
P("f_grid_a", "tube", parent="frame", straight=True, radius=0.006, color="bone", finish="matte", path=comb(flines, -FH, FH, lambda c, a: [c, a, 0.05]))
P("f_grid_b", "tube", parent="frame", straight=True, radius=0.006, color="bone", finish="matte", path=comb(flines, -FH, FH, lambda c, a: [a, c, 0.05]))
cell = lambda i: (i - 7.5) * FC
Z_SHOW, Z_HIDE = -0.03, -0.06
FLAT = 0.04 / 0.075
P("f_muon", "tube", parent="frame", at=[0, 0, Z_SHOW], scale=[1, 1, FLAT], straight=True, radius=0.075, color="amber", finish=LIT_F,
  path=[[cell(1), cell(14), 0], [cell(8), cell(1), 0]])
curl = [[8.4, 13.4], [9.5, 14.4], [10.9, 14.0], [11.3, 12.8], [10.5, 11.9], [11.1, 10.8], [12.6, 10.7], [13.5, 11.8], [13.0, 13.0], [13.8, 14.1], [14.5, 13.3]]
P("f_electron", "tube", parent="frame", at=[0, 0, Z_SHOW], scale=[1, 1, FLAT], radius=0.075, color="amber", finish=LIT_F,
  path=[[cell(u), cell(v), 0] for u, v in curl])
P("f_alpha", "cylinder", parent="frame", at=[cell(11.5), cell(4), Z_SHOW], turn=[90, 0, 0], radius=0.36, height=0.08, color="amber", finish=LIT_F)


def appears(part, at, when):
    """Shown, cleared, then shown again from `when`: the frame fills one particle at a time."""
    show, hide = [at[0], at[1], Z_SHOW], [at[0], at[1], Z_HIDE]
    hop = 0.04
    return travel(part, timeline(show, [
        ("hold", [0, 0, 0.03], 0.16), ("move", hide, hop), ("hold", [0.1, 0, 0], when - 0.16 - hop),
        ("move", show, hop), ("hold", [0, 0, 0.03], 1 - when - hop)]))


M("tracks_appear", 6.0, [appears("f_muon", [0, 0], 0.32), appears("f_electron", [0, 0], 0.5),
                         appears("f_alpha", [cell(11.5), cell(4)], 0.68)])

# ───────────────────────────── the family: five chips, sizes to one scale ─────────────────────────────
P("family", "group", at=[0, 0, 3.7])
P("fam_plinth", "box", parent="family", size=[5.7, 0.16, 2.0], at=[0, 0.08, 0], color="graphite", finish="satin")
x = -2.55
for name, w, d in (("medipix1", 0.56, 0.66), ("medipix2", 0.70, 0.80), ("timepix", 0.70, 0.80), ("timepix3", 0.70, 0.80), ("timepix4", 1.23, 1.50)):
    P(f"fam_{name}", "box", parent="family", size=[w, 0.05, d], at=[x + w / 2, 0.16 + 0.025, 0.85 - d / 2 - 0.1], color="steel", finish="metal")
    x += w + 0.3

# ───────────────────────────── in space: a capsule with a detector inside ─────────────────────────────
P("space", "group")
P("capsule", "group", parent="space", at=[3.9, 1.75, -3.4], turn=[0, -20, 8])
P("cap_cabin", "cylinder", parent="capsule", radius=0.55, radiusTop=0.2, height=0.7, at=[0.385, 0, 0], turn=[0, 0, -90], color="ink", finish="glass")
ribs = []
for k in range(8):
    a = math.radians(45 * k + 22.5)
    base, nose = [0.035, 0.55 * math.cos(a), 0.55 * math.sin(a)], [0.735, 0.2 * math.cos(a), 0.2 * math.sin(a)]
    ribs += [base, nose] if k % 2 == 0 else [nose, base]
P("cap_ribs", "tube", parent="capsule", straight=True, radius=0.014, color="steel", finish="metal", path=ribs + [ribs[0]])
P("cap_nose", "cylinder", parent="capsule", radius=0.2, height=0.08, at=[0.77, 0, 0], turn=[0, 0, -90], color="steel", finish="metal")
P("cap_shield", "cylinder", parent="capsule", radius=0.57, height=0.07, at=[0, 0, 0], turn=[0, 0, -90], color="bone", finish="satin")
P("cap_service", "cylinder", parent="capsule", radius=0.45, height=0.85, at=[-0.47, 0, 0], turn=[0, 0, -90], color="paper", finish="satin")
P("cap_nozzle", "cone", parent="capsule", radius=0.24, height=0.36, at=[-1.07, 0, 0], turn=[0, 0, -90], color="bone", finish="metal")
for k, ang in enumerate([45, 135, 225, 315]):
    a = math.radians(ang)
    P(f"cap_wing_{k}", "box", parent="capsule", size=[0.34, 1.2, 0.025], at=[-0.66, 1.1 * math.cos(a), 1.1 * math.sin(a)], turn=[ang, 0, 0],
      color="graphite", finish="gloss")
P("cap_det", "box", parent="capsule", size=[0.16, 0.05, 0.16], at=[0.3, -0.08, 0.0], color="steel", finish="metal")
P("cap_stand", "cylinder", parent="space", radius=0.3, radiusTop=0.05, height=1.3, at=[3.6, 0.65, -3.5], color="graphite", finish="satin")
RAY_A = laid([0.75, 1.5, -0.5], [0.02, -1.15, 0.33])
P("ray_a", "arrow", parent="capsule", **RAY_A, radius=0.02, color="vermilion", finish="satin")
P("ray_b", "arrow", parent="capsule", **{"from": [-1.6, 1.2, 1.0], "to": [0.6, -0.9, -0.6]}, radius=0.02, color="vermilion", finish="satin")
M("cosmic_rays", 2.6, [travel("ray_a", [add(RAY_A["at"], [0.2, 0.75, -0.24]), add(RAY_A["at"], [-0.2, -0.75, 0.24])]), travel("ray_b", [[-0.5, 0.48, 0.36], [0.5, -0.48, -0.36]])])

# ───────────────────────────── LHCb's VELO: pixel modules around the beams ─────────────────────────────
P("velo", "group", at=[-4.9, 0, -3.7], turn=[0, -6, 0])
BY = 1.3
for side, sx in (("l", -1), ("r", 1)):
    P(f"velo_rail_{side}", "box", parent="velo", size=[0.07, 0.1, 3.7], at=[sx * 1.355, BY, 0], color="bone", finish="satin")
P("velo_beam", "tube", parent="velo", at=[0, BY, -0.05], turn=[90, 0, 0], straight=True, radius=0.016, color="ink", finish="matte",
  path=[[0, -2.65, 0], [0, 2.65, 0]])  # along z; its label sits at the near end
for k, z in enumerate([-1.5, -0.5, 0.5, 1.5]):
    for side, sx in (("l", -1), ("r", 1)):
        zz = z + (0.12 if sx > 0 else 0)
        P(f"velo_card_{side}{k}", "box", parent="velo", size=[1.0, 0.4, 0.03], at=[sx * 0.82, BY, zz], color="graphite", finish="satin")
        P(f"velo_tile_{side}{k}", "tube", parent="velo", at=[0, BY, zz + 0.035], scale=[1, 1, 0.12], radius=0.11, color="steel", finish="satin",
          path=[[sx * 0.21, -sx * 0.3, 0], [sx * 0.21, sx * 0.04, 0], [sx * 0.165, sx * 0.165, 0], [sx * 0.04, sx * 0.21, 0], [-sx * 0.3, sx * 0.21, 0]])
PV = [0, BY, -2.2]
P("velo_pv", "sphere", parent="velo", radius=0.07, at=PV, color="vermilion", finish="glow")
VT = [[0.42, BY + 0.2, 2.4], [-0.25, BY - 0.36, 2.4]]
for k, end in enumerate(VT):
    P(f"velo_track_{k}", "tube", parent="velo", straight=True, radius=0.012, color="vermilion", finish="satin", path=[PV, end])
    P(f"velo_bead_{k}", "sphere", parent="velo", radius=0.05, at=lerp(PV, end, 0.5), color="vermilion", finish=BEAD_F)
M("velo_tracks", 1.8, [travel(f"velo_bead_{k}", [PV, end]) for k, end in enumerate(VT)] + [pulse("velo_pv", 1.6, 1)])

# ───────────────────────────── steps ─────────────────────────────


def S(id, camera, show, play=(), labels=()):
    steps.append({"id": id, "title": "TODO", "body": "TODO", "camera": camera, "show": list(show), "play": list(play),
                  "labels": [{"part": p, "text": t} for p, t in labels], "facts": []})


def cam(target, azimuth, elevation, distance):
    """A placed camera: `azimuth` degrees round from straight ahead toward the right, `elevation` above level."""
    az, el = math.radians(azimuth), math.radians(elevation)
    d = [math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)]
    return {"position": r4(add(target, mul(d, distance))), "target": r4(list(target))}


MOD = ["module", "mod_closed"]
OPEN = ["module", "sensor_up", "zoomg", "patch"]
PC = [PX, 0, PZ]
S("overview", cam([0.05, 0.1, 0.4], 34, 30, 5.3), MOD,
  labels=[("sensor_on", "Sensor"), ("chip_pads", "Readout chip"), ("wire_bonds", "Wire bonds"), ("connector", "Connector"), ("dim_14", "14 millimetres")])
S("two-layers", {"focus": ["board", "sensor_up", "patch"], "view": "three-quarter", "orbit": -18, "zoom": 1.0}, OPEN + ["p_sensor"], play=["sensor_lowers"],
  labels=[("sensor_up", "Sensor"), ("chip", "Readout chip"), ("p_glass", "Sensor"), ("bump_44", "Bump bonds"), ("p_chip", "Readout chip")])
S("pixels", cam([2.1, 0.55, 0.1], 10, 44, 7.6), ["module", "zoomg", "patch", "dim_55"],
  labels=[("chip_grid_a", "256 × 256 pixels"), ("p_plate", "Pixels"), ("dim_55", "55 micrometres"), ("bump_04", "Bump bonds")])
S("a-particle-crosses", {"focus": ["p_glass", "p_plate", "p_chip"], "view": "front", "orbit": 22, "zoom": 0.82}, OPEN + ["p_sensor", "particle"],
  play=["particle_crosses"], labels=[("p_bead", "Charged particle"), ("p_backside", "Sensor"), ("p_plate", "Pixels")])
S("charge-drifts", {"focus": ["p_glass", "p_plate"], "view": "front", "orbit": -16, "zoom": 0.92}, OPEN + ["p_sensor", "particle", "charge"],
  play=["particle_crosses", "charge_drifts"],
  labels=[("q_1", "Freed charge"), ("p_backside", "Bias voltage"), ("hit_2", "Pixel"), ("dim_300", "300 micrometres")])
S("bump-bonds", cam([PX + 0.15, 1.2, 0.6], 24, 12, 3.2), OPEN + ["p_sensor", "particle", "charge", "bump_sig"],
  play=["charge_drifts", "bump_pulse"], labels=[("hit_0", "Sensor pixel"), ("bump_34", "Bump bond"), ("cell_1", "Readout pixel")])
S("one-pixel", {"focus": ["px_cell", "px_counter", "px_out"], "view": "three-quarter", "orbit": -28, "zoom": 1.0}, ["px"], play=["signal_flows"],
  labels=[("px_bump", "Bump bond"), ("px_amp", "Amplifier"), ("px_thr", "Threshold"), ("px_comp", "Comparator"), ("px_counter", "Counter")])
S("time-over-threshold", {"focus": ["g_panel", "px_cell"], "view": "front", "orbit": 8, "zoom": 1.0}, ["px", "graph"],
  play=["pixel_pulse", "clock_ticks"],
  labels=[("g_pulse_bead", "Pulse"), ("g_thr", "Threshold"), ("g_tot_big", "Time over threshold"), ("g_small", "Smaller charge"), ("g_clock", "Clock")])
S("time-of-arrival", {"focus": ["g_panel", "px_cell", "px_out"], "view": "three-quarter", "orbit": -14, "zoom": 1.0}, ["px", "graph", "toa"],
  play=["clock_ticks", "packet_leaves"], labels=[("toa_mark", "Arrival time"), ("g_clock", "Clock"), ("px_counter", "Counter"), ("packet", "Hit data")])
S("tracks", {"focus": ["f_panel", "board"], "view": "front", "orbit": 16, "zoom": 1.0}, MOD + ["frame"], play=["tracks_appear"],
  labels=[("f_muon", "Muon"), ("f_electron", "Electron"), ("f_alpha", "Alpha particle")])
S("medipix-family", cam([0, 0.1, 3.2], -25, 38, 6.6), MOD + ["family"],
  labels=[("fam_medipix1", "Medipix1"), ("fam_medipix2", "Medipix2"), ("fam_timepix", "Timepix"), ("fam_timepix3", "Timepix3"), ("fam_timepix4", "Timepix4")])
S("in-space", {"focus": ["space"], "view": "front", "orbit": 4, "zoom": 1.2}, MOD + ["space"], play=["cosmic_rays"],
  labels=[("cap_nose", "Orion capsule"), ("cap_det", "Timepix detector"), ("ray_a", "Cosmic radiation")])
S("lhcb-velopix", {"focus": ["velo"], "view": "three-quarter", "orbit": 0, "zoom": 1.05}, MOD + ["velo"], play=["velo_tracks"],
  labels=[("velo_tile_r3", "VeloPix modules"), ("velo_beam", "Beam line"), ("velo_pv", "Collision"), ("velo_track_0", "Particle tracks")])
S("today", {"focus": ["board", "frame", "family", "space", "velo"], "view": "three-quarter", "orbit": -8, "zoom": 0.88},
  MOD + ["frame", "family", "space", "velo"], play=["tracks_appear", "cosmic_rays", "velo_tracks"],
  labels=[("sensor_on", "Timepix"), ("f_panel", "Particle tracks"), ("cap_cabin", "Radiation in space"), ("velo_rail_r", "LHCb vertex detector"), ("fam_plinth", "X-ray imaging")])

draft = {
    "draft": 1,
    "title": "How a Timepix chip sees single particles",
    "summary": "TODO: one or two sentences that give the whole story.",
    "scene": {"ground": "floor", "parts": [p for p in parts], "motions": motions},
    "steps": steps,
    "sources": [],
}

text_file = HERE / "text.json"
if text_file.exists():
    text = json.loads(text_file.read_text())
    for key in ("title", "summary", "sources"):
        if key in text:
            draft[key] = text[key]
    for step in steps:
        for key, value in text.get("steps", {}).get(step["id"], {}).items():
            step[key] = value

for p in parts:
    if p.get("parent") is None:
        p.pop("parent", None)

(HERE / "draft.json").write_text(json.dumps(draft, indent=1, ensure_ascii=False) + "\n")
if "--stats" in sys.argv:
    toggled = {name for step in steps for name in step["show"]}
    print(f"{len(parts)} parts, {len(motions)} motions, {len(steps)} steps, {len(toggled)} toggled, "
          f"{len(json.dumps(draft))} chars")
