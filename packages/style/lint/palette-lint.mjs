// A colour of the look typed by hand. Every such copy has to be found and changed when the look changes, so there is none:
// CSS reads var(--accent), setup files and components `presentation-style/look/colours.js`, figures `style.ACCENT`.
// paletteLint(files or folders) gives [{ file, line, colour, name }]. What is looked for: each colour of tokens.json and
// of every look, as #rrggbb, 0xrrggbb, %23rrggbb or the three numbers of an rgb(). Greys (r = g = b) are not looked for.
// `looks`: the files of the looks to go by (default every look; a course gives its own, so that a talk's colours are free).
// Passed over: tokens.json, looks/*.json, files a generator wrote from tokens.json, folders of built or installed files,
// and a line with "palette-ignore: <reason>".
import fs from 'node:fs'
import path from 'node:path'
import { lookFiles, readTokens, rgb } from '../look/index.mjs'

const SKIP_DIR = new Set(['node_modules', 'dist', '.git', 'public', '__pycache__', 'fixtures'])
const TEXT = /\.(css|scss|vue|ts|tsx|js|mjs|jsx|html|py|md|yml|yaml|json|svg|glsl)$/i
const DATA = /\.(json|svg)$/i
const COLOUR = /(?:#|0x|%23)([0-9a-f]{6})(?:[0-9a-f]{2})?(?![0-9a-f])|(?<=\brgba?\(\s*)(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})\b|\b(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\b/gi

/** { 'rrggbb': 'accent (tokens.json)' } */
export function paletteNames(dirs = [], only = null) {
  const out = {}
  const walk = (o, where, at = '') => {
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === 'object') { walk(v, where, `${at}${k}.`); continue }
      if (!/^#[0-9a-f]{6}$/i.test(v)) continue
      const [r, g, b] = rgb(v)
      if (r !== g || g !== b) out[v.slice(1).toLowerCase()] ??= `${at}${k} of ${where}`
    }
  }
  walk(readTokens(), 'tokens.json')
  for (const [n, f] of Object.entries(lookFiles(dirs))) if (!only || only.includes(f)) walk(JSON.parse(fs.readFileSync(f, 'utf8')), `the look ${n}`)
  return out
}

export function paletteLint(paths, { dirs = [], looks: only = null, skip = () => false } = {}) {
  const names = paletteNames(dirs, only), looks = new Set(Object.values(lookFiles(dirs)).map((f) => path.resolve(f))), found = []
  const one = (file) => {
    if (!TEXT.test(file) || path.basename(file) === 'tokens.json' || looks.has(path.resolve(file)) || skip(file)) return
    const text = fs.readFileSync(file, 'utf8')
    if (/Generated from tokens\.json/.test(text.slice(0, 400))) return
    text.split('\n').forEach((l, i) => {
      if (l.length > 20000 || /palette-ignore:\s*\S/.test(l)) return
      for (const m of l.matchAll(COLOUR)) {
        // in data, three numbers are numbers, unless they stand in an rgb()
        if (DATA.test(file) && m[5] && !/rgba?\(\s*$/i.test(l.slice(0, m.index))) continue
        const h = m[1]?.toLowerCase() ?? ((m[2] ? m.slice(2, 5) : m.slice(5, 8)).every((v) => +v < 256) ? (m[2] ? m.slice(2, 5) : m.slice(5, 8)).map((v) => (+v).toString(16).padStart(2, '0')).join('') : '')
        if (Object.hasOwn(names, h)) found.push({ file, line: i + 1, colour: m[0], name: names[h] })
      }
    })
  }
  const walk = (p) => {
    if (!fs.statSync(p).isDirectory()) return one(p)
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      if (e.isSymbolicLink() || (e.isDirectory() && (SKIP_DIR.has(e.name) || e.name.startsWith('.')))) continue
      walk(path.join(p, e.name))
    }
  }
  for (const p of paths) walk(p)
  return found
}
