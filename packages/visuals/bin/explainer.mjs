// `visuals explainer new | pin | gate | publish` (bin/explainer.mjs): the verbs for one Scienced explainer, inside the package or in a
// folder of units outside it (--root). bin/visuals.mjs hands in what it already has (the unit list, the bake, the
// argument readers); the work is here and in gate-short.mjs, publish.mjs and template/.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { problems } from '../lib/manifest.mjs';
import { shortGate, printShort, judgeBuilds, judgeScienced, judgeGate, judgeFiles, MAX_GLB } from '../lib/scienced/gate-short.mjs';

const TEMPLATE = new URL('../lib/scienced/template/', import.meta.url).pathname;
// a step title the template's text carries: publish refuses it, the gate says it
export const TEMPLATE_TITLE = /^Template\b/;

// The template's files for a unit id: [path relative to the root, text].
export function templateFiles(id, { slug = id, title = null } = {}) {
  const sub = (s) => s.replaceAll('__ID__', id).replaceAll('__SLUG__', slug).replaceAll('__TITLE__', title || id.replace(/-/g, ' '));
  const files = [];
  for (const f of readdirSync(TEMPLATE)) {
    const text = sub(readFileSync(join(TEMPLATE, f), 'utf8'));
    files.push([f === 'unit.test.mjs' ? join('test', `${id}.test.mjs`) : join(id, f), text]);
  }
  return files;
}

// The build of a unit into a folder Scienced's tools read: explainer.json, scene.glb (and stats.json).
export function buildFolder(v, bakeOnce) {
  const res = bakeOnce(v, { quiet: true });
  const folder = join(res.work, 'folder'); mkdirSync(folder);
  for (const [f, suffix] of [['explainer.json', '.explainer.json'], ['scene.glb', '.glb'], ['stats.json', '.stats.json']]) {
    const o = res.outputs[`${v.id}-${v.version}${suffix}`];
    if (o) copyFileSync(o.path, join(folder, f));
  }
  return { ...res, folder };
}

