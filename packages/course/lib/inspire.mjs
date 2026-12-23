// refs.yml (INSPIRE keys, arXiv numbers, DOIs) -> refs.bib. Runs on request, never in a build: refs.bib and the
// stamps are committed.
import { parse } from 'yaml'

const API = 'https://inspirehep.net/api/literature', KINDS = { key: 'texkeys', arxiv: 'arxiv', doi: 'doi' }

export function readRefs(text) {
  const list = parse(text) ?? []
  if (!Array.isArray(list)) throw new Error('the references are not a list')
  return list.map((r, i) => {
    const kind = [...Object.keys(KINDS), 'bibtex'].filter((k) => r?.[k])
    if (kind.length !== 1) throw new Error(`reference ${i + 1}: one of key, arxiv, doi, bibtex is needed`)
    return { kind: kind[0], id: String(r[kind[0]]).trim(), set: r.set ?? {} }
  })
}

const keyOf = (bib) => /@\w+\s*\{\s*([^,\s]+)\s*,/.exec(bib)?.[1]

/** BibTeX text -> Map key -> entry, by counting braces. */
export function entries(bib = '') {
  const out = new Map()
  for (let i = bib.indexOf('@'); i >= 0; i = bib.indexOf('@', i)) {
    let depth = 0, k = bib.indexOf('{', i)
    if (k < 0) break
    for (; k < bib.length; k++) { if (bib[k] === '{') depth++; else if (bib[k] === '}' && --depth === 0) break }
    const e = bib.slice(i, k + 1)
    if (keyOf(e)) out.set(keyOf(e), e)
    i = k + 1
  }
  return out
}

function setField(entry, field, value) {
  const line = `    ${field} = {${value}}`, at = new RegExp(`^\\s*${field}\\s*=\\s*`, 'mi').exec(entry)
  if (!at) return entry.replace(/,?\s*\}\s*$/, () => `,\n${line}\n}`)
  // the old value: up to the comma or closing brace outside braces and quotes
  let k = at.index + at[0].length, depth = 0, quoted = false
  for (; k < entry.length; k++) {
    const c = entry[k]
    if (c === '{') depth++
    else if (c === '}') { if (!depth) break; depth-- }
    else if (c === '"' && !depth) quoted = !quoted
    else if (c === ',' && !depth && !quoted) break
  }
  return entry.slice(0, at.index) + (at[0].startsWith('\n') ? '\n' : '') + line + (entry[k] === '}' ? '\n' : '') + entry.slice(k)
}

export async function fetchText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'course-tools' } })
  if (!r.ok) throw new Error(`INSPIRE answered ${r.status} for ${url}`)
  return r.text()
}

/**
 * @param refs  from readRefs
 * @param {{get?: (url: string) => Promise<string>, bib?: string, stamps?: object, wait?: number}} opt
 *   bib and stamps: the last result; a record INSPIRE has not changed since is taken from there. wait: ms between
 *   records (INSPIRE allows 15 requests in 5 seconds).
 * @returns {{ bib, stamps, changed }}
 */
export async function sync(refs, { get = fetchText, bib = '', stamps = {}, wait = 700 } = {}) {
  const old = entries(bib), out = new Map(), next = {}, changed = []
  const records = new Map()
  for (const [i, r] of refs.entries()) {
    if (r.kind === 'bibtex') {
      const k = keyOf(r.id)
      if (!k) throw new Error(`reference ${i + 1}: no key in the BibTeX entry`)
      if (out.has(k)) throw new Error(`${k} is listed twice`)
      out.set(k, r.id)
      if (old.get(k) !== r.id) changed.push(k)
      continue
    }
    if (i && wait) await new Promise((f) => setTimeout(f, wait))
    const q = `${KINDS[r.kind]}:${r.id}`, found = JSON.parse(await get(`${API}?q=${encodeURIComponent(q)}&size=2&fields=texkeys,updated`)).hits
    if (found.hits.length !== 1) throw new Error(`${r.id}: ${found.hits.length ? `INSPIRE has ${found.total} records for it` : 'INSPIRE has no such record'}`)
    const hit = found.hits[0], key = r.kind === 'key' ? r.id : hit.metadata.texkeys[0]
    if (records.has(hit.id)) throw new Error(`${key} is listed twice`)
    records.set(hit.id, key)
    const stamp = { record: hit.id, updated: hit.updated, ...(Object.keys(r.set).length ? { set: r.set } : {}) }
    next[key] = stamp
    if (old.has(key) && JSON.stringify(stamps[key]) === JSON.stringify(stamp)) { out.set(key, old.get(key)); continue }
    let e = [...entries(await get(hit.links?.bibtex ?? `${API}/${hit.id}?format=bibtex`)).values()][0]
    if (!e) throw new Error(`${key}: INSPIRE sent no BibTeX entry`)
    e = e.replace(/(@\w+\s*\{\s*)[^,\s]+/, (_, a) => a + key)
    for (const [f, v] of Object.entries(r.set)) {
      if (v === null || v === '') throw new Error(`${key}: "${f}" is empty`)
      let depth = 0
      for (const c of String(v).replace(/\\[{}]/g, '')) if ((depth += c === '{' ? 1 : c === '}' ? -1 : 0) < 0) break
      if (depth) throw new Error(`${key}: the braces of "${f}" do not match`)
      e = setField(e, f, String(v))
    }
    out.set(key, e)
    if (old.get(key) !== e) changed.push(key)
  }
  return { bib: [...out.values()].map((e) => e.trim()).join('\n\n') + '\n', stamps: next, changed }
}
