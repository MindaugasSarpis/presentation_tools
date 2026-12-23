// Publishing a Scienced explainer through Scienced's upload API (`visuals explainer publish`). A dry run unless
// `send` is set: the plan says what would go where (endpoint, slug, visibility, each file's size and sha256) and
// sends nothing. Publishing is the owner's call: the CLI asks for --send and an explicit --visibility every time.
//
//   publishPlan(v, { folder, share, visibility, api, again }) → { endpoint, slug, visibility, files, problems }
//   sendPlan(plan, { token, fetch, wait, log }) → { status, body, json }        one POST; on 429 one more after the wait
//   verifyPublished({ page, modelSha, fetch }) → { page, model, share }          the served model against the pins
//   readToken(file) → the token, trimmed; never printed (tokenFile() says where it is read from)
//   publishedEntry(v, plan, res) → the scienced.published entry to add to scene.yaml (printed, not written)
//
// The request is the one the owner's publisher scripts made (23 Dec 2026): POST <api>/api/v1/explainers, multipart
// with model (model/gltf-binary), manifest (application/json), shareImage (image/jpeg, when there is one), slug and
// visibility, the token as a Bearer header and a generic User-Agent. A page check reads the explainer's page and
// compares the sha256 of the model it serves with the pinned one; a private explainer's page is not public, so it
// is not checked.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const API = 'https://scienced.org';
export const USER_AGENT = 'explainer-publisher/1.0';
export const VISIBILITIES = ['private', 'public'];
const sha = (b) => createHash('sha256').update(b).digest('hex');

export const tokenFile = (env = process.env) => env.SCIENCED_TOKEN_FILE || join(env.XDG_CONFIG_HOME || join(env.HOME || homedir(), '.config'), 'scienced', 'token');

export function readToken(file = tokenFile()) {
  if (!existsSync(file)) throw new Error(`no token at ${file} (the owner's agent token for Scienced)`);
  const t = readFileSync(file, 'utf8').replace(/\s+/g, '');
  if (!t) throw new Error(`the token file ${file} is empty`);
  return t;
}

// Every occurrence of the token in a text, blanked: a server that echoes the header must not put it on a screen.
export const redact = (text, token) => (token ? String(text).split(token).join('[token]') : String(text));

// The pinned files of the unit's version: { glb, explainer } → { name, sha256, size } from visual.build.outputs.
function pins(v) {
  const out = v.build?.outputs || {};
  const glb = Object.entries(out).find(([n]) => n === `${v.id}-${v.version}.glb`);
  const ex = Object.entries(out).find(([n]) => n === `${v.id}-${v.version}.explainer.json`);
  return { glb: glb && { name: glb[0], ...glb[1] }, explainer: ex && { name: ex[0], ...ex[1] } };
}

// What would be sent: the folder's scene.glb and explainer.json (a build of this version: their bytes must be the
// pins), the share picture if any, to <api>/api/v1/explainers. `problems` non-empty: nothing may be sent.
export function publishPlan(v, { folder, share = null, visibility, api = API, again = false } = {}) {
  const problems = [];
  if (!VISIBILITIES.includes(visibility)) problems.push(`--visibility is private or public, said each time (got ${visibility ?? 'nothing'})`);
  const slug = v.scienced?.slug;
  if (!slug) problems.push(`${v.id} has no scienced.slug`);
  const p = pins(v), files = [];
  const file = (field, path, type, pin) => {
    if (!existsSync(path)) { problems.push(`no ${path}`); return; }
    const b = readFileSync(path), h = sha(b);
    if (pin && pin.sha256 !== h) problems.push(`${path} is not the pinned ${pin.name} (${h.slice(0, 12)}…, pinned ${pin.sha256.slice(0, 12)}…): build this version first`);
    if (pin === undefined) problems.push(`${v.id}@${v.version} pins no ${field === 'model' ? 'glb' : 'explainer.json'} (visual.build.outputs)`);
    files.push({ field, path, type, bytes: b.length, sha256: h });
  };
  if (folder) {
    file('model', join(folder, 'scene.glb'), 'model/gltf-binary', p.glb);
    file('manifest', join(folder, 'explainer.json'), 'application/json', p.explainer);
  } else problems.push('no build folder');
  if (share) {
    if (!existsSync(share)) problems.push(`no share picture at ${share}`);
    else {
      const b = readFileSync(share);
      if (!(b[0] === 0xff && b[1] === 0xd8)) problems.push(`${share} is not a JPEG (Scienced's share picture is a 1200×630 JPEG)`);
      files.push({ field: 'shareImage', path: share, type: 'image/jpeg', bytes: statSync(share).size, sha256: sha(b) });
    }
  }
  const before = (v.scienced?.published || []).find((x) => p.glb && x.model_sha256 === p.glb.sha256);
  if (before && !again) problems.push(`${v.id}@${v.version} is already published as v${before.version} (${before.visibility}, ${before.date}): the same model again needs --again`);
  return { endpoint: `${api.replace(/\/$/, '')}/api/v1/explainers`, slug, visibility, files, problems, version: v.version, modelSha: p.glb?.sha256 || null };
}

