#!/usr/bin/env python3
"""globe 2.0.0: the Earth's grains, placed here and only drawn by the builder.

Run it through `visuals bake globe`. Usage:
  python globe.py INPUT_DIR globe-base.json OUT.bin

INPUT_DIR holds (all pinned in visual.json `inputs`):
  ne_10m_coastline.geojson, ne_50m_coastline.geojson   Natural Earth v5.1.2 (public domain)
  ne_10m_land.geojson, ne_50m_land.geojson
  ne_10m_lakes.geojson
  ne_10m_admin_0_countries.geojson                     only Lithuania's polygons are read
  ETOPO5.DAT                                           NOAA NGDC, 5-minute relief (public domain)
globe-base.json gives the institutes (Innoday's list of 21 Oct 2026, as 1.0.0 had them).

What it writes (one file, little-endian):
  'GLBE', u32 n (the header's bytes), the header as JSON padded with spaces to a multiple of 4,
  then `count` records of 8 bytes:  i16 lon*100, i16 lat*100, u8 kind + 8*w, u8 a, u8 b, u8 rank
  w (0-31): the grain's spacing to its neighbours of the same kind in units of 0.015 degrees, so the builder can
  give sparse and dense stretches the same light.
  kind 0 coast            a: 1 in a detail box (1:10m), 0 elsewhere (1:50m)
       1 land             a: elevation, 255*sqrt(m/5500);  b: hillshade, 255*shade (light from the north-west)
       2 graticule        every 15 degrees, over the sea only
       5 Lithuania's ring (its mainland's, and that of its part of the Curonian Spit)
       6 land in Lithuania (a, b as land)
       7 lake shore (and a lake's islands' shores)
  rank: a grain's place in its thinning order. Grains with rank < 64 are an even quarter of their kind,
  rank < 128 an even half (a line: every 4th and every 2nd grain along it; the land: the points of a wider
  Poisson-disc pass), so a lower tier draws fewer grains without holes.

Why: 1.0.0 scattered grains at random along each coast segment and jittered the land's points in the
browser, so lines clumped and the land was a haze. Here a line's grains are evenly spaced along it, the
land's are a Poisson-disc set (no two closer than the local spacing; finer over Eurasia, finer still over Europe, finest in
Lithuania) and each carries its height and its slope's shade, so mountains read. Seeded (numpy RandomState 7).
"""
import json, math, struct, sys
import numpy as np
from matplotlib.path import Path
from scipy.spatial import cKDTree

ne, src, out = sys.argv[1], sys.argv[2], sys.argv[3]

# ---- parameters -------------------------------------------------------------------------------
DETAIL = [(-26.0, 34.0, 50.0, 72.0),      # Europe (slide 6's view): 1:10m coasts
          (127.0, 30.0, 147.0, 46.5)]     # Japan (the end of the Penta-Charm arc)
TOL_DETAIL = 0.010                         # Douglas-Peucker tolerance in a detail box, degrees
SP_DETAIL = 0.065                          # a coast grain every … degrees of arc in a detail box
SP_WORLD = 0.130                           # … elsewhere
MIN_RING = 0.10                            # a closed line shorter than this (degrees) is left out: skerries
R_EU, R_ASIA, R_WORLD, R_LT = 0.155, 0.28, 0.42, 0.085   # the land's Poisson-disc spacing: Europe, Eurasia, the world, Lithuania
ASIA = (-15.0, 18.0, 150.0, 78.0)          # Eurasia (slide 9's view, Vilnius to Japan)
FEATHER, FEATHER_ASIA = 16.0, 12.0         # degrees over which a zone's spacing widens to the world's
CAND = 5.0                                 # candidates per kept land point
LT_SP = 0.022                              # Lithuania's ring: a grain every … degrees
LT_TOL = 0.004
GRAT_STEP = 15                             # the graticule's lines, degrees
GRAT_SP = 0.45                             # … a grain every … degrees along them
LAKE_MIN_DEG2 = 0.100                      # lakes smaller than this (square degrees, cos-weighted) are left out in a detail box
LAKE_WORLD_RANK = 1                        # outside: Natural Earth scalerank <= this
SEED = 7
rs = np.random.RandomState(SEED)
D2R = math.pi / 180