// One block of scene.yaml's `visual:` (a key at two spaces' indent, with everything indented under it) replaced by
// `block` (YAML lines at that indent), or added at the end of `visual:`; the rest of the file as it was, comments too.
export function setVisualBlock(text, key, block) {
  const lines = text.split('\n');
  const v = lines.findIndex((l) => /^visual:\s*(#.*)?$/.test(l));
  if (v < 0) throw new Error('scene.yaml has no visual: block');
  let end = lines.findIndex((l, i) => i > v && /^\S/.test(l));
  if (end < 0) end = lines.length;
  while (end - 1 > v && !lines[end - 1].trim()) end--;
  const at = lines.findIndex((l, i) => i > v && i < end && new RegExp(`^  ${key}:`).test(l));
  const add = block.replace(/\n$/, '').split('\n');
  if (at < 0) { lines.splice(end, 0, ...add); return lines.join('\n'); }
  let stop = at + 1;
  while (stop < end && (/^ {3,}\S/.test(lines[stop]) || /^\s*$/.test(lines[stop]) && /^ {3,}\S/.test(lines[stop + 1] || ''))) stop++;
  lines.splice(at, stop - at, ...add);
  return lines.join('\n');
}

// scene.yaml's visual.build.outputs set to these outputs ({ name: { sha256, size } }), the rest of the file kept.
export async function pinOutputs(yamlFile, outputs) {
  const { parse } = await import('yaml');
  const text = readFileSync(yamlFile, 'utf8');
  const had = parse(text)?.visual?.build?.outputs || {};
  const clash = Object.entries(outputs).filter(([n, o]) => had[n] && had[n].sha256 !== o.sha256).map(([n]) => n);
  if (clash.length) throw new Error(`${clash.join(', ')} already pinned to other bytes: bump the version (scene.yaml version, a CHANGELOG section) first`);
  const block = ['  build:', '    outputs:', ...Object.entries(outputs).map(([n, o]) => `      ${n}: { sha256: "${o.sha256}", size: ${o.size} }`)].join('\n');
  writeFileSync(yamlFile, setVisualBlock(text, 'build', block));
  return Object.keys(outputs);
}

export async function explainerVerb(sub, ctx) {
  const { UNITS, ROOT, byId, bakeOnce, say, fail, flag, opt, positional, underLock } = ctx;
  const [id] = positional().slice(1);
  if (!id) fail('visuals explainer new|pin|gate|publish ID (visuals --help)', 2);

  if (sub === 'new') {
    if (!/^[a-z][a-z0-9-]*$/.test(id)) fail(`'${id}' is not kebab-case`, 2);
    const files = templateFiles(id, { slug: opt('--slug', id), title: opt('--title') });
    for (const [f] of files) if (existsSync(join(UNITS, f))) fail(`${join(UNITS, f)} exists`);
    for (const [f, text] of files) { mkdirSync(join(UNITS, f, '..'), { recursive: true }); writeFileSync(join(UNITS, f), text); }
    const { compileScene, writeCompiled } = await import('../lib/engine/compile.mjs');
    writeCompiled(join(UNITS, id), compileScene(join(UNITS, id)));
    say(`${id}: ${files.map(([f]) => f).join(', ')} in ${UNITS}; compiled.`);
    say(`next: write facts.md and the steps, then  visuals${UNITS === ROOT ? '' : ` --root ${UNITS}`} explainer pin ${id}  and  … explainer gate ${id}`);
    return 0;
  }

  const v = byId(id);
  if (v.kind !== 'scienced') fail(`${id} is not a Scienced explainer (kind scienced)`, 2);
  if (sub !== 'publish' && !v.spec) fail(`${id} is not built from a scene spec (scene.yaml): \`explainer ${sub}\` is for those; visuals check ${id} rebuilds it`, 2);

  if (sub === 'pin') {
    const b = buildFolder(v, bakeOnce);
    try {
      const pinned = await pinOutputs(join(v.dir, 'scene.yaml'), Object.fromEntries(Object.entries(b.outputs).map(([n, o]) => [n, { sha256: o.sha256, size: o.size }])));
      const { compileScene, writeCompiled } = await import('../lib/engine/compile.mjs');
      writeCompiled(v.dir, compileScene(v.dir));
      for (const n of pinned) say(`  pinned ${n}  ${b.outputs[n].size} B  ${b.outputs[n].sha256.slice(0, 16)}…`);
      say(`${id}@${v.version}: pinned in scene.yaml and compiled`);
    } catch (e) { fail(e.message); } finally { rmSync(b.work, { recursive: true, force: true }); }
    return 0;
  }

  if (sub === 'gate') {
    const render = !flag('--no-render');
    if (render) underLock();
    const works = [];
    let a = null;
    const has = (f) => existsSync(join(v.dir, f));
    const steps = {
      manifest: async () => problems(v).map((p) => ({ fault: p })),
      files: async () => judgeFiles({ id, version: v.version, has, changelog: has('CHANGELOG.md') ? readFileSync(join(v.dir, 'CHANGELOG.md'), 'utf8') : null }),
      build: async () => {
        a = buildFolder(v, bakeOnce); works.push(a.work);
        const b = bakeOnce(v, { quiet: true }); works.push(b.work);
        return judgeBuilds(a.outputs, b.outputs, v.build?.outputs || {});
      },
      size: async () => {
        if (!a || !existsSync(join(a.folder, 'scene.glb'))) return [{ fault: 'no scene.glb built' }];
        const n = readFileSync(join(a.folder, 'scene.glb')).length;
        return n > MAX_GLB ? [{ fault: `scene.glb ${(n / 1048576).toFixed(2)} MB, over 1.5 MB` }] : [{ note: `scene.glb ${(n / 1048576).toFixed(2)} MB` }];
      },
      scienced: async () => {
        if (!a) return [{ fault: 'no build to check' }];
        const r = spawnSync('bash', [join(ROOT, 'lib', 'scienced', 'check.sh'), a.folder], { encoding: 'utf8', maxBuffer: 1 << 24 });
        const out = judgeScienced(r.status, `${r.stdout}\n${r.stderr}`);
        const ex = JSON.parse(readFileSync(join(a.folder, 'explainer.json'), 'utf8'));
        const left = ex.steps.filter((s) => TEMPLATE_TITLE.test(s.title || '')).map((s) => s.id);
        if (left.length) out.push({ note: `the template's text is still in ${left.join(', ')} (publish refuses it)` });
        return out;
      },
      gate: async () => {
        const { gateUnit } = await import('../lib/engine/checks/gate.mjs');
        return judgeGate(await gateUnit(v.dir, { render }));
      },
      test: async () => {
        const f = join(v.dir, '..', 'test', `${id}.test.mjs`);
        if (flag('--no-test') || !existsSync(f)) return [];
        const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', f], { encoding: 'utf8', cwd: join(v.dir, '..'), maxBuffer: 1 << 26 });
        if (r.status === 0) return [];
        const bad = r.stdout.split('\n').filter((l) => /^\s*not ok /.test(l)).map((l) => ({ fault: l.trim() }));
        return bad.length ? bad : [{ fault: `node --test exited ${r.status}` }];
      },
    };
    try {
      const r = await shortGate(v, steps);
      say(printShort(r, { long: flag('--long') }));
      return r.ok ? 0 : 1;
    } finally { for (const w of works) rmSync(w, { recursive: true, force: true }); }
  }

  if (sub === 'publish') {
    const pub = await import('../lib/scienced/publish.mjs');
    const visibility = opt('--visibility');
    let work = null, folder = opt('--build');
    if (!folder) { const b = buildFolder(v, bakeOnce); work = b.work; folder = b.folder; }
    try {
      const share = opt('--share') || (existsSync(join(v.dir, 'share.jpg')) ? join(v.dir, 'share.jpg') : null);
      const plan = pub.publishPlan(v, { folder, share, visibility, api: opt('--api', process.env.SCIENCED_API || pub.API), again: flag('--again') });
      const ex = existsSync(join(folder, 'explainer.json')) ? JSON.parse(readFileSync(join(folder, 'explainer.json'), 'utf8')) : { steps: [] };
      const left = ex.steps.filter((s) => TEMPLATE_TITLE.test(s.title || '')).map((s) => s.id);
      if (left.length) plan.problems.push(`the template's text is still in ${left.join(', ')}`);
      const send = flag('--send');
      say(pub.describePlan(plan, { send }));
      if (plan.problems.length) return 1;
      if (!send) return 0;
      const token = pub.readToken();
      const res = await pub.sendPlan(plan, { token, log: say });
      say(`  HTTP ${res.status}: ${res.body.slice(0, 300)}`);
      if (res.status < 200 || res.status >= 300) return 1;
      const page = res.json?.url || pub.pageOf(v, { site: opt('--api', process.env.SCIENCED_API || pub.API), owner: opt('--owner'), others: ctx.sciUnits });
      if (plan.visibility === 'public' && page) {
        const c = await pub.verifyPublished({ page, modelSha: plan.modelSha });
        say(`  page ${c.page.status} ${page}; model ${c.model?.same ? 'the pinned bytes' : `NOT the pinned bytes (${c.model?.sha256?.slice(0, 12) || 'none'}…)`}${c.share ? `; share ${c.share.status} ${c.share.type} ${c.share.bytes} B` : ''}`);
        if (!c.model?.same) return 1;
      } else say(`  ${plan.visibility === 'private' ? 'private: its page is not public, not checked' : 'no page url to check'}`);
      const { stringify } = await import('yaml');
      say(`add under visual.scienced.published in ${join(v.dir, 'scene.yaml')}${page ? ` (and url: ${page})` : ''}:\n${stringify([pub.publishedEntry(v, plan, res)]).replace(/^/gm, '      ')}`);
      return 0;
    } finally { if (work) rmSync(work, { recursive: true, force: true }); }
  }
  fail(`unknown explainer verb '${sub}': new, pin, gate, publish`, 2);
}