export function describePlan(plan, { send = false, tokenAt = tokenFile() } = {}) {
  const lines = [`${send ? 'POST' : 'would POST'} ${plan.endpoint}  slug ${plan.slug}  visibility ${plan.visibility}`];
  for (const f of plan.files) lines.push(`  ${f.field.padEnd(10)} ${f.path}  ${f.bytes} B  ${f.sha256.slice(0, 16)}…  ${f.type}`);
  if (!plan.files.some((f) => f.field === 'shareImage')) lines.push('  (no share picture: Scienced draws its own; a unit keeps one as share.jpg, 1200×630)');
  lines.push(`  token: ${existsSync(tokenAt) ? `read from ${tokenAt} when sent (never printed)` : `none at ${tokenAt}`}`);
  for (const p of plan.problems) lines.push(`  PROBLEM ${p}`);
  if (!send && !plan.problems.length) lines.push('  dry run: nothing sent. With the owner\'s word: the same command with --send');
  return lines.join('\n');
}

// One POST of the plan; a 429 waits (Retry-After, else 65 s) and tries once more.
export async function sendPlan(plan, { token, fetch: f = globalThis.fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)), log = () => {} } = {}) {
  if (plan.problems.length) throw new Error(`not sent: ${plan.problems.join('; ')}`);
  if (!token) throw new Error('no token');
  let res;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const form = new FormData();
    for (const x of plan.files) form.append(x.field, new Blob([readFileSync(x.path)], { type: x.type }), x.field === 'model' ? 'scene.glb' : x.field === 'manifest' ? 'explainer.json' : 'share.jpg');
    form.append('slug', plan.slug);
    form.append('visibility', plan.visibility);
    const r = await f(plan.endpoint, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'User-Agent': USER_AGENT }, body: form, signal: AbortSignal.timeout(240000) });
    const body = redact(await r.text(), token);
    res = { status: r.status, body, json: (() => { try { return JSON.parse(body); } catch { return null; } })() };
    if (r.status !== 429 || attempt === 2) break;
    const after = Number(r.headers.get('retry-after'));
    const ms = Number.isFinite(after) && after > 0 ? Math.min(after, 300) * 1000 : 65000;
    log(`  429 (rate-limited): waiting ${Math.round(ms / 1000)} s, then once more`);
    await wait(ms);
  }
  return res;
}

// The explainer's public page: its served model's sha256 against the pin, and the share picture it links.
export async function verifyPublished({ page, modelSha, fetch: f = globalThis.fetch }) {
  const out = { page: { url: page } };
  const r = await f(page, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(60000) });
  out.page.status = r.status;
  if (r.status !== 200) return out;
  const html = await r.text(), origin = new URL(page).origin;
  const m = html.match(/\/api\/explainer-models\/[^"\\ ]*\.glb/);
  if (m) {
    const g = await f(origin + m[0], { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(120000) });
    const h = sha(Buffer.from(await g.arrayBuffer()));
    out.model = { path: m[0], status: g.status, sha256: h, same: h === modelSha };
  } else out.model = { path: null, same: false };
  const i = html.match(/\/api\/explainer-previews\/[^"\\? &]*\.jpg/);
  if (i) { const s = await f(origin + i[0], { signal: AbortSignal.timeout(60000) }); out.share = { path: i[0], status: s.status, type: s.headers.get('content-type'), bytes: (await s.arrayBuffer()).byteLength }; }
  return out;
}

// The page of an explainer: the unit's scienced.url, else <site>/@<owner>/explainers/<slug> with the owner taken
// from `owner` or another unit's url in the same folder.
export function pageOf(v, { site = API, owner = null, others = [] } = {}) {
  if (v.scienced?.url) return v.scienced.url;
  const who = owner || others.map((x) => x.scienced?.url?.match(/\/@([\w-]+)\/explainers\//)?.[1]).find(Boolean);
  return who ? `${site.replace(/\/$/, '')}/@${who}/explainers/${v.scienced.slug}` : null;
}

export function publishedEntry(v, plan, res, { date = new Date().toISOString().slice(0, 10), publisher = 'the explainers session, through the owner\'s agent token' } = {}) {
  const prev = (v.scienced?.published || []).reduce((n, x) => Math.max(n, Number(x.version) || 0), 0);
  const version = Number(res?.json?.version) || prev + 1;
  return { version, date, visual: v.version, route: 'manifest + model (authored)', model_sha256: plan.modelSha, visibility: plan.visibility, publisher };
}
