// The flaky list (scripts/flaky.json) and its rules (scripts/flaky.mjs): a listed scenario that fails runs once more,
// one not listed never does, a listed one that fails twice fails, and an entry past its `until` is ignored and warned of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readList, entryProblems, activeList, forcedFailures, withRetry, report, retryLine, summary, readReport, retries, MAX_DAYS } from '../scripts/flaky.mjs';

const entry = (o = {}) => ({
  suite: 'venue', scenario: 'a', evidence: ['111/1'], added: '2026-12-16', until: '2027-01-30',
  issue: 'https://github.com/o/r/issues/1', ...o,
});
const list = (...entries) => ({ entries });

test('the committed list: every entry valid, naming a scenario its suite has, within its span', () => {
  const l = readList();
  assert.ok(Array.isArray(l.entries) && l.entries.length, 'flaky.json has entries');
  const venue = readFileSync(new URL('../scripts/venue.mjs', import.meta.url), 'utf8');
  const fidelity = readFileSync(new URL('../scripts/takeover-fidelity.mjs', import.meta.url), 'utf8');
  for (const e of l.entries) {
    assert.deepEqual(entryProblems(e), [], `${e.suite} ${e.scenario}`);
    if (e.suite === 'venue') assert.ok(venue.includes(`scenario('${e.scenario}'`), `the venue suite has ${e.scenario}`);
    else assert.ok(fidelity.includes(`'${e.scenario}'`), `the fidelity gate has ${e.scenario}`);
    assert.ok(e.why, 'each entry says why');
  }
});

test('entryProblems: evidence as run/attempt, dates, a span of at most MAX_DAYS, an issue URL', () => {
  assert.deepEqual(entryProblems(entry()), []);
  assert.match(entryProblems(entry({ until: '2027-03-01' })).join(), new RegExp(`more than ${MAX_DAYS}`));
  assert.match(entryProblems(entry({ until: '2026-12-01' })).join(), /before added/);
  assert.match(entryProblems(entry({ until: undefined })).join(), /until is a YYYY-MM-DD date/);
  assert.match(entryProblems(entry({ evidence: [] })).join(), /evidence/);
  assert.match(entryProblems(entry({ evidence: ['49384882949'] })).join(), /evidence/);
  assert.match(entryProblems(entry({ issue: 'soon' })).join(), /issue/);
  assert.match(entryProblems(entry({ suite: 'smoke' })).join(), /suite/);
  assert.match(entryProblems(entry({ browser: 'firefox' })).join(), /browser/);
});

test('activeList: in force up to and on its until day; after it ignored, with a warning', () => {
  const l = list(entry());
  assert.ok(activeList(l, { suite: 'venue', on: '2026-12-16' }).active.has('a'));
  assert.ok(activeList(l, { suite: 'venue', on: '2027-01-30' }).active.has('a'));
  const late = activeList(l, { suite: 'venue', on: '2027-01-31' });
  assert.equal(late.active.size, 0);
  assert.equal(late.expired.length, 1);
  assert.match(late.warnings.join(), /expired on 2027-01-30 and is ignored/);
});

test('activeList: by suite and browser; an invalid, unknown or repeated entry is not used and is warned of', () => {
  const l = list(
    entry(),
    entry({ scenario: 'b', suite: 'fidelity' }),
    entry({ scenario: 'c', browser: 'webkit' }),
    entry({ scenario: 'd', until: '2027-06-01' }),
    entry({ scenario: 'e' }),
    entry(),
  );
  const r = activeList(l, { suite: 'venue', browser: 'chromium', on: '2026-12-20', known: ['a', 'c', 'd'] });
  assert.deepEqual([...r.active.keys()], ['a']);
  assert.match(r.warnings.join('\n'), /venue d\) is ignored: until 2027-06-01/);
  assert.match(r.warnings.join('\n'), /venue e\) names no scenario/);
  assert.match(r.warnings.join('\n'), /lists a a second time/);
  assert.deepEqual([...activeList(l, { suite: 'venue', browser: 'webkit', on: '2026-12-20' }).active.keys()], ['a', 'c', 'e']);
  assert.deepEqual([...activeList(l, { suite: 'fidelity', on: '2026-12-20' }).active.keys()], ['b']);
  assert.match(activeList({}, { suite: 'venue' }).warnings.join(), /no "entries"/);
});

