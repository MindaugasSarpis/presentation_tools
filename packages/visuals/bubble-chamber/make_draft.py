#!/usr/bin/env python3
"""Writes draft.json, the Scienced draft of "How a bubble chamber photographs particles".

The scene's curves (helical tracks, spirals, the row of bubbles) are computed here; everything
else is plain parts. The narration (title, summary, step titles, bodies, facts, sources) comes from
text.json beside this file; labels are set here with their anchors.

    python3 make_draft.py [OUT]        # OUT defaults to draft.json beside this file
    visuals check bubble-chamber       # draft → Scienced's compiler (pinned commit) → pinned bytes, twice

Library unit bubble-chamber (packages/visuals/bubble-chamber); history: scienced/bubble-chamber on
presentation_tools feat/scienced-explainers (Fable, 14 Dec 2026).

Conventions: the beam runs along +x at y = 1.6; the field points up (+y), so seen from above a
positive track turns clockwise and a negative one anticlockwise. An id starting `at_` is an
empty group: a point for a label to sit on.

Shadows: Scienced's compiler lets a glass part and everything parented to it cast none, and a
draft has no other switch. So the tracks hang on `liquid`, and the steps that look straight down
swap the standing ironwork (`beam_magnet` carries the coils, the posts and the beam line) for
`plan_magnet`, a copy of the coils and the beam line that hangs on `liquid` too: seen from
above they would otherwise throw a fan of shadows across the floor and the piston.

Cameras: every step but BEBC's places its own with fit() or cam() ("cameras" below), from a
direction, a lens and the parts the frame must hold. Scienced takes a lens of 15 to 90 degrees;
outside that it silently falls back to its default camera.
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
import sys
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, "draft.json")
TEXT = os.path.join(HERE, "text.json")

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
    assert len(tracks) <= 24, id
    motions.append({"id": id, "duration": duration, "tracks": r4(tracks)})
    return id


def polar(r, deg, y=0.0):
    """A point at radius r and azimuth deg, measured from +x toward +z (the viewer)."""
    a = math.radians(deg)
    return [r * math.cos(a), y, r * math.sin(a)]


def anchor(id, parent, at):
    return P(id, "group", parent=parent, at=at)


def sub(a, b):
    return [a[k] - b[k] for k in range(3)]


# ---------------------------------------------------------------- cameras
# Scienced places a camera from `focus` and a named view; these place one from a direction, a
# lens and the parts that must fit, so a frame holds what the step is about and nothing is cut
# by accident. Azimuth is in degrees from +x toward +z, like polar(); the frame is 16:10.
ASPECT = 16 / 10


def _rot(turn):
    """The matrix of a `turn` (degrees about x, then y, then z, as Scienced composes them)."""
    (cx, sx), (cy, sy), (cz, sz) = ((math.cos(math.radians(t)), math.sin(math.radians(t)))
                                    for t in turn)
    rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]]
    ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]
    rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]

    def mul(a, b):
        return [[sum(a[i][k] * b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]

    return mul(mul(rx, ry), rz)


def _outline(part):
    """Points on the outside of a part, in its own space."""
    shape, ring = part["shape"], [math.radians(15 * k) for k in range(24)]
    if shape == "box":
        w, h, d = (v / 2 for v in part["size"])
        return [[sx * w, sy * h, sz * d] for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    if shape in ("cylinder", "cone", "capsule"):
        r, h = part["radius"], part["height"] / 2
        top = 0 if shape == "cone" else part.get("radiusTop", r)
        cap = r if shape == "capsule" else 0         # a capsule's height includes its round ends
        return ([[r * math.cos(a), cap - h, r * math.sin(a)] for a in ring]
                + [[top * math.cos(a), h - cap, top * math.sin(a)] for a in ring]
                + [[0, -h, 0], [0, h, 0]])
    if shape == "sphere":
        r = part["radius"]
        return ([[r * math.cos(a), 0, r * math.sin(a)] for a in ring]
                + [[r * math.cos(a), r * math.sin(a), 0] for a in ring]
                + [[0, r * math.cos(a), r * math.sin(a)] for a in ring])
    if shape == "torus":
        r, t = part["radius"] + part["tube"], part["tube"]
        return [[r * math.cos(a), y, r * math.sin(a)] for a in ring for y in (-t, t)]
    if shape == "tube":
        return [list(q) for q in part["path"]]
    if shape == "arrow":
        return [list(part["from"]), list(part["to"])]
    return []


def points_of(*ids):
    """World points on the outside of the named parts and of everything they carry."""
    by_id = {q["id"]: q for q in parts}

    def to_world(part, pts):
        while part:
            m, at = _rot(part.get("turn", [0, 0, 0])), part.get("at", [0, 0, 0])
            sc = part.get("scale", 1)
            sc = [sc] * 3 if isinstance(sc, (int, float)) else sc
            pts = [[sum(m[i][k] * q[k] * sc[k] for k in range(3)) + at[i] for i in range(3)]
                   for q in pts]
            part = by_id.get(part.get("parent"))
        return pts

    def carried(id):
        out = [id]
        for q in parts:
            if q.get("parent") == id:
                out += carried(q["id"])
        return out

    out = []
    for id in ids:
        for name in carried(id):
            out += to_world(by_id[name], _outline(by_id[name]))
    return out


def view(az, el):
    """The unit vectors of a view: toward the camera, to the frame's right, up the frame."""
    a, e = math.radians(az), math.radians(el)
    back = [math.cos(e) * math.cos(a), math.sin(e), math.cos(e) * math.sin(a)]
    right = [math.sin(a), 0.0, -math.cos(a)]
    up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2],
          back[0] * right[1] - back[1] * right[0]]
    return back, right, up


