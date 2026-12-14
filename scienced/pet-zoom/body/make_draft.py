#!/usr/bin/env python3
"""Writes pet-scan/draft.json: the scene, motions and steps of the PET explainer.

The geometry is computed here (the ring of blocks, the lines of response, the photon
paths); the narration is not. A step's title, body and facts, and the draft's title,
summary and sources, are kept from an existing draft.json when they are set there, so
running this again after the text is written changes only the scene.

    python3 make_draft.py            # writes draft.json beside this file
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "draft.json")

parts, motions, steps = [], [], []


def r4(v):
    if isinstance(v, dict):
        return {k: r4(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [r4(x) for x in v]
    if isinstance(v, float):
        v = round(v, 4)
        return 0.0 if v == 0 else v
    return v


def P(pid, shape, **kw):
    part = {"id": pid, "shape": shape}
    for key, value in kw.items():
        if value is not None:
            part[key.rstrip("_")] = r4(value)
    parts.append(part)
    return pid


def M(mid, duration, *tracks):
    motions.append({"id": mid, "duration": duration, "tracks": [r4(t) for t in tracks]})


def S(sid, camera, show=(), play=(), labels=()):
    steps.append({
        "id": sid, "title": "TODO", "body": "TODO", "camera": r4(camera),
        "show": list(show), "play": list(play),
        "labels": [{"part": p, "text": t} for p, t in labels], "facts": [],
    })


def unit(v):
    n = math.sqrt(sum(x * x for x in v))
    return [x / n for x in v]


def add(a, b):
    return [x + y for x, y in zip(a, b)]


def sub(a, b):
    return [x - y for x, y in zip(a, b)]


def mul(a, k):
    return [x * k for x in a]


# ---------------------------------------------------------------- the scanner
CY = 1.30            # height of the scanner's axis
N = 24               # detector blocks in the ring
R_FACE = 0.50        # the crystals' inner faces
BLOCK = [0.122, 0.16, 0.36]   # tangential, radial, axial
R_BLOCK = R_FACE + BLOCK[1] / 2
HOUSING_Z = 0.25     # the housing also holds the CT ring, so it sits forward of the PET ring
CT_Z = 0.62

# The base the detector ring stands on; the housing hides it.
P("cradle", "box", size=[0.9, 0.6, 0.44], at=[0, 0.3, 0], color="graphite")

# The housing: a deep ring round the bore, on a base.
P("housing", "group", at=[0, 0, HOUSING_Z])
P("housing_ring", "torus", parent="housing", radius=0.80, tube=0.38, at=[0, CY, 0], turn=[90, 0, 0],
  scale=[1, 0.78 / 0.38, 1], color="paper", finish="gloss")
P("housing_base", "box", parent="housing", size=[1.9, 0.46, 1.5], at=[0, 0.23, 0], color="graphite")
P("housing_bezel", "torus", parent="housing", radius=0.5, tube=0.016, at=[0, CY, 0.479], turn=[90, 0, 0], color="graphite")

# The detector ring: blocks of scintillator crystals, their photodetectors in a band behind.
P("ring", "group", at=[0, CY, 0])
P("ring_band", "torus", parent="ring", radius=R_FACE + BLOCK[1] + 0.045, tube=0.05, turn=[90, 0, 0],
  scale=[1, 0.19 / 0.05, 1], color="graphite")


def block_angle(i):
    return 360.0 / N * i


def block_at(i, radius=R_BLOCK):
    a = math.radians(block_angle(i))
    return [radius * math.cos(a), radius * math.sin(a), 0]


for i in range(N):
    P(f"block_{i:02d}", "box", parent="ring", size=BLOCK, at=block_at(i), turn=[0, 0, block_angle(i) - 90],
      color="glass", finish="gloss")

# ---------------------------------------------------------------- bed and patient
BED_Z0, BED_Z1 = 1.10, 3.30
P("bed_base", "box", size=[0.4, 0.92, 1.5], at=[0, 0.46, (BED_Z0 + BED_Z1) / 2], color="graphite")
P("bed_top", "box", size=[0.62, 0.14, BED_Z1 - BED_Z0], at=[0, 0.99, (BED_Z0 + BED_Z1) / 2], color="paper")

BODY_Y = 1.22        # the patient's mid-height when lying on the pallet
Z_OUT = 1.95         # the tumour's z with the bed out; 0 when it is in the ring
# In the body's own frame: the origin in the tumour's slice at mid-height, the head toward -z.
TUMOUR = [0.08, 0.03, 0.0]
HEART = [0.035, 0.02, -0.27]
BRAIN = [0, 0.015, -0.60]
TORSO = dict(radius=0.15, height=0.66, at=[0, 0, -0.13], turn=[90, 0, 0], scale=[1.27, 1, 0.73])
HEAD = dict(radius=0.105, at=[0, 0.01, -0.60], scale=[0.9, 1.0, 1.1])
LEG = dict(radius=0.07, height=0.94, turn=[90, 0, 0])
PALLET_Y, PALLET_Z0, PALLET_Z1 = -0.135, -0.82, 1.48


def legs(prefix, **kw):
    for side, sx in (("l", 1), ("r", -1)):
        P(f"{prefix}_leg_{side}", "capsule", at=[sx * 0.09, -0.03, 0.62], **LEG, **kw)


def body(prefix, parent, color, finish):
    kw = dict(parent=parent, color=color, finish=finish)
    P(f"{prefix}_torso", "capsule", **TORSO, **kw)
    P(f"{prefix}_head", "sphere", **HEAD, **kw)
    legs(prefix, **kw)
    for side, sx in (("l", 1), ("r", -1)):
        P(f"{prefix}_arm_{side}", "capsule", radius=0.045, height=0.60, at=[sx * 0.245, -0.04, -0.10],
          turn=[90, 0, 0], **kw)


def pallet(pid, parent, z0, z1):
    P(pid, "box", parent=parent, size=[0.52, 0.05, z1 - z0], at=[0, PALLET_Y, (z0 + z1) / 2], color="bone")


def hot(pid, parent, at, radius):
    P(pid, "sphere", parent=parent, radius=radius, at=at, color="vermilion", finish="glow")


# The bed out: the patient in front of the scanner (solid, or glass with the tracer's glow).
P("couch_out", "group", at=[0, BODY_Y, Z_OUT])
pallet("pallet_out", "couch_out", PALLET_Z0, PALLET_Z1)
P("body_solid", "group", parent="couch_out")
body("solid", "body_solid", "sky", "satin")
P("body_glass", "group", parent="couch_out")
body("glass", "body_glass", "sky", "glass")
hot("hot_brain", "body_glass", BRAIN, 0.07)
hot("hot_heart", "body_glass", HEART, 0.05)
hot("hot_tumour", "body_glass", TUMOUR, 0.04)

# The bed in: the tumour's slice in the plane of the ring. The body is cut there, so the slice shows as
# a face with the tumour on it; what lies on the near side of the cut is a ghost that one step shows.
CUT = 0.03
P("couch_in", "group", at=[0, BODY_Y, 0])
pallet("pallet_in", "couch_in", CUT, PALLET_Z1)
P("scan_cut", "cylinder", parent="couch_in", radius=0.153, height=0.2 - CUT, at=[0, 0, (0.2 + CUT) / 2],
  turn=[90, 0, 0], scale=[1.27, 1, 0.73], color="sky")
legs("scan", parent="couch_in", color="sky")
hot("src_tumour", "couch_in", TUMOUR, 0.032)
P("ghost", "group", parent="couch_in")
pallet("ghost_pallet", "ghost", PALLET_Z0, CUT)
P("ghost_torso", "capsule", parent="ghost", **TORSO, color="sky", finish="glass")
P("ghost_head", "sphere", parent="ghost", **HEAD, color="sky", finish="glass")
hot("src_brain", "ghost", BRAIN, 0.07)
hot("src_heart", "ghost", HEART, 0.05)

# The dose: a syringe at the right forearm, leaning out and toward the feet.
SYR_SCALE = 1.4
SYR_AXIS = unit([-0.6, 0.6, 0.5])
SYR_TIP = [-0.245, BODY_Y + 0.005, Z_OUT + 0.08]
P("syringe", "group", at=add(SYR_TIP, mul(SYR_AXIS, 0.24 * SYR_SCALE)), scale=SYR_SCALE,
  turn=[math.degrees(math.atan2(SYR_AXIS[2], SYR_AXIS[1])), 0, -math.degrees(math.asin(SYR_AXIS[0]))])
P("syringe_needle", "cylinder", parent="syringe", radius=0.005, height=0.12, at=[0, -0.18, 0],
  color="steel", finish="metal")
P("syringe_barrel", "cylinder", parent="syringe", radius=0.03, height=0.2, at=[0, -0.02, 0],
  color="glass", finish="gloss")
P("syringe_dose", "cylinder", parent="syringe", radius=0.0315, height=0.1, at=[0, -0.065, 0],
  color="vermilion", finish="glow")
P("syringe_plunger", "cylinder", parent="syringe", radius=0.007, height=0.1, at=[0, 0.13, 0],
  color="steel", finish="metal")
P("syringe_thumb", "cylinder", parent="syringe", radius=0.026, height=0.012, at=[0, 0.186, 0], color="graphite")

# ---------------------------------------------------------------- photons in the ring
T = [TUMOUR[0], BODY_Y - CY + TUMOUR[1]]     # the tumour, in the ring's plane and frame


def chord(angle_deg, radius=R_FACE):
    """The line through the tumour at this angle: its direction and how far the crystals' faces are each way."""
    d = [math.cos(math.radians(angle_deg)), math.sin(math.radians(angle_deg))]
    b = T[0] * d[0] + T[1] * d[1]
    c = T[0] ** 2 + T[1] ** 2 - radius ** 2
    root = math.sqrt(b * b - c)
    return d, -b + root, b + root


