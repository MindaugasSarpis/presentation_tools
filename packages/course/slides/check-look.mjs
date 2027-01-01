#!/usr/bin/env node
/**
 * check-look.mjs — `course look check`: every colour comes from the look, so that a new look changes all of them.
 *
 *   1. No colour of the look is typed by hand in the slides, the components, the list page, the figures' sources, the scripts
 *      and the workbook (presentation-style lint/palette-lint.mjs; a line passes with "palette-ignore: <reason>").
 *   2. No picture or data file that a built deck shows holds a colour near the accent's hue that the recolouring does not know,
 *      such as a new tint: it would keep the old colour in every other look.
 *
 * What stays as it is on purpose stands in <config>/look-allow.json with its reason:
 *   { "typed": { "<path from the root>": "<reason>" }, "pictures": { "<path in public/ or data/…>": "<reason>" } }
 * An entry that is not needed any more is an error too. Exit 0 = pass, 1 = findings, 2 = a setup error. Takes about a second.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { deckSlides } from './changed-slides.mjs'
import { courseLook, LOOK_DIRS, style } from './look.mjs'
import { builtManifest, CONF, CONTENT, FIGURE_SIZES, LANDING, LOOK, MANIFEST, ROOT, WORKBOOK } from './root.mjs'

const { decks } = builtManifest(readFileSync(MANIFEST, 'utf8'))
// the course's look and those of single decks; the colours to find are the base's and theirs
const looks = style ? [...new Set([LOOK, ...decks.map((d) => d.look)].filter(Boolean))].map((n) => courseLook(n)) : []
if (!style && decks.some((d) => d.look)) { console.error('✗ a deck has a look, and there is no presentation-style with looks (0.3.0 or later): install it'); process.exit(2) }
if (!looks.length) { console.log('– no look (slides.look in course.yml, or `look` of a deck): nothing to check'); process.exit(0) }
const rel = (f) => relative(ROOT, f).split(sep).join('/')
const allowFile = join(CONF, 'look-allow.json')
const allow = { typed: {}, pictures: {}, ...(existsSync(allowFile) ? JSON.parse(readFileSync(allowFile, 'utf8')) : {}) }
const used = new Set(), bad = []
const allowed = (kind, file) => { if (!allow[kind][file]) return false; used.add(`${kind} ${file}`); return true }

// 1. typed colours, in the files that are the course's own: what git ignores was written by a build
const git = spawnSync('git', ['-c', 'core.quotePath=false', 'ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 })
const own = git.status === 0 ? new Set(git.stdout.split('\n')) : null
const shown = new Set(decks.flatMap((d) => d.srcs))
const notShown = (f) => { if (own && !own.has(rel(f))) return true; const p = relative(CONTENT, f).split(sep).join('/'); return p.startsWith('parked/') || (/^slides\/[^/]+\.md$/.test(p) && !shown.has(basename(p))) }
const typed = await style.paletteLint([CONTENT, LANDING, dirname(FIGURE_SIZES), join(ROOT, 'scripts'), WORKBOOK].filter((p) => existsSync(p)), { dirs: LOOK_DIRS, looks: [...looks.flatMap((l) => l.files), ...Object.values(style.lookFiles(LOOK_DIRS)).filter((f) => LOOK_DIRS.some((d) => f.startsWith(d)))], skip: notShown })
for (const x of typed) if (!allowed('typed', rel(x.file))) bad.push(`${rel(x.file)}:${x.line} ${x.colour} is ${x.name}: read it from the look (var(--…), look/colours.js, style.…)`)

// 2. pictures and data the built decks show: a file is shown when a slide or a component names it
let code = ''
const files = []
const walk = (d, take) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.name === 'node_modules' || e.name === 'dist') continue; if (e.isDirectory()) walk(p, take); else take(p) } }
for (const e of readdirSync(CONTENT, { withFileTypes: true })) if (e.isDirectory() && !['slides', 'parked', 'glossary', 'looks', 'node_modules', 'dist'].includes(e.name)) walk(join(CONTENT, e.name), (p) => { if (/\.(vue|m?[jt]s)$/.test(p)) code += readFileSync(p, 'utf8'); else if (/\.(svg|json)$/i.test(p)) files.push(p) })
for (const d of decks) for (const s of deckSlides(d, CONTENT)) code += `\n${s.text}`
const named = new Set((code.match(/[\w.-]+/g) ?? []).flatMap((w) => [w, w.replace(/\.\w+$/, '')]))
let n = 0
for (const f of files) {
  // a name that is a plain word (merge.svg) counts only with its ending
  const stem = basename(f, extname(f))
  if (!named.has(basename(f)) && !(/[\d_-]/.test(stem) && named.has(stem))) continue
  n++
  const name = relative(CONTENT, f).split(sep).join('/').replace(/^public\//, ''), s = Object.entries(style.strays(readFileSync(f, 'utf8'), looks[0]))
  if (s.length && !allowed('pictures', name)) bad.push(`${rel(f)}: ${s.slice(0, 4).map(([h, k]) => `${h} (${k} ×)`).join(', ')}${s.length > 4 ? ` and ${s.length - 4} more` : ''}: near the accent, and no look changes it; draw it with a colour or a whole-percent tint of the look, or give the reason in ${rel(allowFile)}`)
}
for (const kind of ['typed', 'pictures']) for (const f of Object.keys(allow[kind])) if (!used.has(`${kind} ${f}`)) bad.push(`${rel(allowFile)}: ${kind} "${f}" is not needed any more: take it out`)

for (const b of bad) console.log(b)
console.log(bad.length ? `✗ look: ${bad.length} finding(s)` : `✓ look: no typed colour; ${n} pictures and data files follow it${used.size ? `, ${used.size} file(s) kept as they are (${rel(allowFile)})` : ''}`)
process.exit(bad.length ? 1 : 0)
