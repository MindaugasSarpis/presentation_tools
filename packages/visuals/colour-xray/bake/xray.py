# colour-xray's pictures: what a detector under the hand records, computed from the model's own meshes.
#   python3 -I bake/xray.py            (from the unit's folder; numpy and Pillow, the versions in PINNED)
# Reads lib/hand.mesh (skin, bones; bake/hand.py) and lib/hand.json (landmarks), data/nist-xcom.csv (NIST). Writes
# lib/vessels.json (the drawn arteries, which world.mjs draws as tubes), lib/img-*.png and lib/xray.json.
#
# The physics, step by step (facts.md, "How the pictures are computed"):
#  1. Path lengths. Straight down through the hand onto the detector (a parallel beam: the tube is far away compared
#     with the hand's thickness), for each pixel the length through skin, bone and the contrast-filled vessels.
#  2. The tube's photons: a smooth bremsstrahlung spectrum at 120 kV (Kramers' rule, photons per keV proportional to
#     (120 - E) / E) through 2.5 mm of aluminium, 1 keV steps from 15 to 119.5 keV. No tungsten lines. This model's.
#  3. What gets through: exp(-sum of mu x length) at each energy, with NIST's mass attenuation coefficients (log-log
#     between rows): soft tissue (ICRU-44, 1.06 g/cm3); bone drawn as one material, half cortical bone (ICRU-44,
#     1.92 g/cm3) and half soft tissue (the marrow), by volume; blood with 10 mg/mL of iodine (soft tissue + iodine).
#  4. Counting, with Poisson noise (seeded): an open pixel receives N0 photons above 20 keV.
#     - an energy-integrating detector adds up the energy that arrives: one grey number a pixel;
#     - a photon-counting detector sorts them by energy into four ranges (thresholds 20, 33, 50, 70 keV).
#  5. Telling materials apart: in each pixel, the three lengths (soft tissue, bone, iodine) that best explain the four
#     counts (Poisson likelihood, Gauss-Newton from a start of zero; the same spectrum as step 2 is known to it).
#  6. Pictures: the grey one and each range shown as -ln(transmission), on one common scale (white: much taken
#     away); the three material maps; a colour picture from them with colours chosen for this model.
import json, struct, sys, hashlib
import numpy as np
from PIL import Image
import PIL

PINNED = f'numpy {np.__version__}, Pillow {PIL.__version__}'
SEED = 1973
N0 = 100000                    # photons above 20 keV a pixel of the open beam (this model's)
PX = 1.0                       # mm a pixel of the pictures (this model's; Medipix3's pixels are 0.055 or 0.11 mm)
X0, X1, Z0, Z1 = -75.0, 185.0, -114.0, 64.0     # the pictured area, mm (the hand's frame: bake/hand.py)
KV, AL_MM = 120.0, 2.5
THR = [20.0, 33.0, 50.0, 70.0, KV]
IODINE_MG_ML = 10.0
BONE_CORTICAL_FRACTION = 0.5

def nist():
    out = {}
    for line in open('data/nist-xcom.csv'):
        if line.startswith('#') or line.startswith('material') or not line.strip(): continue
        m, e, edge, mu = line.split(',')[:4]
        out.setdefault(m, []).append((float(e), float(mu)))
    return out
def mu_rho(rows, E):
    """log-log between NIST's rows; at an edge's energy the value above it (as world.mjs's muRho)."""
    E = np.atleast_1d(E).astype(np.float64); out = np.empty_like(E)
    for j, e in enumerate(E):
        v = rows[-1][1]
        for i in range(len(rows) - 1):
            (e0, m0), (e1, m1) = rows[i], rows[i + 1]
            if e1 == e0: continue
            if e0 <= e < e1: v = np.exp(np.log(m0) + (np.log(m1) - np.log(m0)) * (np.log(e) - np.log(e0)) / (np.log(e1) - np.log(e0))); break
        out[j] = v
    return out