def cam(center, half, az, el, fov=20):
    """The camera that looks at `center` with `half` metres of it above and below mid-frame."""
    assert 15 <= fov <= 90, fov      # outside this Scienced drops the camera for its default
    back = view(az, el)[0]
    away = half / math.tan(math.radians(fov) / 2)
    return {"position": [center[k] + back[k] * away for k in range(3)], "target": list(center),
            "fov": fov}


def fit(points, az, el, fov=20, room=(0.06, 0.06, 0.06, 0.06)):
    """The camera at azimuth `az` and elevation `el` whose frame just holds `points`, with
    `room` left free at the left, right, top and bottom edges (fractions of the frame)."""
    assert 15 <= fov <= 90, fov      # outside this Scienced drops the camera for its default
    back, right, up = view(az, el)
    dot = lambda u, v: sum(u[k] * v[k] for k in range(3))
    tan_v = math.tan(math.radians(fov) / 2)
    tan_h = tan_v * ASPECT
    # How far from the camera's axis a point may sit, per unit of depth, toward each edge.
    r, l, t, b = (tan * (1 - 2 * free) for tan, free in zip((tan_h, tan_h, tan_v, tan_v),
                                                             (room[1], room[0], room[2], room[3])))
    xyz = [(dot(q, right), dot(q, up), dot(q, back)) for q in points]
    R = max(x + r * z for x, y, z in xyz)       # each edge's plane, pushed out by its far point
    L = max(-x + l * z for x, y, z in xyz)
    T = max(y + t * z for x, y, z in xyz)
    B = max(-y + b * z for x, y, z in xyz)
    away = max((R + L) / (r + l), (T + B) / (t + b))
    ax = ((R - r * away) + (l * away - L)) / 2  # the looser pair of edges shares its slack
    ay = ((T - t * away) + (b * away - B)) / 2
    depths = [z for x, y, z in xyz]
    middle = (min(depths) + max(depths)) / 2
    return {"position": [right[k] * ax + up[k] * ay + back[k] * away for k in range(3)],
            "target": [right[k] * ax + up[k] * ay + back[k] * middle for k in range(3)],
            "fov": fov}


# ---------------------------------------------------------------- dimensions
BEAM_Y = 1.6            # the beam plane, midway between the two coils
VES_R, VES_Y0, VES_Y1 = 1.0, 0.5, 2.28
LIQ_R, LIQ_Y0, LIQ_Y1 = 0.92, 0.61, 2.2
PISTON_Y, PISTON_H, PISTON_DROP = 0.69, 0.1, 0.12
COIL_R, COIL_TUBE, COIL_DY = 1.3, 0.1, 0.46
LID_TOP = 2.42
CLIP_R = 0.895          # tracks end at the liquid's edge
CAMERAS = (30, 150, 270)
POSTS = (30, 150, 210, 330)


# ---------------------------------------------------------------- tracks
def track(p0, heading, radius, charge, slope=0.0, length=3.0, radius_end=None,
          n=20, by_angle=False, clip=True):
    """A charged track in a field along +y. `heading` in degrees from +x toward +z;
    a positive charge turns toward +z when heading +x. `radius_end` winds it into a spiral."""
    x, y, z = p0
    th = math.radians(heading)
    ds, s, turned = 0.002, 0.0, 0.0
    dense, key = [(x, y, z)], [0.0]
    while s < length:
        rad = radius if radius_end is None else radius + (radius_end - radius) * s / length
        dth = charge * ds / rad
        th += dth
        turned += abs(dth)
        x += math.cos(th) * ds
        z += math.sin(th) * ds
        y += slope * ds
        s += ds
        if clip and (x * x + z * z > CLIP_R ** 2 or not (LIQ_Y0 + 0.3 < y < LIQ_Y1 - 0.06)):
            break
        dense.append((x, y, z))
        key.append(turned if by_angle else s)
    out, j = [], 0
    for i in range(n):
        want = key[-1] * i / (n - 1)
        while j < len(key) - 1 and key[j] < want:
            j += 1
        out.append(list(dense[j]))
    return out


def along(path, fraction):
    """The point a fraction of the way along a polyline."""
    lengths = [0.0]
    for a, b in zip(path, path[1:]):
        lengths.append(lengths[-1] + math.dist(a, b))
    want = lengths[-1] * fraction
    for i in range(1, len(path)):
        if lengths[i] >= want:
            t = (want - lengths[i - 1]) / max(lengths[i] - lengths[i - 1], 1e-9)
            return [path[i - 1][k] + (path[i][k] - path[i - 1][k]) * t for k in range(3)]
    return list(path[-1])


