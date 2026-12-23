// course brief <topic>: everything a writer or reviewer of one topic needs, in one text of limited size.
// The parts come in a fixed order. When the whole is over the limit, parts are shortened in the order of CUTS
// (the least needed first): first to a short form, then, if still too long, to a pointer to the file.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'
import { closure, loadMap } from './map.mjs'
import { loadNotation, loadTerms } from './notation.mjs'
import { at, filesOf, rel, topicDir, topicVars, fill } from './config.mjs'
import { readJson, readYaml } from './read.mjs'

export const LIMIT = 40000
// which part is shortened first when the brief is too long
const CUTS = ['own labels', 'terms available', 'labels to cite', 'sources', 'sections', 'symbols available', 'format rules', 'owned']

const clip = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s }
// headings of an included file go below the brief's own: # -> ###, ## -> ####
const demote = (s) => s.split(/(^(?:```|~~~)[^\n]*\n[\s\S]*?^(?:```|~~~)[^\n]*$)/m).map((x, i) => (i % 2 ? x : x.replace(/^(#{1,4})(?=\s)/gm, '##$1'))).join('')
const outsideCode = (s) => s.replace(/^(```+|~~~+)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, (m) => m.replace(/[^\n]/g, ''))

/** The pages of a written topic: [{ file, title, line heads: [[line, text]] }]. */
export function topicPages(dir) {
  const y = existsSync(join(dir, 'topic.yml')) ? parse(readFileSync(join(dir, 'topic.yml'), 'utf8')) ?? {} : {}
  const list = y.pages ?? []
  return {
    state: y.state ?? null,
    pages: list.map((file) => {
      const p = join(dir, file)
      if (!existsSync(p)) return { file, missing: true, heads: [] }
      const text = readFileSync(p, 'utf8').replace(/\r\n?/g, '\n'), title = /^---\n[\s\S]*?^title:\s*["']?(.*?)["']?\s*$/m.exec(text)?.[1] ?? null
      const heads = outsideCode(text).split('\n').flatMap((l, i) => (/^##\s/.test(l) ? [[i + 1, l.replace(/^##\s+/, '')]] : []))
      return { file, title, heads }
    }),
  }
}

function registry(config) {
  const symbols = filesOf(at(config, config.notation)).flatMap((f) => loadNotation(f))
  const terms = filesOf(at(config, config.terms)).flatMap((f) => loadTerms(f))
  return { symbols, terms }
}

const symbolLine = (s) => `${s.macro}${s.args ? '{…}'.repeat(s.args) : ''}  ${s.tex ? `= ${s.tex}` : ''}  ${clip(s.meaning, 90)}`.replace(/\s+$/, '')
const termLine = (t) => `${t.term}${t.other_names?.length ? ` (${t.other_names.join(', ')})` : ''}: ${clip(t.meaning, 110)}`

/** The brief as text, and what was shortened: { text, size, cut: [[part, 'short'|'pointer']], over } */
export function brief(config, id, { limit = config.brief?.limit ?? LIMIT } = {}) {
  const mapFile = at(config, config.map), map = loadMap(mapFile), t = map.topics.get(id)
  if (!t) throw new Error(`${id} is not in ${rel(config, mapFile)}`)
  const needs = closure(map, [id]), order = [...map.topics.keys()], before = order.filter((x) => needs.has(x))
  const title = (x) => `${x} ${map.topics.get(x)?.title ?? '(not in the map)'}`
  const by = order.filter((x) => map.topics.get(x).needs.includes(id))
  const routes = Object.entries(map.routes).filter(([, r]) => `${r.topics} ${r.assumes ?? ''}`.split(/\s+/).some((p) => p === id || ((m) => m && m[1] === id.replace(/\d+$/, '') && +m[2] <= +id.replace(/^\D+/, '') && +id.replace(/^\D+/, '') <= +m[3])(/^([A-Z]+)(\d+)-(\d+)$/.exec(p)))).map(([k, r]) => r.name ?? k)
  const dir = topicDir(config, id), written = dir ? topicPages(dir) : null
  const skeleton = config.skeletons ? at(config, config.skeletons, topicVars(id)) : null
  // a skeleton that is only on another branch (skeletonsFrom: origin/skeleton)
  let skeletonText = skeleton && existsSync(skeleton) ? readFileSync(skeleton, 'utf8') : null, skeletonName = skeleton && rel(config, skeleton)
  if (skeleton && skeletonText === null && config.skeletonsFrom) {
    const r = spawnSync('git', ['show', `${config.skeletonsFrom}:${rel(config, skeleton)}`], { cwd: config.root, encoding: 'utf8' })
    if (r.status === 0) { skeletonText = r.stdout; skeletonName = `${config.skeletonsFrom}:${rel(config, skeleton)}` }
  }
  const hasSkeleton = skeletonText !== null
  const parts = []
  // forms of a part: full; short (names only); near (names of the topics it needs directly only); pointer (where to read)
  const part = (name, full, short, pointer, near) => parts.push({ name, full: full.trim(), short: (short ?? full).trim(), near: (near ?? short ?? full).trim(), pointer: (pointer ?? short ?? full).trim(), level: 'full' })
  const direct = new Set(t.needs), rest = (list, what, file) => { const n = list.length; return n ? `\nAnd ${n} ${what} of the topics it needs through others: ${file}` : '' }

  // the place in the map
  const place = [
    `${map.tracks[id.replace(/\d+$/, '')] ?? ''} · ${t.level} · ${t.hours} h · ${t.kind}${written ? ` · written, state ${written.state}: ${rel(config, dir)}` : hasSkeleton ? ` · not written; skeleton ${skeletonName}` : ' · not written, no skeleton'}`,
    t.after && `After it the reader can: ${t.after}`, t.lhcb && `At LHCb: ${t.lhcb}`,
    `Needs directly: ${t.needs.map(title).join('; ') || 'nothing'}`,
    `Needed by: ${by.map(title).join('; ') || 'no topic'}`, routes.length && `On the routes: ${routes.join('; ')}`,
    `Refer only to the topics it needs, directly or through others; any other topic by a link to its page only.`,
  ].filter(Boolean).join('\n')
  part('place', place)

  const assumed = before.map((x) => `- ${title(x)}: ${map.topics.get(x).after ?? ''}`.replace(/: $/, ''))
  part('may assume', assumed.length ? assumed.join('\n') : 'Nothing: it is at the start of the map.', before.map(title).join('; ') || 'Nothing.')

  const { symbols, terms } = registry(config)
  const mine = symbols.filter((s) => s.topic === id), myTerms = terms.filter((x) => x.topic === id)
  const theirs = symbols.filter((s) => needs.has(s.topic)), theirTerms = terms.filter((x) => needs.has(x.topic))
  const regFiles = [config.notation, config.terms].filter(Boolean).join(', ')
  part('owned', [`Symbols ${id} defines (${mine.length}):`, ...mine.map(symbolLine), `Terms ${id} defines (${myTerms.length}):`, ...myTerms.map(termLine)].join('\n'),
    `Symbols ${id} defines: ${mine.map((s) => s.macro).join(' ') || 'none'}\nTerms ${id} defines: ${myTerms.map((x) => x.term).join('; ') || 'none'}`,
    `${mine.length} symbols and ${myTerms.length} terms with topic ${id} in ${regFiles}`)
  part('symbols available', [`Symbols of the topics it needs (${theirs.length}); one macro each, a new one goes in the file of ${id}:`, ...theirs.map((s) => `${s.topic}  ${symbolLine(s)}`)].join('\n'),
    `Symbols of the topics it needs: ${theirs.map((s) => s.macro).join(' ') || 'none'}`, `${theirs.length} symbols of the topics it needs in ${config.notation}`,
    `Symbols of ${t.needs.join(', ') || 'no topic'}: ${theirs.filter((s) => direct.has(s.topic)).map((s) => s.macro).join(' ') || 'none'}${rest(theirs.filter((s) => !direct.has(s.topic)), 'symbols', config.notation)}`)
  part('terms available', [`Terms of the topics it needs (${theirTerms.length}):`, ...theirTerms.map((x) => `${x.topic}  ${termLine(x)}`)].join('\n'),
    `Terms of the topics it needs: ${theirTerms.map((x) => x.term).join('; ') || 'none'}`, `${theirTerms.length} terms of the topics it needs in ${config.terms}`,
    `Terms of ${t.needs.join(', ') || 'no topic'}: ${theirTerms.filter((x) => direct.has(x.topic)).map((x) => x.term).join('; ') || 'none'}${rest(theirTerms.filter((x) => !direct.has(x.topic)), 'terms', config.terms)}`)

  // labels: from the last build
  // labels: several files may be named (this build, a build of all branches); the first that has a label wins
  const labelFiles = [config.labels ?? []].flat().map((f) => at(config, f)).filter((f) => existsSync(f))
  const labels = labelFiles.length ? Object.assign({}, ...labelFiles.reverse().map(readJson)) : null
  if (!labels) part('labels to cite', `No ${[config.labels ?? 'labels file'].flat().join(' or ')} yet: build the site first. A topic not on this branch is linked as [words](${before[0] ?? 'ID'}).`)
  else {
    const cite = Object.entries(labels).filter(([, l]) => needs.has(l.topic)), own = Object.entries(labels).filter(([, l]) => l.topic === id)
    const absent = before.filter((x) => !cite.some(([, l]) => l.topic === x))
    const note = absent.length ? `Not built here, so no labels (cite by a link [words](${absent[0]}) to its page): ${absent.join(', ')}` : ''
    part('labels to cite', [`Labels of the topics it needs (${cite.length}), cited as [](#label):`, ...cite.map(([k, l]) => `${k}  ${l.number ?? ''}  ${l.tex ? clip(l.tex, 70) : clip(l.page, 50)}`), note].filter(Boolean).join('\n'),
      [`Labels of the topics it needs: ${cite.map(([k]) => k).join(' ') || 'none'}`, note].filter(Boolean).join('\n'), `${cite.length} labels of the topics it needs in ${labelFiles.map((f) => rel(config, f)).join(', ')}. ${note}`,
      [`Labels of ${t.needs.join(', ')}: ${cite.filter(([, l]) => direct.has(l.topic)).map(([k]) => k).join(' ') || 'none'}${rest(cite.filter(([, l]) => !direct.has(l.topic)), 'labels', labelFiles.map((f) => rel(config, f)).join(', '))}`, note].filter(Boolean).join('\n'))
    const pages = [...new Set(own.map(([, l]) => l.page))]
    part('own labels', [`Labels of ${id} (${own.length}), by page:`, ...pages.map((p) => `${p}: ${own.filter(([, l]) => l.page === p).map(([k, l]) => `${k.replace(new RegExp(`^(\\w+)-${id}-`), '$1-')}${l.number ? ` ${l.number}` : ''}`).join(', ')}`)].join('\n'),
      `Labels of ${id}: ${own.length} (${[...new Set(own.map(([, l]) => l.kind))].map((k) => `${own.filter(([, l]) => l.kind === k).length} ${k}`).join(', ')}), in ${labelFiles.map((f) => rel(config, f)).join(', ')}`)
  }

  // sources
  const res = filesOf(at(config, config.sources)).flatMap((f) => { const r = readYaml(f)?.resources ?? {}; return [...(r[id] ?? []), ...(r[`across-${id.replace(/\d+$/, '')}`] ?? [])].map((x) => ({ ...x, file: rel(config, f) })) })
  part('sources', res.length ? res.map((s) => `- ${s.cite}${s.url ? ` <${s.url}>` : ''}${s.note ? `: ${clip(s.note, 120)}` : ''}`).join('\n') : 'None in the map.', res.map((s) => `- ${clip(s.cite, 110)}`).join('\n') || 'None.', `${res.length} sources for ${id} in ${config.sources}`)

  // sections: the pages of the written topic, else the skeleton
  if (written) {
    const full = written.pages.map((p) => `${p.file}${p.missing ? ' (not written yet)' : `: ${p.title ?? ''}`}${p.heads.map(([l, h]) => `\n  ${l}: ${h}`).join('')}`).join('\n')
    const short = written.pages.map((p) => `${p.file}${p.missing ? ' (not written yet)' : `: ${p.title ?? ''}`}`).join('\n')
    part('sections', `${full}${hasSkeleton ? `\nThe plan before it was written: ${skeletonName}` : ''}`, short, `${written.pages.length} pages in ${rel(config, dir)}/topic.yml`)
  } else if (hasSkeleton) {
    const s = demote(skeletonText.trim())
    part('sections', s, s.split('\n').filter((l) => /^#{3,}\s/.test(l)).join('\n'), `the skeleton ${skeletonName}`)
  } else part('sections', 'No skeleton and no pages yet.')

  // format rules and checks of the project
  const read = [config.brief?.read ?? []].flat().map((f) => at(config, f)).filter((f) => existsSync(f))
  if (read.length) part('format rules', read.map((f) => `### ${rel(config, f)}\n${demote(readFileSync(f, 'utf8').trim())}`).join('\n\n'),
    read.map((f) => `### ${rel(config, f)}\n${demote(readFileSync(f, 'utf8')).split('\n').filter((l) => /^#{3,}\s/.test(l) || /^\*\*/.test(l)).map((l) => clip(l, 120)).join('\n')}`).join('\n\n'),
    `Read before writing: ${read.map((f) => rel(config, f)).join(', ')}`)
  // brief.more: files the brief names but does not include, read when a question needs them
  const more = [config.brief?.more ?? []].flat().filter((f) => existsSync(at(config, f)))
  if (more.length) { const p = parts.find((x) => x.name === 'format rules'), line = `More detail, when a question needs it: ${more.join(', ')}`; if (p) for (const k of ['full', 'short']) p[k] += `\n\n${line}`; else part('format rules', line) }
  if (config.brief?.check) part('how to check', fill(config.brief.check, topicVars(id)))

  const render = () => [`# Brief: ${id} ${t.title}`, ...parts.map((p) => `## ${p.name[0].toUpperCase()}${p.name.slice(1)}${p.level === 'full' ? '' : ` (${p.level === 'short' ? 'shortened' : p.level === 'near' ? 'only the topics it needs directly' : 'see the file'})`}\n${p[p.level]}`)].join('\n\n') + '\n'
  let text = render(); const done = []
  for (const level of ['short', 'near', 'pointer'])
    for (const name of CUTS) {
      if (text.length <= limit) break
      const p = parts.find((x) => x.name === name); if (!p || p[level] === p[p.level]) continue
      p.level = level; text = render(); done.push([name, level])
    }
  // then give back, most needed first, what still fits
  const LEVELS = ['full', 'short', 'near', 'pointer']
  for (const name of [...CUTS].reverse()) {
    const p = parts.find((x) => x.name === name); if (!p || p.level === 'full') continue
    for (const level of LEVELS.slice(0, LEVELS.indexOf(p.level))) {
      const was = p.level; p.level = level; const t = render()
      if (t.length <= limit) { text = t; done.push([name, level]); break }
      p.level = was
    }
  }
  // in the order in which they were shortened; a part shortened twice is named with its last form
  const cut = done.filter(([n], i) => !done.slice(i + 1).some(([m]) => m === n)).filter(([n]) => parts.find((x) => x.name === n).level !== 'full')
  return { text, size: text.length, cut, over: text.length > limit, limit }
}

export const briefRule = `Parts are shortened, least needed first, when the brief is over its limit: ${CUTS.join(', ')}; first to a short form (names only), then to the names of the topics it needs directly, then to a pointer to the file.`