def in_box(x, y, b):
    return b[0] <= x <= b[2] and b[1] <= y <= b[3]


def in_detail(p):
    return any(in_box(p[0], p[1], b) for b in DETAIL)


def dp(pts, tol):
    """Douglas-Peucker on [lon, lat] (lon scaled by cos lat at the segment)."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x0, y0), (x1, y1) = pts[a], pts[b]
        c = math.cos(math.radians((y0 + y1) / 2))
        dx, dy = (x1 - x0) * c, y1 - y0
        L = math.hypot(dx, dy)
        best, bi = -1, -1
        for i in range(a + 1, b):
            px, py = (pts[i][0] - x0) * c, pts[i][1] - y0
            d = abs(dx * py - dy * px) / L if L > 0 else math.hypot(px, py)
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


def runs(line, test):
    """Split a line into runs where test(point) holds; a run ends on the first point outside (no gap at a seam)."""
    out_, run, inside = [], [], None
    for p in line:
        e = test(p)
        if inside is None or e == inside:
            run.append(p); inside = e
        else:
            run.append(p)
            if inside and len(run) >= 2:
                out_.append(run)
            run, inside = [p], e
    if inside and len(run) >= 2:
        out_.append(run)
    return out_


def length(line):
    t = 0.0
    for (x0, y0), (x1, y1) in zip(line, line[1:]):
        t += math.hypot((x1 - x0) * math.cos(math.radians((y0 + y1) / 2)), y1 - y0)
    return t


BITREV = [int('{:08b}'.format(i)[::-1], 2) for i in range(256)]
W_UNIT = 0.015
records = []   # (lon, lat, kind, a, b, rank, spacing in degrees)


def along(line, sp, kind, a=0, b=0, closed_min=0.0):
    """Grains evenly spaced along a line (arc length in degrees), a little jitter along it, none across."""
    L = length(line)
    closed = line[0] == line[-1]
    if L <= 0 or (closed and L < closed_min):
        return 0
    n = max(1, int(round(L / sp)))
    step = L / n
    j = rs.uniform(-0.18, 0.18, n)
    targets = [(k + 0.5 + j[k]) * step for k in range(n)]
    k, s = 0, 0.0
    off = int(rs.randint(0, 256))
    for (x0, y0), (x1, y1) in zip(line, line[1:]):
        seg = math.hypot((x1 - x0) * math.cos(math.radians((y0 + y1) / 2)), y1 - y0)
        while k < n and targets[k] <= s + seg:
            t = (targets[k] - s) / seg if seg > 0 else 0.0
            records.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, kind, a, b, BITREV[(k + off) % 256], step))
            k += 1
        s += seg
    return n


def features(name):
    return json.load(open(f'{ne}/{name}'))['features']


def lines_of(g):
    t = g['type']
    if t == 'LineString':
        return [g['coordinates']]
    if t == 'MultiLineString':
        return g['coordinates']
    if t == 'Polygon':
        return g['coordinates']
    if t == 'MultiPolygon':
        return [r for p in g['coordinates'] for r in p]
    return []


def polys_of(g):
    return [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []


# ---- coasts -----------------------------------------------------------------------------------
n_coast = [0, 0]
for f in features('ne_10m_coastline.geojson'):
    for l in lines_of(f['geometry']):
        l = [tuple(p[:2]) for p in l]
        for run in runs(l, in_detail):
            n_coast[0] += along(dp(run, TOL_DETAIL), SP_DETAIL, 0, a=1, closed_min=MIN_RING)
for f in features('ne_50m_coastline.geojson'):
    for l in lines_of(f['geometry']):
        l = [tuple(p[:2]) for p in l]
        for run in runs(l, lambda p: not in_detail(p)):
            n_coast[1] += along(run, SP_WORLD, 0, a=0, closed_min=MIN_RING)

# ---- lakes: shores drawn, and no land grain inside ---------------------------------------------
lake_paths = []
n_lake = 0
for f in features('ne_10m_lakes.geojson'):
    pr = f['properties']
    for poly in polys_of(f['geometry']):
        ring = [tuple(p[:2]) for p in poly[0]]
        a = np.array(ring)
        cy = math.cos(math.radians(float(a[:, 1].mean())))
        area = 0.5 * abs(math.fsum(a[:-1, 0] * a[1:, 1] - a[1:, 0] * a[:-1, 1])) * cy   # fsum: the same on every CPU
        cx, cyy = float(a[:, 0].mean()), float(a[:, 1].mean())
        det = in_detail((cx, cyy))
        if (det and area >= LAKE_MIN_DEG2) or (not det and (pr.get('scalerank') if pr.get('scalerank') is not None else 9) <= LAKE_WORLD_RANK and area >= 0.15):
            # its islands are land: their grains stay, and their shores are drawn too
            holes = [[tuple(q[:2]) for q in h] for h in poly[1:]]
            lake_paths.append((Path(a), a[:, 0].min(), a[:, 0].max(), a[:, 1].min(), a[:, 1].max(), [Path(np.array(h)) for h in holes]))
            for line in [ring] + holes:
                n_lake += along(dp(line, TOL_DETAIL if det else 0.03), SP_DETAIL * 1.3 if det else SP_WORLD * 1.3, 7, a=1 if det else 0, closed_min=MIN_RING)

# ---- Lithuania ---------------------------------------------------------------------------------
lt_polys = []
for f in features('ne_10m_admin_0_countries.geojson'):
    if f['properties'].get('ADM0_A3') == 'LTU':
        lt_polys = polys_of(f['geometry'])
assert lt_polys, 'Lithuania not found'
lt_polys.sort(key=lambda p: -len(p[0]))
lt_rings = [[tuple(p[:2]) for p in poly[0]] for poly in lt_polys]   # the mainland, and its part of the Curonian Spit
lt_paths = [Path(np.array(r)) for r in lt_rings]
lt_all = [p for r in lt_rings for p in r]
lt_box = (min(p[0] for p in lt_all), min(p[1] for p in lt_all), max(p[0] for p in lt_all), max(p[1] for p in lt_all))
n_lt_ring = sum(along(dp(r, LT_TOL), LT_SP, 5) for r in lt_rings)

# ---- relief ------------------------------------------------------------------------------------
# ETOPO5: 2160 rows from 90N, 4320 columns from 0E eastward, big-endian int16 metres, a value a 5' cell corner
topo = np.fromfile(f'{ne}/ETOPO5.DAT', dtype='>i2').astype(np.float32).reshape(2160, 4320)
sm = topo.copy()
for ax in (0, 1):   # a 3x3 box: the grid's noise out of the slopes
    sm = (np.roll(sm, 1, ax) + sm + np.roll(sm, -1, ax)) / 3.0
sm[0], sm[-1] = topo[0], topo[-1]
lat_rows = 90.0 - np.arange(2160) / 12.0
cell = 111195.0 / 12.0
dzdx = (np.roll(sm, -1, 1) - np.roll(sm, 1, 1)) / (2 * cell * np.maximum(0.05, np.cos(lat_rows * D2R))[:, None])   # eastward
dzdy = np.zeros_like(sm); dzdy[1:-1] = (sm[:-2] - sm[2:]) / (2 * cell)                                               # northward
VE = 9.0   # the slopes' exaggeration
az, alt = 315 * D2R, 45 * D2R   # the map-maker's light: from the north-west, half way up
lx, ly, lz = math.sin(az) * math.cos(alt), math.cos(az) * math.cos(alt), math.sin(alt)
nx, ny = -VE * dzdx, -VE * dzdy
shade = (nx * lx + ny * ly + lz) / np.sqrt(nx * nx + ny * ny + 1.0)
shade = np.clip(shade, 0.0, 1.0)


def sample(grid, lon, lat):
    """Bilinear in the 5' grid."""
    r = np.clip((90.0 - lat) * 12.0, 0, 2159 - 1e-6)
    c = (lon % 360.0) * 12.0
    r0 = np.floor(r).astype(int); c0 = np.floor(c).astype(int) % 4320
    fr = r - r0; fc = c - np.floor(c)
    c1 = (c0 + 1) % 4320; r1 = np.minimum(r0 + 1, 2159)
    return (grid[r0, c0] * (1 - fr) * (1 - fc) + grid[r0, c1] * (1 - fr) * fc + grid[r1, c0] * fr * (1 - fc) + grid[r1, c1] * fr * fc)


