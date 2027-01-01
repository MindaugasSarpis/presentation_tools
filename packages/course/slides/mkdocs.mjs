// The MkDocs that builds the workbook: $MKDOCS, else `mkdocs` on the PATH, else the micromamba environment "workbook". It has to
// have mkdocs-material: a bare mkdocs on the PATH is passed over. Looked for before anything is built (build-all, build-site).
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'

const which = (c) => (c.includes('/') ? (existsSync(c) ? c : null) : (process.env.PATH ?? '').split(delimiter).map((d) => join(d, c)).find((p) => existsSync(p)) ?? null)

function usable(file) {
  // mkdocs is a Python script: its own Python says whether the theme is there
  const [, path, name] = readFileSync(file).subarray(0, 300).toString('latin1').match(/^#!\s*(?:(\/\S*python[\d.]*)|\/\S*env\s+(?:-S\s+)?(python[\d.]*))(?:\s.*)?$/m) ?? []
  const python = path ?? (name && which(name))
  const r = python ? spawnSync(python, ['-c', 'import mkdocs, material'], { stdio: 'ignore' }) : spawnSync(file, ['--version'], { stdio: 'ignore' })
  return !r.error && r.status === 0
}

let found
/** { cmd } or { error }. */
export function findMkdocs() {
  if (found) return found
  const own = process.env.MKDOCS
  for (const c of own ? [own] : ['mkdocs', join(homedir(), 'micromamba', 'envs', 'workbook', 'bin', 'mkdocs')]) {
    const file = which(c)
    if (file && usable(file)) return (found = { cmd: file })
  }
  return (found = { error: `no mkdocs with mkdocs-material (${own ? `$MKDOCS is ${own}` : 'on the PATH or in the micromamba environment "workbook"'}): install both, or set $MKDOCS` })
}
