#!/usr/bin/env node
// course <command>. Exit 0: in order. 1: the check found something. 2: wrong use, or a file that cannot be read.
import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as c from '../index.js'
import { Unreadable, readJson, readText as read, readYaml } from '../lib/read.mjs'
import { loadConfig } from '../lib/config.mjs'
import { HELP as SLIDES_HELP, run, verbOf } from '../slides/verbs.mjs'

const HELP = `course map check <map.yaml> [--sources <file> ...]          the map: loops, unknown ids, missing fields, sources
course map route <map.yaml> <name> | --topics "G1-3" [--assumes "N1-2"]   hours of a route, and what it misses
course map graph <map.yaml> [--as mermaid|json]
course labels <built site> [--out labels.json]             number, address and TeX of each label
course deps <map.yaml> <built site> [--notation f] [--terms f]   uses of things a topic does not need
course notation check <notation.yml> [--terms f] [--map f] [--site built site]
course notation macros <notation.yml> --for katex|myst|latex
course equations web --labels labels.json                  numbers carry their topic and are given once
course equations pdf <aux file or folder> --labels labels.json --topic G1
course equations slides <slides.md> --labels labels.json
course equations freeze <folder with .tex> --labels labels.json [--site https://...]
course selftest check|build <test.yml> [--site built site | --labels labels.json] [--notation f] [--out f]
course selftest entry <map.yaml> <topic> <folder of tests> [--size 10] [--out f]
course pdg <particle> <mass|width|lifetime> --file <PDG table> [--mean-life f]   a lifetime: the PDG's mean life, else ħ/Γ
course pdg diff <table> <newer table>
course pdg lifetimes <pdg-YYYY.N.sqlite> [--out f]         the PDG's mean lives, from its API database, for --mean-life
course inspire sync <refs.yml> --out refs.bib              asks INSPIRE; the stamps go to refs.bib.json

These four read the project's course.yml (here or in a folder above; --config <file> for another):
course brief <topic> [--limit 40000] [--out f]             all a writer or reviewer of the topic needs, in one text
course check <topic> [--all] [--only a,b] [--with a] [--log f] [--warnings]   its steps that changed since they passed
course look pages <topic|/address …> | deck <topic> [n] | site [--views desktop-dark,…] [--accept]
course publish [--real] [--delete] [--no-build]            dry run unless --real: build, privacy, copy, push, Pages, live
`
class Usage extends Error {}
let args = [], opt = {}
const need = (x, what) => { if (x === undefined) throw new Usage(`${what} is missing`); return x }
const out = (s) => (opt.out ? writeFileSync(opt.out, s) : process.stdout.write(s))
const json = (x) => JSON.stringify(x, null, 1) + '\n', labels = () => readJson(need(opt.labels, '--labels'))
const finish = (errors, warnings, ok) => {
  for (const w of warnings) console.error(`warning: ${w}`)
  for (const e of errors) console.error(e)
  if (errors.length) { console.error(`${errors.length} ${errors.length === 1 ? 'error' : 'errors'}`); process.exitCode = 1 } else if (ok) console.log(ok)
}
const files = (at, end) => {
  try { return readdirSync(at).filter((f) => f.endsWith(end)).sort().map((f) => join(at, f)) } catch (e) { throw new Unreadable(`${at}: cannot be read (${e.code})`) }
}
const some = (at, end) => { const f = at.endsWith(end) ? [at] : files(at, end); if (!f.length) throw new Unreadable(`${at}: no ${end} file here`); return f }
// a faulty registry gives no macros: they would print something wrong
const registry = (f) => { const s = c.loadNotation(f), e = c.checkNotation(s); if (e.length) throw new Error(`${f}:\n${e.join('\n')}`); return s }
const macros = () => (opt.notation ? c.macros(registry(opt.notation)) : {})
const config = () => loadConfig(process.cwd(), { file: opt.config })
const list = (x) => (x ? String(x).split(',').filter(Boolean) : [])
const tokens = (n) => `~${Math.round(n / 4).toLocaleString('en')} tokens`
const selftest = () => ({ test: readYaml(args[0]), o: { labels: opt.labels ? labels() : opt.site ? c.labels(c.readSite(opt.site)) : undefined, macros: macros() } })

