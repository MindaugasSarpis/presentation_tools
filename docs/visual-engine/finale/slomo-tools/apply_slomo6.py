#!/usr/bin/env python3
"""apply_slomo6.py BASE_DECK OUT_DECK [--tc 18.16] [--ease 0.6 --pre 0.3 --rate 0.083333] [--after '[[2.2, 0.083333], [4.4, 0.35], [6.396, 1]]'] [--shift 4.06] [--step 0.3] [--poses FILE.json]
The close's slide (Užsikrauk karjerai, slide 16) for the LPPM take with the camera coming in on the
interaction point: the draw-back from the module to the whole detector, the push in as the bunches
run in, a slow arc round the crossing through the slow motion, the pull-back with the debris, and
from the old 26 s key on the deck's own path, `shift` s later (the world time the slow motion takes
less the 0.98875 s of the deck's own freeze, on a frame boundary).
The new stretch (5.5 s to the old 16.4 s pose) is written as keys every `step` s, sampled from the
control poses below with a monotone cubic (PCHIP) per pose parameter: the engine times a path
linearly between keys, so close keys carry the easing."""
import argparse, json, math, re
import numpy as np
from scipy.interpolate import PchipInterpolator
p = argparse.ArgumentParser()
p.add_argument('base'); p.add_argument('out')
p.add_argument('--tc', type=float, default=18.16)
p.add_argument('--ease', type=float, default=0.6); p.add_argument('--pre', type=float, default=0.3)
p.add_argument('--rate', type=float, default=1 / 12)
p.add_argument('--after', default='[[2.2, 0.083333], [4.4, 0.35], [6.396, 1]]')
p.add_argument('--shift', type=float, default=4.06); p.add_argument('--step', type=float, default=0.3)
p.add_argument('--poses', default=''); p.add_argument('--delay', type=float, default=13.86)
a = p.parse_args()
tc, D = a.tc, a.shift
# t (clip s; 'c+x' = x s after the crossing), target x y z, dist, yaw, pitch
POSES = [
    [2.0, 1009.54, -482.702, 0.96, 2.236, -90, -29.74],     # the deck's own: the flag on the cold box
    [5.5, 1009.6, -482, 0.8, 7, -80, 4],                    # the deck's own: out of the module's end
    [8.0, 1010.6, -481.75, 1.6, 14, -50, 4],                # (was 8.5 s)
    [10.8, 1012, -481.5, 2.5, 24, -18, 4],                  # the whole detector (was 12 s)
    [13.0, 1012, -481.5, 2.5, 24.5, -16, 4],                # held wide, drifting
    ['c-1.0', 1001.6, -480.2, 0.4, 10.5, -30, 5],           # in on the interaction point as the rate falls
    ['c+2.2', 1000.9, -480.0, 0.1, 8.0, -22, 5.5],          # the closest, as the 1/12 hold ends
    ['c+4.3', 1001.6, -480.1, 0.2, 9.0, -15, 5.5],          # the bloom on the first planes
    ['c+6.1', 1006, -480.8, 1.3, 17, -12.5, 4.5],           # back with the debris
    ['c+7.6', 1012, -481.5, 2.5, 25, -12, 4],               # the deck's own 16.4 s pose
    [26 + D, 1012, -481.5, 2.5, 28, 0, 5],                  # the deck's own 26 s key
    [33.8 + D, 1012, -481.5, 2.5, 31, 10, 6],               # the deck's own 33.8 s key
]
if a.poses: POSES = json.load(open(a.poses))
T = lambda v: tc + float(v[1:]) if isinstance(v, str) else float(v)
P = np.array([[T(r[0])] + r[1:] for r in POSES], float)
assert np.all(np.diff(P[:, 0]) > 0), P[:, 0]
f = PchipInterpolator(P[:, 0], P[:, 1:])
t_first, t_last = 5.5, P[-3, 0]   # dense from the 5.5 s key to the 16.4 s pose
ts = sorted(set([round(t_first + i * a.step, 3) for i in range(int((t_last - t_first) / a.step) + 1)] + [round(t, 3) for t in P[1:-2, 0]]))
ts = [t for i, t in enumerate(ts) if t <= t_last + 1e-9 and (i == 0 or t - ts[i - 1] > 0.05 or t in [round(x, 3) for x in P[:, 0]])]
# drop a sampled time within 0.1 s of a control time (keeps the keys evenly apart)
ctrl = [round(x, 3) for x in P[1:-2, 0]]
ts = [t for t in ts if t in ctrl or min(abs(t - c) for c in ctrl) > 0.1]
def line(t, v, note=''):
    return f'    - [{t:.3f}, {{ at: [{v[0]:.3f}, {v[1]:.3f}, {v[2]:.3f}], dist: {v[3]:.3f}, yaw: {v[4]:.3f}, pitch: {v[5]:.3f} }}]' + (f'   # {note}' if note else '')
