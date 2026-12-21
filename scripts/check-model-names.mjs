#!/usr/bin/env node
// No model names in the repository: the tracked files and the commit messages of the pushed range are scanned for the
// names in scripts/model-names.json (`names`, whole words, any case). A match inside a span that one of its `allow`
// patterns covers is let through (the commit trailer, the CLAUDE.md file name, `.claude/` paths, the audio codec);
// the files under `skip` (the list itself, the test's fixtures) are not read. The names live only in those files.
// A commit committed before `messagesSince` (the check's own landing) is not read when it is also old by its place in
// history: an ancestor of origin/main, or a commit none of whose ancestors was committed on or after `messagesSince`.
// A range that brings older history into main (a release branch's merge) would otherwise fail on messages that cannot
// be rewritten without a force-push; a commit given an old date on top of newer history is still read. The summary
// line counts the messages read and the ones skipped; --verbose lists the skipped.
//
//   node scripts/check-model-names.mjs [--range A..B] [--no-files] [--no-commits] [--verbose] [--root DIR] [--config FILE]
//
// The range, when not given: a push's before..after, a pull request's base..head (from GITHUB_EVENT_PATH), else the
// nearest tag..HEAD (a dispatched run, a local run). Exit 0 clean, 1 on any hit, 2 on a bad argument or a git error.
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

export const CONFIG = new URL('./model-names.json', import.meta.url).pathname
export const readConfig = (file = CONFIG) => JSON.parse(readFileSync(file, 'utf8'))

// the config's regular expressions, built once
export function compile(cfg) {
  const words = cfg.names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return {
    find: new RegExp(`\\b(${words})\\b`, 'gi'),
    allow: cfg.allow.map((a) => ({ re: new RegExp(a.pattern, (a.flags ?? '').replace('g', '') + 'g'), paths: a.paths ?? null, why: a.why })),
    skip: cfg.skip ?? [],
    since: cfg.messagesSince ? Date.parse(cfg.messagesSince) : null,
  }
}

export const skipped = (path, c) => c.skip.some((s) => (s.endsWith('/') ? path.startsWith(s) : path === s))

// The hits in a text: [{ line, col, name, text }]. `path` picks the allow patterns scoped to a file.
export function scanText(text, path, c) {
  const hits = []
  const rules = c.allow.filter((a) => !a.paths || a.paths.includes(path))
  text.split('\n').forEach((raw, i) => {
    let line = raw
    for (const a of rules) line = line.replace(a.re, (m) => ' '.repeat(m.length))   // an allowed span is blanked
    for (const m of line.matchAll(c.find)) hits.push({ line: i + 1, col: m.index + 1, name: m[0], text: raw.trim().slice(0, 160) })
  })
  return hits
}

const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 << 20 })

export function scanFiles(root, c) {
  const out = []
  for (const path of git(root, ['ls-files', '-z']).split('\0').filter(Boolean)) {
    if (skipped(path, c)) continue
    let buf
    try { buf = readFileSync(join(root, path)) } catch { continue }   // a deleted, not yet staged file
    if (buf.subarray(0, 8000).includes(0)) continue                     // binary
    for (const h of scanText(buf.toString('utf8'), path, c)) out.push({ where: `${path}:${h.line}:${h.col}`, ...h })
  }
  return out
}

const tryGit = (root, args) => { try { return git(root, args) } catch { return null } }

// The commits under the range's tips that were committed on or after `since` (ms), or have such an ancestor: a commit
// outside this set is old by its place in history, not only by its date. A parent missing from a shallow clone counts
// as old.
export function laterHistory(root, range, since) {
  const tips = git(root, ['rev-parse', range]).split('\n').filter((l) => l && !l.startsWith('^'))
  const later = new Set()
  if (!tips.length) return later
  for (const line of git(root, ['log', '--topo-order', '--reverse', '--format=%H %ct %P', ...tips]).split('\n')) {
    const [sha, ct, ...parents] = line.trim().split(' ')
    if (!sha) continue
    if (Number(ct) * 1000 >= since || parents.some((p) => later.has(p))) later.add(sha)
  }
  return later
}

