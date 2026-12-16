// `visuals catalogue build`: catalogue/index.json, catalogue/index.html and the previews.
// Previews: a unit's first golden, a clip's still (at its event, else its mid-point), a sound's waveform;
// all JPEG, 480 px wide, made in the cache (~/.cache/slidev-visuals/catalogue/thumbs) and copied into
// catalogue/thumbs/. A thumbnail over 60 KB is not committed: catalogue/.gitignore lists it and `build`
// makes it again. A clip is read from the cache, else from a checkout of its talk, else fetched with
// `gh release download` (only the curated clips by default, `--fetch all` for every clip, `--no-fetch`
// for none); what was fetched is printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, statSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { collect, CATALOGUE_DIR, TALKS_REPO, TALKS_REF, gitShow, indexProblems } from './catalogue.mjs';

export const CACHE = process.env.CATALOGUE_CACHE || join(homedir(), '.cache', 'slidev-visuals', 'catalogue');
export const MAX_THUMB = 60 * 1024;
const safe = (s) => s.replace(/[^\w.-]+/g, '_');
const run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26 });

function jpeg(args, out) {
  const r = run('ffmpeg', ['-v', 'error', '-y', ...args, '-frames:v', '1', '-q:v', '6', out]);
  return r.status === 0 && existsSync(out);
}

function findClip(e, { fetch, fetched, log }) {
  const rel = e.releases?.[0];
  const cached = rel && join(CACHE, 'clips', rel.tag, e.file);
  if (cached && existsSync(cached)) return cached;
  for (const talk of e.usedBy || []) {   // a checkout of the talk that has it
    const wt = join(TALKS_REPO, '.claude', 'worktrees');
    const dirs = [join(TALKS_REPO, 'talks', talk, 'public', 'videos')];
    if (existsSync(wt)) for (const d of readdirSync(wt)) dirs.push(join(wt, d, 'talks', talk, 'public', 'videos'));
    for (const d of dirs) if (existsSync(join(d, e.file))) return join(d, e.file);
  }
  if (!fetch || !rel) return null;
  mkdirSync(join(CACHE, 'clips', rel.tag), { recursive: true });
  log(`fetching ${rel.tag}/${e.file}`);
  const r = spawnSync('gh', ['release', 'download', rel.tag, '-R', rel.repo, '-p', e.file, '-D', join(CACHE, 'clips', rel.tag), '--clobber'], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0 || !existsSync(cached)) return null;
  fetched.push(`${rel.tag}/${e.file} (${(statSync(cached).size / 1e6).toFixed(1)} MB)`);
  return cached;
}

function duration(file) {
  const r = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  const d = parseFloat(r.stdout);
  return Number.isFinite(d) ? d : 0;
}

function soundFile(e) {
  if (!e.source) return null;
  const dir = join(CACHE, 'sounds'); mkdirSync(dir, { recursive: true });
  const out = join(dir, safe(`${e.source.commit}-${e.file}`));
  if (!existsSync(out)) {
    const ref = String(e.source.commit);
    const b = gitShow(TALKS_REPO, ref, e.source.path, { buffer: true });
    if (!b) return null;
    writeFileSync(out, b);
  }
  return out;
}

export function build({ fetch = 'curated', out = CATALOGUE_DIR, log = (s) => process.stderr.write(s + '\n'), talks = true } = {}) {
  const index = collect({ talks });
  const thumbCache = join(CACHE, 'thumbs'); mkdirSync(thumbCache, { recursive: true });
  const fetched = []; const skipped = [];
  for (const e of index.entries) {
    const name = `${safe(e.id)}.jpg`; const dst = join(thumbCache, name);
    let ok = (e.type === 'clip' || e.type === 'sound') && existsSync(dst);
    if (!ok) {
      if (e.type === 'unit' || e.type === 'shot') {
        if (e.thumbSource) ok = jpeg(['-i', join(e.dir, e.thumbSource), '-vf', 'scale=480:-2'], dst);
      } else if (e.type === 'clip') {
        const f = findClip(e, { fetch: fetch === 'all' || (fetch === 'curated' && e.curated), fetched, log });
        if (f) { const t = e.at ?? duration(f) / 2; ok = jpeg(['-ss', String(t), '-i', f, '-vf', 'scale=480:-2'], dst); }
        else skipped.push(e.id);
      } else if (e.type === 'sound') {
        const f = soundFile(e);
        if (f) ok = jpeg(['-i', f, '-filter_complex', 'showwavespic=s=480x120:colors=0x7cc4ff,format=yuvj420p'], dst);
      }
    }
    if (ok) e.thumb = `thumbs/${name}`;
  }
  mkdirSync(join(out, 'thumbs'), { recursive: true });
  for (const f of readdirSync(join(out, 'thumbs'))) rmSync(join(out, 'thumbs', f));
  const big = [];
  for (const e of index.entries) {
    if (!e.thumb) continue;
    const src = join(thumbCache, e.thumb.slice('thumbs/'.length));
    copyFileSync(src, join(out, e.thumb));
    if (statSync(src).size > MAX_THUMB) big.push(e.thumb);
  }
  writeFileSync(join(out, '.gitignore'), big.length ? `# thumbnails over 60 KB: made again by \`visuals catalogue build\`\n${big.map((b) => '/' + b).join('\n')}\n` : '');
  const pub = { schema: index.schema, talksRef: index.talksRef, counts: counts(index.entries), entries: index.entries.map(({ dir, thumbSource, ...e }) => e) };
  const problems = indexProblems(pub);
  writeFileSync(join(out, 'index.json'), JSON.stringify(pub, null, 2) + '\n');
  writeFileSync(join(out, 'index.html'), html(pub));
  return { index: pub, fetched, skipped, big, problems };
}

