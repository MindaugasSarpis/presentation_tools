// Which slides does a change touch? `course check --changed [ref]` (check-fast.mjs) checks only these; `course slides qa
// --changed-since <ref>` (changed-decks.mjs) the decks they are in.
//
//   a slide file             the slides whose lines changed
//   a component, a figure,   the slides that use it: a component by its tag, a module by its import, a picture or a data
//   a data file              file by its name in quotes or in a path, followed through the components in between
//   glossary/NN.md           the glossary slides of that deck
//   terms.json, notation.json   every glossary slide (their words stand there), and the style gate on every deck
//   decks.json, a head file  a deck whose entry or head changed: the whole deck; another key: one deck as a sample
//   an addon folder in the content   the decks that load it
//   the gates themselves     one deck as a sample (the course's scripts/, a new version of presentation-course; the gates have
//                            their own tests in the package); config/ also the gates that read the sources, on every deck
//   a layout, a setup file, the theme, a look, the addons, package.json, the lockfile, course.yml, and a file there is no rule for: every slide of
//                            every built deck
//   the workbook, docs, videos, the figures' sources: no slide
//
// A figure, a data file or a component that no slide and no component names is listed (`unused`): the quick check says so, and
// `qa --changed-since`, which guards the deploy, takes every deck then.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, posix, relative, sep } from 'node:path'
import { findDeck } from './root.mjs'
import { parse as parseYaml } from 'yaml'
import { loadSlides } from './slidev-split.mjs'

const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const isCode = (p) => /\.(vue|m?[jt]s|css)$/.test(p)

