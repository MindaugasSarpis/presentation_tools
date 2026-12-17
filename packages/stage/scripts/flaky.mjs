// The flaky list (scripts/flaky.json): scenarios of the venue suite and gates of the takeover fidelity that failed on
// CI and passed on a re-run of the same commit. A listed scenario that fails is run once more in the same process; it
// passes as "passed on retry", and the retry is said in the suite's summary and in a JSON report line. A scenario not
// on the list never retries; a listed one that fails twice fails the suite. Each entry carries `until` (a date at most
// MAX_DAYS after it was added); past it the entry is ignored and the suite warns, so the list cannot hide a scenario
// for good.
//
//   node scripts/flaky.mjs check                       the list's problems (exit 1) and its expired entries (warned)
//   node scripts/flaky.mjs summary [--annotate] FILE   the report lines in FILE as Markdown, for a CI job summary
//                                                      (--annotate: also a ::warning:: line for each, on stdout)
//
// Hooks, for rehearsing it: STAGE_FLAKY_FORCE="name[:n],…" fails the first n attempts (default 1) of those scenarios
// after they have run (listed or not); STAGE_FLAKY_REPORT=FILE appends each report line to FILE (JSON lines);
// STAGE_FLAKY_TODAY=YYYY-MM-DD stands in for today.
import { readFileSync, appendFileSync } from 'node:fs'

export const LIST = new URL('./flaky.json', import.meta.url).pathname
export const MAX_DAYS = 45
const DATE = /^\d{4}-\d{2}-\d{2}$/
const RUN = /^\d+\/\d+$/   // a CI run id and its attempt, as retro-data §5.2 gives them
const SUITES = ['venue', 'fidelity']

const day = (s) => Date.parse(s + 'T00:00:00Z')
export const today = (env = process.env) => env.STAGE_FLAKY_TODAY && DATE.test(env.STAGE_FLAKY_TODAY) ? env.STAGE_FLAKY_TODAY : new Date().toISOString().slice(0, 10)

export function readList(file = LIST) { return JSON.parse(readFileSync(file, 'utf8')) }

// What is wrong with an entry (an empty list: nothing). An entry with a problem is never used.
export function entryProblems(e) {
  const p = []
  if (!e || typeof e !== 'object') return ['not an object']
  if (!SUITES.includes(e.suite)) p.push(`suite is ${SUITES.join(' or ')}, not ${JSON.stringify(e.suite)}`)
  if (typeof e.scenario !== 'string' || !e.scenario) p.push('no scenario')
  if (e.browser != null && !['chromium', 'webkit'].includes(e.browser)) p.push(`browser is chromium or webkit, not ${JSON.stringify(e.browser)}`)
  if (!Array.isArray(e.evidence) || !e.evidence.length || !e.evidence.every((r) => RUN.test(r))) p.push('evidence is a list of CI runs as "run/attempt"')
  if (!DATE.test(e.added ?? '')) p.push('added is a YYYY-MM-DD date')
  if (!DATE.test(e.until ?? '')) p.push('until is a YYYY-MM-DD date')
  else if (DATE.test(e.added ?? '')) {
    const span = (day(e.until) - day(e.added)) / 864e5
    if (span < 0) p.push(`until ${e.until} is before added ${e.added}`)
    else if (span > MAX_DAYS) p.push(`until ${e.until} is ${span} days after added ${e.added}, more than ${MAX_DAYS}`)
  }
  if (typeof e.issue !== 'string' || !/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/\d+$/.test(e.issue)) p.push('issue is the URL of a GitHub issue')
  return p
}

// The entries in force for a suite (and a browser) on a day, by scenario, and the warnings: an entry with a problem,
// an expired one, two for one scenario, one naming a scenario the suite does not have (when `known` is given).
export function activeList(list, { suite, browser = 'chromium', on = today(), known = null } = {}) {
  const active = new Map(), warnings = [], expired = []
  const entries = Array.isArray(list?.entries) ? list.entries : null
  if (!entries) return { active, warnings: ['flaky.json has no "entries" list'], expired }
  entries.forEach((e, i) => {
    const label = `flaky.json entry ${i + 1}${e?.scenario ? ` (${e.suite} ${e.scenario})` : ''}`
    const p = entryProblems(e)
    if (p.length) { warnings.push(`${label} is ignored: ${p.join('; ')}`); return }
    if (e.suite !== suite || (e.browser && e.browser !== browser)) return
    if (on > e.until) {
      expired.push(e)
      warnings.push(`${label} expired on ${e.until} and is ignored: the scenario fails on its first failure again. Fix it (${e.issue}) or renew the entry with new evidence`)
      return
    }
    if (known && !known.includes(e.scenario)) { warnings.push(`${label} names no scenario of the ${suite} suite`); return }
    if (active.has(e.scenario)) { warnings.push(`${label} lists ${e.scenario} a second time`); return }
    active.set(e.scenario, e)
  })
  return { active, warnings, expired }
}