export function counts(entries) {
  const c = {};
  for (const e of entries) { const k = e.type === 'unit' ? `unit:${e.kind}` : e.type; c[k] = (c[k] || 0) + 1; }
  return c;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function html(index) {
  const card = (e) => {
    const rows = [
      e.version && `version ${esc(e.version)}`,
      e.status && `<b>${esc(e.status)}</b>${e.date ? ' ' + esc(e.date) : ''}`,
      e.budget && 'budget ' + Object.entries(e.budget).map(([k, v]) => `${esc(k)} ${esc(v)}`).join(', '),
      e.usedBy?.length && 'used by ' + e.usedBy.map(esc).join(', '),
      ...(e.releases || []).map((r) => `release ${esc(r.tag)}${e.file ? ' / ' + esc(e.file) : ''}`),
      e.goldens?.length && 'goldens ' + e.goldens.map(esc).join(', '),
    ].filter(Boolean);
    const text = [e.id, e.title, e.notes, (e.tags || []).join(' ')].join(' ').toLowerCase();
    return `<article data-t="${esc(text)}" data-type="${esc(e.type)}">
${e.thumb ? `<img src="${esc(e.thumb)}" alt="${esc(e.id)}" loading="lazy">` : '<div class="none">no preview</div>'}
<h3>${esc(e.id)} <small>${esc(e.type === 'unit' ? e.kind : e.type)}</small></h3>
<p>${esc(e.title)}</p>
<ul>${rows.map((r) => `<li>${r}</li>`).join('')}</ul>
${e.notes ? `<p class="n">${esc(e.notes)}</p>` : ''}
<p class="l">licence: ${esc(e.licence)}${e.credit ? ` · credit: ${esc(e.credit)}` : ''}</p>
</article>`;
  };
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Visual library catalogue</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{font:15px/1.4 system-ui,sans-serif;margin:0;background:#101418;color:#e6edf3}
header{position:sticky;top:0;background:#101418;padding:12px 16px;border-bottom:1px solid #2a323a}
input{width:min(520px,90%);font:inherit;padding:6px 10px;background:#1b2229;color:inherit;border:1px solid #3a444e;border-radius:4px}
#grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px;padding:16px}
article{background:#171d23;border:1px solid #2a323a;border-radius:6px;padding:10px}
article img,.none{width:100%;aspect-ratio:16/9;object-fit:cover;background:#0b0e11;display:flex;align-items:center;justify-content:center;color:#6b7783}
h3{margin:8px 0 2px;font-size:15px;word-break:break-all}small{color:#7cc4ff;font-weight:400}
p{margin:4px 0}ul{margin:4px 0;padding-left:18px;color:#b8c4cf}.n{color:#9aa7b3;font-size:13px}.l{color:#8fb996;font-size:13px}
</style></head><body>
<header><input id="q" type="search" placeholder="search: words in id, title, notes, tags" autofocus>
<span id="c"></span> <small>${esc(Object.entries(index.counts).map(([k, v]) => `${k} ${v}`).join(' · '))}</small></header>
<main id="grid">
${index.entries.map(card).join('\n')}
</main>
<script>
const q=document.getElementById('q'),cs=[...document.querySelectorAll('article')],c=document.getElementById('c');
function f(){const w=q.value.toLowerCase().split(/\\s+/).filter(Boolean);let n=0;for(const a of cs){const ok=w.every(x=>a.dataset.t.includes(x));a.hidden=!ok;if(ok)n++}c.textContent=n+' of '+cs.length}
q.addEventListener('input',f);f();
</script></body></html>
`;
}
