// Read a built MyST site: its page data (_build/site/content/*.json) and the label of every numbered thing.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Pages as [{ location, topic, title, url, mdast }]. The topic is the page's first folder, if that is a topic code. */
export function readSite(dir) {
  const inner = join(dir, '_build/site/content'), at = existsSync(inner) ? inner : dir
  const pages = readdirSync(at).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(join(at, f), 'utf8'))).filter((p) => p?.mdast && p.location)
  if (!pages.length) throw new Error(`${dir}: no MyST page data here (build the site first: myst build --site)`)
  return pages.map((p) => {
    const folder = p.location.split('/').filter(Boolean)[0]
    return { location: p.location, topic: /^[A-Z]+\d+$/.test(folder) ? folder : null, title: p.frontmatter?.title ?? p.slug, url: '/' + p.slug.replace(/\./g, '/'), mdast: p.mdast }
  })
}

/** Visit each node with the source line it is on. MyST gives display equations no line: they get the last one seen. */
export function visit(page, fn) {
  let line = 1
  const go = (n) => {
    line = n.position?.start?.line ?? line
    if (fn(n, line) !== false) (n.children ?? []).forEach(go)
  }
  go(page.mdast)
}

const USES = new Set(['crossReference', 'captionNumber', 'cite', 'citeGroup', 'footnoteReference', 'footnoteDefinition', 'link'])
/** Nodes that carry the label of something else, or of a footnote. */
export const isRef = (n) => USES.has(n.type)

/**
 * { label: { kind, number, topic, page, url, tex? } } for equations, figures, tables and other numbered things.
 * A labelled section may have no number. A label step-... names an unnumbered equation that a slide may show.
 */
export function labels(site) {
  const out = {}
  for (const p of site) visit(p, (n) => {
    // MyST labels each heading with its own text; only a label the author wrote counts
    if (isRef(n) || !n.label || n.implicit) return
    const step = n.type === 'math' && /^step-/i.test(n.label)
    if (!step && !n.enumerator && n.type !== 'heading') return
    if (n.label in out) throw new Error(`${p.location}: label "${n.label}" is there twice (also on ${out[n.label].url})`)
    out[n.label] = { kind: step ? 'step' : n.type === 'math' ? 'equation' : n.type === 'heading' ? 'section' : n.kind ?? n.type, number: step || !n.enumerator ? null : String(n.enumerator), topic: p.topic, page: p.title, url: `${p.url}#${n.html_id ?? n.identifier}`, ...(n.type === 'math' ? { tex: n.value } : {}) }
  })
  return out
}
