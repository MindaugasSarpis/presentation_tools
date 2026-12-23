// The project's course.yml: where its map, registries, topics, built site and public copy are. Searched from the
// current folder upwards; every path in it is relative to the folder of the file. See README.md, "The project file".
import { createHash } from 'node:crypto'
import { existsSync, globSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { Unreadable, readYaml } from './read.mjs'

export const FILE = 'course.yml'

/** The nearest course.yml at or above `from`: { root, file, ...settings }. */
export function loadConfig(from = process.cwd(), { file } = {}) {
  let at = file ? resolve(file) : null
  for (let d = resolve(from); !at; d = dirname(d)) {
    if (existsSync(join(d, FILE))) at = join(d, FILE)
    else if (dirname(d) === d) throw new Unreadable(`no ${FILE} here or in a folder above ${from}`)
  }
  const data = readYaml(at) ?? {}
  // root: the project, when this file is kept outside it
  return { ...data, root: data.root ? resolve(dirname(at), fill(data.root)) : dirname(at), file: at }
}

/** {id} G1, {lower} g1, and any other key of `vars`; ~ is the home folder. */
export const fill = (text, vars = {}) => String(text).replace(/\{(\w+)\}/g, (all, k) => (k in vars ? vars[k] : all)).replace(/^~(?=\/|$)/, homedir())
export const at = (config, p, vars) => (p === undefined || p === null ? null : isAbsolute(fill(p, vars)) ? fill(p, vars) : join(config.root, fill(p, vars)))
export const rel = (config, p) => relative(config.root, p) || '.'
export const topicVars = (id) => ({ id, lower: String(id).toLowerCase() })

/** Files matching the patterns (relative to the project; `**`, `*`, `{a,b}`), sorted, each once. */
export function matching(config, patterns, vars) {
  const out = new Set()
  for (const p of [patterns].flat().filter(Boolean)) {
    const f = fill(p, vars)
    for (const m of globSync(f, { cwd: config.root })) if (statSync(join(config.root, m)).isFile()) out.add(m)
  }
  return [...out].sort()
}

/** The folder of a written topic, or null: `topics: topics/{id}-*`. */
export function topicDir(config, id) {
  if (!config.topics) return null
  const hits = globSync(fill(config.topics, topicVars(id)), { cwd: config.root }).filter((d) => statSync(join(config.root, d)).isDirectory())
  if (hits.length > 1) throw new Error(`${id}: more than one folder (${hits.join(', ')})`)
  return hits.length ? join(config.root, hits[0]) : null
}

/** A file or a folder of .yml/.yaml files, as a list of files. */
export function filesOf(p) {
  if (!p || !existsSync(p)) return []
  if (!statSync(p).isDirectory()) return [p]
  return globSync('*.{yml,yaml}', { cwd: p }).sort().map((f) => join(p, f))
}

export const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16)
export const hashFiles = (config, files) => hash(files.map((f) => `${f}\0${existsSync(join(config.root, f)) ? readFileSync(join(config.root, f)).toString('base64') : '-'}`).join('\0'))
