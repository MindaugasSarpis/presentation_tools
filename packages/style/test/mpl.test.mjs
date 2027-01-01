// The Matplotlib styles as Matplotlib reads them. Skipped where PYTHON (default python3) has no Matplotlib.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ROOT } from '../gen/index.mjs'
import { scratchDir } from './tmp.mjs'

const PY = process.env.PYTHON ?? 'python3'
const has = spawnSync(PY, ['-c', 'import matplotlib']).status === 0
const hasFigures = spawnSync(PY, ['-c', 'import matplotlib, fontTools, numpy']).status === 0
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

test('figures build: the families of a course, from its root, in the 2026 and the 2027 edition', { skip: hasFigures ? false : `${PY} has no Matplotlib, fontTools or NumPy`, timeout: 120000 }, () => {
  const course = scratchDir('style-figures-')
  try {
    const src = path.join(course, 'figures/src'), slides = path.join(course, 'lectures/content/slides')
    fs.mkdirSync(src, { recursive: true }); fs.mkdirSync(slides, { recursive: true })
    fs.writeFileSync(path.join(src, 'families.json'), JSON.stringify(['lines', 'p03']))
    // a copy of style.py left in the course is not the one the families get
    fs.writeFileSync(path.join(src, 'style.py'), 'raise SystemExit("the course\'s own style.py was imported")\n')
    const family = (body) => `import matplotlib.pyplot as plt\nimport style\n\n${body}\n`
    fs.writeFileSync(path.join(src, 'lines.py'), family(`def line():
    fig, ax = style.new_fig(4, 3); ax.plot([0, 1], [0, 1]); style.save(fig, "viz_line")

def colour():
    fig, ax = style.new_fig(4, 3); (l,) = ax.plot([0, 1], [1, 0]); assert l.get_color() == style.ACCENT and style.BAD == style.BAD_2026; style.save(fig, "viz_colour_2026")

FIGURES = {"viz_line": line, "viz_colour_2026": colour}`))
    fs.writeFileSync(path.join(src, 'p03_figures.py'), family(`def colour():
    fig, ax = style.new_fig(4, 3); ax.plot([0, 1], [0, 1]); (l,) = ax.plot([0, 1], [1, 0])
    assert l.get_color() == style.C2 and style.BAD == style.WARN, (l.get_color(), style.BAD)
    assert str(style.ROOT) == ${JSON.stringify(fs.realpathSync(course))}
    style.save(fig, "viz_p03_colour")

def picture():
    import numpy as np
    fig, ax = style.new_fig(4, 3); ax.imshow(np.zeros((2, 2))); style.save(fig, "viz_p03_picture")

FIGURES = {"viz_p03_colour": colour, "viz_p03_picture": picture}`))
    const run = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'bin/style.mjs'), 'figures', 'build', '--python', PY, ...args], { cwd: course, encoding: 'utf8' })
    let r = run()
    assert.equal(r.status, 1, 'a refused figure of which no SVG exists fails the run')
    assert.match(r.stdout, /\[lines\] 2 figure\(s\)[\s\S]*\[p03\] 2 figure\(s\)[\s\S]*Done: 3 figure\(s\)/)
    assert.match(r.stderr, /viz_p03_picture: would embed a bitmap/)
    const out = path.join(course, 'lectures/content/public/figures')
    assert.deepEqual(fs.readdirSync(out).sort(), ['viz_colour_2026.svg', 'viz_line.svg', 'viz_p03_colour.svg'])
    const first = fs.readFileSync(path.join(out, 'viz_line.svg'), 'utf8')
    assert.doesNotMatch(first, /<image|Date/)
    fs.writeFileSync(path.join(out, 'viz_p03_picture.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
    r = run()
    assert.equal(r.status, 0, 'its old SVG stays, and no slide shows it: ' + r.stderr)
    // a refused figure that a slide shows fails the run; --only, --out
    fs.writeFileSync(path.join(slides, '03.md'), '![](/figures/viz_p03_picture.svg)\n')
    const other = path.join(course, 'elsewhere')
    fs.mkdirSync(other); fs.copyFileSync(path.join(out, 'viz_p03_picture.svg'), path.join(other, 'viz_p03_picture.svg'))
    r = run('--only', 'p03,lines', '--out', other)
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stderr, /a deck shows, or no SVG exists of, viz_p03_picture/)
    assert.equal(fs.readFileSync(path.join(other, 'viz_p03_picture.svg'), 'utf8'), '<svg xmlns="http://www.w3.org/2000/svg"/>', 'a refused figure writes nothing')
    assert.equal(fs.readFileSync(path.join(other, 'viz_line.svg'), 'utf8'), first, 'the same figure, byte for byte')
    // --medium print: PDFs in the light colours for the notes, PRINT_FIGURES too; the slides' SVGs stay
    fs.appendFileSync(path.join(src, 'lines.py'), `
def note():
    assert style.BG == '#ffffff' and style.ACCENT == '#0b5c8a', (style.BG, style.ACCENT)
    fig, ax = style.new_fig(12, 3); ax.plot([0, 1], [0, 1]); style.save(fig, 'viz_note', tight=False)
    assert fig.get_size_inches()[0] == (9 if style.PRINT_SIZES else 7.2)

PRINT_FIGURES = {'viz_note': note}
`)
    r = run('--only', 'lines', '--medium', 'print')
    assert.equal(r.status, 0, r.stdout + r.stderr)
    const book = path.join(course, 'lectures/book/figures')
    assert.deepEqual(fs.readdirSync(book).sort(), ['viz_colour_2026.pdf', 'viz_line.pdf', 'viz_note.pdf'])
    const note = fs.readFileSync(path.join(book, 'viz_note.pdf'))
    assert.match(note.subarray(0, 5).toString(), /%PDF-/); assert.doesNotMatch(note.toString('latin1'), /CreationDate/)
    fs.writeFileSync(path.join(src, 'print-sizes.json'), '{"viz_note": [9, 3]}')
    r = run('--only', 'lines', '--medium', 'print')
    assert.equal(r.status, 0, 'a size of print-sizes.json: ' + r.stdout + r.stderr)
    assert.equal(fs.readFileSync(path.join(out, 'viz_line.svg'), 'utf8'), first)
    r = run('--only', 'nope')
    assert.equal(r.status, 2); assert.match(r.stderr, /unknown families \['nope'\]/)
  } finally { fs.rmSync(course, { recursive: true, force: true }) }
})

