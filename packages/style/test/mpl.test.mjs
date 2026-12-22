// The Matplotlib styles as Matplotlib reads them. Skipped where PYTHON (default python3) has no Matplotlib.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { ROOT } from '../gen/index.mjs'

const PY = process.env.PYTHON ?? 'python3'
const has = spawnSync(PY, ['-c', 'import matplotlib']).status === 0
test('pstyle.py: Matplotlib accepts every style; a size scales all text', { skip: has ? false : `${PY} has no Matplotlib` }, () => {
  const r = spawnSync(PY, ['-W', 'error', '-c', `
import json, sys
sys.path.insert(0, ${JSON.stringify(`${ROOT}/mpl`)})
import matplotlib as mpl; mpl.use("Agg")
import matplotlib.pyplot as plt, pstyle, io
out = {}
for n in ("lecture", "slide"):
    with plt.rc_context(pstyle.rc(n)):
        f, ax = plt.subplots(); ax.plot([1, 2], [1, 2]); f.savefig(io.BytesIO(), format="svg"); plt.close(f)
        out[n] = [mpl.rcParams["font.size"], mpl.rcParams["axes.linewidth"], ax.lines[0].get_color()]
out["notes"] = pstyle.rc("notes")["text.usetex"]
big = pstyle.rc("lecture", size=22)
out["scaled"] = [big["font.size"], big["axes.labelsize"], big["lines.linewidth"]]
try: pstyle.rc("nope")
except ValueError as e: out["error"] = str(e)
print(json.dumps(out))`], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(JSON.parse(r.stdout), { lecture: [11, 0.8, '#7dd3fc'], slide: [17, 0.8, '#7dd3fc'], notes: true, scaled: [22, 25, 1.5], error: "no style 'nope': one of lecture, notes, slide" })
})

test('use() gives the same settings whatever style was used before', { skip: has ? false : `${PY} has no Matplotlib` }, () => {
  const r = spawnSync(PY, ['-c', `
import sys; sys.path.insert(0, ${JSON.stringify(`${ROOT}/mpl`)})
import matplotlib as mpl, pstyle
fresh = {}
for n in pstyle.STYLES:
    mpl.rcdefaults(); pstyle.use(n); fresh[n] = dict(mpl.rcParams)
for a in pstyle.STYLES:
    for b in pstyle.STYLES:
        pstyle.use(a); pstyle.use(b)
        d = [k for k in fresh[b] if fresh[b][k] != mpl.rcParams[k]]
        assert not d, (a, b, d)
big = pstyle.rc("slide", size=34); assert big["font.size"] == 34 and big["axes.labelsize"] == "medium"`], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
})