def nearest_block(point):
    ang = math.degrees(math.atan2(point[1], point[0])) % 360
    i = round(ang / (360 / N)) % N
    off = (ang - block_angle(i) + 180) % 360 - 180
    return i, off


def best_angle(lo, hi, want_gap):
    """An angle whose two ends land on the middles of two blocks, the path lengths differing by about want_gap."""
    best = None
    a = lo
    while a <= hi:
        d, plus, minus = chord(a)
        i1, o1 = nearest_block([T[0] + d[0] * plus, T[1] + d[1] * plus])
        i2, o2 = nearest_block([T[0] - d[0] * minus, T[1] - d[1] * minus])
        score = abs(o1) + abs(o2) + 40 * abs(abs(plus - minus) - want_gap)
        if best is None or score < best[0]:
            best = (score, a, i1, i2)
        a += 0.05
    return best[1], best[2], best[3]


ARROW = 0.16          # a photon is drawn as a short arrow
ARROW_START = 0.07
ARROW_R = 0.014


def photon_pair(prefix, parent, angle, radius=ARROW_R):
    """Two arrows leaving the tumour back to back; returns their travel offsets (equal lengths: equal speeds)."""
    d, plus, minus = chord(angle)
    d3 = [d[0], d[1], 0]
    P(f"{prefix}_a", "arrow", parent=parent, from_=mul(d3, ARROW_START), to=mul(d3, ARROW_START + ARROW),
      radius=radius, color="cobalt", finish="glow")
    P(f"{prefix}_b", "arrow", parent=parent, from_=mul(d3, -ARROW_START), to=mul(d3, -ARROW_START - ARROW),
      radius=radius, color="cobalt", finish="glow")
    travel = max(plus, minus) - ARROW_START - ARROW + 0.03
    return mul(d3, travel), mul(d3, -travel)