// name: [what it needs, how many more arguments it may have, its options, what it does]
const COMMANDS = {
  'map check': [['the map file'], 0, ['sources'], () => { const r = c.checkMap(c.loadMap(args[0]), { sources: opt.sources }), t = r.totals; finish(r.errors, r.warnings, `topics ${t.topics}, needs ${t.needs}, hours ${t.hours}, longest chain ${t.chain}`) }],
  'map route': [['the map file'], 1, ['topics', 'assumes'], () => {
    const map = c.loadMap(args[0]), r = c.route(map, opt.topics ? { topics: opt.topics, assumes: opt.assumes } : need(args[1], 'the name of the route'))
    for (const id of r.topics) console.log(`${id.padEnd(5)}${String(map.topics.get(id).hours).padStart(4)} h  ${map.topics.get(id).title}`)
    finish(r.missing.map((id) => `the route needs ${id}${map.topics.has(id) ? ` ${map.topics.get(id).title}` : ', which is not in the map'}`), r.already.map((id) => `${id} is listed and also assumed`), `topics ${r.topics.length}, hours ${r.hours}`)
  }],
  'map graph': [['the map file'], 0, ['as', 'out'], () => out(c.graph(c.loadMap(args[0]), opt.as))],
  labels: [['the built site'], 0, ['out'], () => out(json(c.labels(c.readSite(args[0]))))],
  deps: [['the map file', 'the built site'], 0, ['notation', 'terms'], () => {
    const r = c.checkDeps({ map: c.loadMap(args[0]), site: c.readSite(args[1]), notation: opt.notation ? c.loadNotation(opt.notation) : [], terms: opt.terms ? c.loadTerms(opt.terms) : [] })
    finish(r.errors, r.warnings, 'each page uses only what its topic needs')
  }],
  'notation check': [['the notation file'], 0, ['terms', 'map', 'site'], () => {
    const s = c.loadNotation(args[0]), map = opt.map && c.loadMap(opt.map), t = opt.terms ? c.loadTerms(opt.terms) : []
    finish([...c.checkNotation(s, map), ...c.checkTerms(t, map), ...(opt.site ? c.checkPages(c.readSite(opt.site), s) : [])], [], `symbols ${s.length}, terms ${t.length}`)
  }],
  'notation macros': [['the notation file'], 0, ['for', 'out'], () => { const m = c.macros(registry(args[0]), opt.for); out(typeof m === 'string' ? m : json(m)) }],
  'equations web': [[], 0, ['labels'], () => { const l = labels(); finish(c.checkNumbers(l), [], `labels ${Object.keys(l).length}`) }],
  'equations pdf': [['the .aux file or its folder'], 0, ['labels', 'topic'], () => {
    const topic = need(opt.topic, '--topic'), r = c.checkPdf(labels(), some(args[0], '.aux').map(read).join('\n'), topic); finish(r.errors, [], `${topic}: ${r.n} numbers, the same in the PDF and on the web`)
  }],
  'equations slides': [['the slides'], 0, ['labels'], () => { const r = c.checkSlides(read(args[0]), labels()); finish(r.errors.map((e) => `${args[0]}:${e}`), [], `${r.n} equations and figures from the notes`) }],
  'equations freeze': [['the folder'], 0, ['labels', 'site'], () => {
    const tex = some(args[0], '.tex'), l = labels(), src = tex.map(read), own = new Set(src.flatMap((s) => [...s.matchAll(/\\label\{([^}]+)\}/g)].map((m) => m[1])))
    const done = src.map((s) => c.freezeRefs(s, { labels: l, own, site: opt.site })), missing = [...new Set(done.flatMap((d) => d.missing))]
    if (!missing.length) tex.forEach((f, i) => { if (done[i].frozen) writeFileSync(f, done[i].tex) })
    finish(missing.map((m) => `no number for the reference ${m}`), [], `${done.reduce((s, d) => s + d.frozen, 0)} references to other topics written out`)
  }],
  'selftest check': [['the self-test'], 0, ['site', 'labels', 'notation'], () => { const { test, o } = selftest(); finish(c.checkSelftest(test, o), [], `questions ${test?.questions?.length}`) }],
  'selftest build': [['the self-test'], 0, ['site', 'labels', 'notation', 'out'], () => { const { test, o } = selftest(), e = c.checkSelftest(test, o); if (e.length) finish(e, []); else out(json(c.compile(test, o))) }],
  'selftest entry': [['the map file', 'the topic', 'the folder of tests'], 0, ['size', 'labels', 'notation', 'out'], () => {
    const size = Number(opt.size ?? 10); if (!(Number.isInteger(size) && size > 0)) throw new Usage(`--size ${opt.size} is no number of questions`)
    const tests = Object.fromEntries(files(args[2], '.yml').map(readYaml).filter((t) => t?.topic).map((t) => [t.topic, t])), { without, ...test } = c.entryCheck(c.loadMap(args[0]), args[1], tests, size)
    if (without.length) console.error(`warning: no self-test yet for ${without.join(', ')}`)
    if (!test.questions.length) finish([`no questions for ${args[1]}`], []); else out(json(c.compile(test, { labels: opt.labels ? labels() : {}, macros: macros() })))
  }],
  'pdg diff': [['the table', 'the newer table'], 0, [], () => console.log(c.diffEditions(c.loadPdg(args[0]), c.loadPdg(args[1])).join('\n') || 'no value changed')],
  'pdg lifetimes': [['the PDG API database'], 0, ['out'], async () => {
    const { data, skipped } = await c.meanLivesFromSqlite(args[0])
    for (const s of skipped) console.error(`left out: ${s}`)
    out(json(data)); console.error(`${Object.keys(data.lifetimes).length} mean lives of the PDG ${data.edition}`)
  }],
  pdg: [['the particle', 'the quantity'], 0, ['file', 'mean-life'], () => {
    const r = c.lookup(c.loadPdg(need(opt.file, '--file'), { meanLife: opt['mean-life'] }), args[0], args[1])
    console.log(`${r.name} ${args[1]} ${r.full} ${r.unit}  (PDG ${r.edition}${r.source ? `, ${r.source}${r.pdgid ? ` ${r.pdgid}` : ''}` : ''})`)
  }],
  brief: [['the topic'], 0, ['limit', 'out', 'config'], async () => {
    const { brief } = await import('../lib/brief.mjs'), limit = opt.limit === undefined ? undefined : Number(opt.limit)
    if (limit !== undefined && !(limit > 0)) throw new Usage(`--limit ${opt.limit} is no number of characters`)
    const r = brief(config(), args[0], { limit }); out(r.text)
    console.error(`brief ${args[0]}: ${r.size.toLocaleString('en')} characters (${tokens(r.size)}), limit ${r.limit.toLocaleString('en')}${r.cut.length ? `; shortened: ${r.cut.map(([n, l]) => `${n} (${l === 'short' ? 'short form' : l === 'near' ? 'direct needs only' : 'pointer to the file'})`).join(', ')}` : ''}${r.over ? '; STILL OVER the limit' : ''}`)
  }],
  check: [['the topic'], 0, ['all', 'only', 'with', 'log', 'warnings', 'config'], async () => {
    const { check } = await import('../lib/check.mjs'), r = check(config(), args[0], { all: !!opt.all, only: list(opt.only), with: list(opt.with), log: opt.log, warnings: !!opt.warnings })
    for (const l of r.lines) console.log(l)
    const tail = `${r.ran.length ? `ran ${r.ran.join(', ')}` : 'nothing ran'}${r.skipped.length ? `; unchanged since they passed (UTC): ${r.skipped.join(', ')}` : ''}${r.notHere.length ? `; not run, ${args[0]} has no folder here: ${r.notHere.join(', ')}` : ''}${r.warnings && !opt.warnings ? `; ${r.warnings} warnings (--warnings)` : ''}`
    if (r.failed.length) { console.log(`${args[0]}: ${r.lines.length} ${r.lines.length === 1 ? 'fault' : 'faults'} in ${r.failed.join(', ')} (${tail}; the full output: ${r.log})`); process.exitCode = 1 } else console.log(`${args[0]}: in order, no fault found (${tail}). Nothing more to run`)
  }],
  look: [['pages, deck or site'], 20, ['accept', 'views', 'sheet', 'workers', 'config'], async () => {
    const { look } = await import('../lib/look.mjs'), [kind, ...rest] = args
    const r = await look(config(), kind, rest, { accept: !!opt.accept, views: opt.views, sheet: opt.sheet, workers: opt.workers ? Number(opt.workers) : undefined })
    for (const l of r.lines) console.log(l)
    const c = r.counts
    console.log(`look ${args.join(' ')}: ${c.pictures} pictures; ${c.changed} changed, ${c.suspect} with faults, ${c.new} without an accepted picture${opt.accept ? '; all accepted' : ''}`)
    if (r.sheet) console.log(`sheet: ${r.sheet}${r.more ? ` (the first 12; ${r.more} more in the list)` : ''}`)
    if (!opt.accept && (c.changed || c.new)) console.log(`accept them: course look ${args.join(' ')} --accept`)
    if (c.suspect) process.exitCode = 1
  }],
  publish: [[], 0, ['real', 'delete', 'no-build', 'config'], async () => {
    const { publish } = await import('../lib/publish.mjs'), r = await publish(config(), { real: !!opt.real, delete: !!opt.delete, noBuild: !!opt['no-build'] })
    if (!r.ok) process.exitCode = 1
  }],
  'inspire sync': [['the references'], 0, ['out'], async () => {
    const refs = c.readRefs(read(args[0])), to = need(opt.out, '--out'), stamps = `${to}.json`
    const r = await c.sync(refs, { bib: existsSync(to) ? read(to) : '', stamps: existsSync(stamps) ? readJson(stamps) : {} })
    writeFileSync(to, r.bib); writeFileSync(stamps, json(r.stamps)); console.log(`references ${refs.length}, changed: ${r.changed.join(', ') || 'none'}`)
  }],
}