// The range's commit messages: { hits, read, skipped: [{ sha, date, subject, why }] }. A commit committed before
// `messagesSince` is skipped when it is an ancestor of `mainRef` (when that ref exists) or has no ancestor committed
// on or after it (laterHistory); one with an old date on top of later history is read.
export function readCommits(root, range, c, { mainRef = 'origin/main' } = {}) {
  const out = { hits: [], read: 0, skipped: [] }
  const recs = git(root, ['log', '--format=%H%x00%cI%x00%B%x1e', range]).split('\x1e')
    .map((rec) => rec.replace(/^\n/, '').split('\0')).filter(([sha, , body]) => sha && body != null)
  let later = null
  let onMain = null
  for (const [sha, date, body] of recs) {
    if (c.since != null && Date.parse(date) < c.since) {
      later ??= laterHistory(root, range, c.since)
      if (onMain == null) {
        const main = mainRef && tryGit(root, ['rev-parse', '--verify', '-q', `${mainRef}^{commit}`])
        onMain = new Set(main ? git(root, ['rev-list', main.trim()]).split('\n').filter(Boolean) : [])
      }
      const why = onMain.has(sha) ? `on ${mainRef}` : !later.has(sha) ? 'no later ancestor' : null
      if (why) {
        out.skipped.push({ sha, date, subject: body.split('\n')[0], why })
        continue                 // written before the check existed: history is not rewritten
      }
    }
    out.read++
    for (const h of scanText(body, '', c)) out.hits.push({ where: `commit ${sha.slice(0, 12)}, message line ${h.line}`, ...h })
  }
  return out
}

export const scanCommits = (root, range, c, opt) => readCommits(root, range, c, opt).hits

// the pushed range for this run
export function defaultRange(root, env = process.env) {
  const zero = /^0+$/
  try {
    if (env.GITHUB_EVENT_PATH) {
      const ev = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'))
      if (env.GITHUB_EVENT_NAME === 'push' && ev.before && ev.after && !zero.test(ev.before)) return `${ev.before}..${ev.after}`
      if (env.GITHUB_EVENT_NAME === 'pull_request' && ev.pull_request) return `${ev.pull_request.base.sha}..${ev.pull_request.head.sha}`
    }
  } catch { /* no event: the tag below */ }
  try { return `${git(root, ['describe', '--tags', '--abbrev=0', 'HEAD']).trim()}..HEAD` } catch { return 'HEAD^!' }
}

// ---- the command line ---------------------------------------------------------------------------
if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const argv = process.argv.slice(2)
  const opt = { range: '', files: true, commits: true, verbose: false, root: process.cwd(), config: CONFIG }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--range') opt.range = argv[++i]
    else if (a === '--root') opt.root = argv[++i]
    else if (a === '--config') opt.config = argv[++i]
    else if (a === '--no-files') opt.files = false
    else if (a === '--no-commits') opt.commits = false
    else if (a === '--verbose') opt.verbose = true
    else { console.error(`unknown argument ${a}\nusage: node scripts/check-model-names.mjs [--range A..B] [--no-files] [--no-commits] [--verbose] [--root DIR] [--config FILE]`); process.exit(2) }
  }
  try {
    opt.root = git(opt.root, ['rev-parse', '--show-toplevel']).trim()
    const c = compile(readConfig(opt.config))
    const hits = []
    if (opt.files) hits.push(...scanFiles(opt.root, c))
    const range = opt.commits ? opt.range || defaultRange(opt.root) : ''
    const msgs = range ? readCommits(opt.root, range, c) : null
    if (msgs) hits.push(...msgs.hits)
    for (const h of hits) console.log(`${h.where}: "${h.name}" in: ${h.text}`)
    if (msgs && opt.verbose) {
      for (const s of msgs.skipped) console.log(`skipped commit ${s.sha.slice(0, 12)} ${s.date} (${s.why}): ${s.subject.slice(0, 100)}`)
    }
    const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`
    const what = !msgs ? ''
      : `, ${plural(msgs.read, 'commit message')} read in ${range}`
        + (msgs.skipped.length ? `, ${msgs.skipped.length} skipped as committed before messagesSince${opt.verbose ? '' : ' (--verbose lists them)'}` : '')
    console.log(`model names: ${plural(hits.length, 'hit')} (${opt.files ? 'tracked files' : 'no files'}${what})`)
    process.exit(hits.length ? 1 : 0)
  } catch (e) {
    console.error(`check-model-names: ${e.message}`)
    process.exit(2)
  }
}
