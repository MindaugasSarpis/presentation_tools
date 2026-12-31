// The catalogue: what exists, searchable, before a session builds anything.
//
// Entries (index.json's `entries`), each { id, type, title, tags, notes, licence, credit, thumb, … }:
//   unit   a visual.json (kind stage, core, scienced or spec): version, budget, usedBy, goldens
//   shot   shots/<id>/shot.yaml, when the folder exists (the render work on feat/shot-render)
//   sound  sounds/<id>/sound.yaml when it exists, and the curated sounds of catalogue/accepted.yaml
//   clip   a clip of a talk's videos/manifest.toml (outreach_talks origin/main), or a library clip a deck
//          plays by name; its release tag, file name and the talks that play it
// catalogue/accepted.yaml is the curated list (accepted / superseded takes, with the dates and the
// owner's words on taste); an entry there is merged into the manifest's clip of the same name.
// No network, no browser: git reads only. `build` (catalogue-build.mjs) makes the previews.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import YAML from 'yaml';
import { ROOT, loadVisuals, kindOf } from './manifest.mjs';
import { expandShotRecipes } from './engine/recipes.mjs';

export const CATALOGUE_DIR = join(ROOT, 'catalogue');
export const TALKS_REPO = process.env.CATALOGUE_TALKS_REPO || join(homedir(), 'claude_sessions', 'outreach_talks');
export const TALKS_REF = process.env.CATALOGUE_TALKS_REF || 'origin/main';
export const RELEASES_REPO = 'MindaugasSarpis/cern_outreach_talks';
export const LIBRARY = { repo: 'MindaugasSarpis/slidev-videos', tag: 'videos-shared' };
export const SCHEMA = 1;

const git = (repo, args, opts = {}) => {
  const r = spawnSync('git', ['-C', repo, ...args], { encoding: opts.buffer ? 'buffer' : 'utf8', maxBuffer: 1 << 28 });
  return r.status === 0 ? r.stdout : null;
};
export const gitShow = (repo, ref, path, opts) => git(repo, ['show', `${ref}:${path}`], opts);

