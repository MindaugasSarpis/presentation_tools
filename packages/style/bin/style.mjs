#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { files, ROOT } from '../gen/index.mjs'
import { lint } from '../lint/style-lint.mjs'
import { lookFiles, loadLook, report } from '../look/index.mjs'
import { paletteLint } from '../lint/palette-lint.mjs'

const HELP = `presentation-style build [--out <dir>] [--check]   write the generated files (into the package, or below <dir>);
                                                 --check writes nothing and fails when a file is out of date
presentation-style lint <files...>              colours outside the tokens, a hyphen for a minus, a missing space
                                                 before a unit, filler words, emoji; exit 1 on a finding
presentation-style palette <files or folders...> [--looks <dir>]
                                                 a colour of tokens.json or of a look typed by hand; exit 1 on a finding
presentation-style look list | show <name> [--looks <dir>]
                                                 the looks (looks/*.json, and a course's own in <dir>); the values of one,
                                                 the contrast of its text and accent, colours too close to each other
presentation-style figures build [--look <name>] [--looks <dir>] [--only a,b] [--src figures/src] [--out <dir>] [--root .] [--slides <dir>] [--python <path>]
                                                 the figure families of a course, from its root (mpl/build.py);
                                                 Python: --python, else $PYTHON, else python3`
const [cmd, ...args] = process.argv.slice(2)
const fail = (m, code = 2) => { console.error(m); process.exit(code) }

// an option with a value, taken out of the arguments
const take = (a, name) => { const i = a.indexOf(name); if (i < 0) return undefined; const v = a[i + 1]; if (!v || v.startsWith('--')) fail(`${name} has no value\n${HELP}`); a.splice(i, 2); return v }
const looksDir = (a) => { const d = take(a, '--looks'); return d ? [path.resolve(d)] : [] }
const named = (name, dirs) => { try { return loadLook(name, { dirs }) } catch (e) { return fail(e.message) } }

if (cmd === 'build') {
  let out = ROOT, check = false
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--check') check = true
    else if (args[i] === '--out' && args[i + 1] && !args[i + 1].startsWith('--')) out = args[++i]
    else fail(`unknown option ${args[i]}\n${HELP}`)
  }
  const old = []
  for (const [f, text] of Object.entries(files(JSON.parse(fs.readFileSync(path.join(ROOT, 'tokens.json'), 'utf8'))))) {
    const p = path.join(out, f)
    if (fs.existsSync(p) && fs.readFileSync(p, 'utf8') === text) continue
    old.push(f)
    if (!check) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text) }
  }
  console.log(old.length ? `${check ? 'out of date' : 'written'}: ${old.join(', ')}` : 'all generated files are up to date')
  if (check && old.length) process.exit(1)
} else if (cmd === 'figures') {
  const [verb, ...rest] = args
  if (verb !== 'build') fail(HELP)
  let python = process.env.PYTHON || 'python3'
  const i = rest.indexOf('--python')
  if (i > -1) { python = rest[i + 1]; if (!python || python.startsWith('--')) fail(HELP); rest.splice(i, 2) }
  const look = take(rest, '--look'), dirs = looksDir(rest)
  let env = process.env
  if (look) {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'look-')), 'tokens.json')
    fs.writeFileSync(file, JSON.stringify(named(look, dirs).tokens))
    env = { ...env, PRESENTATION_TOKENS: file }
  }
  const r = spawnSync(python, [path.join(ROOT, 'mpl', 'build.py'), ...rest], { stdio: 'inherit', env })
  if (r.error) fail(`${python}: ${r.error.message}`)
  process.exit(r.status ?? 1)
} else if (cmd === 'look') {
  const dirs = looksDir(args), [verb, name] = args
  if (verb === 'list') for (const [n, f] of Object.entries(lookFiles(dirs))) console.log(`${n.padEnd(24)} ${JSON.parse(fs.readFileSync(f, 'utf8')).about ?? ''}  (${f})`)
  else if (verb === 'show' && name) {
    const l = named(name, dirs), { rows, near } = report(l)
    console.log(`${l.name}: ${l.about}\n${l.files.join(' ← ')}\nrules: ${l.css || 'none'}\n`)
    for (const r of rows) console.log(`${r.what.padEnd(26)} ${r.colour} on ${r.ground}  ${r.ratio.toFixed(1)} : 1${r.ratio < 4.5 ? '  LOW (4.5 is the least for text)' : ''}`)
    for (const n of near) console.log(`CLOSE: ${n.a} ${n.colours[0]} and ${n.b} ${n.colours[1]} are ${n.distance.toFixed(1)} apart, the least is ${n.floor} (100 × OKLab; the worst of normal, protan and deutan sight)`)
  } else fail(HELP)
} else if (cmd === 'palette') {
  const dirs = looksDir(args)
  if (!args.length) fail(HELP)
  const found = paletteLint(args, { dirs })
  for (const x of found) console.log(`${x.file}:${x.line} ${x.colour} is ${x.name}: read it from the look (palette-ignore: <reason> lets a line pass)`)
  if (found.length) process.exit(1)
} else if (cmd === 'lint') {
  if (!args.length) fail(HELP)
  let n = 0
  for (const f of args) {
    if (!fs.existsSync(f)) fail(`no file ${f}`)
    if (fs.statSync(f).isDirectory()) fail(`${f} is a folder: name the files`)
    for (const x of lint(fs.readFileSync(f, 'utf8'), f)) { n++; console.log(`${f}:${x.line} ${x.rule} ${x.message}`) }
  }
  if (n) process.exit(1)
} else { cmd && cmd !== '--help' ? fail(HELP) : console.log(HELP) }