test('figures compare: a figure drawn from the style is the recoloured one; a typed colour and a blended map are named', { skip: hasFigures ? false : `${PY} has no Matplotlib, fontTools or NumPy`, timeout: 120000 }, () => {
  const course = scratchDir('style-compare-'), src = path.join(course, 'figures/src')
  try {
    fs.mkdirSync(src, { recursive: true })
    const figure = (name, draw) => `def ${name}():\n    fig, ax = style.new_fig(4, 3); ${draw}; style.save(fig, "${name}")\n\n`
    const write = (figures) => fs.writeFileSync(path.join(src, 'p01_figures.py'), 'import style\n\n' + Object.entries(figures).map(([n, d]) => figure(n, d)).join('') + `FIGURES = {${Object.keys(figures).map((n) => `"${n}": ${n}`).join(', ')}}\n`)
    const run = () => spawnSync(process.execPath, [path.join(ROOT, 'bin/style.mjs'), 'figures', 'compare', '--look', 'deep', '--looks', path.join(ROOT, 'example/looks'), '--only', 'p01', '--python', PY], { cwd: course, encoding: 'utf8' })
    const good = { good: 'ax.plot([0, 1], [0, 1], marker="o", color=style.ACCENT); ax.bar([0, 1], [1, 1], color=style._tint(style.ACCENT, 0.55))' }
    write(good)
    let r = run()
    assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /1 figure\(s\), 1 with a colour the look changes, 0 not as drawn/)
    write({ ...good, typed: 'ax.plot([0, 1], [0, 1], color="#7dd3fc")', blend: 'ax.plot([0, 1], [0, 1], color=[(int(style.C1[i:i+2], 16) + int(style.C2[i:i+2], 16)) / 510 for i in (1, 3, 5)])' })
    r = run()
    assert.equal(r.status, 1); assert.match(r.stdout, /^blend\.svg: blended: /m); assert.match(r.stdout, /^typed\.svg: typed in its source: #7dd3fc → #3786f6, drawn #7dd3fc$/m); assert.doesNotMatch(r.stdout, /^good/m)
  } finally { fs.rmSync(course, { recursive: true, force: true }) }
})
