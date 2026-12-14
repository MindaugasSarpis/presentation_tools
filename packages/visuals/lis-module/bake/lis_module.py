# lis-module 1.2.0, stage 1 of 2 (FreeCAD): the module's CAD as triangles, part by part.
#
#   STEP_IN=module.stp BIN_OUT=… SHAPE_OUT=… PYTHON=python freecadcmd bake/lis_module.py
#
# Run through `visuals bake lis-module` (packages/visuals/bin/visuals.mjs), which sets those and checks the
# outputs' sha256. FreeCAD 1.1.3 (micromamba env visuals-freecad) reads the STEP assembly with its part
# names and tessellates each solid; the triangles go to a temporary .npz, and stage 2 (bake/sample.py, the
# outreach_talks env's NumPy and SciPy, which FreeCAD's Python lacks) puts the grains on them.
#
# The source is the module's CAD assembly as a STEP file (the owner's; private: it is not in this repository
# and is never to be added to it or to a release). It was LDFK's bake of 1 Dec 2026 (talks/2026_12_02_LDFK/
# bake/lis_module.py @ a86fa0f) that first read it, on the owner's Mac, and made 1.0.0's grains; the part
# rules below are that bake's. A grain carries the group of its part in the data's fourth field:
#
#   0 velo    fibre mats 1 and 3              4 magnet  cooling bars, thermal straps, lines
#   1 pipe    honeycomb panels, end pieces    5 scifi   the light injection block (LEDs, sockets)
#   2 rich1   the cold box                    6 rich2   fibre mats 2 and 4 (a second shade, so the
#   3 ut      flex circuits, connectors,                four mats can be told apart)
#             the electronics box             7 ecal    the light injection fibres across the mats
#
# freecadcmd runs a script that raises a second time and then exits 0, so a failed bake would look like a
# good one: everything below runs inside main(), and any failure ends the process with status 1 at once.
#
# (the names are the builder's part slots). Screws and washers are left out. The frame is the builder's: z
# along the module, 0 at the plane of the light sensors; y across it; x through its thickness; millimetres.
import os, re, subprocess, sys, tempfile, traceback
import numpy as np
import FreeCAD, Import

SRC = os.environ['STEP_IN']
OUT, OUT_SHAPE = os.environ['BIN_OUT'], os.environ['SHAPE_OUT']
PYTHON = os.environ.get('PYTHON', 'python3')
HERE = os.path.dirname(os.path.abspath(__file__))

# first match wins, on 'part/parent': [pattern, weight of its area within its group, group]. The weights are
# LDFK's densities (points per mm2): stage 2 keeps their ratios inside a group and sets each group's count.
RULES = [
    (r'PROLONGEMENT FIBRE INJ', 3.0, 7),
    (r'INJ|LED_|DOUILLE|^FIls', 0.6, 5),
    (r'^COMPOUND(002)?(/|$)', 0.03, 0),
    (r'^COMPOUND00[13](/|$)', 0.03, 6),
    (r'MODULE FIBRE_009', 0.002, 1),
    (r'MODULE FIBRE', 0.02, 1),
    (r'ProtColdBox|CryoBox|Indium|VAT_|Espaceur|Glue|MOULE', 0.05, 2),
    (r'ElectronicBox', 0.03, 3),
    (r'flex|Extender|^EP_|CERAMIC|SIPM|Connect|Flex', 0.05, 3),
    (r'Cooling|Thermal|Copper|TUBE|Swagelok|Raccord|Jonction|RESSORT', 0.06, 4),
    (r'BARRETTE', 0.03, 1),
]
Z0, Y0 = 150.0, -55.0        # the sensor plane and the module's middle, in the CAD's mm
DEFLECTION = 0.4             # mm: how far a triangle may lie off a curved surface (1.0.0: 1.5)


def labels(o):
    """The object's label, then its parents'."""
    out, p = [o.Label], o
    while True:
        up = [q for q in p.InList if q.isDerivedFrom('App::Part') or q.isDerivedFrom('App::DocumentObjectGroup')
              or q.isDerivedFrom('App::Link')]
        if not up:
            return out
        p = up[0]
        out.append(p.Label)


def rule(two):
    for pat, dens, group in RULES:
        if re.search(pat, two, re.I):
            return dens, group
    return 0.0, 9


def main():
    doc = FreeCAD.newDocument('m')
    Import.insert(SRC, 'm')
    doc.recompute()
    verts, tris, part_of, dens_of, group_of, names = [], [], [], [], [], []
    base = 0
    # the document's own order is the STEP's: the same file gives the same parts in the same order
    for o in doc.Objects:
        if not o.isDerivedFrom('Part::Feature') or o.Shape.isNull() or not o.Shape.Faces:
            continue
        two = '/'.join(labels(o)[:2])
        dens, group = rule(two)
        if dens <= 0:
            continue
        V, T = o.Shape.tessellate(DEFLECTION)
        if not T:
            continue
        m = o.getGlobalPlacement().multiply(o.Placement.inverse())   # the shape already carries o.Placement
        P = np.array([[p.x, p.y - Y0, p.z - Z0] for p in (m.multVec(v) for v in V)], dtype=np.float64)
        verts.append(P)
        tris.append(np.asarray(T, dtype=np.int64) + base)
        part_of.append(np.full(len(T), len(names), dtype=np.int32))
        dens_of.append(dens); group_of.append(group); names.append(two)
        base += len(P)
    if not names:
        raise RuntimeError('no part of the CAD matches the rules')
    # TRIANGLES_ONLY=file.npz (for work on stage 2): the triangles are left there and nothing is baked; the
    # process then ends with status 3, so `visuals bake` cannot take it for a bake
    only = os.environ.get('TRIANGLES_ONLY')
    with tempfile.TemporaryDirectory(prefix='lis-module-') as work:
        tmp = only or os.path.join(work, 'triangles.npz')
        np.savez(tmp, verts=np.concatenate(verts), tris=np.concatenate(tris), part=np.concatenate(part_of),
                 dens=np.asarray(dens_of, dtype=np.float64), group=np.asarray(group_of, dtype=np.int32))
        print(len(names), 'parts,', base, 'vertices,', sum(len(t) for t in tris), 'triangles ->', tmp)
        sys.stdout.flush()
        if only:
            return 3
        # stage 2 in its own interpreter's environment (FreeCAD's PYTHONHOME and paths must not reach it)
        env = {k: v for k, v in os.environ.items() if not k.startswith('PYTHON') or k == 'PYTHONHASHSEED'}
        return subprocess.call([PYTHON, os.path.join(HERE, 'sample.py'), tmp, OUT, OUT_SHAPE], env=env)


try:
    code = main()
except BaseException:
    traceback.print_exc()
    code = 1
sys.stdout.flush(); sys.stderr.flush()
os._exit(code)