// STAGE_FLAKY_FORCE="a,b:2" → Map { a → 1, b → 2 }: the attempts of each to fail
export function forcedFailures(spec = process.env.STAGE_FLAKY_FORCE) {
  const m = new Map()
  for (const part of String(spec ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const [name, n] = part.split(':')
    m.set(name, Math.max(1, Number(n) || 1))
  }
  return m
}

// One scenario, retried once when it is on the list. `run(n)` runs attempt n (1, 2) and returns its error message or
// null; `onRetry(first)` is called before the second. Returns { err, retried, first }: err the scenario's verdict
// (null: it passed), first the first attempt's error.
export async function withRetry(name, run, { active, force = new Map(), onRetry = () => {} }) {
  const attempt = async (n) => {
    const err = await run(n)
    return err ?? (n <= (force.get(name) ?? 0) ? `forced failure (STAGE_FLAKY_FORCE, attempt ${n})` : null)
  }
  const first = await attempt(1)
  if (!first || !active.has(name)) return { err: first, retried: false, first }
  await onRetry(first)
  const second = await attempt(2)
  return { err: second, retried: true, first }
}

// A report line: printed (`flaky-report {…}`) and appended to STAGE_FLAKY_REPORT when it is set
export function report(line, env = process.env) {
  const json = JSON.stringify({ at: new Date().toISOString(), ...line })
  console.log(`flaky-report ${json}`)
  if (env.STAGE_FLAKY_REPORT) appendFileSync(env.STAGE_FLAKY_REPORT, json + '\n')
  return json
}
export const retryLine = ({ suite, browser, scenario, entry, first, err }) =>
  ({ kind: 'retry', suite, browser, scenario, result: err ? 'failed twice' : 'passed on retry', first, second: err ?? null, issue: entry?.issue, until: entry?.until })
export const warnLine = ({ suite, browser, message }) => ({ kind: 'warning', suite, browser, message })

// The warnings, said at a suite's start: on stdout, as a CI annotation under GitHub Actions, and in the report
export function warnAll(warnings, { suite, browser }, env = process.env) {
  for (const w of warnings) {
    console.log(`WARN ${w}`)
    if (env.GITHUB_ACTIONS) console.log(`::warning title=flaky list::${w}`)
    report(warnLine({ suite, browser, message: w }), env)
  }
}

export const retries = (n) => `${n} flaky ${n === 1 ? 'retry' : 'retries'}`

// The report's lines as a job summary
export function summary(lines) {
  const rs = lines.filter((l) => l.kind === 'retry'), ws = lines.filter((l) => l.kind === 'warning')
  const out = [`### Flaky list: ${retries(rs.length)}${ws.length ? `, ${ws.length} warning${ws.length === 1 ? '' : 's'}` : ''}`, '']
  if (!rs.length && !ws.length) out.push('No listed scenario failed; the list warned of nothing.')
  if (rs.length) {
    out.push('| Suite | Scenario | Result | First attempt | Issue | Until |', '|---|---|---|---|---|---|')
    for (const r of rs) out.push(`| ${r.suite}${r.browser ? ` (${r.browser})` : ''} | ${r.scenario} | ${r.result} | ${cell(r.first)} | ${r.issue ?? ''} | ${r.until ?? ''} |`)
  }
  if (ws.length) { out.push('', ...ws.map((w) => `- warning (${w.suite}${w.browser ? `, ${w.browser}` : ''}): ${cell(w.message)}`)) }
  return out.join('\n') + '\n'
}
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').slice(0, 300)

export function readReport(text) {
  return text.split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
}

// ---- the command line ---------------------------------------------------------------------------
if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const [cmd, ...rest] = process.argv.slice(2)
  if (cmd === 'check') {
    const list = readList()
    const bad = (list.entries ?? []).flatMap((e, i) => entryProblems(e).map((p) => `entry ${i + 1}: ${p}`))
    for (const b of bad) console.log(`problem: ${b}`)
    for (const s of SUITES) for (const w of activeList(list, { suite: s, browser: 'chromium' }).warnings.filter((w) => /expired/.test(w))) console.log(`warning: ${w}`)
    console.log(`${(list.entries ?? []).length} entries, ${bad.length} problems`)
    process.exit(bad.length ? 1 : 0)
  } else if (cmd === 'summary') {
    const annotate = rest.includes('--annotate'), file = rest.find((a) => !a.startsWith('--'))
    let text = ''
    try { text = readFileSync(file, 'utf8') } catch { /* no report: no retry and no warning */ }
    const lines = readReport(text)
    if (annotate) for (const l of lines.filter((x) => x.kind === 'retry')) console.log(`::warning title=flaky retry::${l.suite} ${l.scenario}: ${l.result} (first attempt: ${cell(l.first)}) ${l.issue ?? ''}`)
    const md = summary(lines)
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md)
    else process.stdout.write(md)
  } else {
    console.error('usage: node scripts/flaky.mjs check | summary [--annotate] FILE')
    process.exit(2)
  }
}