# ---- land: a Poisson-disc set, finer over Eurasia and Europe, finest in Lithuania ----------------------------
def spacing(lon, lat):
    """The land's spacing in degrees at each point."""
    r = np.full(np.shape(lon), R_WORLD)
    for b, r0, feather in ((ASIA, R_ASIA, FEATHER_ASIA), (DETAIL[0], R_EU, FEATHER)):
        dx = np.maximum(0, np.maximum(b[0] - lon, lon - b[2])) * np.cos(lat * D2R)
        dy = np.maximum(0, np.maximum(b[1] - lat, lat - b[3]))
        w = np.clip(np.hypot(dx, dy) / feather, 0, 1); w = w * w * (3 - 2 * w)
        r = np.minimum(r, r0 + (R_WORLD - r0) * w)
    return r


def on_polys(lon, lat, geojson):
    """Which points fall on the file's polygons (outer rings less their holes)."""
    on = np.zeros(len(lon), bool)
    pts = np.column_stack([lon, lat])
    for f in features(geojson):
        for poly in polys_of(f['geometry']):
            ring = np.array(poly[0])[:, :2]
            m = (~on) & (lon >= ring[:, 0].min()) & (lon <= ring[:, 0].max()) & (lat >= ring[:, 1].min()) & (lat <= ring[:, 1].max())
            if not m.any():
                continue
            idx = np.where(m)[0]
            inside = Path(ring).contains_points(pts[idx])
            for hole in poly[1:]:
                h = np.array(hole)[:, :2]
                if inside.any():
                    inside &= ~Path(h).contains_points(pts[idx])
            on[idx[inside]] = True
    return on


