// Read a built MyST site: its page data (_build/site/content/*.json) and the label of every numbered thing.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Unreadable, readJson } from './read.mjs'

/** The topic of a page: its first folder, if that is a topic code (letters and a number). */
export const topicOf = (location) => /^\/?([A-Z]+\d+)\//.exec(location ?? '')?.[1] ?? null

/** Pages as [{ location, topic, title, url, mdast, parts }]; parts are the abstract and the like, set in the page's header. */
export function readSite(dir) {
  const inner = join(dir, '_build/site/content'), at = existsSync(inner) ? inner : dir
  let files = []
  try { files = readdirSync(at).filter((f) => f.endsWith('.json')).sort() } catch (e) { throw new Unreadable(`${dir}: cannot be read (${e.code})`) }
  const pages = files.map((f) => readJson(join(at, f))).filter((p) => p?.mdast && p.location)
  if (!pages.length) throw new Unreadable(`${dir}: no MyST page data here (build the site first: myst build --site)`)
  return pages.map((p) => ({
    location: p.location, topic: topicOf(p.location), title: p.frontmatter?.title ?? p.slug, url: '/' + p.slug.replace(/\./g, '/'), mdast: p.mdast,
    parts: Object.entries(p.frontmatter?.parts ?? {}).filter(([, v]) => v?.mdast).map(([name, v]) => ({ name, mdast: v.mdast })),
  }))
}

/**
 * Visit each node of a page and of its parts: fn(node, "/G1/page.md:12"); false skips what is inside. MyST gives
 * display equations no line: they get the last one seen.
 */
export function visit(page, fn) {
  const tree = (mdast, name) => {
    let line = 1
    const go = (n) => {
      line = n.position?.start?.line ?? line
      if (fn(n, `${name}:${line}`) !== false) (n.children ?? []).forEach(go)
    }
    go(mdast)
  }
  tree(page.mdast, page.location)
  for (const p of page.parts ?? []) tree(p.mdast, `${page.location} (${p.name})`)
}

const USES = new Set(['crossReference', 'captionNumber', 'cite', 'citeGroup', 'footnoteReference', 'footnoteDefinition', 'link'])
/** Nodes that carry the label of something else, or of a footnote. */
export const isRef = (n) => USES.has(n.type)
/** Something of another page shown on this one: ![](#fig-G1-triangle) */
export const isEmbed = (n) => !!n.source?.location && (n.type === 'embed' || n.type === 'container')

/**
 * { label: { kind, number, topic, page, url, tex? } } for equations, figures, tables and other numbered things.
 * A labelled section may have no number. A label step-... names an unnumbered equation that a slide may show.
 */
export function labels(site) {
  const out = {}
  for (const p of site) visit(p, (n) => {
    if (isEmbed(n)) return false
    // MyST labels each heading with its own text; only a label the author wrote counts
    if (isRef(n) || !n.label || n.implicit) return
    const step = n.type === 'math' && /^step-/i.test(n.label)
    if (!step && !n.enumerator && n.type !== 'heading') return
    if (n.label in out) throw new Error(`${p.location}: label "${n.label}" is there twice (also on ${out[n.label].url})`)
    // a part of a figure: MyST keeps its letter, and the figure's number apart
    const number = step || !n.enumerator ? null : `${n.parentEnumerator ?? ''}${n.enumerator}`
    out[n.label] = { kind: step ? 'step' : n.type === 'math' ? 'equation' : n.type === 'heading' ? 'section' : n.kind ?? n.type, number, topic: p.topic, page: p.title, url: `${p.url}#${n.html_id ?? n.identifier}`, ...(n.type === 'math' ? { tex: n.value } : {}) }
  })
  return out
}
