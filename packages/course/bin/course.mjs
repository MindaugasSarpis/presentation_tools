#!/usr/bin/env node
// course <command>. Exit 0: in order. 1: the check found something. 2: wrong use, or a file that cannot be read.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import * as c from '../index.js'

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
course pdg <particle> <mass|width|lifetime> --file <PDG table>
course pdg diff <table> <newer table>
course inspire sync <refs.yml> --out refs.bib              asks INSPIRE; the stamps go to refs.bib.json
`
class Usage extends Error {}
const [cmd, ...rest] = process.argv.slice(2), args = [], opt = {}
for (let i = 0; i < rest.length; i++) {
  if (!rest[i].startsWith('--')) { args.push(rest[i]); continue }
  const k = rest[i].slice(2), v = []
  while (i + 1 < rest.length && !rest[i + 1].startsWith('--') && (k === 'sources' || !v.length)) v.push(rest[++i])
  opt[k] = k === 'sources' ? [...(opt[k] ?? []), ...v] : v[0]
}
const need = (x, what) => { if (x === undefined) throw new Usage(`${what} is missing`); return x }
const read = (f) => readFileSync(f, 'utf8'), out = (s) => (opt.out ? writeFileSync(opt.out, s) : process.stdout.write(s))
const json = (x) => JSON.stringify(x, null, 1) + '\n', labels = () => JSON.parse(read(need(opt.labels, '--labels')))
const finish = (errors, warnings, ok) => {
  for (const w of warnings) console.error(`warning: ${w}`)
  for (const e of errors) console.error(e)
  if (errors.length) { console.error(`${errors.length} ${errors.length === 1 ? 'error' : 'errors'}`); process.exitCode = 1 } else if (ok) console.log(ok)
}
const files = (at, end) => (readdirSync(at).filter((f) => f.endsWith(end)).map((f) => join(at, f)))
const sub = (table) => { const k = args.shift(), f = table[k]; if (!f) throw new Usage(`course ${cmd}: one of ${Object.keys(table).join(', ')}`); return f() }

const commands = {
  map: () => sub({
    check() { const r = c.checkMap(c.loadMap(need(args[0], 'the map file')), { sources: opt.sources }), t = r.totals; finish(r.errors, r.warnings, `topics ${t.topics}, needs ${t.needs}, hours ${t.hours}, longest chain ${t.chain}`) },
    route() {
      const map = c.loadMap(need(args[0], 'the map file')), r = c.route(map, opt.topics ? { topics: opt.topics, assumes: opt.assumes } : need(args[1], 'the name of the route'))
      for (const id of r.topics) console.log(`${id.padEnd(5)}${String(map.topics.get(id).hours).padStart(4)} h  ${map.topics.get(id).title}`)
      finish(r.missing.map((id) => `the route needs ${id} ${map.topics.get(id).title}`), r.already.map((id) => `${id} is listed and also assumed`), `topics ${r.topics.length}, hours ${r.hours}`)
    },
    graph() { out(c.graph(c.loadMap(need(args[0], 'the map file')), opt.as)) },
  }),
  labels() { out(json(c.labels(c.readSite(need(args[0], 'the built site'))))) },
  deps() {
    const r = c.checkDeps({ map: c.loadMap(need(args[0], 'the map file')), site: c.readSite(need(args[1], 'the built site')), notation: opt.notation ? c.loadNotation(opt.notation) : [], terms: opt.terms ? c.loadTerms(opt.terms) : [] })
    finish(r.errors, r.warnings, 'each page uses only what its topic needs')
  },
  notation: () => sub({
    check() {
      const s = c.loadNotation(need(args[0], 'the notation file')), map = opt.map && c.loadMap(opt.map), t = opt.terms ? c.loadTerms(opt.terms) : []
      finish([...c.checkNotation(s, map), ...c.checkTerms(t, map), ...(opt.site ? c.checkPages(c.readSite(opt.site), s) : [])], [], `symbols ${s.length}, terms ${t.length}`)
    },
    macros() { const m = c.macros(c.loadNotation(need(args[0], 'the notation file')), opt.for); out(typeof m === 'string' ? m : json(m)) },
  }),
  equations: () => sub({
    web() { const l = labels(); finish(c.checkNumbers(l), [], `labels ${Object.keys(l).length}`) },
    pdf() {
      const at = need(args[0], 'the .aux file'), aux = at.endsWith('.aux') ? [at] : files(at, '.aux'), topic = need(opt.topic, '--topic')
      if (!aux.length) throw new Error(`${at}: no .aux file here`)
      const r = c.checkPdf(labels(), aux.map(read).join('\n'), topic); finish(r.errors, [], `${topic}: ${r.n} numbers, the same in the PDF and on the web`)
    },
    slides() { const f = need(args[0], 'the slides'), r = c.checkSlides(read(f), labels()); finish(r.errors.map((e) => `${f}:${e}`), [], `${r.n} equations and figures from the notes`) },
    freeze() {
      const tex = files(need(args[0], 'the folder'), '.tex'), l = labels(), src = tex.map(read), own = new Set(src.flatMap((s) => [...s.matchAll(/\\label\{([^}]+)\}/g)].map((m) => m[1])))
      const done = src.map((s) => c.freezeRefs(s, { labels: l, own, site: opt.site })), missing = [...new Set(done.flatMap((d) => d.missing))]
      if (!missing.length) tex.forEach((f, i) => { if (done[i].frozen) writeFileSync(f, done[i].tex) })
      finish(missing.map((m) => `${m} is in no topic`), [], `${done.reduce((s, d) => s + d.frozen, 0)} references to other topics written out`)
    },
  }),
  selftest: () => sub({
    check() { const { test, o } = selftest(); finish(c.checkSelftest(test, o), [], `questions ${test.questions?.length}`) },
    build() { const { test, o } = selftest(), e = c.checkSelftest(test, o); if (e.length) finish(e, []); else out(json(c.compile(test, o))) },
    entry() {
      const [m, topic, dir] = args, map = c.loadMap(need(m, 'the map file')); need(dir, 'the folder of tests')
      const tests = Object.fromEntries(files(dir, '.yml').map((f) => parse(read(f))).map((t) => [t.topic, t])), e = c.entryCheck(map, topic, tests, Number(opt.size ?? 10))
      if (e.without.length) console.error(`warning: no self-test yet for ${e.without.join(', ')}`)
      const { without, ...test } = e; if (!test.questions.length) finish([`no questions for ${topic}`], []); else out(json(c.compile(test, { labels: opt.labels ? labels() : {}, macros: opt.notation ? c.macros(c.loadNotation(opt.notation)) : {} })))
    },
  }),
  pdg() {
    if (args[0] === 'diff') return finish([], [], c.diffEditions(c.loadPdg(need(args[1], 'the table')), c.loadPdg(need(args[2], 'the newer table'))).join('\n') || 'no value changed')
    const r = c.lookup(c.loadPdg(need(opt.file, '--file')), need(args[0], 'the particle'), need(args[1], 'the quantity'))
    console.log(`${r.name} ${args[1]} ${r.text}${r.errText ? ` ± ${r.errText}` : ''} ${r.unit}  (PDG ${r.edition})`)
  },
  inspire: () => sub({
    async sync() {
      const refs = c.readRefs(read(need(args[0], 'the references'))), to = need(opt.out, '--out'), stamps = `${to}.json`
      const r = await c.sync(refs, { bib: existsSync(to) ? read(to) : '', stamps: existsSync(stamps) ? JSON.parse(read(stamps)) : {} })
      writeFileSync(to, r.bib); writeFileSync(stamps, json(r.stamps)); console.log(`references ${refs.length}, changed: ${r.changed.join(', ') || 'none'}`)
    },
  }),
}
function selftest() {
  const l = opt.labels ? labels() : opt.site ? c.labels(c.readSite(opt.site)) : undefined
  return { test: parse(read(need(args[0], 'the self-test'))), o: { labels: l, macros: opt.notation ? c.macros(c.loadNotation(opt.notation)) : {} } }
}

try {
  if (!cmd || cmd === 'help' || 'help' in opt) process.stdout.write(HELP)
  else if (!Object.hasOwn(commands, cmd)) throw new Usage(`no command "${cmd}"`)
  else await commands[cmd]()
} catch (e) {
  const unread = e instanceof Usage || ['ENOENT', 'EISDIR', 'ENOTDIR'].includes(e.code)
  console.error(e.message + (e instanceof Usage ? '\n\n' + HELP : ''))
  process.exitCode = unread ? 2 : 1
}