# candidates: uniform on the sphere, thinned to CAND per kept point at the local spacing
dens_max = 0.70 / (R_EU * R_EU) * CAND                 # candidates per square degree where the spacing is finest (bar Lithuania)
M = int(41252.96 * dens_max)
z = rs.uniform(-1, 1, M); ph = rs.uniform(-180, 180, M)
c_lat = np.degrees(np.arcsin(z)); c_lon = ph
keep = rs.uniform(0, 1, M) < (R_EU / spacing(c_lon, c_lat)) ** 2
c_lon, c_lat = c_lon[keep], c_lat[keep]
# Lithuania's own, finer: more candidates in its box
ML = int((lt_box[2] - lt_box[0]) * (lt_box[3] - lt_box[1]) * 0.70 / (R_LT * R_LT) * CAND)
c_lon = np.concatenate([c_lon, rs.uniform(lt_box[0], lt_box[2], ML)])
c_lat = np.concatenate([c_lat, rs.uniform(lt_box[1], lt_box[3], ML)])
# the deep sea out before the polygons' test (ETOPO5 is coarse: only what is surely water)
deep = sample(topo, c_lon, c_lat) < -400
c_lon, c_lat = c_lon[~deep], c_lat[~deep]
det = np.zeros(len(c_lon), bool)
for b in DETAIL:
    det |= (c_lon >= b[0]) & (c_lon <= b[2]) & (c_lat >= b[1]) & (c_lat <= b[3])