def bead(id, parent, path, color, radius=0.032):
    return P(id, "sphere", parent=parent, radius=radius, at=path[0], color=color, finish="glow")


def travel(part, path, **kw):
    return {"kind": "travel", "part": part, "path": path, **kw}


# ================================================================ the machine
P("machine", "group")
P("plinth", "cylinder", parent="machine", radius=1.8, height=0.1, at=[0, 0.05, 0],
  color="graphite", finish="matte")
P("drive", "cylinder", parent="machine", radius=0.4, height=0.24, at=[0, 0.22, 0], color="paper")
P("drive_cap", "cylinder", parent="machine", radius=0.19, height=0.06, at=[0, 0.37, 0],
  color="graphite")
anchor("at_drive", "machine", polar(0.4, 62, 0.25))
for i, deg in enumerate((30, 150, 270)):
    P(f"foot_{i + 1}", "box", parent="machine", size=[0.14, 0.4, 0.14],
      at=polar(0.8, deg, 0.3), turn=[0, -deg, 0], color="graphite")
anchor("at_coil", "machine", polar(COIL_R, 10, BEAM_Y + COIL_DY + 0.14))
anchor("at_vessel", "machine", polar(VES_R, 62, 1.72))
anchor("at_wall", "machine", polar(VES_R, -5, 1.4))

# The magnet coils and the beam line, arriving along +x and fanning out through a flat window.
# Built twice: `beam_magnet` stands on the plinth with the posts, `plan_magnet` hangs on the
# liquid (made further down) and casts no shadow. Each magnet box carries its set.
MAGNET = [-3.2, BEAM_Y, 0]


def coils_and_beam_line(magnet, parent, origin, tag=""):
    P(magnet, "box", parent=parent, size=[0.55, 0.46, 0.46], at=sub(MAGNET, origin), color="bone")

    def C(id, shape, at, **kw):
        return P(id + tag, shape, parent=magnet, at=sub(at, MAGNET), **kw)

    for name, sign in (("coil_lower", -1), ("coil_upper", 1)):
        C(name, "torus", [0, BEAM_Y + sign * COIL_DY, 0], radius=COIL_R, tube=COIL_TUBE,
          scale=[1, 1.4, 1], color="copper", finish="metal")
    C("beam_pipe", "cylinder", [-2.525, BEAM_Y, 0], radius=0.085, height=1.9, turn=[0, 0, -90],
      color="steel", finish="metal")
    C("beam_window", "cylinder", [-1.28, BEAM_Y, 0], radius=0.09, radiusTop=0.46, height=0.64,
      turn=[0, 0, -90], scale=[0.25, 1, 1], color="steel", finish="metal")
    C("pipe_flange_a", "cylinder", [-1.6, BEAM_Y, 0], radius=0.15, height=0.06, turn=[0, 0, -90],
      color="graphite")
    return C


C = coils_and_beam_line("beam_magnet", "machine", [0, 0, 0])
for i, deg in enumerate(POSTS):
    C(f"post_{i + 1}", "box", polar(1.47, deg, 1.2), size=[0.12, 2.2, 0.12], turn=[0, -deg, 0],
      color="bone")
C("magnet_stand", "box", [MAGNET[0], 0.685, 0], size=[0.34, 1.37, 0.34], color="graphite")
C("pipe_stand", "box", [-2.0, 0.76, 0], size=[0.09, 1.52, 0.09], color="graphite")

# The expansion piston: the floor of the liquid, on a rod from the drive below.
P("piston", "cylinder", parent="machine", radius=0.9, height=PISTON_H, at=[0, PISTON_Y, 0],
  color="graphite")
P("piston_rod", "cylinder", parent="piston", radius=0.07, height=0.44, at=[0, -0.27, 0],
  color="steel", finish="metal")
M("piston_drops", 3.2, [{"kind": "bob", "part": "piston", "offset": [0, -PISTON_DROP, 0]}])
M("piston_recompresses", 3.2, [travel("piston", [[0, PISTON_Y - PISTON_DROP, 0], [0, PISTON_Y, 0]],
                                      mode="pingpong", straight=True)])

# ---------------------------------------------------------------- the vessel, solid
P("vessel", "cylinder", radius=VES_R, height=VES_Y1 - VES_Y0, at=[0, (VES_Y0 + VES_Y1) / 2, 0],
  color="steel", finish="metal")
mid = (VES_Y0 + VES_Y1) / 2          # children of `vessel` are placed from its centre
P("flange_bottom", "cylinder", parent="vessel", radius=1.07, height=0.07, at=[0, 0.52 - mid, 0],
  color="steel", finish="metal")
P("flange_top", "cylinder", parent="vessel", radius=1.07, height=0.07, at=[0, 2.265 - mid, 0],
  color="steel", finish="metal")
P("lid", "cylinder", parent="vessel", radius=1.0, radiusTop=0.86, height=0.12,
  at=[0, 2.36 - mid, 0], color="steel", finish="metal")
P("window_neck", "cylinder", parent="vessel", radius=0.26, height=0.16,
  at=[0, BEAM_Y - mid, 1.02], turn=[90, 0, 0], color="graphite")
