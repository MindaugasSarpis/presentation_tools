// course check <topic>: the steps of course.yml for one topic, each only when its input files changed since it last
// passed (or when it failed then). One line per fault, as file:line of the source; quiet when all is in order.
import { spawnSync } from 'node:child_process'
import { existsSync, globSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, isAbsolute, join, relative } from 'node:path'
import { at, fill, hash, topicDir, topicVars } from './config.mjs'

// file:line, file:line:col, then an optional colon: what presentation-style, MyST, the course checks and most linters print
const AT = /^\s*(?:[-*>•⛔⚠️ ]+\s*)?((?:\.{0,2}\/)?[\w@.~+/-]*[\w-]\.\w+):(\d+)(?::\d+)?:?\s+(.+)$/u
const quote = (s) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`)
const onPath = (cmd) => !!cmd && process.env.PATH.split(delimiter).some((d) => existsSync(join(d, cmd)))

/** The input files of a step for one topic, relative to the project. */
export function inputs(config, step, vars) {
  const out = new Set(), exclude = [step.exclude ?? []].flat().map((p) => fill(p, vars))
  // without the topic's folder a pattern of {dir} would start at the root of the disk
  for (const p of [step.inputs ?? []].flat().filter((p) => vars.dir || !String(p).includes('{dir}')))
    for (const f of globSync(fill(p, vars), { cwd: config.root, exclude })) if (statSync(join(config.root, f)).isFile()) out.add(f)
  return [...out].sort()
}

const fileHashes = (config, files) => Object.fromEntries(files.map((f) => [f, hash(readFileSync(join(config.root, f)))]))

/**
 * Faults in what a step printed: [{ file, line, text }] for each file:line, the rest as { text } when the step failed
 * and named no place. Paths are made relative to the project.
 */
export function faults(config, output, failed, { pattern } = {}) {
  const lines = output.replace(/\x1b\[[\d;]*m/g, '').split('\n').map((l) => l.trimEnd()).filter(Boolean), out = [], seen = new Set()
  const own = pattern ? new RegExp(pattern) : null
  for (const l of lines) {
    const m = AT.exec(l)
    if (!m || /^\s*at\s/.test(l) || /node:internal|node_modules\//.test(m[1])) continue
    const file = isAbsolute(m[1]) ? relative(config.root, m[1]) : m[1].replace(/^\.\//, ''), key = `${file}:${m[2]}: ${m[3]}`
    if (!seen.has(key)) { seen.add(key); out.push({ file, line: +m[2], text: m[3] }) }
  }
  if (own) for (const l of lines) if (own.test(l) && !AT.test(l) && !seen.has(l)) { seen.add(l); out.push({ text: l.trim() }) }
  if (failed && !out.length) out.push(...lines.filter((l) => !/^\s*at\s|^\s*$|^\s*\^+\s*$/.test(l)).slice(-6).map((l) => ({ text: l.trim() })))
  return out
}

/**
 * Run the check of one topic. opt: { all, only: [names], with: [names], log: file, run: (cmd, cwd) => { status, output } }.
 * Returns { lines: [text], ran: [names], skipped: [names], failed: [names], warnings: n }.
 */
export function check(config, id, opt = {}) {
  const steps = config.check?.steps ?? []
  if (!steps.length) throw new Error(`${config.file}: no check.steps`)
  const dir = topicDir(config, id), vars = { ...topicVars(id), dir: dir ? relative(config.root, dir) : '' }
  const stateFile = join(at(config, config.check?.state ?? '.course/check'), `${id}.json`)
  const state = !opt.all && existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {}
  const run = opt.run ?? ((cmd, cwd) => {
    const env = { ...process.env, PATH: [join(config.root, 'node_modules/.bin'), join(import.meta.dirname, '../bin'), process.env.PATH].join(delimiter), FORCE_COLOR: '0' }
    const r = spawnSync(cmd, { cwd, env, shell: true, encoding: 'utf8', maxBuffer: 1e9 })
    return { status: r.status ?? 1, output: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? r.error.message : ''}` }
  })
  const out = { lines: [], ran: [], skipped: [], failed: [], warnings: 0 }, log = []
  for (const step of steps) {
    if (opt.only?.length && !opt.only.includes(step.name)) continue
    if (step.optional && !opt.with?.includes(step.name) && !opt.only?.includes(step.name)) continue
    if (step.written && !dir) { out.skipped.push(`${step.name} (${id} has no folder here)`); continue } // written: only for a topic with its folder
    const files = inputs(config, step, vars), now = fileHashes(config, files), last = state[step.name]
    const changed = files.filter((f) => !last?.files || last.files[f] !== now[f])
    const gone = Object.keys(last?.files ?? {}).some((f) => !(f in now))
    if (last?.ok && !changed.length && !gone && last.run === step.run) { out.skipped.push(`${step.name}${last.at ? ` at ${last.at.slice(11, 16)}` : ''}`); continue }
    if (!files.length && step.inputs) { out.skipped.push(step.name); continue }
    // a step that failed with the same files gets all of them again
    const these = changed.length ? changed : files
    let cmd = fill(step.run, { ...vars, files: files.map(quote).join(' '), changed: these.map(quote).join(' ') })
    if (step.heavy && config.slot && onPath(config.slot.split(' ')[0])) cmd = `${config.slot} ${cmd}`
    const t0 = Date.now(), r = run(cmd, config.root), found = faults(config, r.output, r.status !== 0, { pattern: step.faults })
    log.push(`=== ${step.name} (${((Date.now() - t0) / 1000).toFixed(1)} s, exit ${r.status}): ${cmd}\n${r.output}`)
    out.ran.push(`${step.name}${step.about ? `: ${step.about}` : ''}${/\{changed\}/.test(step.run) ? `, ${these.length} ${these.length === 1 ? 'file' : 'files'}` : ''}`)
    const real = found.filter((f) => !/^warning\b/i.test(f.text)), warn = found.length - real.length
    out.warnings += warn
    if (r.status !== 0 || (real.length && step.strict)) {
      out.failed.push(step.name)
      out.lines.push(...real.map((f) => `${f.file ? `${f.file}:${f.line}: ` : ''}${f.text}  [${step.name}]`))
      if (!real.length) out.lines.push(`the step ${step.name} failed (exit ${r.status}) and named no fault  [${step.name}]`)
      state[step.name] = { files: last?.files ?? {}, ok: false, run: step.run }
    } else {
      if (opt.warnings) out.lines.push(...found.filter((f) => /^warning\b/i.test(f.text)).map((f) => `${f.file ? `${f.file}:${f.line}: ` : ''}${f.text}  [${step.name}]`))
      state[step.name] = { files: now, ok: true, run: step.run, at: new Date().toISOString() }
    }
  }
  mkdirSync(dirname(stateFile), { recursive: true }); writeFileSync(stateFile, JSON.stringify(state, null, 1))
  // the full output of the last run is always kept beside the state; --log names another file
  writeFileSync(stateFile.replace(/\.json$/, '.log'), log.join('\n\n')); if (opt.log) writeFileSync(opt.log, log.join('\n\n'))
  out.log = relative(config.root, opt.log ?? stateFile.replace(/\.json$/, '.log'))
  return out
}