# Seen from the head end the bed and the head cover the lower right, so the line runs upper right to lower left.
LOR_ANGLE, HIT_A, HIT_B = best_angle(140, 165, 0.18)
d_main, len_a, len_b = chord(LOR_ANGLE)
D3 = [d_main[0], d_main[1], 0]
T3 = [T[0], T[1], 0]
END_A = add(T3, mul(D3, len_a + 0.01))
END_B = add(T3, mul(D3, -len_b - 0.01))

P("pair", "group", parent="ring", at=T3)
go_a, go_b = photon_pair("photon", "pair", LOR_ANGLE)

P("hits", "group", parent="ring")
GLOW_BLOCK = [BLOCK[0] * 1.1, BLOCK[1] * 1.06, BLOCK[2] * 1.04]
P("hit_a", "box", parent="hits", size=GLOW_BLOCK, at=block_at(HIT_A), turn=[0, 0, block_angle(HIT_A) - 90],
  color="cobalt", finish="glow")
P("hit_b", "box", parent="hits", size=GLOW_BLOCK, at=block_at(HIT_B), turn=[0, 0, block_angle(HIT_B) - 90],
  color="cobalt", finish="glow")

P("lor", "tube", parent="ring", path=[END_B, END_A], radius=0.009, straight=True, color="cobalt", finish="glow")