P("window", "cylinder", parent="vessel", radius=0.2, height=0.02, at=[0, BEAM_Y - mid, 1.1],
  turn=[90, 0, 0], color="sky", finish="gloss")

# ---------------------------------------------------------------- the vessel, see-through
P("vessel_glass", "cylinder", radius=VES_R, height=VES_Y1 - VES_Y0, at=[0, mid, 0],
  color="glass", finish="glass")
liq = (LIQ_Y0 + LIQ_Y1) / 2
P("liquid", "cylinder", radius=LIQ_R, height=LIQ_Y1 - LIQ_Y0, at=[0, liq, 0], color="sky",
  finish="glass")
P("rims", "group", parent="liquid")       # the vessel's edges, for when the vessel is hidden
P("rim_bottom", "torus", parent="rims", radius=VES_R, tube=0.028, at=[0, VES_Y0 - liq, 0],
  color="steel", finish="metal")
P("rim_top", "torus", parent="rims", radius=VES_R, tube=0.028, at=[0, VES_Y1 - liq, 0],
  color="steel", finish="metal")
anchor("at_liquid", "liquid", polar(LIQ_R, 105, BEAM_Y - liq))
IN_LIQUID = [0, -liq, 0]                 # `at` of a part on the liquid that keeps floor coordinates
coils_and_beam_line("plan_magnet", "liquid", [0, liq, 0], "_plan")

# ---------------------------------------------------------------- cameras and flash, on the lid
P("top_gear", "group", at=[0, LID_TOP, 0])
P("lid_glass", "cylinder", parent="top_gear", radius=0.99, radiusTop=0.85, height=0.112,
  at=[0, -0.06, 0], color="glass", finish="glass")
for i, deg in enumerate(CAMERAS):
    n = i + 1
    P(f"lens_{n}", "cylinder", parent="top_gear", radius=0.09, height=0.14,
      at=polar(0.5, deg, 0.07), color="steel", finish="metal")
    P(f"camera_{n}", "box", parent="top_gear", size=[0.3, 0.22, 0.3],
      at=polar(0.5, deg, 0.25), turn=[0, -deg, 0], color="graphite")
    P(f"film_{n}", "cylinder", parent="top_gear", radius=0.115, height=0.07,
      at=polar(0.5, deg, 0.44), turn=[0, 90 - deg, 90], color="bone")
P("flash_lamp", "cylinder", parent="top_gear", radius=0.14, height=0.18, at=[0, 0.09, 0],
  color="bone")
P("flash_tube", "torus", parent="top_gear", radius=0.17, tube=0.028, at=[0, -0.17, 0],
  color="glass", finish="gloss")

# ================================================================ beam tracks
def beam_track(z, y):
    x0 = -math.sqrt(CLIP_R ** 2 - z * z) + 0.005
    return track([x0, y, z], 0, 12.0, -1, n=8)


BEAMS = [(-0.5, 1.53), (-0.25, 1.66), (0.25, 1.55), (0.5, 1.67)]
beam_paths = [beam_track(z, y) for z, y in BEAMS]
for i, path in enumerate(beam_paths):                   # beam_1 carries the other three
    P(f"beam_{i + 1}", "tube", parent="beam_1" if i else "liquid", at=None if i else IN_LIQUID,
      path=path, radius=0.013, color="cobalt")
anchor("at_fast", "beam_1", [-0.62, BEAMS[3][1] + 0.013, BEAMS[3][0]])
mid_path = beam_track(0.0, BEAM_Y)
P("beam_mid", "tube", parent="liquid", at=IN_LIQUID, path=mid_path, radius=0.013, color="cobalt")

# Beads that ride the beam line into the liquid; at rest they sit inside the pipe.
tracks = []
for i, (path, x_start) in enumerate(((beam_paths[0], -3.2), (mid_path, -2.7),
                                     (beam_paths[3], -2.2))):
    way = [sub(p, MAGNET) for p in [[x_start, BEAM_Y, 0], [-1.65, BEAM_Y, 0]] + path]
    P(f"beam_bead_{i + 1}", "sphere", parent="beam_magnet", radius=0.03, at=way[0], color="cobalt",
      finish="glow")
    tracks.append(travel(f"beam_bead_{i + 1}", way, straight=True))
M("beam_arrives", 2.6, tracks)

# ---------------------------------------------------------------- one track as bubbles
P("bubbles", "group", parent="liquid", at=IN_LIQUID)
N_BUBBLES = 20
bubble_ids = []
for i in range(N_BUBBLES):
    bubble_ids.append(P(f"bubble_{i + 1:02d}", "sphere", parent="bubbles", radius=0.02,
                        at=along(mid_path, (i + 0.5) / N_BUBBLES), color="steel", finish="metal"))
half = N_BUBBLES // 2
MID_BUBBLE = bubble_ids[half]
particle_path = [sub(p, [0, liq, 0]) for p in mid_path]
P("particle", "sphere", parent="liquid", radius=0.034, at=particle_path[0], color="cobalt",
  finish="glow")