def read_mesh(path):
    b = open(path, 'rb').read(); assert b[:4] == b'MESH'
    hl = struct.unpack('<I', b[4:8])[0]; head = json.loads(b[8:8 + hl]); o = 8 + hl; parts = {}
    for p in head['parts']:
        P = np.frombuffer(b, '<f4', p['vertices'] * 3, o).reshape(-1, 3).astype(np.float64); o += p['vertices'] * 12
        I = np.frombuffer(b, '<u2', p['triangles'] * 3, o).reshape(-1, 3).astype(np.int64); o += p['triangles'] * 6
        if p.get('ao'): o += p['vertices']
        o += (-o) % 4
        parts[p['name']] = (P, I)
    return head, parts

# the rays pass a few micrometres off the pixel centres, so that none meets a mesh edge or vertex exactly (positions are
# on a 1/100 mm grid); a ray through an edge would count both faces and leave a one-pixel dot
GX = np.arange(X0 + PX / 2, X1, PX) + 0.00317; GZ = np.arange(Z0 + PX / 2, Z1, PX) + 0.00529
NX, NZ = len(GX), len(GZ)

def thickness(P, I):
    """Length of the vertical ray through a closed mesh at each pixel centre, and the lowest and highest y it meets."""
    up = np.zeros((NZ, NX)); down = np.zeros((NZ, NX)); lo = np.full((NZ, NX), np.inf); hi = np.full((NZ, NX), -np.inf)
    A, B, Cc = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]
    ny = (B[:, 2] - A[:, 2]) * (Cc[:, 0] - A[:, 0]) - (B[:, 0] - A[:, 0]) * (Cc[:, 2] - A[:, 2])   # y of the normal (x-z area, signed)
    for t in range(len(I)):
        a, b, c = A[t], B[t], Cc[t]
        if ny[t] == 0: continue
        i0 = max(0, int(np.ceil((min(a[0], b[0], c[0]) - X0) / PX - 0.5)) - 1); i1 = min(NX - 1, int(np.floor((max(a[0], b[0], c[0]) - X0) / PX - 0.5)) + 1)
        k0 = max(0, int(np.ceil((min(a[2], b[2], c[2]) - Z0) / PX - 0.5)) - 1); k1 = min(NZ - 1, int(np.floor((max(a[2], b[2], c[2]) - Z0) / PX - 0.5)) + 1)
        if i1 < i0 or k1 < k0: continue
        xs, zs = np.meshgrid(GX[i0:i1 + 1], GZ[k0:k1 + 1])
        d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
        w1 = ((xs - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (zs - a[2])) / d
        w2 = ((b[0] - a[0]) * (zs - a[2]) - (xs - a[0]) * (b[2] - a[2])) / d
        w0 = 1 - w1 - w2
        inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        if not inside.any(): continue
        y = w0 * a[1] + w1 * b[1] + w2 * c[1]
        sub = (slice(k0, k1 + 1), slice(i0, i1 + 1))
        # the normal's y has the sign of -ny for counter-clockwise faces seen from outside: an upper face (enter) or a lower one (leave)
        if ny[t] < 0: up[sub] += np.where(inside, y, 0)
        else: down[sub] += np.where(inside, y, 0)
        lo[sub] = np.where(inside, np.minimum(lo[sub], y), lo[sub]); hi[sub] = np.where(inside, np.maximum(hi[sub], y), hi[sub])
    L = up - down
    if np.median(L[L != 0]) < 0: L = -L
    return np.clip(L, 0, None), lo, hi

def tube_length(paths):
    """Length of the vertical ray through round tubes along polylines: [(pts (n,3), radius)]; the chord at each pixel."""
    L = np.zeros((NZ, NX)); xs, zs = np.meshgrid(GX, GZ)
    for pts, r in paths:
        pts = np.asarray(pts, float)
        for a, b in zip(pts[:-1], pts[1:]):
            ab = b[[0, 2]] - a[[0, 2]]; l2 = ab @ ab
            u = np.clip(((xs - a[0]) * ab[0] + (zs - a[2]) * ab[1]) / l2, 0, 1)
            dx = xs - (a[0] + u * ab[0]); dz = zs - (a[2] + u * ab[1]); d2 = dx * dx + dz * dz
            # a tube seen from above: chord 2 sqrt(r^2 - d^2) across, stretched by the segment's slope
            slope = np.sqrt(1 + ((b[1] - a[1]) ** 2) / max(l2, 1e-9))
            L = np.maximum(L, np.where(d2 < r * r, 2 * np.sqrt(np.clip(r * r - d2, 0, None)) * slope, 0))
    return L

def vessels(lm, lo, hi):
    """The arteries drawn in this model: an approximation of the radial and ulnar arteries, the superficial palmar arch
    and the digital arteries, routed from the landmarks of lib/hand.json and kept inside the hand (a third of the way
    up from the palm). Diameters approximate (this model's): 2.4 mm at the wrist, 1.8 the arch, 1.4 the common digital,
    1.2 the proper digital arteries."""
    def at(x, z, frac=0.3):
        i = int(np.clip(round((x - X0) / PX - 0.5), 0, NX - 1)); k = int(np.clip(round((z - Z0) / PX - 0.5), 0, NZ - 1))
        a, b = lo[k, i], hi[k, i]
        if not np.isfinite(a): return None
        return [float(x), float(a + frac * (b - a)), float(z)]
    def route(xz, frac=0.3, step=2.0):
        xz = np.asarray(xz, float); out = []
        for p, q in zip(xz[:-1], xz[1:]):
            n = max(1, int(np.ceil(np.hypot(*(q - p)) / step)))
            for s in range(n):
                v = at(*(p + (q - p) * s / n), frac)
                if v: out.append(v)
        v = at(*xz[-1], frac)
        if v: out.append(v)
        return out
    F = lm['digits']
    xz = lambda v: np.array(v, float)[[0, 2]]
    wrist = xz(lm['wrist']['centre'])
    th = 1 if lm['thumb'] == '+z' else -1
    base = {f: xz(F[f]['centreline'][0]) for f in F}
    mcp = {f: xz(F[f]['joints']['mcp']) for f in F}
    x_arch = 0.5 * (base['middle'][0] + mcp['middle'][0])            # the superficial arch: about mid-palm
    paths = []
    # ulnar artery (little finger's side) up the forearm into the superficial arch; radial artery (thumb's side)
    xa = wrist[0] - 60
    zu = wrist[1] - th * 14; zr = wrist[1] + th * 14
    arch = [[xa, zu], [wrist[0], zu], [x_arch - 14, zu + th * 4]]
    across = [[x_arch, base['little'][1] * 0.6 + base['ring'][1] * 0.4], [x_arch + 4, base['ring'][1] * 0.5 + base['middle'][1] * 0.5],
              [x_arch + 3, base['middle'][1] * 0.5 + base['index'][1] * 0.5], [x_arch - 4, base['index'][1] + th * 6]]
    paths.append((route(arch + across), 1.2))
    paths.append((route([[xa, zr], [wrist[0], zr], [wrist[0] + 18, zr - th * 2], [mcp['thumb'][0], mcp['thumb'][1] - th * 5]]), 1.2))
    # common digital arteries from the arch to the webs, proper digital arteries along both sides of each finger
    order = ['index', 'middle', 'ring', 'little']
    for f0, f1 in zip(order[:-1], order[1:]):
        web = (mcp[f0] + mcp[f1]) / 2
        zc = (base[f0][1] + base[f1][1]) / 2
        paths.append((route([[x_arch + 2, zc], [web[0] + 6, web[1]]]), 0.7))
    for f in order + ['thumb']:
        C = np.array(F[f]['centreline'], float)[2:, [0, 2]]            # from the MCP joint to the tip
        for side in (-1, 1):
            d = np.diff(C, axis=0); d = np.vstack([d, d[-1:]]); n = np.stack([-d[:, 1], d[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
            off = C + side * n * 3.2
            paths.append((route(off.tolist(), 0.25), 0.6))
    return [(p, r) for p, r in paths if len(p) >= 2]

def main():
    head, parts = read_mesh('lib/hand.mesh')
    lm = json.load(open('lib/hand.json'))
    skin = thickness(*parts['skin'])
    bone = np.zeros((NZ, NX))
    for k in parts:
        if k != 'skin': bone += thickness(*parts[k])[0]
    Lskin, lo, hi = skin
    vs = vessels(lm, lo, hi)
    Lv = tube_length([(p, r) for p, r in vs])
    Lv = np.minimum(Lv, np.clip(Lskin - bone, 0, None))
    Lsoft = np.clip(Lskin - bone - Lv, 0, None)
    # materials in cm (NIST's units)
    T = nist()
    E = np.arange(15.5, KV, 1.0)
    mt = mu_rho(T['soft_tissue_icru44'], E) * 1.06
    mb = BONE_CORTICAL_FRACTION * mu_rho(T['bone_cortical_icru44'], E) * 1.92 + (1 - BONE_CORTICAL_FRACTION) * mt
    mi = mu_rho(T['iodine'], E) * IODINE_MG_ML / 1000           # per cm of blood with iodine, on top of the blood's own
    mal = mu_rho(T['aluminium'], E) * 2.699
    S = (KV - E) / E * np.exp(-mal * AL_MM / 10)
    S *= N0 / S[E >= 20].sum()
    S[E < 20] *= 1.0                                              # photons under 20 keV arrive but are not counted
    # expected counts at each energy: (NZ, NX, nE)
    att = (Lsoft[..., None] * mt + bone[..., None] * mb + Lv[..., None] * (mt + mi)) / 10
    lam = S * np.exp(-att)
    rs = np.random.RandomState(SEED)
    N = rs.poisson(lam).astype(np.float64)
    # energy-integrating: the energy of every photon that arrives (no threshold), against the open beam's
    grey = -np.log(np.clip((N * E).sum(-1), 1, None) / (S * E).sum())
    bins = [(E >= THR[k]) & (E < THR[k + 1]) for k in range(4)]
    C = np.stack([N[..., b].sum(-1) for b in bins], -1)
    C0 = np.array([S[b].sum() for b in bins])
    binimg = -np.log(np.clip(C, 0.5, None) / C0)
    # the fit: lengths (cm) of soft tissue, bone, iodine-blood that best explain the four counts
    Mu = np.stack([mt, mb, mi], 1)                                # (nE, 3) per cm
    x = np.zeros((NZ, NX, 3))
    for it in range(12):
        ex = np.exp(-(x @ Mu.T))                                  # (NZ, NX, nE)
        lam_k = np.stack([(S * ex)[..., b].sum(-1) for b in bins], -1)
        J = -np.stack([np.einsum('...e,ef->...f', (S * ex)[..., b], Mu[b]) for b in bins], -2)   # (NZ, NX, 4, 3)
        W = 1 / np.clip(lam_k, 1, None)
        r = C - lam_k
        JtW = np.swapaxes(J, -1, -2) * W[..., None, :]
        H = JtW @ J + np.eye(3) * 1e-6
        g = (JtW @ r[..., None])[..., 0]
        x = np.clip(x + np.linalg.solve(H, g[..., None])[..., 0], -0.5, None)
    soft_m, bone_m, iod_m = x[..., 0] * 10, x[..., 1] * 10, x[..., 2] * 10      # mm
    # shown only inside the hand, as the maps themselves give it: where the soft-tissue map, averaged over 5 x 5
    # pixels, holds more than 3 mm; the iodine map, the noisiest, averaged over 3 x 3 pixels
    def box(a, r):
        p = np.pad(a, r, mode='edge'); out = np.zeros_like(a)
        for dz in range(2 * r + 1):
            for dx in range(2 * r + 1): out += p[dz:dz + a.shape[0], dx:dx + a.shape[1]]
        return out / (2 * r + 1) ** 2
    inside = box(soft_m + bone_m, 2) > 3.0
    soft_m, bone_m, iod_m = soft_m * inside, bone_m * inside, box(iod_m, 1) * inside
    # pictures (row 0 is the largest z, so that the picture reads as seen from above with +x to the right)
    def png(a, name, lo_v, hi_v, gamma=1.0):
        v = np.clip((a - lo_v) / (hi_v - lo_v), 0, 1) ** gamma
        Image.fromarray(np.round(v[::-1] * 255).astype(np.uint8), 'L').save(f'lib/{name}.png', optimize=False, compress_level=9)
    top = max(np.percentile(grey, 99.7), np.percentile(binimg, 99.7))
    png(grey, 'img-grey', 0, top, 0.8)
    for k in range(4): png(binimg[..., k], f'img-bin{k + 1}', 0, top, 0.8)
    png(soft_m, 'img-soft', 0, np.percentile(Lskin, 99.5))
    png(bone_m, 'img-bone', 0, np.percentile(bone[bone > 0], 99.5))
    png(iod_m, 'img-iodine', 0.7, 2.6)
    # the colour picture: each material's amount sets the strength of its colour (colours chosen for this model)
    col = {'soft': np.array([0.93, 0.50, 0.40]), 'bone': np.array([0.96, 0.94, 0.88]), 'iodine': np.array([1.0, 0.78, 0.20])}
    a_s = np.clip(soft_m / np.percentile(Lskin, 99.5), 0, 1) ** 0.9 * 0.55
    a_b = np.clip(bone_m / np.percentile(bone[bone > 0], 99.5), 0, 1) ** 0.8
    a_i = np.clip((iod_m - 0.7) / 1.6, 0, 1)
    rgb = a_s[..., None] * col['soft'] * (1 - a_b[..., None]) * (1 - a_i[..., None]) + a_b[..., None] * col['bone'] * (1 - a_i[..., None]) + a_i[..., None] * col['iodine']
    Image.fromarray(np.round(np.clip(rgb[::-1], 0, 1) * 255).astype(np.uint8), 'RGB').save('lib/img-colour.png', optimize=False, compress_level=9)
    json.dump({'vessels': [{'points': [[round(c, 2) for c in p] for p in pts], 'radius': r} for pts, r in vs]}, open('lib/vessels.json', 'w'), separators=(',', ':'))
    # the photons the explainer draws: a sample, their energies from the spectrum above 20 keV, each followed down its
    # vertical ray to the detector or to where it is absorbed (in which material: by its share of the attenuation)
    rp = np.random.RandomState(SEED + 1)
    keep = E >= 20; pe = S[keep] / S[keep].sum(); Ek = E[keep]
    photons = []
    while len(photons) < 90:
        x = rp.uniform(X0 + 10, X1 - 10); z = rp.uniform(Z0 + 10, Z1 - 10)
        i = int((x - X0) / PX); k = int((z - Z0) / PX); e = rp.choice(len(Ek), p=pe); En = float(Ek[e]); j = int(np.where(E == En)[0][0])
        parts_mu = np.array([Lsoft[k, i] * mt[j], bone[k, i] * mb[j], Lv[k, i] * (mt[j] + mi[j])]) / 10
        tot = parts_mu.sum()
        stop = 0.0
        if tot > 0 and rp.uniform() > np.exp(-tot):
            a, b = lo[k, i], hi[k, i]
            stop = float(a + rp.uniform(0.15, 0.85) * (b - a)) if np.isfinite(a) else 0.0
        photons.append([round(x, 1), round(z, 1), round(stop, 1), round(En, 1)])
    meta = {
        'pinned': PINNED, 'seed': SEED, 'pixel_mm': PX, 'area_mm': [X0, X1, Z0, Z1], 'size': [NX, NZ], 'n0_above_20keV': N0,
        'tube': {'kV': KV, 'aluminium_mm': AL_MM, 'spectrum': 'Kramers (120 - E) / E photons per keV, no characteristic lines'},
        'thresholds_keV': THR[:4], 'iodine_mg_per_mL': IODINE_MG_ML, 'bone_cortical_fraction': BONE_CORTICAL_FRACTION,
        'spectrum_keV': E.tolist(), 'spectrum_photons': [round(float(v), 3) for v in S],
        'open_counts_per_range': [round(float(v), 1) for v in C0],
        'max_mm': {'skin': round(float(Lskin.max()), 2), 'bone': round(float(bone.max()), 2), 'vessel': round(float(Lv.max()), 2)},
        'fit_mm_median_in_vessels': round(float(np.median(iod_m[Lv > 0.8])), 3) if (Lv > 0.8).any() else None,
        'grey_scale_top': round(float(top), 4), 'photons': photons,
        'files': {n: hashlib.sha256(open(f'lib/{n}.png', 'rb').read()).hexdigest() for n in ['img-grey', 'img-bin1', 'img-bin2', 'img-bin3', 'img-bin4', 'img-soft', 'img-bone', 'img-iodine', 'img-colour']},
    }
    json.dump(meta, open('lib/xray.json', 'w'), indent=1)
    print(json.dumps({k: v for k, v in meta.items() if k not in ('spectrum_keV', 'spectrum_photons', 'files', 'photons')}))

if __name__ == '__main__':
    main()