# Many lines through the same point.
P("lines", "group", parent="ring", at=T3)
FAN = [LOR_ANGLE + 180.0 / 8 * k for k in range(1, 8)]
for k, angle in enumerate(FAN):
    d, plus, minus = chord(angle)
    P(f"line_{k}", "tube", parent="lines", path=[[-d[0] * minus, -d[1] * minus, 0], [d[0] * plus, d[1] * plus, 0]],
      radius=0.006, straight=True, color="cobalt", finish="glow")

# One more pair, for the steps with many lines.
P("pair_c", "group", parent="ring", at=T3)
go_c = photon_pair("photon_c", "pair_c", FAN[3])

# Time of flight: the stretch of the line the two arrival times allow.
TOF = 0.05
P("tof", "tube", parent="ring", path=[add(T3, mul(D3, -TOF)), add(T3, mul(D3, TOF))], radius=0.02,
  straight=True, color="cobalt", finish="glow")

# ---------------------------------------------------------------- the reconstructed slice
# It faces the far side of the scanner, where the ring steps look from, so its x runs against the scene's.
P("panel", "group", at=[-1.25, 0, -1.3], turn=[0, 140, 0])
P("panel_post", "box", parent="panel", size=[0.2, 0.9, 0.14], at=[0, 0.45, -0.02], color="graphite")
P("panel_frame", "box", parent="panel", size=[1.24, 0.94, 0.07], at=[0, 1.36, 0], color="graphite")
P("panel_screen", "box", parent="panel", size=[1.14, 0.84, 0.02], at=[0, 1.36, 0.03], color="ink", finish="matte")
SLICE_Y = 1.36
P("slice", "cylinder", parent="panel", radius=0.2, height=0.012, at=[0, SLICE_Y, 0.046], turn=[90, 0, 0],
  scale=[1.9, 1, 1.1], color="sky", finish="matte")
P("slice_spot", "sphere", parent="panel", radius=0.07, at=[-TUMOUR[0] * 2, SLICE_Y + TUMOUR[1] * 2, 0.052],
  scale=[1, 1, 0.2], color="vermilion", finish="glow")
P("anatomy", "group", parent="panel", at=[0, SLICE_Y, 0.054])
P("anatomy_skin", "torus", parent="anatomy", radius=0.2, tube=0.012, turn=[90, 0, 0], scale=[1.9, 0.5, 1.1],
  color="paper", finish="matte")
P("anatomy_spine", "cylinder", parent="anatomy", radius=0.05, height=0.01, at=[0, -0.12, 0], turn=[90, 0, 0],
  color="paper", finish="matte")
P("anatomy_organ", "cylinder", parent="anatomy", radius=0.1, height=0.008, at=[0.16, 0.02, 0], turn=[90, 0, 0],
  scale=[1.35, 1, 0.9], color="bone", finish="matte")

# ---------------------------------------------------------------- the CT ring
P("ct", "group", at=[0, CY, CT_Z])
P("ct_cradle", "box", parent="ct", size=[0.9, 0.56, 0.2], at=[0, 0.28 - CY, 0], color="graphite")
P("ct_rotor", "group", parent="ct")
P("ct_ring", "torus", parent="ct_rotor", radius=0.68, tube=0.045, turn=[90, 0, 0], scale=[1, 1.8, 1], color="bone")
P("ct_tube", "box", parent="ct_rotor", size=[0.24, 0.16, 0.18], at=[0, 0.60, 0], color="graphite")
P("ct_detector", "box", parent="ct_rotor", size=[0.56, 0.07, 0.16], at=[0, -0.61, 0], color="paper")