M("particle_passes", 2.4, [travel("particle", particle_path)])
for name, to, seconds in (("bubbles_swell", 1.7, 2.4), ("bubbles_collapse", 0.05, 3.2)):
    M(f"{name}_a", seconds, [{"kind": "pulse", "part": b, "to": to} for b in bubble_ids[:half]])
    M(f"{name}_b", seconds, [{"kind": "pulse", "part": b, "to": to} for b in bubble_ids[half:]])

# ---------------------------------------------------------------- the flash
# Each camera's line of sight to one bubble; sight_1 carries the others and the lit lamp.
SEEN = along(mid_path, (half + 0.5) / N_BUBBLES)
for i, deg in enumerate(CAMERAS):
    P(f"sight_{i + 1}", "tube", parent="sight_1" if i else "liquid",
      at=None if i else IN_LIQUID, radius=0.007, straight=True,
      path=[polar(0.5, deg, LID_TOP - 0.1), SEEN], color="graphite", finish="matte")
P("flash_glow", "torus", parent="sight_1", radius=0.17, tube=0.045, at=[0, LID_TOP - 0.17, 0],
  color="glass", finish="glow")
M("flash_fires", 1.6, [{"kind": "pulse", "part": "flash_glow", "to": 1.45}])

# ================================================================ the event
# A negative beam particle meets a proton: one positive and one negative track leave the
# vertex, with a neutral particle that decays further on.
VTX = [-0.05, BEAM_Y, 0.03]
beam_in = track(VTX, 180, 12.0, +1, n=6)[::-1]          # traced back from the vertex
pos_path = track(VTX, 30, 1.0, +1, slope=0.16, n=14)
neg_path = track(VTX, -40, 0.65, -1, slope=-0.2, n=14)
P("beam_in", "tube", parent="liquid", at=IN_LIQUID, path=beam_in, radius=0.016, color="cobalt")
P("track_pos", "tube", parent="beam_in", path=pos_path, radius=0.018, color="vermilion")
P("track_neg", "tube", parent="beam_in", path=neg_path, radius=0.018, color="cobalt")
anchor("at_beam", "beam_in", along(beam_in, 0.04))
anchor("at_pos", "beam_in", along(pos_path, 0.9))
anchor("at_neg", "beam_in", along(neg_path, 0.6))
bead("bead_pos", "beam_in", pos_path, "vermilion")
bead("bead_neg", "beam_in", neg_path, "cobalt")
M("pair_flies", 2.6, [travel("bead_pos", pos_path), travel("bead_neg", neg_path)])

# A knock-on electron: it leaves a beam track along it and winds inward as it slows. It curls
# to the far side of the track, where its label fits between two beam tracks.
spiral = track(along(beam_paths[1], 0.14), -4, 0.09, -1, slope=0.012, length=1.2, radius_end=0.012,
               n=32, by_angle=True, clip=False)
P("electron", "tube", parent="liquid", at=IN_LIQUID, path=spiral, radius=0.011, color="cobalt")
anchor("at_electron", "electron", min(spiral, key=lambda q: q[2]))
bead("bead_electron", "electron", spiral, "cobalt", 0.022)
M("electron_spirals", 3.0, [travel("bead_electron", spiral)])

# The neutral particle: no track from the vertex, then a V where it decays.
NEUTRAL_DEG, NEUTRAL_LEN = -4, 0.5
a = math.radians(NEUTRAL_DEG)
DECAY = [VTX[0] + NEUTRAL_LEN * math.cos(a), BEAM_Y - 0.04, VTX[2] + NEUTRAL_LEN * math.sin(a)]
neutral = [VTX, DECAY]
vee_pos = track(DECAY, NEUTRAL_DEG + 12, 2.6, +1, slope=0.05, n=8)
vee_neg = track(DECAY, NEUTRAL_DEG - 24, 0.48, -1, slope=-0.12, n=14)
P("vee_pos", "tube", parent="liquid", at=IN_LIQUID, path=vee_pos, radius=0.018,
  color="vermilion")
P("vee_neg", "tube", parent="vee_pos", path=vee_neg, radius=0.018, color="cobalt")
anchor("at_vee_pos", "vee_pos", along(vee_pos, 0.6))
anchor("at_vee_neg", "vee_pos", along(vee_neg, 0.55))
for i, (f0, f1) in enumerate(((0.14, 0.3), (0.44, 0.6), (0.74, 0.9))):   # a guide, not a track
    P(f"neutral_{i + 1}", "tube", parent="vee_pos", path=[along(neutral, f0), along(neutral, f1)],
      radius=0.008, straight=True, color="paper", finish="matte")
P("bead_neutral", "sphere", parent="vee_pos", radius=0.028, at=VTX, color="bone")
bead("bead_vee_pos", "vee_pos", vee_pos, "vermilion")
bead("bead_vee_neg", "vee_pos", vee_neg, "cobalt")
M("vee_decays", 2.6, [travel("bead_neutral", neutral, straight=True),
                      travel("bead_vee_pos", vee_pos), travel("bead_vee_neg", vee_neg)])

