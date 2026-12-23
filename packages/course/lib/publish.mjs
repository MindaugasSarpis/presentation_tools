// course publish: build, read every file for private text, copy into the public repository without deleting, commit,
// push, wait until GitHub Pages has deployed that commit, and test the live pages. A dry run unless opt.real.
// Two forms (course.yml, publish:): `clone` set, the built folder is copied into that clone of another repository;
// without it, the project's own HEAD is pushed to `branch` and its CI deploys it.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { at, fill } from './config.mjs'

// a path of the computer the site was built on; an e-mail address
// (in: the kinds of file read for it; a library's own scripts carry addresses and words of their authors)
const PAGES = ['html', 'htm', 'json', 'md', 'txt', 'xml', 'svg', 'webmanifest']
export const PRIVATE = [
  { name: 'a path of this computer', pattern: String.raw`(?<![\w.~-])(?:/home/[a-z_][\w-]*/|/Users/[A-Za-z][\w-]*/|/mnt/[a-z]/)|[A-Z]:\\{1,2}Users\\|wsl\.localhost` }, // not inside an address: …/en/home/tables/
  { name: 'an e-mail address', pattern: String.raw`\b[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|edu|gov|io|ch|lt|de|uk|fr|eu)\b`, in: PAGES },
]
const TEXT = /\.(html?|js|mjs|cjs|json|css|svg|xml|txt|md|map|webmanifest|xsl|csv|ya?ml)$/i
const sh = (cmd, args, cwd, opt = {}) => { const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1e9, ...opt }); return { ok: r.status === 0, status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}${r.error?.message ?? ''}`.trim() } }
const git = (args, cwd) => sh('git', args, cwd)
const files = (dir) => globSync('**/*', { cwd: dir, exclude: (f) => f === '.git' || f.startsWith('.git/') }).filter((f) => statSync(join(dir, f)).isFile()).sort()

/**
 * Every file of `dir` against the patterns: ["file: what: …text…"]. A pattern is { name, pattern, in: [extensions] }
 * (without `in`: every file). allow: patterns of matches that are fine.
 */
export function privacy(dir, { patterns = [], allow = [] } = {}) {
  const list = [...PRIVATE, ...patterns].map((p) => ({ what: p.name ?? p.pattern, re: new RegExp(p.pattern, 'g'), in: p.in ? new Set([p.in].flat().map((e) => String(e).replace(/^\./, '').toLowerCase())) : null }))
  const ok = allow.map((p) => new RegExp(p)), out = []
  for (const f of files(dir)) {
    const b = readFileSync(join(dir, f)), text = TEXT.test(f) ? b.toString('utf8') : b.toString('latin1'), ext = f.split('.').pop().toLowerCase()
    for (const { what, re, in: kinds } of list) {
      if (kinds && !kinds.has(ext)) continue
      re.lastIndex = 0
      for (let m; (m = re.exec(text)); ) {
        const around = text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).replace(/\s+/g, ' ')
        if (ok.some((a) => a.test(around))) continue
        out.push(`${f}: ${what}: …${around}…`); break
      }
    }
  }
  return out
}

/** What a copy of `from` into `to` would do: { add, change, same, gone } as lists of files. */
export function plan(from, to) {
  const src = files(from), dst = new Set(existsSync(to) ? files(to) : []), out = { add: [], change: [], same: [], gone: [] }
  for (const f of src) {
    if (!dst.has(f)) out.add.push(f)
    else if (readFileSync(join(from, f)).equals(readFileSync(join(to, f)))) out.same.push(f)
    else out.change.push(f)
  }
  const keep = new Set(src)
  out.gone = [...dst].filter((f) => !keep.has(f))
  return out
}

/** The deployment of `sha` on GitHub Pages: 'success', 'failure', 'error', or null while there is none or it runs. */
export function deployed(repo, sha, gh = sh) {
  const d = gh('gh', ['api', `repos/${repo}/deployments?environment=github-pages&sha=${sha}&per_page=5`, '--jq', '.[0].id'])
  if (!d.ok || !d.out) return null
  const s = gh('gh', ['api', `repos/${repo}/deployments/${d.out}/statuses?per_page=1`, '--jq', '.[0].state'])
  return s.ok && ['success', 'failure', 'error'].includes(s.out) ? s.out : null
}

/**
 * opt: { real, delete, noBuild, log: (line) => void, wait: ms, sleep, fetch, gh }. Returns { ok, lines }.
 */
export async function publish(config, opt = {}) {
  const p = config.publish; if (!p) throw new Error(`${config.file}: no publish:`)
  const say = opt.log ?? ((l) => console.log(l)), lines = [], note = (l) => { lines.push(l); say(l) }
  const out = at(config, p.out), clone = p.clone ? at(config, p.clone) : null, repo = p.repo, branch = p.branch ?? 'main'
  if (!out) throw new Error('publish.out: the folder of the built site')
  if (!repo) throw new Error('publish.repo: owner/name of the repository GitHub Pages serves')
  const fail = (l) => { note(`stop: ${l}`); return { ok: false, lines } }
  note(`${opt.real ? 'publish' : 'dry run'}: ${out} → ${clone ? `${clone} (${repo} ${branch})` : `${repo} ${branch}`}`)

  // 1. build
  if (!opt.noBuild) for (const cmd of [p.build ?? []].flat()) {
    const c = `${p.heavy !== false && config.slot && sh('sh', ['-c', `command -v ${config.slot.split(' ')[0]}`]).ok ? `${config.slot} ` : ''}${fill(cmd, { out })}`
    note(`build: ${c}`); const r = sh('sh', ['-c', c], config.root, { stdio: ['ignore', 'pipe', 'pipe'] })
    if (!r.ok) return fail(`the build failed (exit ${r.status}):\n${r.out.split('\n').slice(-8).join('\n')}`)
  }
  if (!existsSync(out)) return fail(`${out}: no built site`)

  // 2. private text, then the project's own checks
  const bad = privacy(out, { patterns: p.private ?? [], allow: p.allow ?? [] })
  if (bad.length) return fail(`private text in ${bad.length} files:\n  ${bad.slice(0, 20).join('\n  ')}${bad.length > 20 ? `\n  … and ${bad.length - 20} more` : ''}`)
  note(`privacy: ${files(out).length} files read, nothing private`)
  for (const cmd of [p.check ?? []].flat()) { const r = sh('sh', ['-c', fill(cmd, { out })], config.root); if (!r.ok) return fail(`${cmd}:\n${r.out.split('\n').slice(-10).join('\n')}`) }

  // 3. the copy
  let sha
  if (clone) {
    if (!existsSync(join(clone, '.git'))) return fail(`${clone}: no clone of ${repo}`)
    const dirty = git(['status', '--porcelain'], clone).out; if (dirty) return fail(`${clone} has changes that are not committed:\n${dirty.split('\n').slice(0, 5).join('\n')}`)
    const fetched = git(['fetch', '-q', 'origin', branch], clone); if (!fetched.ok) return fail(`git fetch: ${fetched.out}`)
    const behind = git(['rev-list', '--count', `HEAD..origin/${branch}`], clone).out; if (+behind) return fail(`${clone} is ${behind} commits behind origin/${branch}: pull first`)
    const pl = plan(out, clone)
    note(`copy: ${pl.add.length} new, ${pl.change.length} changed, ${pl.same.length} the same, ${pl.gone.length} gone from the build${pl.gone.length ? (opt.delete ? ' (deleted: --delete)' : ' (kept; --delete removes them)') : ''}`)
    for (const f of pl.gone.slice(0, 30)) note(`  gone: ${f}`)
    if (pl.gone.length > 30) note(`  … and ${pl.gone.length - 30} more`)
    if (!opt.real) { note('dry run: nothing copied, committed or pushed; the real run: --real'); return { ok: true, lines, plan: pl } }
    if (!pl.add.length && !pl.change.length && !(opt.delete && pl.gone.length)) { note('nothing to publish: the public copy is the same'); return { ok: true, lines, plan: pl } }
    for (const f of [...pl.add, ...pl.change]) { mkdirSync(dirname(join(clone, f)), { recursive: true }); cpSync(join(out, f), join(clone, f)) }
    if (opt.delete) for (const f of pl.gone) rmSync(join(clone, f))
    git(['add', '-A'], clone)
    const source = git(['rev-parse', '--short', 'HEAD'], config.root).out, msg = fill(p.message ?? 'Build of {date} from {source}', { date: new Date().toISOString().slice(0, 10), source })
    const c = git(['commit', '-q', '-m', msg], clone); if (!c.ok) return fail(`git commit: ${c.out}`)
    sha = git(['rev-parse', 'HEAD'], clone).out
    const push = git(['push', 'origin', `HEAD:${branch}`], clone); if (!push.ok) return fail(`git push: ${push.out} (the commit ${sha.slice(0, 7)} stays in ${clone})`)
    note(`pushed ${sha.slice(0, 7)} to ${repo} ${branch}`)
  } else {
    sha = git(['rev-parse', 'HEAD'], config.root).out
    const dirty = git(['status', '--porcelain', '--untracked-files=no'], config.root).out; if (dirty) return fail('the project has changes that are not committed')
    note(`push: ${sha.slice(0, 7)} to origin ${branch}`)
    if (!opt.real) { note('dry run: nothing pushed; the real run: --real'); return { ok: true, lines } }
    const push = git(['push', 'origin', `HEAD:${branch}`], config.root); if (!push.ok) return fail(`git push: ${push.out}`)
  }

  // 4. wait for GitHub Pages, then test the live pages
  const sleep = opt.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))), until = Date.now() + (opt.wait ?? (p.wait ?? 900) * 1000)
  let state = null
  while (!(state = deployed(repo, sha, opt.gh)) && Date.now() < until) await sleep(10000)
  if (state !== 'success') return fail(`GitHub Pages ${state ? `reports ${state}` : 'has not deployed'} ${sha.slice(0, 7)}${state ? '' : ` within ${(p.wait ?? 900) / 60} minutes`}`)
  note(`GitHub Pages deployed ${sha.slice(0, 7)}`)
  const get = opt.fetch ?? fetch, url = (p.url ?? '').replace(/\/$/, ''), failed = []
  for (const path of p.test ?? ['/']) {
    const r = await get(`${url}${path}`, { headers: { 'cache-control': 'no-cache' } }).catch((e) => ({ status: e.message }))
    if (r.status !== 200) failed.push(`${path}: ${r.status}`)
  }
  if (failed.length) return fail(`live pages: ${failed.join(', ')}`)
  note(`live: ${(p.test ?? ['/']).length} pages answer 200 at ${url}`)
  return { ok: true, lines, sha }
}
