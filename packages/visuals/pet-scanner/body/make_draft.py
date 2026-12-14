#!/usr/bin/env python3
"""Writes body/draft.json: the whole-body half of the PET explainer, as a Scienced draft.

This is the scene the reader starts and ends in: the scanner's housing, the bed, the patient, the
tracer, the positron inset, the CT ring, the screen, and the CERN 1977 inset. The detector ring itself
is NOT here: ../build.mjs puts the pet-ring model (6720 crystals) on the cradle, round the same axis,
and tells the ring's part of the story. So this draft's own steps are only the ones the final
explainer keeps from it; ../build.mjs reads their cameras and label anchors from the compiled model
and writes the text (../text.mjs).

The patient is laid out to the pet-ring scene's tracer: its body cross-section and its hot spot,
times SC (the ring's crystals' faces are at 0.41 m there and at R_FACE here).

    python3 make_draft.py            # writes draft.json beside this file
    cd /tmp/scienced-main && pnpm -s explainer:compile <this>/draft.json --out <dir>
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
import sys
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, "draft.json")   # library: the build writes it into its own output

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
        "id": sid, "title": sid, "body": "The explainer's text is in ../text.mjs; ../build.mjs puts it in the manifest.",
        "camera": r4(camera),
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
R_FACE = 0.50        # the crystals' inner faces
SC = R_FACE / 0.41   # this scene's metres per metre of the pet-ring scene (and of the real scanner)
R_SHELL = 0.476 * SC  # the pet-ring's gantry shell, which the cradle carries
HOUSING_Z = 0.25     # the housing also holds the CT ring, so it sits forward of the PET ring
CT_Z = 0.62

# The base the detector ring stands on; the housing hides it. The ring's shell sinks a little into it.
CRADLE_H = CY - R_SHELL + 0.07
P("cradle", "box", size=[0.9, CRADLE_H, 0.3], at=[0, CRADLE_H / 2, 0], color="graphite")

# The housing: a deep ring round the bore, on a base.
P("housing", "group", at=[0, 0, HOUSING_Z])
P("housing_ring", "torus", parent="housing", radius=0.80, tube=0.38, at=[0, CY, 0], turn=[90, 0, 0],
  scale=[1, 0.78 / 0.38, 1], color="paper", finish="gloss")
P("housing_base", "box", parent="housing", size=[1.9, 0.46, 1.5], at=[0, 0.23, 0], color="graphite")
P("housing_bezel", "torus", parent="housing", radius=0.5, tube=0.016, at=[0, CY, 0.479], turn=[90, 0, 0], color="graphite")

# ---------------------------------------------------------------- bed and patient
BED_Z0, BED_Z1 = 1.10, 3.30
# The pet-ring scene's tracer: a body cross-section (an ellipse) and a small tumour in it, in metres there.
RING_BODY = dict(y=-0.008, a=0.17, b=0.115)
RING_HOT = dict(x=-0.055, y=0.032)
HALF_W, HALF_T = RING_BODY["a"] * SC, RING_BODY["b"] * SC
BODY_Y = CY + RING_BODY["y"] * SC     # the patient's mid-height when lying on the pallet
Z_OUT = 1.95         # the tumour's z with the bed out; 0 when it is in the ring
# In the body's own frame: the origin in the tumour's slice at mid-height, the head toward -z. The
# pet-ring scene is seen from the head end, so its x runs against this scene's.
TUMOUR = [-RING_HOT["x"] * SC, (RING_HOT["y"] - RING_BODY["y"]) * SC, 0.0]
TORSO_R = 0.15
TORSO = dict(radius=TORSO_R, height=0.66, at=[0, 0, -0.13], turn=[90, 0, 0],
             scale=[HALF_W / TORSO_R, 1, HALF_T / TORSO_R])
HEAD = dict(radius=0.105, at=[0, -0.015, -0.60], scale=[0.9, 1.0, 1.1])
LEG_R, ARM_R = 0.072, 0.045
LEG = dict(radius=LEG_R, height=0.94, turn=[90, 0, 0])
PALLET_T = 0.05
PALLET_Y, PALLET_Z0, PALLET_Z1 = -HALF_T - PALLET_T / 2, -0.82, 1.48
BED_TOP = BODY_Y + PALLET_Y - PALLET_T / 2      # the pallet runs on the bed
P("bed_base", "box", size=[0.4, BED_TOP - 0.14, 1.5], at=[0, (BED_TOP - 0.14) / 2, (BED_Z0 + BED_Z1) / 2],
  color="graphite")
P("bed_top", "box", size=[0.62, 0.14, BED_Z1 - BED_Z0], at=[0, BED_TOP - 0.07, (BED_Z0 + BED_Z1) / 2], color="paper")


ARM_X = HALF_W + ARM_R + 0.01


def legs(prefix, **kw):
    for side, sx in (("l", 1), ("r", -1)):
        P(f"{prefix}_leg_{side}", "capsule", at=[sx * 0.09, -HALF_T + LEG_R, 0.62], **LEG, **kw)


def body(prefix, parent, color, finish):
    kw = dict(parent=parent, color=color, finish=finish)
    P(f"{prefix}_torso", "capsule", **TORSO, **kw)
    P(f"{prefix}_head", "sphere", **HEAD, **kw)
    legs(prefix, **kw)
    for side, sx in (("l", 1), ("r", -1)):
        P(f"{prefix}_arm_{side}", "capsule", radius=ARM_R, height=0.60, at=[sx * ARM_X, -HALF_T + ARM_R, -0.10],
          turn=[90, 0, 0], **kw)


def pallet(pid, parent, z0, z1):
    P(pid, "box", parent=parent, size=[0.56, PALLET_T, z1 - z0], at=[0, PALLET_Y, (z0 + z1) / 2], color="bone")


def hot(pid, parent, at, radius):
    P(pid, "sphere", parent=parent, radius=radius, at=at, color="vermilion", finish="glow")


# The bed out: the patient in front of the scanner (solid, or glass with the tracer's glow).
P("couch_out", "group", at=[0, BODY_Y, Z_OUT])
pallet("pallet_out", "couch_out", PALLET_Z0, PALLET_Z1)
P("body_solid", "group", parent="couch_out")
body("solid", "body_solid", "sky", "satin")
P("body_glass", "group", parent="couch_out")
body("glass", "body_glass", "sky", "glass")
hot("hot_tumour", "body_glass", TUMOUR, 0.04)

# The bed in: the tumour's slice in the plane of the ring. The body is cut there, so the slice shows as
# a face with the tumour on it; what lies on the near side of the cut is a ghost that one step shows.
CUT = 0.03
P("couch_in", "group", at=[0, BODY_Y, 0])
pallet("pallet_in", "couch_in", CUT, PALLET_Z1)
P("scan_cut", "cylinder", parent="couch_in", radius=TORSO_R, height=0.2 - CUT, at=[0, 0, (0.2 + CUT) / 2],
  turn=[90, 0, 0], scale=[HALF_W / TORSO_R, 1, HALF_T / TORSO_R], color="sky")
legs("scan", parent="couch_in", color="sky")
hot("src_tumour", "couch_in", TUMOUR, 0.03)
# The dose: a syringe at the right forearm, leaning out and toward the feet.
SYR_SCALE = 1.4
SYR_AXIS = unit([-0.6, 0.6, 0.5])
SYR_TIP = [-ARM_X, BODY_Y - HALF_T + 2 * ARM_R, Z_OUT + 0.08]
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

# ---------------------------------------------------------------- the reconstructed slice
# It faces the far side of the scanner, where the ring steps look from, so its x runs against the scene's.
P("panel", "group", at=[-1.25, 0, -1.3], turn=[0, 140, 0])
P("panel_post", "box", parent="panel", size=[0.2, 0.9, 0.14], at=[0, 0.45, -0.02], color="graphite")
P("panel_frame", "box", parent="panel", size=[1.24, 0.94, 0.07], at=[0, 1.36, 0], color="graphite")
P("panel_screen", "box", parent="panel", size=[1.14, 0.84, 0.02], at=[0, 1.36, 0.03], color="ink", finish="matte")
SLICE_Y = 1.36
K = 1.85             # the slice on the screen, against the patient
P("slice", "cylinder", parent="panel", radius=0.2, height=0.012, at=[0, SLICE_Y, 0.046], turn=[90, 0, 0],
  scale=[HALF_W * K / 0.2, 1, HALF_T * K / 0.2], color="sky", finish="matte")
P("slice_spot", "sphere", parent="panel", radius=0.055, at=[-TUMOUR[0] * K, SLICE_Y + TUMOUR[1] * K, 0.052],
  scale=[1, 1, 0.2], color="vermilion", finish="glow")
P("anatomy", "group", parent="panel", at=[0, SLICE_Y, 0.054])
P("anatomy_skin", "torus", parent="anatomy", radius=0.2, tube=0.012, turn=[90, 0, 0], scale=[HALF_W * K / 0.2, 0.5, HALF_T * K / 0.2],
  color="paper", finish="matte")
P("anatomy_spine", "cylinder", parent="anatomy", radius=0.05, height=0.01, at=[0, -0.15, 0], turn=[90, 0, 0],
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

# ---------------------------------------------------------------- inset: the positron
# The insets stand near enough that the camera flies to them through the haze without losing sight of everything.
P("atom", "group", at=[0, 7, 0])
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
P("electron", "sphere", parent="atom", radius=0.055, at=add(MEET, mul(LAST, 0.07)), color="steel", finish="metal")

# ---------------------------------------------------------------- inset: CERN, 1977
P("cern", "group", at=[9, 0, -5])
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
M("tracer_glows", 3, *[pulse(p, 1.25) for p in ("hot_tumour", "src_tumour")])
M("positron_wanders", 3.6, {"kind": "travel", "part": "positron", "path": TRACK, "straight": True})
M("ct_spins", 6, {"kind": "spin", "part": "ct_rotor", "axis": "z", "turns": 3})
M("bed_slides", 10, {"kind": "bob", "part": "couch_out", "offset": [0, 0, -Z_OUT]})
M("mouse_photons", 2.2,
  fly("mouse_photon_a", mul(MDIR, M_REACH - M_ARROW[1])), fly("mouse_photon_b", mul(MDIR, -(M_REACH - M_ARROW[1]))))

# ---------------------------------------------------------------- steps
# Only the steps the final explainer keeps from this scene. ../build.mjs takes each one's camera and
# label anchors from the compiled model, adds the detector ring's steps between a-positron and pet-ct,
# and sets every step's show and play lists and text.
S("overview", {"focus": [], "view": "three-quarter", "orbit": 8, "zoom": 1.1},
  show=["housing", "couch_out", "body_solid"],
  labels=[("housing", "Gantry"), ("solid_torso", "Patient"), ("bed_top", "Bed")])

S("the-tracer", {"position": [1.6, 2.95, Z_OUT + 0.72], "target": [0.02, BODY_Y, Z_OUT + 0.33]},
  show=["housing", "couch_out", "body_glass", "syringe"], play=["tracer_glows"],
  labels=[("syringe_dose", "Tracer dose"), ("hot_tumour", "Tumour")])

S("a-positron", {"focus": ["atom"], "view": "front", "orbit": -18, "zoom": 1.0},
  show=["atom"], play=["positron_wanders"],
  labels=[("nucleon_0", "Fluorine-18 nucleus"), ("positron", "Positron"), ("track", "Under one millimetre"),
          ("electron", "Electron"), ("tissue", "Tissue")])

# The camera the first draft's compiler chose when the ring was part of this scene.
S("pet-ct", {"position": [3.1996, 3.0255, -1.0729], "target": [-0.0792, 1.162, 0.3637]},
  show=["couch_out", "body_glass", "ct", "panel", "anatomy"], play=["ct_spins", "bed_slides"],
  labels=[("ct_ring", "CT ring"), ("ct_tube", "X-ray tube"), ("panel_frame", "Fused image"),
          ("pallet_out", "Bed")])

S("cern-1977", {"focus": ["plane_a", "plane_b", "mouse"], "view": "three-quarter", "orbit": -14, "zoom": 0.95},
  show=["cern"], play=["mouse_photons"],
  labels=[("plane_a", "Detector plane"), ("plane_b", "Detector plane"), ("mouse", "Mouse"),
          ("mouse_lor", "Line of response")])

S("today", {"focus": [], "view": "low", "orbit": -12, "zoom": 1.0},
  show=["housing", "couch_out", "body_solid"], play=["bed_slides"],
  labels=[("housing", "PET/CT scanner"), ("solid_torso", "Patient")])

# ---------------------------------------------------------------- write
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
json.dump(draft, open(OUT, "w"), indent=1, ensure_ascii=False)
toggled = {p for s in steps for p in s["show"]}
print(f"{len(parts)} parts, {len(motions)} motions, {len(steps)} steps, {len(toggled)} toggled; "
      f"SC {SC:.4f}, body axis at y {BODY_Y:.4f}, tumour {TUMOUR[0]:.4f}, {TUMOUR[1]:.4f} in the body's frame")
