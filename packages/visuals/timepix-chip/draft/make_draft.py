#!/usr/bin/env python3
"""Writes draft.json: the diagram half of the Timepix explainer, as a Scienced draft.

    python3 make_draft.py [OUT]        # OUT defaults to draft.json beside this file

The explainer is one world of two models (../build.mjs). This draft is compiled by Scienced's own compiler
into its palette and gives the parts that are diagrams or stand-ins: the pulse graph behind the magnified
pixel (time over threshold, time of arrival), the five chips of the family to one scale, the capsule, and
LHCb's pixel modules round the beam line. The module itself, the cut through its layers and the magnified
pixel are built in ../build.mjs from the lecture scene's numbers (../lib/timepix.mjs).

History: scienced/timepix/build_draft.py on presentation_tools feat/scienced-explainers (33ee8c2, the
14-step draft of 14 Dec 2026), whose module, magnified patch, pixel diagram and frame panel ../build.mjs
replaces. The steps below exist for the compiler only: the published steps, their cameras and their text
are ../build.mjs's and ../text.mjs's.

Places, in metres (the world's; ../build.mjs reads none of them from here, so keep the two in step):
the magnified pixel stands at PX; the module's carrier board is 3.0 x 3.4 round [0, 0, 0.35].
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, "draft.json")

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


LIT_F = "satin"
BEAD_F = "gloss"  # glow washes a colour out; gloss keeps its colour

# ───────────────────────────── the magnified pixel's place ─────────────────────────────
QX, QZ = -6.6, 0.4
PX = [QX, 0, QZ]
SL = 0.2  # the top of the magnified pixel's slab (../build.mjs builds it)
PKT_Y = SL + 0.075  # the hit's packet rides on the pixel's output trace
P("px", "group", at=PX)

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
# The pulse's bead and the clock's bead share one period (LOOP), so ../build.mjs can make the counter's bits
# tick only while the bead is above the threshold: `above` is that stretch, as shares of the bead's path.
LOOP = 4.0
M("pixel_pulse", LOOP, [travel("g_pulse_bead", [[x, YB + y, ZG] for x, y in big], straight=False)])
_len = [0.0]
for a, b in zip(big, big[1:]):
    _len.append(_len[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))


def _share(x):
    for (a, b), l0, l1 in zip(zip(big, big[1:]), _len, _len[1:]):
        if a[0] <= x <= b[0]:
            return (l0 + (l1 - l0) * (x - a[0]) / (b[0] - a[0])) / _len[-1]
    raise ValueError(x)


INFO = {"loop": LOOP, "above": [round(_share(b0), 4), round(_share(b1), 4)], "clockPeriods": 8}
M("clock_ticks", LOOP, [travel("g_clock_bead", clock)])

P("toa", "group", parent="px")
P("toa_mark", "tube", parent="toa", straight=True, radius=0.013, color="amber", finish=LIT_F,
  path=[[b0, YB + TH + 0.12, -1.3 + ZG + 0.02], [b0, CK0 - 0.1, -1.3 + ZG + 0.02]])
P("packet", "box", parent="toa", size=[0.2, 0.1, 0.16], at=[1.95, PKT_Y, 0], color="amber", finish=LIT_F)
M("packet_leaves", 2.0, [travel("packet", [[1.75, PKT_Y, 0], [2.75, PKT_Y, 0]])])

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

# ───────────────────────────── steps (for the compiler; see the header) ─────────────────────────────


def S(sid, focus, show, play=()):
    steps.append({"id": sid, "title": sid, "body": "The explainer's text is in ../text.mjs; ../build.mjs puts it in the manifest.",
                  "camera": {"focus": focus, "view": "three-quarter"}, "show": list(show), "play": list(play), "labels": LABELS.get(sid, []),
                  "facts": []})


# a label names a part here so that the compiler makes its anchor (label_<part>); ../text.mjs words them
L = lambda *ps: [{"part": p, "text": p} for p in ps]
LABELS = {
    "graph": L("g_pulse_bead", "g_thr", "g_tot_big", "g_small", "g_clock"),
    "toa": L("toa_mark", "packet"),
    "family": L("fam_medipix1", "fam_medipix2", "fam_timepix", "fam_timepix3", "fam_timepix4", "fam_plinth"),
    "space": L("cap_nose", "cap_det", "ray_a", "cap_cabin"),
    "velo": L("velo_tile_r3", "velo_beam", "velo_pv", "velo_track_0", "velo_rail_r"),
}
S("graph", ["g_panel"], ["graph"], ["pixel_pulse", "clock_ticks"])
S("toa", ["g_panel"], ["graph", "toa"], ["clock_ticks", "packet_leaves"])
S("family", ["family"], ["family"])
S("space", ["space"], ["space"], ["cosmic_rays"])
S("velo", ["velo"], ["velo"], ["velo_tracks"])

for p in parts:
    if p.get("parent") is None:
        p.pop("parent", None)
draft = {
    "draft": 1,
    "title": "How a Timepix chip sees single particles",
    "summary": "The diagram half of the explainer; the text is in ../text.mjs.",
    "scene": {"ground": "floor", "parts": parts, "motions": motions},
    "steps": steps,
    "sources": [],
}
json.dump(draft, open(OUT, "w"), indent=1, ensure_ascii=False)
json.dump(INFO, open(os.path.splitext(OUT)[0] + ".info.json", "w"), indent=1)
toggled = {name for step in steps for name in step["show"]}
print(f"{len(parts)} parts, {len(motions)} motions, {len(steps)} steps, {len(toggled)} toggled, {len(json.dumps(draft))} chars")