# A photon turning into an electron and a positron: two opposite spirals from one point.
GAMMA = [0.62, BEAM_Y + 0.1, 0.38]
P("pair_electron", "tube", parent="liquid", at=IN_LIQUID, color="cobalt", radius=0.011,
  path=track(GAMMA, 18, 0.1, -1, slope=0.01, length=1.1, radius_end=0.012, n=28, by_angle=True,
             clip=False))
P("pair_positron", "tube", parent="pair_electron", color="vermilion", radius=0.011,
  path=track(GAMMA, 18, 0.115, +1, slope=-0.01, length=1.2, radius_end=0.012, n=28,
             by_angle=True, clip=False))

# ---------------------------------------------------------------- marks
P("field_arrow", "arrow", **{"from": [0, 2.32, 0], "to": [0, 3.15, 0]}, radius=0.035,
  color="graphite")
P("mark_down", "arrow", **{"from": polar(1.14, 62, 0.92), "to": polar(1.14, 62, 0.56)},
  radius=0.022, color="graphite")
P("mark_up", "arrow", **{"from": polar(1.14, 62, 0.56), "to": polar(1.14, 62, 0.92)},
  radius=0.022, color="graphite")

# ================================================================ history: Gargamelle
# Real: 4.8 m long, 2 m across. Drawn at 0.75 m per metre, like BEBC and the figure.
G_Y, G_R = 1.2, 0.75
P("gargamelle", "group")
P("garg_body", "cylinder", parent="gargamelle", radius=G_R, height=2.85, at=[0, G_Y, 0],
  turn=[0, 0, 90], color="sky", finish="glass")
anchor("at_freon", "gargamelle", [0.75, G_Y - 0.3, 0.69])
for i, sx in enumerate((-1, 1)):
    P(f"garg_cap_{i + 1}", "sphere", parent="gargamelle", radius=G_R + 0.01,
      at=[sx * 1.425, G_Y, 0], scale=[0.5, 1, 1], color="steel", finish="metal")


def racetrack(z):
    half, rad = 0.95, 0.55
    pts = [[0.0, G_Y - rad, z], [0.3, G_Y - rad, z]]    # the seam sits on a straight run
    for k in range(9):                                  # right end, bottom to top
        t = math.radians(-90 + 180 * k / 8)
        pts.append([half + rad * math.cos(t), G_Y + rad * math.sin(t), z])
    pts += [[0.3, G_Y + rad, z], [-0.3, G_Y + rad, z]]
    for k in range(9):                                  # left end, top to bottom
        t = math.radians(90 + 180 * k / 8)
        pts.append([-half + rad * math.cos(t), G_Y + rad * math.sin(t), z])
    pts += [[-0.3, G_Y - rad, z], [0.0, G_Y - rad, z]]
    return pts


P("garg_coil_front", "tube", parent="gargamelle", path=racetrack(0.9), radius=0.1,
  color="copper", finish="metal")
P("garg_coil_back", "tube", parent="gargamelle", path=racetrack(-0.9), radius=0.1,
  color="copper", finish="metal")
for i, sx in enumerate((-1, 1)):
    P(f"garg_saddle_{i + 1}", "box", parent="gargamelle", size=[0.4, 0.56, 1.5],
      at=[sx * 1.0, 0.28, 0], color="graphite")
for i, x in enumerate((-0.9, -0.3, 0.3, 0.9)):
    P(f"garg_port_{i + 1}", "cylinder", parent="gargamelle", radius=0.085, height=0.24,
      at=[x, G_Y + 0.3, 0.78], turn=[90, 0, 0], color="graphite")
P("neutrino_beam", "arrow", parent="gargamelle", **{"from": [-3.1, G_Y, 0], "to": [-2.05, G_Y, 0]},
  radius=0.05, color="bone")
# One electron set moving by a neutrino: the field is along z here, so it winds in the x-y plane.
g_e = track([-0.5, 0.0, 0.0], 0, 0.3, -1, length=1.7, radius_end=0.03, n=30, by_angle=True,
            clip=False)
g_e = [[p[0], G_Y - 0.42 - p[2], 0.05] for p in g_e]
P("garg_electron", "tube", parent="gargamelle", path=g_e, radius=0.016, color="cobalt")
bead("garg_bead", "gargamelle", g_e, "cobalt", 0.04)
M("garg_electron_winds", 3.0, [travel("garg_bead", g_e)])

# ================================================================ history: BEBC and what followed
# Real: vessel 3.7 m across, 4 m high.
B_R = 1.39
P("bebc", "group")
P("bebc_base", "cylinder", parent="bebc", radius=1.55, height=0.35, at=[0, 0.175, 0],
  color="graphite", finish="matte")
P("bebc_vessel", "cylinder", parent="bebc", radius=B_R, height=2.3, at=[0, 1.5, 0],
  color="steel", finish="metal")
P("bebc_dome", "sphere", parent="bebc", radius=B_R, at=[0, 2.65, 0], scale=[1, 0.5, 1],
  color="steel", finish="metal")
P("bebc_coil_lower", "torus", parent="bebc", radius=1.72, tube=0.27, at=[0, 1.1, 0],
  color="copper", finish="metal")
P("bebc_coil_upper", "torus", parent="bebc", radius=1.72, tube=0.27, at=[0, 2.0, 0],
  color="copper", finish="metal")