# ---------------------------------------------------------------- inset: the positron and the annihilation
P("atom", "group", at=[0, 16, 0])
P("tissue", "box", parent="atom", size=[2.5, 1.2, 0.9], at=[0.05, 0, 0], color="sky", finish="glass")
NUC = [-0.92, 0, 0]
for k, (off, color) in enumerate([([0.065, 0.05, 0.04], "bone"), ([-0.065, 0.05, -0.04], "graphite"),
                                  ([0.0, -0.065, 0.06], "graphite"), ([0.0, -0.05, -0.065], "bone")]):
    P(f"nucleon_{k}", "sphere", parent="atom", radius=0.08, at=add(NUC, off), color=color)
# The positron scatters off electrons on its way: uneven kinks, shorter as it slows.
TRACK = [[-0.80, 0.04, 0.02], [-0.52, 0.27, 0.10], [-0.33, 0.03, -0.10], [-0.10, 0.30, 0.06], [0.08, 0.10, 0.16],
         [0.20, -0.23, 0.02], [0.42, -0.08, -0.12], [0.47, 0.17, 0.02], [0.60, 0.20, 0.10], [0.62, -0.16, 0.0],
         [0.86, 0.04, 0.04]]
P("track", "tube", parent="atom", path=TRACK, radius=0.011, straight=True, color="vermilion", finish="matte")
P("positron", "sphere", parent="atom", radius=0.055, at=TRACK[0], color="vermilion", finish="glow")
MEET = TRACK[-1]
LAST = unit(sub(TRACK[-1], TRACK[-2]))
P("electron", "sphere", parent="atom", radius=0.055, at=add(MEET, mul(LAST, 0.07)), color="ink", finish="gloss")
P("annihilation", "group", parent="atom", at=MEET)
P("positron_end", "sphere", parent="annihilation", radius=0.055, at=mul(LAST, -0.24), color="vermilion", finish="glow")
P("flash", "sphere", parent="annihilation", radius=0.075, at=mul(LAST, 0.015), color="cobalt", finish="glow")
GAMMA = unit([-LAST[1], LAST[0], 0.1])
for name, sign in (("gamma_a", 1), ("gamma_b", -1)):
    P(name, "arrow", parent="annihilation", from_=mul(GAMMA, sign * 0.14), to=mul(GAMMA, sign * 0.40),
      radius=0.022, color="cobalt", finish="glow")

# ---------------------------------------------------------------- inset: one detector block
P("blk", "group", at=[-14, 0, -6])
P("blk_board", "box", parent="blk", size=[1.7, 0.08, 1.7], at=[0, 0.04, 0], color="bone", finish="matte")
P("blk_cable", "tube", parent="blk", path=[[0.8, 0.05, -0.35], [1.15, 0.05, -0.4], [1.45, 0.05, -0.15]],
  radius=0.035, color="copper", finish="metal")
P("blk_sensor", "box", parent="blk", size=[1.14, 0.14, 1.14], at=[0, 0.15, 0], color="graphite")
PITCH, CR_W, CR_H = 0.27, 0.215, 1.1
CR_Y0 = 0.22
HIT_CR = (3, 3)
for ix in range(4):
    for iz in range(4):
        hit = (ix, iz) == HIT_CR
        P("crystal_hit" if hit else f"crystal_{ix}{iz}", "box", parent="blk", size=[CR_W, CR_H, CR_W],
          at=[(ix - 1.5) * PITCH, CR_Y0 + CR_H / 2, (iz - 1.5) * PITCH], color="glass",
          finish="glass" if hit else "gloss")