land = np.zeros(len(c_lon), bool)
land[det] = on_polys(c_lon[det], c_lat[det], 'ne_10m_land.geojson')
land[~det] = on_polys(c_lon[~det], c_lat[~det], 'ne_50m_land.geojson')
pts2 = np.column_stack([c_lon, c_lat])
for p, x0, x1, y0, y1, holes in lake_paths:
    m = land & (c_lon >= x0) & (c_lon <= x1) & (c_lat >= y0) & (c_lat <= y1)
    if m.any():
        idx = np.where(m)[0]
        wet = p.contains_points(pts2[idx])
        for h in holes:
            if wet.any():
                wet &= ~h.contains_points(pts2[idx])
        land[idx[wet]] = False
c_lon, c_lat = c_lon[land], c_lat[land]
in_lt = np.zeros(len(c_lon), bool)
m = (c_lon >= lt_box[0]) & (c_lon <= lt_box[2]) & (c_lat >= lt_box[1]) & (c_lat <= lt_box[3])
idx = np.where(m)[0]
for lt_path in lt_paths:
    in_lt[idx[lt_path.contains_points(np.column_stack([c_lon[idx], c_lat[idx]]))]] = True
r_deg = spacing(c_lon, c_lat)
r_deg[in_lt] = R_LT
xyz = np.column_stack([np.cos(c_lat * D2R) * np.sin(c_lon * D2R), np.sin(c_lat * D2R), np.cos(c_lat * D2R) * np.cos(c_lon * D2R)])
tree = cKDTree(xyz)
order = rs.permutation(len(xyz))
chord = 2 * np.sin(r_deg * D2R / 2)
accepted = np.zeros(len(xyz), bool)
rank = np.zeros(len(xyz), np.uint8)
# three passes, each a Poisson-disc fill at a tighter spacing over what the earlier ones kept:
# the first is an even quarter of the land (rank 0-63), the first two an even half (0-127)
for factor, lo in ((2.0, 0), (math.sqrt(2.0), 64), (1.0, 128)):
    alive = ~accepted
    acc = np.where(accepted)[0]
    for i in acc:
        for jn in tree.query_ball_point(xyz[i], chord[i] * factor):
            alive[jn] = False
    for i in order:
        if not alive[i]:
            continue
        accepted[i] = True
        for jn in tree.query_ball_point(xyz[i], chord[i] * factor):
            alive[jn] = False
        rank[i] = lo + int(rs.randint(0, 64))
sel = np.where(accepted)[0]
elev = np.maximum(0.0, sample(topo, c_lon[sel], c_lat[sel]))
sh = sample(shade, c_lon[sel], c_lat[sel])
ea = np.clip(np.round(255 * np.sqrt(elev / 5500.0)), 0, 255).astype(int)
sb = np.clip(np.round(255 * sh), 0, 255).astype(int)
for k, i in enumerate(sel):
    records.append((float(c_lon[i]), float(c_lat[i]), 6 if in_lt[i] else 1, int(ea[k]), int(sb[k]), int(rank[i]), float(r_deg[i])))
n_land, n_lt_land = int((~in_lt[sel]).sum()), int(in_lt[sel].sum())

# ---- the graticule, over the sea ------------------------------------------------------------------
g_lon, g_lat = [], []
for lon in range(-180, 180, GRAT_STEP):
    la = np.arange(-80 + GRAT_SP / 2, 80, GRAT_SP)
    g_lon.append(np.full(len(la), float(lon))); g_lat.append(la)
for lat in range(-75, 76, GRAT_STEP):
    step = GRAT_SP / max(0.2, math.cos(lat * D2R))
    lo = np.arange(-180 + step / 2, 180, step)
    g_lon.append(lo); g_lat.append(np.full(len(lo), float(lat)))