anchor("at_bebc_coil", "bebc", polar(1.72, 60, 2.27))
for i, deg in enumerate((90, 210, 330)):
    P(f"bebc_port_{i + 1}", "cylinder", parent="bebc", radius=0.13, height=0.34,
      at=polar(0.62, deg, 3.3), color="graphite")

# A stack of wire chambers read out by electronics.
P("wire_base", "box", parent="bebc", size=[1.5, 0.1, 1.3], at=[3.9, 0.05, 0.3], color="graphite",
  finish="matte")
for i in range(4):
    P(f"wire_plane_{i + 1}", "box", parent="bebc", size=[0.05, 1.15, 1.15],
      at=[3.45 + 0.3 * i, 0.675, 0.3], color="paper")
hit = [[2.85, 0.62, 0.42], [4.95, 0.86, 0.2]]
P("wire_track", "tube", parent="bebc", path=hit, radius=0.012, straight=True, color="cobalt")
bead("wire_bead", "bebc", hit, "cobalt", 0.04)
P("crate", "box", parent="bebc", size=[0.5, 1.0, 0.45], at=[3.9, 0.5, -1.0], color="graphite")
P("cable", "tube", parent="bebc", radius=0.022, color="ink", finish="matte",
  path=[[3.9, 1.25, 0.3], [3.9, 1.5, -0.1], [3.9, 1.35, -0.7], [3.9, 1.0, -0.95]])
M("wire_chamber_hit", 1.4, [travel("wire_bead", hit, straight=True)])

# A person, 1.75 m tall at the history models' scale.
P("figure", "capsule", radius=0.12, height=1.07, at=[2.45, 0.535, 0.25], color="bone",
  finish="matte")
P("figure_head", "sphere", parent="figure", radius=0.105, at=[0, 0.665, 0], color="bone",
  finish="matte")

# ================================================================ Glaser's first chamber (enlarged)
# Real: a few centimetres across. Drawn about 25 times too large, to stand beside the machine.
P("glaser", "group", at=[2.9, 0, -0.75])
P("pedestal", "box", parent="glaser", size=[0.7, 0.7, 0.7], at=[0, 0.35, 0], color="bone")
P("vial_base", "cylinder", parent="glaser", radius=0.3, height=0.06, at=[0, 0.73, 0],
  color="graphite")
P("vial", "capsule", parent="glaser", radius=0.25, height=1.3, at=[0, 1.41, 0], color="glass",
  finish="glass")
P("vial_ether", "capsule", parent="glaser", radius=0.2, height=0.9, at=[0, 1.26, 0], color="sky",
  finish="glass")
P("vial_track", "tube", parent="glaser", radius=0.014, color="cobalt",
  path=[[-0.17, 1.42, 0.04], [0.0, 1.29, 0.0], [0.17, 1.12, -0.04]])


# ================================================================ steps
def step(id, camera, show, play=(), labels=()):
    steps.append({
        "id": id, "title": "TODO", "body": "TODO",
        "camera": r4(camera), "show": list(show), "play": list(play),
        "labels": [{"part": p, "text": t} for p, t in labels],
        "facts": [],
    })


# What a step shows of the chamber. The cameras and the lid (`top_gear`) come with the solid
# vessel, with the flash and at the end; the low views of the piston frame the vessel to its rim.
BARE = ["machine", "liquid"]                         # the liquid on its piston, nothing around it
STANDING = BARE + ["rims", "beam_magnet"]            # with the coils, the posts and the beam line
PLAN = BARE + ["rims", "plan_magnet"]                # the same seen from above: see "Shadows"
SOLID = ["machine", "beam_magnet", "vessel", "top_gear"]
GLASS = STANDING + ["vessel_glass"]
OPEN = GLASS + ["top_gear"]
EVENT = ["beam_in", "vee_pos", "electron", "pair_electron", "beam_1"]
EVENT_PLAYS = ["pair_flies", "vee_decays", "electron_spirals"]

POSTS_AND_COILS = points_of("coil_lower", "coil_upper", *(f"post_{i + 1}" for i in range(4)))
MACHINE = points_of("machine")                       # with the beam line
TOWER = points_of("plinth") + POSTS_AND_COILS        # without it
TOP = fit(points_of("plinth"), 90, 88.8, fov=15, room=(0.03, 0.03, 0.03, 0.03))   # the plan view

step("overview", fit(MACHINE + points_of("vessel", "top_gear"), 114, 11, fov=20), SOLID,
     labels=[("at_vessel", "Chamber"), ("at_coil", "Magnet coils"), ("camera_2", "Cameras"),
             ("beam_pipe", "Beam pipe"), ("window", "Window"), ("at_drive", "Expansion drive")])

step("superheated", fit(MACHINE + points_of("top_gear"), 62, 26, fov=24), OPEN + ["mark_up"],
     labels=[("at_liquid", "Liquid hydrogen"), ("at_wall", "Pressure vessel"),
             ("piston", "Piston")])

step("expansion", fit(TOWER + points_of("vessel_glass"), 80, 5, fov=15), GLASS + ["mark_down"],
     play=["piston_drops"],
     labels=[("piston", "Piston"), ("at_drive", "Expansion drive"),
             ("at_liquid", "Liquid hydrogen")])