HX, HZ = (HIT_CR[0] - 1.5) * PITCH, (HIT_CR[1] - 1.5) * PITCH
FLASH_Y = 0.92
P("blk_flash", "sphere", parent="blk", radius=0.08, at=[HX, FLASH_Y, HZ], color="cobalt", finish="glow")
P("blk_pixel", "box", parent="blk", size=[CR_W, 0.03, CR_W], at=[HX, CR_Y0 + 0.005, HZ], color="cobalt", finish="glow")
PH_TIP = 1.62
P("blk_photon", "arrow", parent="blk", from_=[HX, PH_TIP + 0.36, HZ], to=[HX, PH_TIP, HZ], radius=0.03,
  color="cobalt", finish="glow")
for name in ("blk_light_a", "blk_light_b"):
    P(name, "sphere", parent="blk", radius=0.028, at=[HX, FLASH_Y, HZ], color="cobalt", finish="glow")

# ---------------------------------------------------------------- inset: CERN, 1977
P("cern", "group", at=[14, 0, -6])
P("bench", "box", parent="cern", size=[1.9, 0.2, 1.0], at=[0, 0.1, 0], color="graphite")
TOP = 0.2
for name, sx in (("plane_a", -1), ("plane_b", 1)):
    P(name, "box", parent="cern", size=[0.12, 0.9, 0.9], at=[sx * 0.68, TOP + 0.45, 0], color="paper")
    P(f"{name}_face", "box", parent="cern", size=[0.02, 0.76, 0.76], at=[sx * 0.61, TOP + 0.45, 0],
      color="steel", finish="metal")
MOUSE_Y = TOP + 0.1425
P("mouse", "sphere", parent="cern", radius=0.15, at=[0, MOUSE_Y, 0], scale=[1.0, 0.95, 2.0], color="sky")
P("mouse_head", "sphere", parent="cern", radius=0.1, at=[0, MOUSE_Y - 0.02, 0.35], scale=[0.9, 0.9, 1.2],
  color="sky")
for side, sx in (("l", 1), ("r", -1)):
    P(f"mouse_ear_{side}", "sphere", parent="cern", radius=0.05, at=[sx * 0.08, MOUSE_Y + 0.08, 0.31],
      color="sky")
P("mouse_tail", "tube", parent="cern", path=[[0, MOUSE_Y - 0.06, -0.29], [0.08, MOUSE_Y - 0.11, -0.45],
                                              [-0.04, MOUSE_Y - 0.12, -0.62]], radius=0.014, color="sky")
MSPOT = [0.0, MOUSE_Y, -0.03]
MDIR = unit([1, 0.22, 0.12])
M_REACH = 0.60 / MDIR[0]
M_ARROW = (0.12, 0.30)
P("mouse_lor", "tube", parent="cern", path=[add(MSPOT, mul(MDIR, -M_REACH)), add(MSPOT, mul(MDIR, M_REACH))],
  radius=0.008, straight=True, color="cobalt", finish="glow")
P("mouse_pair", "group", parent="cern", at=MSPOT)
for name, sign in (("mouse_photon_a", 1), ("mouse_photon_b", -1)):
    P(name, "arrow", parent="mouse_pair", from_=mul(MDIR, sign * M_ARROW[0]), to=mul(MDIR, sign * M_ARROW[1]),
      radius=0.016, color="cobalt", finish="glow")

# ---------------------------------------------------------------- motions


def fly(part, to, start=(0, 0, 0)):
    return {"kind": "travel", "part": part, "path": [list(start), to], "straight": True}


def pulse(part, to, cycles=1):
    return {"kind": "pulse", "part": part, "to": to, "cycles": cycles}


# A pulse is at its rest size as a loop begins and ends, so what must peak at an arrival rests large.
M("tracer_glows", 3, *[pulse(p, 1.25) for p in ("hot_brain", "hot_heart", "hot_tumour", "src_brain",
                                               "src_heart", "src_tumour")])
M("positron_wanders", 3.6, {"kind": "travel", "part": "positron", "path": TRACK, "straight": True})
M("annihilate", 2.4,
  fly("positron_end", mul(LAST, -0.04), start=mul(LAST, -0.24)),
  pulse("flash", 0.2),
  fly("gamma_a", mul(GAMMA, 0.55)), fly("gamma_b", mul(GAMMA, -0.55)))