/** The slides of a deck in the order they are shown: { n, file, from, to, text, cls, layout, title }. `content`: the content folder. */
export function deckSlides(deck, content) {
  const files = deck.srcs.map((s) => join('slides', s))
  const glossary = `glossary.${deck.slug}.md`
  if (existsSync(join(content, glossary))) files.push(glossary)
  const out = [], rel = (f) => relative(content, f).split(sep).join('/')
  for (const file of files) {
    for (const s of loadSlides(join(content, file), content)) {
      const key = (k) => s.frontmatter.match(new RegExp(`^${k}:[ \\t]*(.*)$`, 'm'))?.[1].trim().replace(/^(["'])(.*)\1$/, '$2') ?? ''
      out.push({ n: out.length + 1, file: rel(s.file), from: s.from, to: s.to, via: s.via.map((v) => ({ ...v, file: rel(v.file) })), text: `${s.frontmatter}\n${s.content}`, content: s.content, cls: key('class').split(/\s+/).filter(Boolean), layout: key('layout') || 'default',
        title: (s.content.match(/^#\s+(.+)$/m)?.[1] ?? key('title')).replace(/\*\*|`/g, '').replace(/<[^>]+>/g, ' ').trim() })
    }
  }
  return out
}
export const isDemo = (s) => s.cls.includes('demo')

/** What every deck shares, by its path in the content folder. */
const isShared = (p) => /^(theme|setup|layouts|styles|looks|snippets)\/|^global-|^vite\.config|^index\.html$|^uno\.config/.test(p) || !p.includes('/')

/** The code files of the content folder, beside the slides: path → text. */
function parts(content) {
  const out = new Map()
  const walk = (dir) => {
    for (const e of readdirSync(join(content, dir), { withFileTypes: true })) {
      const p = posix.join(dir, e.name)
      if (e.name === 'node_modules' || e.name === 'dist') continue
      if (e.isDirectory()) walk(p)
      else if (isCode(p)) out.set(p, readFileSync(join(content, p), 'utf8'))
    }
  }
  for (const e of readdirSync(content, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!['slides', 'public', 'parked', 'glossary', 'looks', 'node_modules', 'dist'].includes(e.name)) walk(e.name) }
    else if (isCode(e.name)) out.set(e.name, readFileSync(join(content, e.name), 'utf8'))
  }
  return out
}

/** Does `text` (of `from`, or of a slide) name the file `to`? All paths from the content folder. */
function names(text, from, to) {
  const ext = extname(to), stem = basename(to, ext)
  if (ext === '.vue' && new RegExp(`<(?:${esc(stem)}|${esc(stem.replace(/(?<=[a-z0-9])(?=[A-Z])/g, '-').toLowerCase())})[\\s/>]`).test(text)) return true
  if (isCode(to)) {
    for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s+|\bsrc=)(['"])(\.{1,2}\/[^'"]+)\1/g)) {
      const at = posix.normalize(posix.join(posix.dirname(from), m[2].split('?')[0]))
      if (at === to || at === to.slice(0, -ext.length)) return true
    }
    return false
  }
  return new RegExp(`['"\`/(\\s=]${esc(stem)}(?:${esc(ext)})?['"\`?#)\\s]`).test(text)
}

const SHARED = Symbol('shared'), SAMPLE = Symbol('sample'), TOOLS = Symbol('tools')
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

/**
 * The slides that `changes` ([{ path, lines: [[from, to], …] | null, gone? }], paths from the course's root) touch.
 * Returns { slides: Map(slug → sorted numbers), sample, landing, source, tools, why: [text], unused: [path] }; `source`: the gates
 * that read only the sources go over every deck; `tools`: a new version of presentation-course.
 * `decks`: the built decks; `content`, `root`: folders; `old(path)`: the file before the change, or null.
 */
export function selectSlides({ changes, decks, root, content, old = () => null, ignore = [] }) {
  const C = relative(root, content).split(sep).join('/')
  const inContent = (p) => (C === '' ? p : p.startsWith(`${C}/`) ? p.slice(C.length + 1) : null)
  const all = new Map(decks.map((d) => [d.slug, deckSlides(d, content)]))
  const hit = new Map(decks.map((d) => [d.slug, new Set()])), why = [], unused = []
  let code = null, sample = false, landing = false, source = false, tools = false
  // a deck's own settings (decks.json `head`, `addons`): what they name belongs to the whole deck
  const heads = new Map(decks.map((d) => [d.slug, `${d.head ? read(content, join('slides', d.head)) ?? '' : ''}\n${(d.addons ?? []).join('\n')}\n`]))
  const named = (test, text) => { const own = decks.filter((d) => test(heads.get(d.slug), d)); for (const d of own) { whole(d); why.push(`${text}: the settings of ${d.slug} name it`) } return own.length }
  const add = (slug, list) => { for (const n of list) hit.get(slug).add(n); return list.length }
  const whole = (d) => add(d.slug, all.get(d.slug).map((s) => s.n))
  const slidesNaming = (to) => decks.reduce((n, d) => n + add(d.slug, all.get(d.slug).filter((s) => names(s.text, s.file, to)).map((s) => s.n)), 0)
  // the file, then the components that name it, then those that name them; a layout or a setup file among them is in every deck
  const follow = (path) => {
    code ??= parts(content)
    const seen = new Set([path]), todo = [path]
    let n = 0
    for (let p = todo.shift(); p; p = todo.shift()) {
      n += slidesNaming(p)
      for (const [f, text] of code) if (!seen.has(f) && names(text, f, p)) { seen.add(f); todo.push(f) }
    }
    const shared = [...seen].find((f) => f !== path && isShared(f))
    if (shared) n = decks.reduce((sum, d) => sum + whole(d), 0)
    return { n, through: seen.size - 1, shared }
  }
  for (const { path, lines, gone } of changes) {
    if (ignore.some((re) => re.test(path))) continue
    const p = inContent(path)
    let what
    if (p == null) {
      what = sharedOf(path, old, root)
      if (/^config\//.test(path)) { source = true; sample = true; why.push(`${path}: what the gates read`); continue }
      if (what === TOOLS) { tools = true; what = SAMPLE }
    } else if (decks.some((d) => d.head && p === `slides/${d.head}`)) { named((t, d) => p === `slides/${d.head}`, path); continue }
    else if (/^slides\/[^/]+\.md$/.test(p)) {
      let n = 0
      for (const d of decks) {
        const own = all.get(d.slug).filter((s) => s.file === p || s.via.some((v) => v.file === p))
        n += add(d.slug, (lines ? own.filter((s) => [s, ...s.via].some((v) => v.file === p && lines.some(([a, b]) => v.from <= b && a <= v.to))) : own).map((s) => s.n))
      }
      if (n) why.push(`${path}: ${n} slide(s)`)
      continue
    } else if (/^glossary\/.*\.md$/.test(p)) {
      const no = basename(p).slice(0, 2), y = p.match(/^glossary\/(\d{4})\//)?.[1]
      for (const d of decks) if (d.slug.startsWith(`${no}-`) && (y ? String(d.edition) === y : !d.edition)) why.push(`${path}: ${add(d.slug, all.get(d.slug).filter((s) => s.file.startsWith('glossary.')).map((s) => s.n))} glossary slide(s)`)
      continue
    } else if (p === 'decks.json') {
      const was = parse(old(path)), now = parse(read(root, path))
      const before = new Map((was?.decks ?? []).map((d) => [d.slug, JSON.stringify(d)]))
      const own = decks.filter((d) => before.get(d.slug) !== JSON.stringify(now?.decks?.find((x) => x.slug === d.slug)))
      for (const d of own) { whole(d); why.push(`${path}: the entry of ${d.slug}`) }
      const rest = (m) => JSON.stringify({ ...m, decks: 0 })
      // the list page shows the titles
      if (JSON.stringify(was?.decks) !== JSON.stringify(now?.decks)) landing = true
      if (!was || rest(was) !== rest(now)) { sample = landing = true; why.push(`${path}: keys of the course`) }
      continue
    } else if (p === 'datasets.json') {
      why.push(`${path}: ${decks.reduce((n, d) => n + add(d.slug, all.get(d.slug).filter((s) => /<DataCard[\s/>]/.test(s.text)).map((s) => s.n)), 0)} data card(s)`)
      continue
    } else if (/^(notation|terms)\.json$/.test(p)) {
      source = true
      why.push(`${path}: the style gate, and ${decks.reduce((n, d) => n + add(d.slug, all.get(d.slug).filter((s) => s.file.startsWith('glossary.')).map((s) => s.n)), 0)} glossary slide(s)`)
      continue
    }
    else if (/^parked\/|^deck\.|^public\/lectures\.json$|^glossary\./.test(p)) continue
    else if (isShared(p)) what = SHARED
    else if (statOr(join(content, p.split('/')[0])) && !p.startsWith('slides/')) {
      const addon = parse(read(content, `${p.split('/')[0]}/package.json`))?.name
      if (addon && named((t) => t.includes(addon), path)) continue
      // a folder a deck's settings name (the stills of a scene)
      const dir = dirname(p).replace(/^public\/?/, '')
      if (dir.includes('/') && named((t) => t.includes(dir) || t.includes(p.replace(/^public\//, '')), path)) continue
      const { n, through, shared } = follow(p)
      if (n) why.push(`${path}: ${shared ? `every slide, as ${shared} uses it` : `${n} slide(s)`}${through && !shared ? `, through ${through} component(s)` : ''}`)
      else if (!gone) unused.push(path)
      continue
    } else what = SHARED
    if (what === SHARED) { for (const d of decks) whole(d); why.push(`${path}: shared by every deck`) }
    else if (what === SAMPLE) { sample = true; why.push(`${path}: the gates, tried on one deck`) }
    else if (what === 'landing') { landing = true; why.push(`${path}: the list page`) }
  }
  if (sample && ![...hit.values()].some((s) => s.size)) {
    // the deck with the fewest slides among those that have a demo, else the shortest
    const by = [...decks].sort((a, b) => Number(all.get(b.slug).some(isDemo)) - Number(all.get(a.slug).some(isDemo)) || all.get(a.slug).length - all.get(b.slug).length)
    if (by[0]) whole(by[0])
  }
  return { slides: new Map([...hit].filter(([, s]) => s.size).map(([k, s]) => [k, [...s].sort((a, b) => a - b)])), all, sample, landing, source, tools, why, unused }
}
const statOr = (p) => { try { return statSync(p).isDirectory() } catch { return false } }
const read = (root, p) => { try { return readFileSync(join(root, p), 'utf8') } catch { return null } }
const parse = (s) => { try { return JSON.parse(s) } catch { return null } }

/** A file outside the content folder. */
function sharedOf(path, old, root) {
  if (/^landing\//.test(path)) return 'landing'
  if (/^(scripts|config|\.github)\//.test(path)) return SAMPLE
  if (path === 'package.json') {
    // only the version of the gates, or the scripts' names: no slide changes
    const [a, b] = [parse(old(path)), parse(read(root, path))]
    const sorted = (o) => Object.entries(o ?? {}).filter(([k]) => k !== 'presentation-course').sort()
    const own = (x) => JSON.stringify([Object.entries({ ...x, scripts: 0, dependencies: 0, devDependencies: 0 }).sort(), sorted(x.dependencies), sorted(x.devDependencies)])
    if (!a || !b || own(a) !== own(b)) return SHARED
    const pin = (x) => x.dependencies?.['presentation-course'] ?? x.devDependencies?.['presentation-course']
    return pin(a) === pin(b) ? SAMPLE : TOOLS
  }
  if (path === 'pnpm-lock.yaml') {
    // all but presentation-course's own entries the same: its new version; else another dependency changed
    try { return JSON.stringify(locked(old(path))) === JSON.stringify(locked(read(root, path))) ? TOOLS : SHARED } catch { return SHARED }
  }
  return SHARED
}
/** A lockfile without the entries of presentation-course. */
function locked(text) {
  if (!text) throw new Error('no lockfile')
  return parseYaml(text, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([n]) => !/^presentation-course(@|$)/.test(n)).sort(([a], [b]) => (a < b ? -1 : 1))) : v), { maxAliasCount: -1 })
}

/** What changed in the working tree since the merge-base of `ref` and HEAD: [{ path, lines }] (lines null: the whole file) and
 *  the file as it was. null when git cannot resolve `ref`. */
export function gitChanges(ref, root) {
  const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 29 })
  const mb = git('merge-base', ref, 'HEAD')
  if (mb.status !== 0) return null
  const base = mb.stdout.trim()
  // (a name git has to quote stays quoted in the diff: there is no rule for it, so it is every deck)
  const diff = git('-c', 'core.quotePath=false', 'diff', '--unified=0', '--no-color', '--no-ext-diff', '--no-renames', '--relative', '--src-prefix=a/', '--dst-prefix=b/', base)
  if (diff.status !== 0) return null
  const changes = []
  for (const line of diff.stdout.split('\n')) {
    let m
    if ((m = line.match(/^diff --git a\/(.+) b\/\1$/) ?? line.match(/^diff --git (".+)$/))) changes.push({ path: m[1], lines: [] })
    else if (/^(new file|deleted file|Binary files)/.test(line)) { changes.at(-1).lines = null; if (line[0] === 'd') changes.at(-1).gone = true }
    // a pure deletion (count 0) lies between line s and s+1: both slides are looked at
    else if ((m = line.match(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/))) { const s = Number(m[1]), k = Number(m[2] ?? 1); changes.at(-1).lines?.push(k ? [s, s + k - 1] : [s, s + 1]) }
  }
  const fresh = git('-c', 'core.quotePath=false', 'ls-files', '--others', '--exclude-standard', '-z')
  for (const p of fresh.stdout.split('\0').filter(Boolean)) changes.push({ path: p, lines: null })
  const top = git('rev-parse', '--show-prefix').stdout.trim()
  return { base, changes, old: (p) => { const r = git('show', `${base}:${top}${p}`); return r.status === 0 ? r.stdout : null } }
}

/** "07:20-25,03:4 9" → [{ deck, numbers: null | [n] }]; a part without a deck belongs to the deck before it, or to every deck ('*'). */
export function parseAt(text) {
  const out = new Map()
  let deck = '*'
  for (const part of String(text).split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(?:([^:]+):)?(?:(\d+)(?:-(\d+))?)?$/)
    if (!m || (!m[1] && !m[2]) || (m[3] && Number(m[3]) < Number(m[2]))) throw new Error(`"${part}" is no slide: write 07:20, 07:20-25 or 07:`)
    if (m[1]) deck = m[1]
    if (!out.has(deck)) out.set(deck, [])
    if (!m[2]) out.set(deck, null)            // the whole deck, whatever else is named of it
    else if (out.get(deck)) out.get(deck).push(...range(Number(m[2]), Number(m[3] ?? m[2])))
  }
  return out
}
/** The deck a name means (root.mjs findDeck), or an error. */
export function deckOf(name, decks) {
  const d = findDeck(name, decks)
  if (!d) throw new Error(`no deck "${name}"`)
  return d
}
/** parseAt with each deck by its slug ("7:3" and "07:5" are one deck); "*" for a part without a deck. */
export function slidesAt(text, decks) {
  const out = new Map()
  for (const [name, numbers] of parseAt(text)) {
    const slug = name === '*' ? '*' : deckOf(name, decks).slug, had = out.get(slug)
    out.set(slug, had === null || numbers === null ? null : [...(had ?? []), ...numbers])
  }
  return out
}
/** `--at` of a gate: a function (slug) → numbers, or null for all of its slides; undefined for a deck that is not named. */
export function atOf(text, decks) {
  if (!text) return () => null
  const map = slidesAt(text, decks)
  return (slug) => (map.has(slug) ? map.get(slug) : map.get('*'))
}
/** Map(slug → numbers) as `--at` text, runs of numbers joined: "07-x:20-25,31". */
export function atText(slides) {
  return [...slides].map(([slug, list]) => {
    const runs = []
    for (const n of list) runs.length && runs.at(-1)[1] === n - 1 ? (runs.at(-1)[1] = n) : runs.push([n, n])
    return `${slug}:${runs.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(',')}`
  }).join(',')
}