// ---- a small TOML reader for the video manifests: tables, [[videos]], strings (single and triple quoted,
// with the trailing-backslash continuation), arrays of strings, booleans and numbers ---------------------
export function parseToml(text) {
  const root = {}; let cur = root;
  const lines = text.split('\n');
  const unq = (s) => s.replace(/\\(["\\ntu]|U[0-9a-fA-F]{8}|u[0-9a-fA-F]{4})/g, (m, c) => c === 'n' ? '\n' : c === 't' ? '\t' : c[0] === 'u' || c[0] === 'U' ? String.fromCodePoint(parseInt(c.slice(1), 16)) : c);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    let m;
    if ((m = line.match(/^\[\[([\w.-]+)\]\]$/))) { (root[m[1]] ||= []).push(cur = {}); continue; }
    if ((m = line.match(/^\[([\w.-]+)\]$/))) { cur = root[m[1]] = {}; continue; }
    if (!(m = line.match(/^([\w-]+)\s*=\s*(.*)$/))) continue;
    const [, key, rest] = m;
    if (rest.startsWith('"""')) {
      let body = rest.slice(3);
      while (!body.includes('"""') && i + 1 < lines.length) body += '\n' + lines[++i];
      body = body.slice(0, body.indexOf('"""')).replace(/^\n/, '').replace(/\\\n\s*/g, '');
      cur[key] = unq(body);
    } else if (rest.startsWith('"')) {
      const e = rest.match(/^"((?:[^"\\]|\\.)*)"/);
      cur[key] = e ? unq(e[1]) : rest;
    } else if (rest.startsWith('[')) {
      let body = rest;
      while (!/\]\s*(#.*)?$/.test(body) && i + 1 < lines.length) body += ' ' + lines[++i].trim();
      cur[key] = [...body.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => unq(x[1]));
    } else {
      const v = rest.replace(/\s+#.*$/, '').trim();
      cur[key] = v === 'true' ? true : v === 'false' ? false : /^-?[\d.]+$/.test(v) ? Number(v) : v.replace(/^"|"$/g, '');
    }
  }
  return root;
}

// ---- units -----------------------------------------------------------------------------------------
const first = (s, n = 400) => (s || '').replace(/\s+/g, ' ').trim().slice(0, n);

export function goldensOf(v) {
  const dir = join(v.dir, 'golden');
  if (!existsSync(dir)) return [];
  let names = [];
  try { names = Object.keys(JSON.parse(readFileSync(join(dir, 'golden.json'), 'utf8')).frames || {}); } catch { /* none */ }
  const pngs = readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
  return [...new Set([...names.filter((n) => pngs.includes(n)), ...pngs])];
}

function budgetOf(b) {
  if (!b) return null;
  const out = {};
  for (const k of ['grains', 'drawCalls', 'instances', 'frameMs', 'gpuFrameMs']) if (b[k] != null) out[k] = b[k];
  return out;
}

export function unitEntry(v) {
  const goldens = goldensOf(v);
  const usedBy = [...new Set((v.usedBy || []).map((u) => u.talk).filter(Boolean))];
  const tags = [kindOf(v), ...(v.builders || []), ...(v.scienced?.slug ? ['scienced'] : [])];
  return {
    id: v.id, type: 'unit', kind: kindOf(v), version: v.version, title: first(v.title),
    budget: budgetOf(v.budget), usedBy, licence: v.licence || '', credit: v.credit || '',
    tags, notes: first([v.scienced?.status, ...(v.usedBy || []).map((u) => u.how || u.slide)].filter(Boolean).join(' · '), 600),
    goldens, thumbSource: goldens.length ? join('golden', goldens[0]) : null, dir: v.dir,
  };
}

// A shot carries no licence of its own: it is what its units and sounds carry. Each unit's visual.json and each
// sound's sound.yaml give a licence and a credit; the shot lists them, one per source, in the order the shot names them.
function shotRights(root, y) {
  const licences = [], credits = [];
  const add = (who, licence, credit) => {
    if (licence) licences.push(`${who}: ${licence}`);
    if (credit && !credits.includes(credit)) credits.push(credit);
  };
  for (const u of Object.values(y.units || {})) {
    const f = u?.unit && join(root, u.unit, 'visual.json');
    if (!f || !existsSync(f)) continue;
    try { const v = JSON.parse(readFileSync(f, 'utf8')); add(u.unit, v.licence, v.credit); } catch { /* unreadable: left out */ }
  }
  for (const i of Object.values(y.audio?.inputs || {})) {
    const f = i?.sound && join(root, 'sounds', i.sound, 'sound.yaml');
    if (!f || !existsSync(f)) continue;
    try { const s = YAML.parse(readFileSync(f, 'utf8')) || {}; add(i.sound, s.licence, s.credit); } catch { /* unreadable: left out */ }
  }
  return { licence: licences.join('; ') || 'not stated', credit: credits.join('; ') };
}

// ---- shots and sounds: shots/<id>/shot.yaml, sounds/<id>/sound.yaml, only when they exist -------------
function folderEntries(root, folder, file, type) {
  const base = join(root, folder);
  if (!existsSync(base)) return [];
  const out = [];
  for (const d of readdirSync(base, { withFileTypes: true })) {
    const f = d.isDirectory() ? join(base, d.name, file) : d.name.endsWith('.yaml') ? join(base, d.name) : null;
    if (!f || !existsSync(f)) continue;
    let y; try { y = YAML.parse(readFileSync(f, 'utf8')) || {}; } catch { continue; }
    const id = String(y.id || d.name.replace(/\.yaml$/, ''));
    if (type === 'shot') y = expandShotRecipes(y).spec;   // a recipe's units and sounds count for its rights
    if (type === 'shot' && !(y.licence || y.license)) Object.assign(y, shotRights(root, y));
    out.push({
      id, type, version: y.version != null ? String(y.version) : '', title: first(y.title || y.name || y.description),
      budget: null, usedBy: [].concat(y.usedBy || y.talks || []).map((u) => (typeof u === 'string' ? u : u.talk)).filter(Boolean),
      licence: y.licence || y.license || '', credit: y.credit || '', tags: [type, ...[].concat(y.tags || [])].map(String),
      notes: first(y.notes || y.description, 600), goldens: [], thumbSource: null, dir: d.isDirectory() ? join(base, d.name) : base,
    });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

// ---- clips of the talks ------------------------------------------------------------------------------
// A deck's player tags, read as the CLI reads them (src/slidev_videos/deck.py, TAG_BODY and tag_attrs): the tag
// ends at a `>` outside its quoted values (a `credit="…"` may hold one), a quote opens a value only right after `=`
// (a stray one fails that tag, not the slides after it), and `src` is the attribute of that name only (not `:src`,
// `data-src`, or a word in another value), in either quotes or none.
const PLAYER_TAG = /<(?:Stage)?VideoPlayer\b(?:[^<>"'=]|=\s*"[^"]*"|=\s*'[^']*'|=)*>/g;
const TAG_ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
export function tagAttrs(tag) {
  const body = tag.trim().replace(/^<[\w-]+/, '').replace(/\/?>$/, '');
  const out = {};
  for (const m of body.matchAll(TAG_ATTR)) if (!(m[1] in out)) out[m[1]] = m[2] ?? m[3] ?? m[4] ?? null;
  return out;
}
// the `src` of every player tag in a deck, in order
export function playerSrcs(text) {
  const out = [];
  for (const [tag] of String(text || '').matchAll(PLAYER_TAG)) { const src = tagAttrs(tag).src; if (src) out.push(src); }
  return out;
}

const PLATE = /^(\d+-plate|.*-venue)\.(mp4|zip)$/;
export function talkClips(repo = TALKS_REPO, ref = TALKS_REF) {
  const tree = git(repo, ['ls-tree', '--name-only', ref, 'talks/']);
  if (tree == null) return { clips: [], talks: [], note: `no ${ref} in ${repo}` };
  const talks = tree.split('\n').filter(Boolean);
  const byName = new Map();
  const get = (name) => { if (!byName.has(name)) byName.set(name, { name, talks: [], releases: [], notes: '', library: false }); return byName.get(name); };
  for (const d of talks) {
    const talk = d.replace(/^talks\//, '');
    const manifest = gitShow(repo, ref, `${d}/videos/manifest.toml`);
    const proj = gitShow(repo, ref, `${d}/videos.toml`);
    const tag = proj ? (parseToml(proj).defaults?.release_tag || '') : '';
    const declared = new Set();
    for (const v of manifest ? parseToml(manifest).videos || [] : []) {
      if (!v.name || PLATE.test(v.name)) continue;
      declared.add(v.name);
      const c = get(v.name);
      if (!c.talks.includes(talk)) c.talks.push(talk);
      if (tag && !c.releases.some((r) => r.tag === tag)) c.releases.push({ tag, repo: RELEASES_REPO, talk });
      if (!c.notes && v.notes) c.notes = v.notes;
      if (v.generated) c.generated = true;
    }
    // library clips go by name in the deck, never in a manifest
    const deck = gitShow(repo, ref, `${d}/deck.md`) || '';
    for (const src of playerSrcs(deck)) {
      if (!/^[\w.-]+\.mp4$/.test(src) || declared.has(src) || PLATE.test(src)) continue;
      const c = get(src);
      c.library = true;
      if (!c.talks.includes(talk)) c.talks.push(talk);
    }
  }
  // a name played but declared nowhere is a library clip; one declared by a talk is that talk's own
  for (const c of byName.values()) {
    if (c.library && !c.releases.length) c.releases.push({ tag: LIBRARY.tag, repo: LIBRARY.repo, talk: null });
    c.library = c.library && !c.releases.some((r) => r.talk);
  }
  return { clips: [...byName.values()].sort((a, b) => a.name.localeCompare(b.name)), talks };
}

function rights(notes) {
  const t = notes || '';
  const lic = t.match(/\b(CC[ -]BY[\w .-]*?\d(?:\.\d)?|CC0|public domain)\b/i)?.[0];
  const copy = t.match(/©[^.;]*/)?.[0];
  const by = t.match(/\b(?:film|footage|credit|courtesy|by)\b[^.;]{0,60}\(([^)]+)\)/i)?.[1];
  return { licence: lic || copy?.trim() || 'not stated in the manifest', credit: copy?.trim() || by || '' };
}

export function clipEntries(info) {
  return info.clips.map((c) => {
    const r = rights(c.notes);
    return {
      id: `clip:${c.name}`, type: 'clip', file: c.name, title: first(c.notes, 160) || c.name,
      releases: c.releases, usedBy: c.talks, licence: r.licence, credit: r.credit,
      tags: ['clip', c.library ? 'library' : 'talk', ...(c.generated ? ['generated'] : [])],
      notes: first(c.notes, 700), goldens: [], budget: null, thumbSource: null,
    };
  });
}

// ---- the curated list -----------------------------------------------------------------------------------
export function loadAccepted(file = join(CATALOGUE_DIR, 'accepted.yaml')) {
  if (!existsSync(file)) return [];
  const y = YAML.parse(readFileSync(file, 'utf8')) || {};
  return y.entries || [];
}

// Merge a curated entry into the clip, sound or unit of the same name, or add it. A unit, a shot and a sound of
// sounds/ are named by their id (`type: unit, file: pentaquark`; `type: sound, file: lhcb-boom`). `pattern` (a name or a list) links the entry to docs/visual-engine/lppm-patterns.md:
// kept as `pattern` and as a tag `pattern:<name>`, so `catalogue search pattern:crossing-slowmo` finds it.
export function mergeAccepted(entries, accepted) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  for (const a of accepted) {
    const type = a.type || 'clip';
    const own = byId.get(a.file);
    const id = (own && own.type === type) || type === 'unit' ? a.file : `${type}:${a.file}`;
    const e = byId.get(id) || { id, type, file: a.file, title: '', releases: [], usedBy: [], licence: '', credit: '', tags: [type], notes: '', goldens: [], budget: null, thumbSource: null };
    if (!byId.has(id)) { byId.set(id, e); entries.push(e); }
    e.status = a.status; e.date = a.date; e.curated = true;
    e.title = a.title || e.title;
    const patterns = [].concat(a.pattern || []);
    e.tags = [...new Set([...e.tags, a.status, ...(a.tags || []), ...patterns.map((p) => `pattern:${p}`)])];
    if (patterns.length) e.pattern = [...new Set([...(e.pattern || []), ...patterns])];
    e.notes = first([a.note, a.owner ? `owner: ${a.owner}` : '', e.notes].filter(Boolean).join(' · '), 1200);
    if (a.owner) e.owner = a.owner;
    if (a.licence) e.licence = a.licence;
    if (a.credit) e.credit = a.credit;
    if (a.at != null) e.at = a.at;
    if (a.source) e.source = a.source;
    for (const t of [].concat(a.talk || [])) if (!e.usedBy.includes(t)) e.usedBy.push(t);
    if (a.release && !e.releases.some((r) => r.tag === a.release)) e.releases.push({ tag: a.release, repo: RELEASES_REPO, talk: a.talk || null });
    if (a.version) e.version = String(a.version);
  }
  return entries;
}

// ---- the whole index ---------------------------------------------------------------------------------------
export function collect({ root = ROOT, talks = true, acceptedFile } = {}) {
  const entries = [
    ...loadVisuals(root, { kind: 'all' }).map(unitEntry),
    ...folderEntries(root, 'shots', 'shot.yaml', 'shot'),
    ...folderEntries(root, 'sounds', 'sound.yaml', 'sound'),
  ];
  const info = talks ? talkClips() : { clips: [], talks: [] };
  entries.push(...clipEntries(info));
  mergeAccepted(entries, loadAccepted(acceptedFile));
  return { schema: SCHEMA, talksRef: talks ? `${TALKS_REPO} ${TALKS_REF}` : null, entries };
}

export const REQUIRED = ['id', 'type', 'title', 'tags', 'notes', 'licence', 'credit', 'usedBy'];
export function indexProblems(index) {
  const p = [];
  if (index?.schema !== SCHEMA) p.push(`schema is not ${SCHEMA}`);
  const ids = new Set();
  for (const e of index?.entries || []) {
    for (const k of REQUIRED) if (e[k] == null) p.push(`${e.id}: no ${k}`);
    if (ids.has(e.id)) p.push(`${e.id}: twice`);
    ids.add(e.id);
    if (!['unit', 'shot', 'sound', 'clip'].includes(e.type)) p.push(`${e.id}: type ${e.type}`);
    if (e.type === 'unit' && (!e.version || !e.kind)) p.push(`${e.id}: a unit needs version and kind`);
    if (e.type === 'clip' && !e.file) p.push(`${e.id}: a clip needs its file`);
    if (!e.licence) p.push(`${e.id}: licence is empty (say "not stated" if it is)`);
  }
  return p;
}

// ---- search: plain word matching over id, title, notes, tags ---------------------------------------------
export function search(entries, words) {
  const ws = words.map((w) => w.toLowerCase()).filter(Boolean);
  const scored = [];
  for (const e of entries) {
    const idl = e.id.toLowerCase(), title = (e.title || '').toLowerCase();
    const tags = (e.tags || []).join(' ').toLowerCase(), notes = (e.notes || '').toLowerCase();
    let s = 0;
    for (const w of ws) {
      const hit = (idl.includes(w) ? 4 : 0) + (title.includes(w) ? 3 : 0) + (tags.includes(w) ? 2 : 0) + (notes.includes(w) ? 1 : 0);
      if (!hit) { s = 0; break; }   // every word must match somewhere
      s += hit;
    }
    if (s) scored.push([s, e]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].id.localeCompare(b[1].id)).map((x) => x[1]);
}

export function oneLine(e) {
  const bits = [e.type === 'unit' ? `${e.kind}` : e.type];
  if (e.version) bits.push(`v${e.version}`);
  if (e.status) bits.push(e.status + (e.date ? ` ${e.date}` : ''));
  if (e.usedBy?.length) bits.push(`used by ${e.usedBy.join(', ')}`);
  return `${e.id}  [${bits.join(', ')}]  ${first(e.title, 110)}`;
}

export function detail(e) {
  const L = [`${e.id}  (${e.type}${e.kind ? ' ' + e.kind : ''}${e.version ? ' ' + e.version : ''})`, `  title:   ${e.title}`];
  if (e.status) L.push(`  status:  ${e.status}${e.date ? ' ' + e.date : ''}`);
  if (e.pattern?.length) L.push(`  pattern: ${e.pattern.join(', ')} (docs/visual-engine/lppm-patterns.md)`);
  if (e.budget) L.push(`  budget:  ${Object.entries(e.budget).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  if (e.usedBy?.length) L.push(`  used by: ${e.usedBy.join(', ')}`);
  for (const r of e.releases || []) L.push(`  release: ${r.tag} (${r.repo})${e.file ? ' / ' + e.file : ''}`);
  L.push(`  licence: ${e.licence}`, `  credit:  ${e.credit || '-'}`);
  if (e.goldens?.length) L.push(`  goldens: ${e.goldens.join(', ')}`);
  if (e.tags?.length) L.push(`  tags:    ${e.tags.join(', ')}`);
  if (e.notes) L.push(`  notes:   ${e.notes}`);
  return L.join('\n');
}

export function readIndex(file = join(CATALOGUE_DIR, 'index.json')) {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}
