#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { files, ROOT } from '../gen/index.mjs'
import { lint } from '../lint/style-lint.mjs'

const HELP = `presentation-style build [--out <dir>] [--check]   write the generated files (into the package, or below <dir>);
                                                 --check writes nothing and fails when a file is out of date
presentation-style lint <files...>              colours outside the tokens, a hyphen for a minus, a missing space
                                                 before a unit, filler words, emoji; exit 1 on a finding
presentation-style figures build [--only a,b] [--src figures/src] [--out <dir>] [--root .] [--slides <dir>] [--python <path>]
                                                 the figure families of a course, from its root (mpl/build.py);
                                                 Python: --python, else $PYTHON, else python3`
const [cmd, ...args] = process.argv.slice(2)
const fail = (m, code = 2) => { console.error(m); process.exit(code) }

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
  const r = spawnSync(python, [path.join(ROOT, 'mpl', 'build.py'), ...rest], { stdio: 'inherit' })
  if (r.error) fail(`${python}: ${r.error.message}`)
  process.exit(r.status ?? 1)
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
