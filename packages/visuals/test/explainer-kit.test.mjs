// The explainer kit: units outside the package (--root), the one-line gate's judges, scene.yaml's visual blocks
// edited in place, and the publish command against a fake Scienced (never the real one).
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { ROOT, loadVisuals, unitsRoot } from '../lib/manifest.mjs'
import { publishPlan, describePlan, sendPlan, verifyPublished, readToken, redact, pageOf, publishedEntry } from '../lib/scienced/publish.mjs'
import { shortGate, printShort, judgeBuilds, judgeScienced, judgeGate, judgeFiles } from '../lib/scienced/gate-short.mjs'
import { setVisualBlock } from '../bin/explainer.mjs'

const sha = (b) => createHash('sha256').update(b).digest('hex')
const BIN = join(ROOT, 'bin', 'visuals.mjs')
const visuals = (args, env = {}) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', env: { ...process.env, ...env } })
const TOKEN = 'tok-' + 'x'.repeat(40)

// a root with one Scienced unit and a build folder whose bytes are its pins
function fixture({ published = [] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'explainer-kit-'))
  const glb = Buffer.from('glTF fake model'), ex = Buffer.from(JSON.stringify({ format: 1, title: 'A', steps: [{ id: 'one', title: 'One' }] }))
  const v = {
    id: 'demo', version: '1.0.0', kind: 'scienced', licence: 'MIT', title: 'demo',
    bake: { cmd: ['node', '{visuals}/lib/engine/targets/scienced.mjs', '{dir}', '{outdir}'] },
    build: { outputs: { 'demo-1.0.0.glb': { sha256: sha(glb), size: glb.length }, 'demo-1.0.0.explainer.json': { sha256: sha(ex), size: ex.length } } },
    scienced: { slug: 'demo', published },
  }
  mkdirSync(join(root, 'demo')); writeFileSync(join(root, 'demo', 'visual.json'), JSON.stringify(v, null, 2))
  const folder = join(root, 'build'); mkdirSync(folder)
  writeFileSync(join(folder, 'scene.glb'), glb); writeFileSync(join(folder, 'explainer.json'), ex)
  const share = join(root, 'share.jpg'); writeFileSync(share, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]))
  const tokenFile = join(root, 'token'); writeFileSync(tokenFile, `  ${TOKEN}\n`)
  return { root, v: { ...v, dir: join(root, 'demo') }, folder, share, glb, tokenFile }
}