step("the-beam", fit(MACHINE, 135, 38, fov=28), GLASS + ["beam_1", "beam_mid"],
     play=["beam_arrives"],
     labels=[("beam_pipe", "Beam pipe"), ("beam_window", "Beam window"),
             ("beam_4", "Beam tracks")])

step("bubbles", fit(points_of("bubbles"), 110, 88.8, fov=15, room=(0.08, 0.17, 0.2, 0.2)),
     BARE + ["beam_1", "bubbles", "particle"],
     play=["bubbles_swell_a", "bubbles_swell_b", "particle_passes"],
     labels=[(MID_BUBBLE, "Bubbles"), ("particle", "Charged particle")])

step("flash-and-photo", fit(MACHINE + points_of("top_gear"), 70, 45, fov=26),
     OPEN + ["beam_1", "bubbles", "sight_1"], play=["flash_fires"],
     labels=[("camera_1", "Camera"), ("film_2", "Film"), ("flash_lamp", "Flash lamp"),
             (MID_BUBBLE, "Bubble track")])

step("recompress", fit(TOWER + points_of("vessel_glass"), 100, 5, fov=15),
     GLASS + ["bubbles", "mark_up"],
     play=["piston_recompresses", "bubbles_collapse_a", "bubbles_collapse_b"],
     labels=[("piston", "Piston"), (MID_BUBBLE, "Bubbles")])

step("magnetic-field", fit(MACHINE + points_of("field_arrow"), 63, 40, fov=30),
     STANDING + ["beam_in", "field_arrow"], play=["pair_flies"],
     labels=[("at_coil", "Magnet coil"), ("field_arrow", "Magnetic field"),
             ("at_pos", "Positive"), ("at_neg", "Negative"), ("at_beam", "Beam particle")])

step("momentum", TOP, PLAN + ["beam_in", "electron", "beam_1"],
     play=["pair_flies", "electron_spirals"],
     labels=[("at_fast", "High momentum"), ("at_pos", "Lower momentum"),
             ("at_electron", "Slow electron")])

step("neutral-vees", cam([0.2, BEAM_Y, 0.0], 0.62, 90, 88.8, fov=15),
     BARE + ["beam_in", "vee_pos"], play=["pair_flies", "vee_decays"],
     labels=[("neutral_2", "No track"), ("at_vee_pos", "Positive"), ("at_vee_neg", "Negative")])

step("an-event", TOP, PLAN + EVENT, play=EVENT_PLAYS,
     labels=[("at_beam", "Beam particle"), ("at_pos", "Positive"), ("at_neg", "Negative"),
             ("at_vee_pos", "Neutral decay"), ("at_electron", "Knock-on electron"),
             ("pair_positron", "Electron and positron")])

step("gargamelle", fit(points_of("gargamelle", "figure"), 112, 10, fov=24),
     ["gargamelle", "figure"], play=["garg_electron_winds"],
     labels=[("at_freon", "Freon"), ("garg_coil_front", "Magnet coil"),
             ("garg_port_2", "Camera ports"), ("neutrino_beam", "Neutrinos"),
             ("garg_electron", "Electron")])

step("bebc-and-the-end", {"focus": [], "view": "three-quarter", "orbit": -8, "zoom": 1.0},
     ["bebc", "figure"], play=["wire_chamber_hit"],
     labels=[("bebc_dome", "BEBC"), ("at_bebc_coil", "Superconducting coils"),
             ("wire_plane_2", "Wire chambers"), ("crate", "Electronics")])

step("legacy", fit(MACHINE + points_of("top_gear", "glaser"), 50, 8, fov=24,
                   room=(0.05, 0.14, 0.06, 0.06)),
     OPEN + EVENT + ["glaser"], play=EVENT_PLAYS,
     labels=[("vial", "First chamber, 1952"), ("at_vessel", "Bubble chamber"),
             ("camera_1", "Cameras"), ("at_coil", "Magnet coils")])

# ================================================================ write
draft = {
    "draft": 1,
    "title": "How a bubble chamber photographs particles",
    "summary": "TODO: one or two sentences that give the whole story.",
    "scene": {"ground": "floor", "parts": parts, "motions": motions},
    "steps": steps,
    "sources": [],
}

# the narration, from text.json (the source of truth; nothing is read back from an earlier draft)
text = json.load(open(TEXT))
draft["title"], draft["summary"] = text["title"], text["summary"]
draft["sources"] = [{"title": t, "url": u} for t, u in text["sources"]]
for s in steps:
    title, body, facts = text["steps"][s["id"]]
    s["title"], s["body"], s["facts"] = title, body, [{"label": a, "value": v} for a, v in facts]

toggled = {p for s in steps for p in s["show"]}
assert len(parts) <= 160, len(parts)
assert len(motions) <= 24 and len(toggled) <= 32
json.dump(draft, open(OUT, "w"), indent=1)
print(f"{len(parts)} parts, {len(motions)} motions, {len(steps)} steps, {len(toggled)} toggled, "
      f"{os.path.getsize(OUT)} chars")
