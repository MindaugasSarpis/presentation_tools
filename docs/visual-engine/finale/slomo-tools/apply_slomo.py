#!/usr/bin/env python3
"""apply_slomo.py BASE_DECK OUT_DECK --after '[[2.0, 0.083333], [4.2, 0.35], [6.2, 1]]' [--ease 1.2 --pre 1.0 --rate 0.083333 --lag 1.56]
Writes the close's slide with <InsideLhcb :slomo> and its camera path keys after the crossing
(26 s on) moved later by D: the world time the slow motion takes, less the 0.98875 s the deck's own
`freeze` took, so the camera and the world stand to each other after it as they did in close2.
D = lag + loss(after) - 0.98875, where lag is how much later than in close2 the bunches meet (measured
on a take: 1.56 s for ease 1.2, pre 1.0, rate 1/12 at 50 fps) and loss(after) the integral of 1 - rate
over the `after` keys (smoothstep between keys, from `rate` at the crossing)."""
import argparse, json, re
p = argparse.ArgumentParser()
p.add_argument('base'); p.add_argument('out')
p.add_argument('--ease', type=float, default=1.2); p.add_argument('--pre', type=float, default=1.0)
p.add_argument('--rate', type=float, default=1 / 12); p.add_argument('--lag', type=float, default=1.56)
p.add_argument('--after', default='[[2.0, 0.083333], [4.2, 0.35], [6.2, 1]]')
a = p.parse_args()
after = json.loads(a.after)
FREEZE_LOSS = 0.25 * (1 - 0.275) + 0.55 * 0.85 + 0.8 * (1 - 0.575)   # [[0, 0.4], [0.25, 0.15], [0.8, 0.15], [1.6, 1]]
keys = after if after[0][0] == 0 else [[0, a.rate]] + after
loss = sum((t1 - t0) * (1 - (r0 + r1) / 2) for (t0, r0), (t1, r1) in zip(keys, keys[1:]))   # smoothstep's mean is the midpoint
D = round(a.lag + loss - FREEZE_LOSS, 3)
t = open(a.base, encoding='utf-8').read()
i = t.index('    - [0, { at: [1009.54, -482.702, 0.96], dist: 2.236')
j = t.index('clicks: 1\n---', i)
block = t[i:j]
def shift(m):
    k = float(m.group(1))
    return m.group(0) if k < 26 else f'    - [{k + D:.3f}, '
new = re.sub(r'^    - \[([\d.]+), ', shift, block, flags=re.M)
assert new != block
t = t[:i] + new + t[j:]
old = '<InsideLhcb det="detp" :land-y="-470" :delay="13.86" :fade-at="38.5" :sync-to="{ src: \'starfire_finale\', at: 13.52 }" />'
assert t.count(old) == 1
t = t.replace(old, old[:-3] + f' :slomo="{{ ease: {a.ease}, pre: {a.pre}, rate: {a.rate:.6f}, after: {json.dumps(after)} }}" />')
open(a.out, 'w', encoding='utf-8').write(t)
print(json.dumps({'after_loss': round(loss, 4), 'path_shift': D, 'expected_end': round(45.28 + D, 3)}))