// a fake Scienced: the upload API (429 first when asked), the page, the model, the share picture
async function fakeScienced({ first429 = false, model }) {
  const seen = []
  let n = 0
  const server = createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const body = Buffer.concat(chunks)
      seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, ua: req.headers['user-agent'], type: req.headers['content-type'], body: body.toString('latin1') })
      if (req.method === 'POST' && req.url === '/api/v1/explainers') {
        n++
        if (first429 && n === 1) { res.writeHead(429, { 'retry-after': '1' }); return res.end('slow down') }
        res.writeHead(201, { 'content-type': 'application/json' })
        return res.end(JSON.stringify({ ok: true, version: 3, echo: req.headers.authorization }))
      }
      if (req.url === '/@me/explainers/demo') { res.writeHead(200); return res.end('<html><a href="/api/explainer-models/demo-abc.glb">m</a><img src="/api/explainer-previews/demo.jpg?v=1"></html>') }
      if (req.url === '/api/explainer-models/demo-abc.glb') { res.writeHead(200); return res.end(model) }
      if (req.url.startsWith('/api/explainer-previews/demo.jpg')) { res.writeHead(200, { 'content-type': 'image/jpeg' }); return res.end(Buffer.alloc(10)) }
      res.writeHead(404); res.end()
    })
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}`, seen, close: () => new Promise((r) => server.close(r)) }
}

// ---- units outside the package --------------------------------------------------------------------------------

test('--root: the verbs see the units of that folder only, and hand it to their children', () => {
  const { root } = fixture()
  assert.equal(unitsRoot({}), ROOT)
  assert.equal(unitsRoot({ SLIDEV_VISUALS_ROOT: root }), root)
  const r = visuals(['--root', root, 'validate'])
  assert.match(r.stdout, /^demo@1\.0\.0 \(scienced\)/m)
  assert.doesNotMatch(r.stdout, /pet-scanner/)
  const e = visuals(['validate'], { SLIDEV_VISUALS_ROOT: root })
  assert.equal(e.stdout, r.stdout)
  assert.match(visuals(['--root', root, 'check', 'nope']).stderr, new RegExp(`no visual 'nope' in ${root}`))
  assert.match(visuals(['--root', root, 'catalogue', 'list']).stdout, /demo/)
  assert.match(visuals(['--root', root, 'catalogue', 'build']).stderr, /without --root/)
  assert.match(visuals(['--root', root, 'new', 'x']).stderr, /explainer new x/)
})

test('the CLI runs through a symlink, as node_modules/.bin/visuals does', () => {
  const d = mkdtempSync(join(tmpdir(), 'explainer-kit-bin-'))
  spawnSync('ln', ['-s', BIN, join(d, 'visuals')])
  const r = spawnSync(process.execPath, [join(d, 'visuals'), 'explainer'], { encoding: 'utf8' })
  assert.match(r.stderr, /visuals explainer new\|pin\|gate\|publish ID/)
})

// ---- scene.yaml's visual blocks -------------------------------------------------------------------------------

test('setVisualBlock: one block of visual: replaced or added, the rest of the file as written', () => {
  const text = 'id: a  # the id\nlist: [a, b]\nvisual:\n  kind: scienced\n  build:\n    outputs:\n      a.glb: { sha256: "1", size: 1 }\n\n      b.glb: { sha256: "2", size: 2 }\n  scienced:\n    slug: a\n  goldens: [x]\n\nusedBy: []\n'
  const out = setVisualBlock(text, 'build', '  build:\n    outputs:\n      a.glb: { sha256: "9", size: 9 }')
  assert.equal(out, 'id: a  # the id\nlist: [a, b]\nvisual:\n  kind: scienced\n  build:\n    outputs:\n      a.glb: { sha256: "9", size: 9 }\n  scienced:\n    slug: a\n  goldens: [x]\n\nusedBy: []\n')
  const added = setVisualBlock(out, 'extra', '  extra: 1')
  assert.deepEqual(parse(added).visual, { kind: 'scienced', build: { outputs: { 'a.glb': { sha256: '9', size: 9 } } }, scienced: { slug: 'a' }, goldens: ['x'], extra: 1 })
  assert.deepEqual(parse(added).usedBy, [])
  assert.throws(() => setVisualBlock('id: a\n', 'build', '  build: {}'), /no visual: block/)
})

// ---- the one-line gate ----------------------------------------------------------------------------------------

test('the short gate: one line a fault, the review reasons only counted, a throw is a fault', async () => {
  const pins = { 'u-1.0.0.glb': { sha256: 'a'.repeat(64) }, 'u-1.0.0.stats.json': { sha256: 'c'.repeat(64) } }
  const out = { 'u-1.0.0.glb': { sha256: 'b'.repeat(64), size: 5 }, 'u-1.0.0.new.json': { sha256: 'd'.repeat(64), size: 1 } }
  const f = judgeBuilds(out, { ...out, 'u-1.0.0.new.json': { sha256: 'e'.repeat(64) } }, pins).map((x) => x.fault)
  assert.equal(f.length, 4)
  assert.match(f[0], /is not its pin aaaaaaaaaaaa… \(bytes changed: bump the version/)
  assert.match(f[1], /two builds differ/); assert.match(f[2], /not pinned/); assert.match(f[3], /stats\.json: pinned, not built/)
  assert.deepEqual(judgeBuilds(out, out, Object.fromEntries(Object.entries(out).map(([k, o]) => [k, o]))), [])
  assert.deepEqual(judgeScienced(1, 'manifest: ok\nreferences: NOT OK\n- camera cam_x not in the model\nsize: ok\nCHECKS FAILED').map((x) => x.fault), ['references: NOT OK', '  - camera cam_x not in the model'])
  assert.deepEqual(judgeScienced(0, 'ALL CHECKS PASS'), [])
  assert.match(judgeScienced(2, 'boom\n').at(0).fault, /exited 2: boom/)
  const g = { checks: { schema: { status: 'pass' }, golden: { status: 'fail', summary: '1 frame(s) off' }, probe: { status: 'skipped', summary: 'Scienced-only' }, lint: { status: 'pass', details: { findings: [{ level: 'warning', rule: 'r', message: 'm' }] } } }, needsReview: true, review: { reasons: ['probe skipped', 'code changed'] } }
  assert.deepEqual(judgeGate(g), [{ fault: 'golden: 1 frame(s) off' }, { note: 'probe skipped: Scienced-only' }, { note: 'lint warning r: m' }, { note: 'needs review (2 reason(s); --long lists them)' }, { note: 'review: probe skipped' }, { note: 'review: code changed' }])
  assert.deepEqual(judgeFiles({ id: 'u', version: '1.2.0', has: () => false, changelog: '# u\n\n## 1.1.0\n' }).map((x) => x.fault || x.note), ['no facts.md (every claim with its source or how it is computed)', 'CHANGELOG.md has no section "## 1.2.0"', 'no test/u.test.mjs beside the units'])
  const r = await shortGate({ id: 'u', version: '1.0.0' }, { a: async () => [], b: async () => { throw new Error('no Scienced checkout\nmore') }, gate: async () => judgeGate(g) })
  assert.equal(r.ok, false)
  assert.equal(printShort(r), 'explainer gate u@1.0.0: FAIL (2)\n  FAULT b: no Scienced checkout\n  FAULT gate: golden: 1 frame(s) off\n  note  gate: probe skipped: Scienced-only\n  note  gate: lint warning r: m\n  note  gate: needs review (2 reason(s); --long lists them)')
  assert.match(printShort(r, { long: true }), /note {2}gate: review: code changed/)
  assert.equal(printShort(await shortGate({ id: 'u', version: '1.0.0' }, { a: async () => [{ note: 'fine' }] })), 'explainer gate u@1.0.0: PASS\n  note  a: fine')
})

// ---- publish -------------------------------------------------------------------------------------------------

test('publishPlan: the pinned bytes, an explicit visibility, a JPEG share picture; nothing sent twice', () => {
  const { v, folder, share } = fixture()
  const plan = publishPlan(v, { folder, share, visibility: 'private', api: 'http://x/' })
  assert.deepEqual(plan.problems, [])
  assert.equal(plan.endpoint, 'http://x/api/v1/explainers')
  assert.deepEqual(plan.files.map((f) => [f.field, f.type]), [['model', 'model/gltf-binary'], ['manifest', 'application/json'], ['shareImage', 'image/jpeg']])
  assert.match(publishPlan(v, { folder, share }).problems[0], /--visibility is private or public, said each time/)
  assert.match(publishPlan(v, { folder, share, visibility: 'everyone' }).problems[0], /got everyone/)
  writeFileSync(join(folder, 'scene.glb'), 'other bytes')
  assert.match(publishPlan(v, { folder, visibility: 'public' }).problems[0], /is not the pinned demo-1\.0\.0\.glb .*build this version first/)
  const pub = fixture({ published: [{ version: 2, visibility: 'public', date: '2026-12-23', model_sha256: sha(Buffer.from('glTF fake model')) }] })
  assert.match(publishPlan(pub.v, { folder: pub.folder, visibility: 'public' }).problems[0], /already published as v2 .*--again/)
  assert.deepEqual(publishPlan(pub.v, { folder: pub.folder, visibility: 'public', again: true }).problems, [])
  writeFileSync(share, 'not a jpeg')
  assert.match(publishPlan(v, { folder: fixture().folder, share, visibility: 'public' }).problems.at(-1), /not a JPEG/)
})

test('sendPlan: one POST as the publisher scripts made it, once more after a 429, the token never in what it says', async () => {
  const { v, folder, share, glb, tokenFile } = fixture()
  const s = await fakeScienced({ first429: true, model: glb })
  try {
    const plan = publishPlan(v, { folder, share, visibility: 'public', api: s.url })
    const waits = [], logs = []
    const res = await sendPlan(plan, { token: readToken(tokenFile), wait: async (ms) => { waits.push(ms) }, log: (l) => logs.push(l) })
    assert.equal(res.status, 201)
    assert.deepEqual(waits, [1000])
    assert.match(logs[0], /429/)
    const posts = s.seen.filter((x) => x.method === 'POST')
    assert.equal(posts.length, 2)
    assert.equal(posts[1].auth, `Bearer ${TOKEN}`)
    assert.equal(posts[1].ua, 'explainer-publisher/1.0')
    assert.match(posts[1].type, /^multipart\/form-data/)
    for (const f of ['name="model"; filename="scene.glb"', 'Content-Type: model/gltf-binary', 'name="manifest"', 'name="shareImage"', 'Content-Type: image/jpeg', 'name="slug"\r\n\r\ndemo', 'name="visibility"\r\n\r\npublic']) assert.ok(posts[1].body.includes(f), f)
    // the fake echoes the header back: what the command shows has it blanked
    assert.ok(!res.body.includes(TOKEN) && res.body.includes('Bearer [token]'))
    assert.equal(redact(`a ${TOKEN} b`, TOKEN), 'a [token] b')
    const c = await verifyPublished({ page: `${s.url}/@me/explainers/demo`, modelSha: sha(glb) })
    assert.deepEqual([c.page.status, c.model.same, c.share.status, c.share.type], [200, true, 200, 'image/jpeg'])
    assert.equal((await verifyPublished({ page: `${s.url}/@me/explainers/demo`, modelSha: 'f'.repeat(64) })).model.same, false)
    assert.equal((await verifyPublished({ page: `${s.url}/@me/explainers/none`, modelSha: sha(glb) })).page.status, 404)
    assert.deepEqual(publishedEntry(v, plan, res, { date: '2026-12-24' }), { version: 3, date: '2026-12-24', visual: '1.0.0', route: 'manifest + model (authored)', model_sha256: sha(glb), visibility: 'public', publisher: 'the explainers session, through the owner\'s agent token' })
    await assert.rejects(sendPlan({ ...plan, problems: ['x'] }, { token: 't' }), /not sent: x/)
  } finally { await s.close() }
})

test('the publish command: a dry run sends nothing and names no token; without --visibility it refuses', async () => {
  const { root, folder, glb, tokenFile } = fixture()
  const s = await fakeScienced({ model: glb })
  try {
    const env = { SCIENCED_TOKEN_FILE: tokenFile, SCIENCED_API: s.url }
    const run = (args) => new Promise((resolve) => {
      const p = spawnSync(process.execPath, [BIN, '--root', root, 'explainer', 'publish', 'demo', '--build', folder, ...args], { encoding: 'utf8', env: { ...process.env, ...env } })
      resolve(p)
    })
    // spawnSync blocks this process's event loop, so the fake server cannot answer it: the dry run must not ask
    const dry = await run(['--visibility', 'public'])
    assert.equal(dry.status, 0, dry.stderr)
    assert.match(dry.stdout, /^would POST http:\/\/127\.0\.0\.1:\d+\/api\/v1\/explainers {2}slug demo {2}visibility public$/m)
    assert.match(dry.stdout, /dry run: nothing sent/)
    assert.ok(!dry.stdout.includes(TOKEN) && !dry.stderr.includes(TOKEN))
    assert.equal(s.seen.length, 0)
    const none = await run([])
    assert.equal(none.status, 1)
    assert.match(none.stdout, /PROBLEM --visibility/)
    assert.equal(pageOf({ scienced: { slug: 'demo' } }, { site: s.url, others: [{ scienced: { url: 'https://scienced.org/@me/explainers/x' } }] }), `${s.url}/@me/explainers/demo`)
  } finally { await s.close() }
})

test('the publish command with --send, in a child that the fake server can answer', async () => {
  const { root, folder, glb, tokenFile } = fixture()
  const s = await fakeScienced({ model: glb })
  try {
    const { spawn } = await import('node:child_process')
    const p = spawn(process.execPath, [BIN, '--root', root, 'explainer', 'publish', 'demo', '--build', folder, '--visibility', 'public', '--send', '--owner', 'me'], { env: { ...process.env, SCIENCED_TOKEN_FILE: tokenFile, SCIENCED_API: s.url } })
    let out = ''
    p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { out += d })
    const code = await new Promise((r) => p.on('close', r))
    assert.equal(code, 0, out)
    assert.equal(s.seen.filter((x) => x.method === 'POST').length, 1)
    assert.match(out, /HTTP 201/)
    assert.match(out, /page 200 .*model the pinned bytes; share 200 image\/jpeg/)
    assert.match(out, /model_sha256: [0-9a-f]{64}/)
    assert.ok(!out.includes(TOKEN), 'the token is never printed')
  } finally { await s.close() }
})

test('describePlan says where the token is read from, not what it is', () => {
  const { v, folder, tokenFile } = fixture()
  const text = describePlan(publishPlan(v, { folder, visibility: 'private' }), { tokenAt: tokenFile })
  assert.match(text, /token: read from .* when sent \(never printed\)/)
  assert.ok(!text.includes(TOKEN))
  assert.ok(loadVisuals(join(folder, '..'), { kind: 'scienced' }).length === 1)
})

// ---- the template --------------------------------------------------------------------------------------------

test('explainer new: the template as a unit outside the package, compiled; its words within Scienced\'s limits', async () => {
  const root = mkdtempSync(join(tmpdir(), 'explainer-kit-new-'))
  const r = visuals(['--root', root, 'explainer', 'new', 'my-topic', '--title', 'My topic'])
  assert.equal(r.status, 0, r.stderr)
  for (const f of ['my-topic/scene.yaml', 'my-topic/world.mjs', 'my-topic/facts.md', 'my-topic/CHANGELOG.md', 'my-topic/scene.json', 'my-topic/visual.json', 'test/my-topic.test.mjs']) assert.ok(existsSync(join(root, f)), f)
  const text = readFileSync(join(root, 'my-topic', 'scene.yaml'), 'utf8')
  assert.doesNotMatch(text, /__ID__|__SLUG__|__TITLE__/)
  const spec = parse(text)
  assert.equal(spec.id, 'my-topic'); assert.equal(spec.scienced.slug, 'my-topic'); assert.match(spec.title, /^My topic:/)
  const [lo, hi] = spec.scienced.words
  for (const [id, p] of Object.entries(spec.presets)) {
    const n = p.text.body.split(/\s+/).filter(Boolean).length
    assert.ok(n >= lo && n <= hi, `${id}: ${n} words`)
    assert.match(p.text.title, /^Template\b/, 'the template\'s titles say so, and publish refuses them')
  }
  assert.match(visuals(['--root', root, 'explainer', 'new', 'my-topic']).stderr, /exists/)
  assert.match(visuals(['--root', root, 'explainer', 'new', 'My_Topic']).stderr, /kebab-case/)
  assert.match(visuals(['--root', root, 'compile', 'my-topic', '--check']).stdout, /the committed files are a fresh compile/)
  // the template's world: its period is the text's
  const { PENDULUM, period } = await import(join(root, 'my-topic', 'world.mjs')).catch(() => import(join(ROOT, 'lib', 'scienced', 'template', 'world.mjs')))
  assert.equal(period(PENDULUM).toFixed(2), '2.01')
})