g_lon, g_lat = np.concatenate(g_lon), np.concatenate(g_lat)
gd = np.zeros(len(g_lon), bool)
for b in DETAIL:
    gd |= (g_lon >= b[0]) & (g_lon <= b[2]) & (g_lat >= b[1]) & (g_lat <= b[3])
sea = np.ones(len(g_lon), bool)
sea[gd] = ~on_polys(g_lon[gd], g_lat[gd], 'ne_10m_land.geojson')
sea[~gd] = ~on_polys(g_lon[~gd], g_lat[~gd], 'ne_50m_land.geojson')
gk = 0
for x, y in zip(g_lon[sea], g_lat[sea]):
    records.append((float(x), float(y), 2, 0, 0, BITREV[gk % 256], GRAT_SP)); gk += 1
n_grat = gk

# ---- write ----------------------------------------------------------------------------------------
old = json.load(open(src))
inst = [{k: p[k] for k in ('p', 'n', 'c', 'i', 'v') if k in p} for p in old['inst']]
counts = {'coast': n_coast[0] + n_coast[1], 'coast_detail': n_coast[0], 'land': n_land, 'lithuania_land': n_lt_land,
          'lithuania_ring': n_lt_ring, 'lakes': n_lake, 'graticule': n_grat}
header = {
    'format': 2,
    'about': 'globe 2.0.0 (slidev-addon-visuals, globe/bake/globe.py): grains placed by the bake. Coasts: Natural Earth 1:10m in the detail boxes '
             '(simplified to %g deg, a grain every %g deg), 1:50m elsewhere (every %g deg). Land: a Poisson-disc set on Natural Earth land '
             '(1:10m in the boxes, 1:50m elsewhere, lakes out), %g deg apart over Europe, %g over Eurasia, %g elsewhere, %g in Lithuania; each with its height and '
             'hillshade from NOAA ETOPO5. Lithuania: Natural Earth 1:10m admin 0. All public domain. Institutes: see `inst_about`.'
             % (TOL_DETAIL, SP_DETAIL, SP_WORLD, R_EU, R_ASIA, R_WORLD, R_LT),
    'inst_about': old['about'][old['about'].index('inst:'):],
    'record': ['i16 lon*100', 'i16 lat*100', 'u8 kind + 8*w (w: spacing / %g deg)' % W_UNIT, 'u8 a', 'u8 b', 'u8 rank'],
    'kinds': {'0': 'coast (a: 1 detail box)', '1': 'land (a: 255*sqrt(m/5500), b: 255*hillshade)', '2': 'graticule over the sea',
              '5': "Lithuania's ring", '6': 'land in Lithuania', '7': 'lake shore'},
    'detail': DETAIL,
    'count': len(records),
    'counts': counts,
    'inst': inst,
    'institutes': old['count'],
}
hj = json.dumps(header, separators=(',', ':'), ensure_ascii=True).encode()
hj += b' ' * (-len(hj) % 4)
rec = np.zeros(len(records), dtype=[('lon', '<i2'), ('lat', '<i2'), ('kind', 'u1'), ('a', 'u1'), ('b', 'u1'), ('rank', 'u1')])
rec['lon'] = [int(round(max(-180.0, min(180.0, r[0])) * 100)) for r in records]
rec['lat'] = [int(round(max(-90.0, min(90.0, r[1])) * 100)) for r in records]
rec['kind'] = [r[2] + 8 * max(1, min(31, int(round(r[6] / W_UNIT)))) for r in records]
rec['a'] = [r[3] for r in records]
rec['b'] = [r[4] for r in records]
rec['rank'] = [r[5] for r in records]
with open(out, 'wb') as fh:
    fh.write(b'GLBE'); fh.write(struct.pack('<I', len(hj))); fh.write(hj); fh.write(rec.tobytes())
print('globe 2.0.0:', len(records), 'grains', counts)
