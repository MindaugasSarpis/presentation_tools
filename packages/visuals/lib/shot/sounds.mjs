// The shots' sounds: sounds/<id>/sound.yaml (lib/engine/sound.schema.json), a pinned file or a synthesis recipe whose
// output is pinned. Node only.
//
//   loadSounds(root) → [{ id, dir, spec }]          every sounds/<id>/sound.yaml, validated
//   soundPath(s, { make, fetch }) → { path } | { path: null, why }
//       a file sound: the inputs cache (~/.cache/slidev-visuals/inputs/<name>, $SLIDEV_VISUALS_INPUTS), fetched from
//       its url with `fetch` (a private input too: the cache only, never git); a synthesised one: the sounds cache
//       (~/.cache/slidev-visuals/sounds/<sha16>-<name>), made by its recipe with `make` (the outreach env's python,
//       isolated) and refused unless it has the pinned bytes
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync, copyFileSync } from 'node:fs'
import { join, resolve as resolvePath } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { parse } from 'yaml'
import Ajv2020 from 'ajv/dist/2020.js'
import { cacheDir } from '../data.mjs'

const SCHEMA = JSON.parse(readFileSync(new URL('../engine/sound.schema.json', import.meta.url), 'utf8'))
let validator = null
const validate = () => (validator ||= new Ajv2020({ allErrors: true, strict: true }).compile(SCHEMA))
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const ENV_BIN = join(homedir(), 'micromamba', 'envs', 'outreach_talks', 'bin')
export const inputsDir = (env = process.env) => env.SLIDEV_VISUALS_INPUTS || join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'slidev-visuals', 'inputs')

export function loadSounds(root) {
  const dir = join(root, 'sounds')
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'sound.yaml'))).map((d) => {
    const spec = parse(readFileSync(join(dir, d.name, 'sound.yaml'), 'utf8'))
    const v = validate()
    if (!v(spec)) throw new Error(`sounds/${d.name}/sound.yaml: ${v.errors.map((e) => `${e.instancePath || 'the spec'} ${e.message}`).join('; ')}`)
    if (spec.id !== d.name) throw new Error(`sounds/${d.name}/sound.yaml: id ${spec.id} is not its folder's name`)
    if (!spec.synth && !spec.file.url && !spec.file.private) throw new Error(`sounds/${d.name}: a file sound needs a url or private: true`)
    return { id: spec.id, dir: join(dir, d.name), spec }
  }).sort((a, b) => a.id.localeCompare(b.id))
}

export const synthPath = (s) => join(cacheDir(), 'sounds', `${s.spec.file.sha256.slice(0, 16)}-${s.spec.file.name}`)

export async function soundPath(s, { make = false, fetch: doFetch = false, log = () => {} } = {}) {
  const f = s.spec.file
  if (!s.spec.synth) {
    const p = join(inputsDir(), f.name)
    if (!existsSync(p) && doFetch && f.url) {
      log(`  fetch ${f.name} ← ${f.url}`)
      const r = await fetch(f.url, { redirect: 'follow' })
      if (!r.ok) return { path: null, why: `HTTP ${r.status} from ${f.url}` }
      mkdirSync(inputsDir(), { recursive: true })
      const tmp = `${p}.part`
      writeFileSync(tmp, Buffer.from(await r.arrayBuffer()))
      if (sha(tmp) !== f.sha256) { rmSync(tmp); return { path: null, why: `${f.url} does not give the pinned sha256 ${f.sha256.slice(0, 12)}…` } }
      renameSync(tmp, p)
    }
    if (!existsSync(p)) return { path: null, why: `not in the inputs cache: ${p}${f.url ? ` (visuals sound ${s.id} --fetch)` : ''}` }
    if (sha(p) !== f.sha256) return { path: null, why: `${p} is not the pinned ${f.sha256.slice(0, 12)}…` }
    return { path: p }
  }
  const p = synthPath(s)
  if (existsSync(p) && sha(p) === f.sha256) return { path: p }
  if (!make) return { path: null, why: `not made yet (visuals sound ${s.id})` }
  const work = mkdtempSync(join(tmpdir(), `visuals-sound-${s.id}-`))
  try {
    const out = join(work, f.name)
    const python = process.env.SLIDEV_VISUALS_PYTHON || (existsSync(join(ENV_BIN, 'python')) ? join(ENV_BIN, 'python') : 'python3')
    const [tool, ...args] = s.spec.synth.run.map((a) => (a === '{out}' ? out : a))
    const cmd = tool === 'python' ? [python, '-I', resolvePath(s.dir, args[0]), ...args.slice(1)] : [tool, ...args]
    log(`  make  ${s.id}: ${cmd.map((c) => c.replace(homedir(), '~')).join(' ')}`)
    const r = spawnSync(cmd[0], cmd.slice(1), { cwd: work, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}`, PYTHONHASHSEED: '0', PYTHONDONTWRITEBYTECODE: '1' } })
    if (r.status !== 0) return { path: null, why: `the recipe exited ${r.status}: ${String(r.stderr).slice(-600)}` }
    const got = sha(out)
    if (got !== f.sha256) return { path: null, why: `the recipe gave ${got.slice(0, 12)}…, not the pinned ${f.sha256.slice(0, 12)}… (a tool's version moved? ${JSON.stringify(s.spec.synth.tools || {})})` }
    mkdirSync(join(cacheDir(), 'sounds'), { recursive: true })
    copyFileSync(out, `${p}.part`); renameSync(`${p}.part`, p)   // the cache may be on another file system than the temp dir
    return { path: p, made: true }
  } finally { rmSync(work, { recursive: true, force: true }) }
}
