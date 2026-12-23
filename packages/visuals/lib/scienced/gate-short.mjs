// `visuals explainer gate ID`: every check of one Scienced explainer, said in one line a fault (and one line when
// nothing is wrong), so a session reads a few lines instead of the tables. The checks, in order:
//
//   manifest  visual.json whole (lib/manifest.mjs problems)
//   files     facts.md, a CHANGELOG.md section for this version, a test for the unit (<root>/test/<id>.test.mjs)
//   build     the build twice: the same bytes both times, and the bytes visual.build.outputs pins
//   size      scene.glb within 1.5 MB (the library's limit for an explainer; Scienced's own is larger)
//   scienced  Scienced's publish checks on the build (lib/scienced/check.sh: manifest schema, inspectGlb,
//             references, TODO left in the text, size)
//   gate      the spec gate (lib/engine/checks/gate.mjs: schema, compile, budget, golden, lint); --no-render skips
//             the golden. Its review reasons are not faults: their count is said, --long lists them
//   test      node --test on the unit's test file
//
// shortGate(unit, steps) runs the steps it is given (the CLI wires the real ones; a test, fakes) and returns
// { faults: [line], notes: [line], ok }. A step is async () => [{ fault } | { note }] and may throw: a throw is a fault.
export const MAX_GLB = 1.5 * 1024 * 1024;

export async function shortGate(unit, steps) {
  const faults = [], notes = [];
  for (const [name, step] of Object.entries(steps)) {
    let got;
    try { got = (await step()) || []; } catch (e) { got = [{ fault: String(e?.message || e).split('\n')[0] }]; }
    for (const x of got) {
      if (x.fault) faults.push(`${name}: ${x.fault}`);
      if (x.note) notes.push(`${name}: ${x.note}`);
    }
  }
  return { unit: `${unit.id}@${unit.version}`, faults, notes, ok: !faults.length };
}

export function printShort(r, { long = false } = {}) {
  const lines = [`explainer gate ${r.unit}: ${r.ok ? 'PASS' : `FAIL (${r.faults.length})`}`];
  for (const f of r.faults) lines.push(`  FAULT ${f}`);
  for (const n of long ? r.notes : r.notes.filter((n) => !/^\w+: review: /.test(n))) lines.push(`  note  ${n}`);
  return lines.join('\n');
}

// ---- the steps' judges, pure ---------------------------------------------------------------------------------------

// Two builds' outputs ({ name: { sha256, size } }) against each other and the pins.
export function judgeBuilds(a, b, pins = {}) {
  const out = [];
  for (const [name, o] of Object.entries(a)) {
    if (b[name]?.sha256 !== o.sha256) out.push({ fault: `${name}: two builds differ (${o.sha256.slice(0, 12)}…, ${(b[name]?.sha256 || 'none').slice(0, 12)}…)` });
    const pin = pins[name];
    if (!pin) out.push({ fault: `${name}: not pinned (${o.sha256.slice(0, 12)}…, ${o.size} B): a new version pins it in scene.yaml visual.build.outputs` });
    else if (pin.sha256 !== o.sha256) out.push({ fault: `${name}: ${o.sha256.slice(0, 12)}… is not its pin ${pin.sha256.slice(0, 12)}… (bytes changed: bump the version, or undo the change)` });
  }
  for (const name of Object.keys(pins)) if (!a[name]) out.push({ fault: `${name}: pinned, not built` });
  return out;
}

// check.sh's output: its NOT OK and TODO lines are the faults.
export function judgeScienced(status, text) {
  const lines = String(text).split('\n');
  const bad = lines.filter((l) => /NOT OK|^text: TODO/.test(l)).map((l) => ({ fault: l.trim() }));
  for (let i = 0; i < lines.length; i++) if (/NOT OK/.test(lines[i])) for (let k = i + 1; k < lines.length && /^- /.test(lines[k]); k++) bad.push({ fault: `  ${lines[k].trim()}` });
  if (status !== 0 && !bad.length) bad.push({ fault: `check.sh exited ${status}: ${lines.reverse().find((l) => /\S/.test(l)) || 'no output'}` });
  return bad;
}

// The spec gate's result (gateUnit): a check that fails is a fault; skipped ones and review reasons are notes.
export function judgeGate(g) {
  const out = [];
  for (const [name, c] of Object.entries(g.checks)) {
    if (c.status === 'fail') out.push({ fault: `${name}: ${c.summary}` });
    else if (c.status === 'skipped') out.push({ note: `${name} skipped: ${c.summary}` });
  }
  for (const f of g.checks.lint?.details?.findings || []) if (f.level === 'warning' && !f.allowed) out.push({ note: `lint warning ${f.rule}: ${f.message}` });
  if (g.needsReview) {
    out.push({ note: `needs review (${g.review.reasons.length} reason(s); --long lists them)` });
    for (const r of g.review.reasons) out.push({ note: `review: ${r}` });
  }
  return out;
}

// facts.md, the CHANGELOG's section for this version, a test of the unit.
export function judgeFiles({ id, version, has, changelog }) {
  const out = [];
  if (!has('facts.md')) out.push({ fault: 'no facts.md (every claim with its source or how it is computed)' });
  if (!changelog) out.push({ fault: 'no CHANGELOG.md' });
  else if (!new RegExp(`^## ${version.replace(/\./g, '\\.')}\\b`, 'm').test(changelog)) out.push({ fault: `CHANGELOG.md has no section "## ${version}"` });
  if (!has(`../test/${id}.test.mjs`)) out.push({ note: `no test/${id}.test.mjs beside the units` });
  return out;
}