const FLAGS = new Set(['all', 'warnings', 'accept', 'real', 'delete', 'no-build'])
function command(argv) {
  const two = argv.slice(0, 2).join(' '), name = Object.hasOwn(COMMANDS, two) ? two : argv[0]
  if (!Object.hasOwn(COMMANDS, name)) throw new Usage(`no command "${two}"`)
  const [needs, more, options, run] = COMMANDS[name], rest = argv.slice(name === two ? 2 : 1)
  for (let i = 0; i < rest.length; i++) {
    if (!rest[i].startsWith('--')) { args.push(rest[i]); continue }
    const [, k, v] = /^--([^=]*)(?:=([\s\S]*))?$/.exec(rest[i])
    if (!options.includes(k)) throw new Usage(`course ${name} has no option --${k}`)
    if (FLAGS.has(k)) { if (v !== undefined) throw new Usage(`--${k} takes no value`); if (k in opt) throw new Usage(`--${k} is given twice`); opt[k] = true; continue }
    const values = v !== undefined ? [v] : []
    // --sources takes all files that follow
    while (v === undefined && i + 1 < rest.length && !rest[i + 1].startsWith('--') && (k === 'sources' || !values.length)) values.push(rest[++i])
    if (!values.length || values.includes('')) throw new Usage(`--${k} has no value`)
    if (k !== 'sources' && k in opt) throw new Usage(`--${k} is given twice`)
    opt[k] = k === 'sources' ? [...(opt[k] ?? []), ...values] : values[0]
  }
  needs.forEach((what, i) => need(args[i], what))
  if (args.length > needs.length + more) throw new Usage(`"${args.at(-1)}" is one argument too many`)
  return run
}

const argv = process.argv.slice(2)
try {
  const verb = verbOf(argv)
  if (verb) process.exitCode = run(verb, argv)
  else if (!argv.length || argv[0] === 'help' || argv.includes('--help')) process.stdout.write(HELP + SLIDES_HELP)
  else await command(argv)()
} catch (e) {
  console.error(e.message + (e instanceof Usage ? '\ncourse help lists the commands' : ''))
  process.exitCode = e instanceof Usage || e instanceof Unreadable ? 2 : 1
}