# Both photons move at one speed; the one with less far to go sinks into its crystal first.
M("photons_fly", 2.0, fly("photon_a", go_a), fly("photon_b", go_b), pulse("hit_a", 0.92), pulse("hit_b", 0.92))
M("photons_fly_c", 2.7, fly("photon_c_a", go_c[0]), fly("photon_c_b", go_c[1]))
M("scintillate", 2.6,
  fly("blk_photon", [0, FLASH_Y + 0.04 - PH_TIP, 0]),
  pulse("blk_flash", 0.3), pulse("blk_pixel", 0.6),
  {"kind": "travel", "part": "blk_light_a", "straight": True,
   "path": [[HX, FLASH_Y, HZ], [HX - 0.09, 0.74, HZ + 0.06], [HX + 0.09, 0.56, HZ - 0.05],
            [HX - 0.07, 0.38, HZ + 0.03], [HX, CR_Y0 + 0.03, HZ]]},
  {"kind": "travel", "part": "blk_light_b", "straight": True,
   "path": [[HX, FLASH_Y, HZ], [HX + 0.08, 0.8, HZ - 0.08], [HX - 0.08, 0.62, HZ - 0.02],
            [HX + 0.06, 0.42, HZ + 0.08], [HX, CR_Y0 + 0.03, HZ]]})
M("ct_spins", 6, {"kind": "spin", "part": "ct_rotor", "axis": "z", "turns": 3})
M("bed_slides", 10, {"kind": "bob", "part": "couch_out", "offset": [0, 0, -Z_OUT]})
M("mouse_photons", 2.2,
  fly("mouse_photon_a", mul(MDIR, M_REACH - M_ARROW[1])), fly("mouse_photon_b", mul(MDIR, -(M_REACH - M_ARROW[1]))))

# ---------------------------------------------------------------- steps
BLOCK_LABEL = f"block_{(HIT_A - 3) % N:02d}"

S("overview", {"focus": [], "view": "three-quarter", "orbit": 8, "zoom": 1.1},
  show=["housing", "couch_out", "body_solid"],
  labels=[("housing", "Gantry"), ("solid_torso", "Patient"), ("bed_top", "Bed")])

S("the-tracer", {"position": [1.6, 2.95, Z_OUT + 0.72], "target": [0.02, BODY_Y, Z_OUT + 0.33]},
  show=["housing", "couch_out", "body_glass", "syringe"], play=["tracer_glows"],
  labels=[("syringe_dose", "Tracer dose"), ("hot_brain", "Brain"), ("hot_heart", "Heart"),
          ("hot_tumour", "Tumour")])

S("a-positron", {"focus": ["atom"], "view": "front", "orbit": -18, "zoom": 1.0},
  show=["atom", "positron"], play=["positron_wanders"],
  labels=[("nucleon_0", "Fluorine-18 nucleus"), ("positron", "Positron"), ("track", "Under one millimetre"),
          ("electron", "Electron"), ("tissue", "Tissue")])

S("annihilation", {"focus": ["annihilation", "electron"], "view": "front", "orbit": 22, "zoom": 1.0},
  show=["atom", "annihilation"], play=["annihilate"],
  labels=[("positron_end", "Positron"), ("electron", "Electron"), ("flash", "Annihilation"), ("gamma_a", "Photon"),
          ("gamma_b", "511 kiloelectronvolts")])

S("the-ring", {"focus": ["ring"], "view": "front", "orbit": 152, "zoom": 1.0},
  show=["couch_in", "ghost", "pair", "hits"], play=["photons_fly", "tracer_glows"],
  labels=[("ring", "Detector ring"), (BLOCK_LABEL, "Scintillator block"), ("src_tumour", "Tumour"),
          ("photon_a", "Photon"), ("hit_a", "Hit crystal")])

S("a-crystal", {"focus": ["blk"], "view": "three-quarter", "orbit": 6, "zoom": 1.0},
  show=["blk"], play=["scintillate"],
  labels=[("blk_photon", "Photon"), ("crystal_03", "Scintillator crystals"), ("blk_flash", "Flash of light"),
          ("blk_pixel", "Photodetector"), ("blk_cable", "Electrical signal")])