// a scenario whose attempts give these verdicts in turn (null: passed)
const runs = (...verdicts) => { const seen = []; return { seen, run: async (n) => { seen.push(n); return verdicts[n - 1] ?? null; } }; };
const on = new Map([['listed', entry({ scenario: 'listed' })]]);

test('withRetry: a listed scenario that fails runs once more and passes on retry', async () => {
  const s = runs('boom', null);
  const calls = [];
  const r = await withRetry('listed', s.run, { active: on, onRetry: (e) => calls.push(e) });
  assert.deepEqual(r, { err: null, retried: true, first: 'boom' });
  assert.deepEqual(s.seen, [1, 2]);
  assert.deepEqual(calls, ['boom']);
});

test('withRetry: a listed scenario that fails twice fails; one not listed never retries; a pass is not retried', async () => {
  const twice = runs('boom', 'again');
  assert.deepEqual(await withRetry('listed', twice.run, { active: on }), { err: 'again', retried: true, first: 'boom' });
  const other = runs('boom', null);
  assert.deepEqual(await withRetry('other', other.run, { active: on }), { err: 'boom', retried: false, first: 'boom' });
  assert.deepEqual(other.seen, [1]);
  const ok = runs(null);
  assert.deepEqual(await withRetry('listed', ok.run, { active: on }), { err: null, retried: false, first: null });
  assert.deepEqual(ok.seen, [1]);
});

test('STAGE_FLAKY_FORCE: fails the first n attempts after they ran, listed or not', async () => {
  assert.deepEqual([...forcedFailures('listed, other:2,,x:0')], [['listed', 1], ['other', 2], ['x', 1]]);
  assert.equal(forcedFailures(undefined).size, 0);
  const one = runs(null, null);
  const r1 = await withRetry('listed', one.run, { active: on, force: forcedFailures('listed') });
  assert.equal(r1.retried, true); assert.equal(r1.err, null); assert.match(r1.first, /forced failure .* attempt 1/);
  assert.deepEqual(one.seen, [1, 2]);
  const two = runs(null, null);
  const r2 = await withRetry('listed', two.run, { active: on, force: forcedFailures('listed:2') });
  assert.match(r2.err, /attempt 2/);
  const notListed = runs(null, null);
  const r3 = await withRetry('other', notListed.run, { active: on, force: forcedFailures('other') });
  assert.equal(r3.retried, false); assert.match(r3.err, /forced/); assert.deepEqual(notListed.seen, [1]);
});

test('a retry is a report line (stdout and STAGE_FLAKY_REPORT), and the summary says "1 flaky retry"', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flaky-'));
  const file = join(dir, 'report.jsonl');
  const log = console.log; const out = []; console.log = (s) => out.push(s);
  try {
    report(retryLine({ suite: 'venue', browser: 'chromium', scenario: 'listed', entry: on.get('listed'), first: 'boom | x', err: null }), { STAGE_FLAKY_REPORT: file });
    report({ kind: 'warning', suite: 'venue', browser: 'chromium', message: 'an entry expired' }, { STAGE_FLAKY_REPORT: file });
  } finally { console.log = log; }
  assert.match(out[0], /^flaky-report \{.*"result":"passed on retry"/);
  const lines = readReport(readFileSync(file, 'utf8') + 'not json\n');
  assert.equal(lines.length, 2);
  const md = summary(lines);
  assert.match(md, /### Flaky list: 1 flaky retry, 1 warning/);
  assert.match(md, /\| venue \(chromium\) \| listed \| passed on retry \| boom \\\| x \| https:\/\/github.com\/o\/r\/issues\/1 \| 2027-01-30 \|/);
  assert.match(md, /- warning \(venue, chromium\): an entry expired/);
  assert.match(summary([]), /0 flaky retries/);
  assert.equal(retries(2), '2 flaky retries');
  rmSync(dir, { recursive: true, force: true });
});