dense = [line(t, f(t)) for t in ts]
src = open(a.base, encoding='utf-8').read()
i = src.index('    - [0, { at: [1009.54, -482.702, 0.96], dist: 2.236')
j = src.index('clicks: 1\n---', i)
old = src[i:j].split('\n')
head = [l for l in old if re.match(r'    - \[(0|2), ', l)]
tail = []
for l in old:
    m = re.match(r'    - \[([\d.]+), ', l)
    if m and float(m.group(1)) >= 26: tail.append(re.sub(r'^    - \[[\d.]+, ', f'    - [{float(m.group(1)) + D:.3f}, ', l))
comment = [l for l in old if l.strip().startswith('#')]
block = '\n'.join(head + ['    # the LPPM take (16 Dec): keys every %.1f s from the control poses in apply_slomo6.py; the crossing at %.2f s' % (a.step, tc)] + dense + tail[:5] + comment + tail[5:]) + '\n'
src = src[:i] + block + src[j:]
after = json.loads(a.after)
tag = f'<InsideLhcb det="detp" :land-y="-470" :delay="13.86" :fade-at="38.5" :sync-to="{{ src: \'starfire_finale\', at: 13.52 }}" />'
assert src.count(tag) == 1
src = src.replace(tag, tag[:-3].replace(':delay="13.86"', f':delay="{a.delay}"') + f' :slomo="{{ ease: {a.ease}, pre: {a.pre}, rate: {a.rate:.6f}, after: {json.dumps(after)} }}" />')
open(a.out, 'w', encoding='utf-8').write(src)
# what the camera does: where it stands, how fast it moves, how far from the flag, where the interaction point falls on screen
IP = np.array([1000.0, -480.0, 0.0]); FLAG = np.array([1009.54, -482.40, 0.96])
def cam(v):
    y, q = math.radians(v[4]), math.radians(v[5])
    tgt = np.array(v[:3]); pos = tgt + v[3] * np.array([math.sin(y) * math.cos(q), math.sin(q), math.cos(y) * math.cos(q)])
    return pos, tgt
def screen(pos, tgt, pt, fov=50, aspect=16 / 9):
    fwd = (tgt - pos) / np.linalg.norm(tgt - pos); right = np.cross(fwd, [0, 1, 0]); right /= np.linalg.norm(right); up = np.cross(right, fwd)
    d = pt - pos; z = d @ fwd; th = math.tan(math.radians(fov / 2))
    return (0.5 + 0.5 * (d @ right) / (z * th * aspect), 0.5 - 0.5 * (d @ up) / (z * th), z)
rows = []
for t in np.arange(5.5, P[-2, 0] + 0.01, 0.5):
    v = f(min(t, P[-1, 0])); pos, tgt = cam(v); pos2, _ = cam(f(min(t + 0.1, P[-1, 0])))
    sx, sy, z = screen(pos, tgt, IP)
    rows.append((round(float(t), 2), round(float(t - tc), 2), [round(float(x), 1) for x in pos], round(float(np.linalg.norm(pos2 - pos) / 0.1), 2), round(float(np.linalg.norm(pos - IP)), 1), round(float(np.linalg.norm(pos - FLAG)), 1), round(float(sx), 2), round(float(sy), 2)))
keys = (lambda k: [[0, a.rate]] + k if k[0][0] else k)(after)
loss = sum((t1 - t0) * (1 - (r0 + r1) / 2) for (t0, r0), (t1, r1) in zip(keys, keys[1:]))
print(json.dumps({'keys': len(head) + len(dense) + len(tail), 'dense': len(dense), 'after_loss': round(loss, 4), 'shift': D, 'expected_end_frame_s': round(45.28 + D, 2)}))
print('t  t-tc  cam xyz  speed u/s  to IP  to flag  IP screen x y')
for r in rows: print(*r)