S("coincidence", {"focus": ["ring"], "view": "front", "orbit": 170, "zoom": 1.05},
  show=["couch_in", "pair", "hits", "lor"], play=["photons_fly"],
  labels=[("hit_a", "First hit"), ("hit_b", "Second hit"), ("lor", "Line of response"), ("src_tumour", "Tumour")])

S("many-lines", {"focus": ["ring"], "view": "front", "orbit": 178, "zoom": 1.12},
  show=["couch_in", "lor", "lines", "pair", "pair_c"],
  play=["photons_fly", "photons_fly_c", "tracer_glows"],
  labels=[("line_2", "Lines of response"), ("src_tumour", "Hot spot")])

S("reconstruction", {"focus": ["ring", "panel"], "view": "front", "orbit": 158, "zoom": 1.0},
  show=["couch_in", "lor", "lines", "pair", "pair_c", "panel"], play=["photons_fly", "photons_fly_c"],
  labels=[("line_2", "Lines of response"), ("panel_frame", "Reconstructed slice"), ("slice_spot", "Hot spot")])

S("time-of-flight", {"focus": ["lor", "hit_a", "hit_b"], "view": "front", "orbit": 164, "zoom": 0.74},
  show=["couch_in", "pair", "hits", "lor", "tof"], play=["photons_fly"],
  labels=[("hit_a", "Earlier hit"), ("hit_b", "Later hit"), ("tof", "Likely origin"), ("lor", "Line of response")])

S("pet-ct", {"focus": ["ring", "ct", "couch_out", "panel"], "view": "three-quarter", "orbit": 75, "zoom": 1.0},
  show=["couch_out", "body_glass", "ct", "panel", "anatomy"], play=["ct_spins", "bed_slides"],
  labels=[("ct_ring", "CT ring"), ("ct_tube", "X-ray tube"), ("ring", "PET ring"), ("panel_frame", "Fused image"),
          ("pallet_out", "Bed")])

S("cern-1977", {"focus": ["plane_a", "plane_b", "mouse"], "view": "three-quarter", "orbit": -14, "zoom": 0.95},
  show=["cern"], play=["mouse_photons"],
  labels=[("plane_a", "Detector plane"), ("plane_b", "Detector plane"), ("mouse", "Mouse"),
          ("mouse_lor", "Line of response")])

S("today", {"focus": [], "view": "low", "orbit": -12, "zoom": 1.0},
  show=["housing", "couch_out", "body_solid"], play=["bed_slides"],
  labels=[("housing", "PET/CT scanner"), ("solid_torso", "Patient")])

# ---------------------------------------------------------------- write, keeping any text already written
draft = {
    "draft": 1,
    "title": "How a PET scanner sees where cells burn sugar",
    "summary": "A sugar that carries radioactive fluorine collects where cells use the most glucose. Each decay "
               "ends in two photons flying apart, and a ring of crystals that catches both draws a line through "
               "the place they came from.",
    "scene": {"ground": "floor", "parts": parts, "motions": motions},
    "steps": steps,
    "sources": [],
}
if os.path.exists(OUT):
    old = json.load(open(OUT))
    for key in ("title", "summary", "sources"):
        if old.get(key):
            draft[key] = old[key]
    old_steps = {s["id"]: s for s in old.get("steps", [])}
    for step in steps:
        was = old_steps.get(step["id"], {})
        for key in ("title", "body"):
            if was.get(key) and was[key] != "TODO":
                step[key] = was[key]
        if was.get("facts"):
            step["facts"] = was["facts"]

json.dump(draft, open(OUT, "w"), indent=1, ensure_ascii=False)
toggled = {p for s in steps for p in s["show"]}
print(f"{len(parts)} parts, {len(motions)} motions, {len(steps)} steps, {len(toggled)} toggled; "
      f"line of response at {LOR_ANGLE:.1f} deg, blocks {HIT_A} and {HIT_B}, "
      f"paths {len_a:.3f} and {len_b:.3f} m")
