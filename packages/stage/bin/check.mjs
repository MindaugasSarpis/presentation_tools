#!/usr/bin/env node
// Validate a deck's stage: the space file, the headmatter `stage:` block, and
// every pose and stop the deck's slides ask for. Run it after editing any.
//
//   slidev-stage-check [deck-dir] [--deck deck.md] [--space data/space.json]
//                      [--records data/records.json] [--plugins hadron] [--types beacon,arc] [--json]
//
// The slides are read as Slidev loads them (loadDeck): a slide with
// `src: ./pages/x.md` stands for the slides of that file (relative to the file
// that includes it, nested, `#2-4` for some of them), its frontmatter merged
// over theirs, so a generated entry of `src:` lines is checked whole.
// StagePhoto places (`<StagePhoto mode="place">`, in the deck and the pages it
// pulls in) are pose targets too: a slide's `space: { at: <place-id> }` flies to one.
//
// Without flags it reads the headmatter's `stage:` block, and finds the
// object types the deck registers itself in its setup/*.{js,ts,mjs,mts}:
// registerBuilder('<type>', fn, { fields: [...] }) gives the type and its
// fields. An addon in the headmatter's `addons:` declares the types it
// registers in its package.json:
//   "slidev-stage": { "types": [{ "type": "globe", "fields": ["pos", "arcs"], "enterable": false }] }
// (found by its name under node_modules, from the deck's directory up, as
// slidev-addon-<name> too, or by its path). `--types` names more (each
// needing `pos` only).
//
// A problem names its slide when it has one (slides counted as Slidev counts
// them: hidden ones are not; `file` in --json when the slide is in an included
// page) and carries a code:
//
//   no-slides           the deck, its includes followed, holds no slide (every one hidden, or an include that did not load)
//   missing-page        a slide's `src:` names no file
//   page-loop           a `src:` that includes a file already including it
//   kit-class           (warning) a slide on Slidev's two-cols or two-cols-header layout with class: stage-plain or
//                       stage-kit and not the same in layoutClass: (those layouts put class: on their columns)
//   unknown-type        an object whose type has no builder: core, plugin or the deck's own
//   missing-field       an object without a field its type needs
//   bad-vector          a pos or look.target that is not [x, y, z]
//   bad-src, missing-file   a page's image: not written /…, or not under public/
//   duplicate-station   a station id missing or used twice
//   missing-look        a station without look.dist
//   unknown-record      an object standing for a record the records file lacks
//   unknown-station     space.hero, a named pose or a slide's `at` names nothing
//                       (a slide's `at` is `unknown-pose` when the nearest name is a named pose)
//   unknown-pose
//   missing-anchor      a stop that is no anchor in the space
//   duplicate-place     a StagePhoto place-id used twice (the second replaces the first)
//   place-is-station    a StagePhoto place-id that is also a station id
//   unknown-group       a slide's `places:` names a group no StagePhoto place is in
//   bad-pose            a slide's dist, yaw, pitch, sway or dim out of range
//   unknown-plugin      stage.plugins names a plugin the package does not ship
//   unknown-palette     stage.palette (or its base, or a key of it) is no palette
//   bad-colour          a palette colour that is not #rgb or #rrggbb
//   unknown-option      a stage.options key the engine does not read
//   camera-inside-form  (warning) a slide's camera stands inside an object's radius (not for a
//                       form a camera may be in: a ring, a builder registered
//                       { enterable: true }, an object with "enterable": true)
//   unsaid-clock        (warning) a deck builder that moves on its own clock and never sets
//                       api.busy: its assemble() calls onDone at once, or it plays its steps
//                       (listen(…), onStep) with no assemble()
//   unknown-key         (warning) a key of `stage:` or of a slide's `space:` nothing reads
//   grain-budget        (warning) a slide lights more grains than its tier carries (stage/budget.js:
//                       600k at tier 0): the dust, every object no step drives, the stepped
//                       ones (<StageSteps :set>, a talk's <Grains :set>) whose step is above 0, and
//                       the slide's <StageTakeover> (its n by the tier's share).
//                       The tier is --tier, else stage.tier, else 0
//   bad-prop            a <StageTakeover> whose `look` is none of the element's (elements/takeover/looks.js):
//                       the component would warn and take 'overlay'; (warning) one whose `n` the check cannot
//                       read as a number (the grain budget counts the default)
//   bad-value           (warning) a slide's space.dip or space.rest the stage cannot read (it drops it:
//                       no dip, no rest), and a deck's stage.options guard: hold or watchdog: false (the
//                       watchdog off for the whole talk: hold is for rehearsal, ?stage-guard=hold)
//   unknown-component   (warning) a <Count> tag, and no Count the deck registers itself:
//                       the addon's counter is <StageCount> (a talk's own Count.vue removed, a tag not renamed)
//   shadowed-component  (warning) a component the deck has of its own (registered in setup/, or its components/<Name>.vue)
//                       whose name one of its addons' components/ also ships: Slidev compiles the tag to the addon's
//                       (a setup/ registration is never reached; of two files the first found wins)
//   absolute-look-target (warning) a station whose look.target, an offset from its pos, reads as a place. The
//                       target is read both ways: as the engine reads it (pos + target, the relative reading) and
//                       as a place (the absolute one). Where the relative reading stands farther than REACH (30)
//                       from pos, it warns when the absolute reading lands within REACH of a station (its own or
//                       another), or when the relative reading lands farther than REACH from every station while
//                       the absolute one lands nearer to one. A slide's `at: <station>` would look away from it
//   step-left-on        (warning) a form a step put on (steps:, <StageSteps>) on an earlier slide and that no
//                       later one set again, whose station is not the station nearest to where the slide's
//                       camera looks at its end (its path's last key, its last stop, else its pose), or stands
//                       farther than REACH from it, and nearer to the camera than its far plane (400): it is
//                       drawn in this slide's world, and in view: the angle at the camera between where it looks and
//                       the form's station under half the view's diagonal (stage.options.fov, 50, at the deck's
//                       aspectRatio) plus 5° and the form's radius as seen. Once per form and slide that set it,
//                       naming the later slides it stays on through
//   addon-types         (warning) an addon's `slidev-stage` declaration the check could not read
//   unused-type         (warning) a type the deck's setup/ registers (registerBuilder) that no station's object
//                       uses and no slide or page names as a type (`type: <t>`, `type="<t>"`): dead code
//                       installed on every load (LPPM's kgrains.js and pentaquark.js, harvest D1). Not for an
//                       addon's types, which a deck takes whole
//
// Exit 1 on any error; warnings do not fail. --json prints
// { ok, problems: [{ slide?, line?, station?, code, level, msg }], stats } to stdout.
import { readFileSync, existsSync, realpathSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CORE_TYPES, PLUGIN_TYPES, STAGE_KEYS, OPTION_KEYS, SPACE_KEYS, ENTERABLE, anchorIds } from '../stage/types.js';
import { PALETTES, DEFAULT_PALETTE, resolveLook } from '../stage/palette.js';
import { placesDecl } from '../stage/place-groups.js';
import { GRAIN_BUDGET, slideSteps, litGrains, grainCount, takeoverGrains, takeoverTags, TAKEOVER_N, stepKey } from '../stage/budget.js';
import { lookOf as takeoverLook } from '../elements/takeover/looks.js';

const DECK_NAMES = ['deck.md', 'slides.md'];
const SETUP_FILE = /\.(js|ts|mjs|mts)$/;

// ---- YAML, as far as frontmatter goes -------------------------------------------
// Block maps and lists by indentation, flow maps and lists, plain and quoted
// scalars, numbers, booleans, null, `#` comments, `|` and `>` blocks (kept as
// text). Not a YAML parser: no anchors, tags or multi-line flow collections.
export function readYaml(text) {
  const lines = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const t = stripComment(raw);
    if (t.trim()) lines.push({ ind: t.length - t.trimStart().length, text: t.trim() });
  }
  return lines.length ? block(lines, 0, 0)[0] : null;
}
function stripComment(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { if (i === 0 || /[\s[{,:]/.test(line[i - 1])) q = c; continue; }
    if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i).trimEnd();
  }
  return line.trimEnd();
}
const KEY = /^("[^"]*"|'[^']*'|[^\s"'#[{,][^:]*?):(?:\s+(.*))?$/;
const isItem = (t) => t === '-' || t.startsWith('- ');
function block(ls, i, min) {
  if (i >= ls.length || ls[i].ind < min) return [null, i];
  const ind = ls[i].ind;
  if (isItem(ls[i].text)) {
    const out = [];
    while (i < ls.length && ls[i].ind === ind && isItem(ls[i].text)) {
      const rest = ls[i].text.slice(1).trim();
      if (!rest) { const [v, j] = block(ls, i + 1, ind + 1); out.push(v); i = j; continue; }
      if (KEY.test(rest) && !/^[[{]/.test(rest)) {
        // `- key: value` opens a map; its other keys sit deeper than the dash
        const sub = [{ ind: 0, text: rest }];
        let j = i + 1;
        for (; j < ls.length && ls[j].ind > ind; j++) sub.push({ ind: ls[j].ind - ind - 2, text: ls[j].text });
        out.push(block(sub, 0, 0)[0]); i = j; continue;
      }
      out.push(value(rest)); i++;
    }
    return [out, i];
  }
  const out = {};
  while (i < ls.length && ls[i].ind === ind) {
    const m = KEY.exec(ls[i].text);
    if (!m) { i++; continue; }
    const key = unquote(m[1].trim()), rest = (m[2] ?? '').trim();
    if (rest === '') { const [v, j] = block(ls, i + 1, ind + 1); out[key] = v; i = j; continue; }
    if (/^[|>][+-]?$/.test(rest)) {
      let j = i + 1; const parts = [];
      for (; j < ls.length && ls[j].ind > ind; j++) parts.push(ls[j].text);
      out[key] = parts.join(rest[0] === '|' ? '\n' : ' '); i = j; continue;
    }
    out[key] = value(rest); i++;
  }
  return [out, i];
}
// a scalar, or a flow collection: { at: [1, 2, 3], dist: 7 }
function value(s) {
  s = s.trim();
  if (!/^[[{]/.test(s)) return scalar(s);
  let i = 0;
  const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const token = (stops) => {
    ws();
    if (s[i] === '"' || s[i] === "'") { const q = s[i]; const j = s.indexOf(q, i + 1); const t = s.slice(i, j < 0 ? s.length : j + 1); i = j < 0 ? s.length : j + 1; ws(); return t; }
    let j = i;
    while (j < s.length && !stops.includes(s[j])) j++;
    const t = s.slice(i, j).trim(); i = j; return t;
  };
  const node = (stops) => {
    ws();
    if (s[i] === '{') {
      i++; const o = {};
      for (ws(); i < s.length && s[i] !== '}'; ws()) {
        const k = token(':,}');
        if (s[i] !== ':') { if (k) o[unquote(k)] = null; if (s[i] === ',') i++; continue; }
        i++; o[unquote(k)] = node(',}'); ws();
        if (s[i] === ',') i++;
      }
      i++; return o;
    }
    if (s[i] === '[') {
      i++; const a = [];
      for (ws(); i < s.length && s[i] !== ']'; ws()) {
        const start = i;
        a.push(node(',]')); ws();
        if (s[i] === ',') i++;
        else if (i === start) i++;   // malformed: move on
      }
      i++; return a;
    }
    return scalar(token(stops));
  };
  return node('');
}
function scalar(t) {
  if (/^(['"]).*\1$/s.test(t)) return t.slice(1, -1);
  if (t === '' || t === '~' || t === 'null') return null;
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)) return Number(t);
  return t;
}
const unquote = (s) => String(s).replace(/^(['"])(.*)\1$/s, '$2');

// ---- the deck --------------------------------------------------------------------
// The deck's slides as Slidev's parser cuts them (@slidev/parser parse()): a
// `---` line ends a slide, and opens a frontmatter when the next line has
// text; fenced code and HTML comments are skipped. Hidden and disabled
// slides (any true `hide` or `disabled`, as Slidev reads it) take no number. → [{ no, line, fm, body, bodyLine }],
// `line` the 1-based line of the slide's first `---` (or of its first line), `body` its text after the
// frontmatter, `bodyLine` the 1-based line that text starts on.
export function deckSlides(deck) {
  const out = [];
  for (const r of fileSlides(deck)) if (!r.hidden) out.push({ no: out.length + 1, line: r.line, fm: r.fm, body: r.body, bodyLine: r.bodyLine });
  return out;
}
// every slide of one file, hidden ones too (a `src:` range counts them): [{ line, fm, body, bodyLine, hidden }]
function fileSlides(deck) {
  const lines = String(deck ?? '').split(/\r?\n/);
  const raw = [];
  let start = 0, fm = null, fmLine = 0, bodyFrom = 0, inComment = false;
  const slice = (end) => { if (start === end) return; raw.push({ line: (fm != null ? fmLine : start) + 1, fm, body: lines.slice(fm != null ? bodyFrom : start, end).join('\n'), bodyLine: (fm != null ? bodyFrom : start) + 1 }); start = end + 1; fm = null; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    if (inComment) { inComment = commentOpen(lines[i], true); continue; }
    if (line.startsWith('---')) {
      slice(i);
      if (line[3] !== '-' && lines[i + 1]?.trim()) {
        start = i; fmLine = i;
        const from = i + 1;
        for (i += 1; i < lines.length; i++) if (lines[i].trimEnd() === '---') break;
        fm = lines.slice(from, i).join('\n');
        bodyFrom = i + 1;
      }
    } else if (line.trimStart().startsWith('```')) {
      const fence = /^\s*`+/.exec(line)[0];
      let j = i + 1;
      for (; j < lines.length; j++) if (lines[j].startsWith(fence)) break;
      if (j !== lines.length) i = j;
    } else inComment = commentOpen(lines[i], false);
  }
  if (start <= lines.length - 1) slice(lines.length);
  return raw.map((r) => {
    let parsed = null;
    try { parsed = r.fm != null ? readYaml(r.fm) : null; } catch { parsed = null; }
    const f = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    return { line: r.line, fm: f, body: r.body, bodyLine: r.bodyLine, hidden: !!(f.hide || f.disabled) };
  });
}

// The deck's slides as Slidev loads them from its entry file (@slidev/parser fs.ts load()): a slide whose
// frontmatter has `src:` is replaced by the slides of that file, read relative to the file that includes it
// (`/pages/x.md` from the entry's directory; `x.md#2-4` takes slides 2 to 4 of it, hidden ones counted), with
// the including slide's frontmatter merged over each included slide's (the outermost wins); includes nest.
// Hidden and disabled slides are dropped, an including one with all it would pull in. The headmatter is the
// entry's first slide's own frontmatter (`headLine` its line in the entry). → { slides: [{ no, line, file, fm, body, bodyLine }], head, headLine,
// files: [{ file, text }], errors: [{ code, file, line, msg }] }; `file` is the path from the entry's
// directory, null for the entry itself; `errors` are includes Slidev cannot load (a missing file, a loop).
export function loadDeck(entry, { root = dirname(resolve(entry)) } = {}) {
  const top = resolve(entry);
  const slides = [], files = [], errors = [], cache = new Map();
  const rel = (p) => (p === top ? null : relative(root, p) || p);
  const parsed = (p) => {
    if (!cache.has(p)) { const text = readFileSync(p, 'utf8'); cache.set(p, fileSlides(text)); files.push({ file: rel(p), text }); }
    return cache.get(p);
  };
  const load = (p, range, over, chain) => {
    const all = parsed(p);
    for (const i of slideRange(all.length, range)) {
      const s = all[i - 1];
      if (s.hidden) continue;
      const src = s.fm.src;
      if (!src) { slides.push({ no: slides.length + 1, line: s.line, file: rel(p), fm: { ...s.fm, ...over }, body: s.body, bodyLine: s.bodyLine }); continue; }
      const where = { file: rel(p), line: s.line }, name = rel(p) ?? 'the deck';
      const [raw, r] = String(src).split('#');
      const to = raw.startsWith('/') ? resolve(root, raw.slice(1)) : resolve(dirname(p), raw);
      const next = { ...s.fm, ...over };
      delete next.src;
      if (to === p || chain.includes(to)) errors.push({ code: 'page-loop', ...where, msg: `${name}, line ${s.line}: src: ${src} includes a file that includes it (${[...chain, p, to].map((f) => rel(f) ?? 'the deck').join(' → ')})` });
      else if (!existsSync(to) || !statSync(to).isFile()) errors.push({ code: 'missing-page', ...where, msg: `${name}, line ${s.line}: src: ${src} names no file (${relative(root, to) || to}): Slidev cannot load the slides it stands for` });
      else load(to, r, next, [...chain, p]);
    }
  };
  load(top, undefined, {}, []);
  return { slides, head: parsed(top)[0]?.fm ?? {}, headLine: parsed(top)[0]?.line ?? 1, files, errors };
}
// the slides of a file a `src: x.md#range` takes, 1-based (@slidev/parser parseRangeString)
function slideRange(total, spec) {
  const all = Array.from({ length: total }, (_, i) => i + 1);
  if (!spec || spec === 'all' || spec === '*') return all;
  if (spec === 'none') return [];
  const out = new Set();
  for (const part of spec.split(/[,;]/g)) {
    if (!part.includes('-')) { out.add(+part); continue; }
    const [a, b] = part.split('-', 2);
    for (let i = +a; i < (b ? +b + 1 : total + 1); i++) out.add(i);
  }
  return [...out].filter((i) => i >= 1 && i <= total).sort((x, y) => x - y);
}
function commentOpen(line, open) {
  let at = 0;
  while (at < line.length) {
    if (open) { const e = line.indexOf('-->', at); if (e < 0) return true; open = false; at = e + 3; }
    else { const s = line.indexOf('<!--', at); if (s < 0) return false; const e = line.indexOf('-->', s + 4); if (e < 0) return true; at = e + 3; }
  }
  return open;
}

// The headmatter's `stage:` block, or null.
export function readStageConfig(deck) {
  const first = deckSlides(deck)[0];
  const cfg = first?.fm?.stage;
  return cfg && typeof cfg === 'object' && !Array.isArray(cfg) ? cfg : null;
}

// Every pose and stop the deck names, slide by slide. `at` as written: a
// word, or [x, y, z] as text.
export function deckPoses(source) {
  const at = [], stops = [];
  for (const s of deckSlides(source)) {
    const sp = s.fm.space;
    if (!sp || typeof sp !== 'object') continue;
    if (sp.at != null) at.push(Array.isArray(sp.at) ? `[${sp.at.join(', ')}]` : String(sp.at));
    if (Array.isArray(sp.stops)) stops.push(...sp.stops.map(String));
  }
  return { at, stops };
}

// The object types a deck registers itself: registerBuilder('<type>', fn,
// { fields: [...] }) in its setup files. Fields come along when the builder
// is passed by name; for one written inline, the type needs `pos` only.
export function deckTypes(sources) {
  const types = {}, palettes = [], enterable = [];
  for (const src of [].concat(sources)) {
    for (const m of String(src).matchAll(/registerBuilder\(\s*(['"])([\w-]+)\1\s*(?:,\s*[\w$.]+\s*,\s*\{\s*fields\s*:\s*\[([^\]]*)\])?/g)) {
      const fields = m[3] != null ? [...m[3].matchAll(/(['"])([\w-]+)\1/g)].map((f) => f[2]) : null;
      types[m[2]] = fields && fields.length ? fields : (types[m[2]] || ['pos']);
      // `enterable: true` in this call's options: up to its `})`, and never past the next registration
      const text = String(src), from = m.index + m[0].length;
      const next = text.indexOf('registerBuilder(', from), close = text.indexOf('})', from);
      const end = close < 0 ? from : (next >= 0 && next < close ? from : close);
      if (/\benterable\s*:\s*true\b/.test(text.slice(m.index, end))) enterable.push(m[2]);
    }
    for (const m of String(src).matchAll(/definePalette\(\s*(['"])([\w-]+)\1/g)) palettes.push(m[2]);
  }
  return { types, palettes, enterable };
}
// The deck's builders that move on their own clock and never say so: an
// `assemble(t, onDone)` that calls onDone at once (what it starts runs on
// after), or a builder that plays its steps (`listen(…)`, `onStep`) with no
// assemble at all, and neither sets `busy`. The headless tools and the cover's
// title take such a form as standing while it still fills or draws.
// → [{ type, why }]. A builder written inline is not read.
export function deckClocks(sources) {
  const text = [].concat(sources).map(String).join('\n');
  const out = [];
  for (const m of text.matchAll(/registerBuilder\(\s*(['"])([\w-]+)\1\s*,\s*([\w$]+)\s*[,)]/g)) {
    const body = fnBody(text, m[3]);
    if (!body || /\bbusy\b/.test(body)) continue;
    const at = body.search(/\bassemble\s*\(\s*\w+\s*,\s*(\w+)\s*\)\s*\{/);
    if (at >= 0) {
      const done = /\bassemble\s*\(\s*\w+\s*,\s*(\w+)\s*\)\s*\{/.exec(body.slice(at))[1];
      const inner = braced(body, body.indexOf('{', at));
      if (topLevel(inner).some((s) => new RegExp(`(^|[^\\w.$])${done}\\s*(\\?\\.)?\\s*\\(`).test(s))) out.push({ type: m[2], why: `its assemble() calls ${done} at once` });
    } else if (/\blisten\s*\(|\bonStep\b/.test(body)) out.push({ type: m[2], why: 'it plays its steps with no assemble()' });
  }
  return out;
}
// a top-level function's text, `function name(` or `const name = (…) =>`, up to the next one
function fnBody(text, name) {
  const m = new RegExp(`(?:^|\\n)\\s*(?:export\\s+)?(?:(?:async\\s+)?function\\s+${name.replace(/\$/g, '\\$')}\\s*\\(|const\\s+${name.replace(/\$/g, '\\$')}\\s*=)`).exec(text);
  if (!m) return null;
  const from = m.index + m[0].length;
  const next = text.slice(from).search(/\n(?:export\s+)?(?:(?:async\s+)?function\s|const\s+[\w$]+\s*=\s*(?:async\s*)?(?:\(|function))/);
  return text.slice(from, next < 0 ? text.length : from + next);
}
// the text between the brace at `open` and its match
function braced(s, open) {
  let d = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') d++;
    else if (s[i] === '}' && --d === 0) return s.slice(open + 1, i);
  }
  return s.slice(open + 1);
}
// the pieces of a block outside any nested braces or parentheses: what runs as the block runs
function topLevel(s) {
  const parts = [];
  let d = 0, cur = '';
  for (const c of s) {
    if (c === '{' || c === '(') { if (d === 0 && c === '{') { parts.push(cur); cur = ''; } d++; if (c === '(' && d === 1) cur += c; continue; }
    if (c === '}' || c === ')') { d--; if (c === ')' && d === 0) cur += c; continue; }
    if (d === 0) cur += c;
  }
  parts.push(cur);
  return parts;
}
// The components a deck registers itself: app.component('<Name>', …) in its
// setup files, and its components/<Name>.vue.
export function deckComponents(sources, dir = null) {
  const names = new Set();
  for (const src of [].concat(sources)) for (const m of String(src).matchAll(/\.component\(\s*(['"])([\w-]+)\1\s*,/g)) names.add(m[2]);
  const own = dir && join(dir, 'components');
  if (own && existsSync(own)) for (const f of readdirSync(own)) if (f.endsWith('.vue')) names.add(f.slice(0, -4));
  return [...names];
}
// The places a deck stands up at runtime: every <StagePhoto mode="place">,
// by its place-id, else its image's file stem (StagePhoto's own default). A
// slide's `space: { at: <place-id> }` flies to one; they are not in space.json.
export function deckPlaces(...sources) {
  return deckPlaceList(...sources).map((p) => p.id);
}
// the same, with each place's group: [{ id, group }]
export function deckPlaceList(...sources) {
  const ids = [];
  for (const src of sources) {
    for (const m of String(src).matchAll(/<StagePhoto\b([^>]*)>/g)) {
      const attrs = {};
      for (const a of m[1].matchAll(/(?:^|\s)(:?[\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1].replace(/^:/, '')] = a[2] ?? a[3];
      if (attrs.mode !== 'place') continue;
      const id = attrs['place-id'] || attrs.placeId || (attrs.src || '').split('/').pop().replace(/\.[^.]+$/, '');
      if (id) ids.push({ id, group: attrs.group || null });
    }
  }
  return ids;
}
// The place groups slides show or hide (`places:` in a slide's frontmatter).
export function deckPlaceGroups(...sources) {
  const groups = new Set();
  for (const src of sources) for (const s of deckSlides(src)) for (const g of Object.keys(placesDecl(s.fm.places) || {})) groups.add(g);
  return [...groups];
}
// The pages a deck pulls in (`src: ./pages/x.md` in a slide's frontmatter), relative to its directory.
export function deckPages(source) {
  return deckSlides(source).map((s) => s.fm.src).filter((p) => typeof p === 'string' && /\.md$/i.test(p));
}
// The builder types the deck's addons declare (the headmatter's `addons:`): each addon's package.json
// "slidev-stage": { "types": [{ type, fields, enterable }] }. An addon is a path (./x, ../x, /x) from the
// deck's directory, or a name looked for under node_modules from there up (and as slidev-addon-<name>, as
// Slidev looks). → { types: { type: fields }, enterable: [type], from: { type: addon }, unread: [why] }.
// An addon not found or with no declaration adds nothing; a declaration the check cannot read is said.
export function addonTypes(dir, addons) {
  const out = { types: {}, enterable: [], from: {}, unread: [] };
  const list = Array.isArray(addons) ? addons : typeof addons === 'string' ? [addons] : [];
  for (const a of list.map(String)) {
    const pkg = addonPackage(dir, a);
    if (!pkg) continue;
    const decl = pkg.json?.['slidev-stage'];
    if (decl == null) continue;
    const types = decl && Array.isArray(decl.types) ? decl.types : null;
    if (!types) { out.unread.push(`${pkg.name}: slidev-stage.types is not a list`); continue; }
    for (const t of types) {
      if (!t || typeof t.type !== 'string' || !t.type) { out.unread.push(`${pkg.name}: a type without a name`); continue; }
      if (t.fields != null && !(Array.isArray(t.fields) && t.fields.every((f) => typeof f === 'string'))) { out.unread.push(`${pkg.name}: ${t.type}: fields is not a list of names`); continue; }
      out.types[t.type] = t.fields && t.fields.length ? t.fields : ['pos'];
      out.from[t.type] = pkg.name;
      if (t.enterable === true) out.enterable.push(t.type);
    }
  }
  return out;
}
// an addon's package.json → { name, json, root } (name: the package's for a name, the path as written for a path;
// root: its directory), or null
function addonPackage(dir, a) {
  const read = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
  if (/^(\.{1,2}(\/|$)|\/)/.test(a)) {
    const json = read(join(resolve(dir, a), 'package.json'));
    return json ? { name: a, json, root: resolve(dir, a) } : null;
  }
  const names = a.startsWith('slidev-addon-') || a.startsWith('@') ? [a] : [a, `slidev-addon-${a}`];
  for (let d = resolve(dir); ; d = dirname(d)) {
    for (const n of names) {
      const f = join(d, 'node_modules', n, 'package.json');
      if (existsSync(f)) { const json = read(f); if (json) return { name: n, json, root: join(d, 'node_modules', n) }; }
    }
    if (dirname(d) === d) return null;
  }
}

// A component name the deck has of its own that one of its addons also ships (the addon's components/<Name>.vue).
// Slidev resolves a tag at build time over the components/ folders of its builtins, the theme, the addons and the
// deck (unplugin-vue-components), and compiles the tag to an import of the file it finds, so:
//   - a name the deck registers in setup/ (app.component('<Name>', …)) is the addon's in every slide: the runtime
//     registration is never reached;
//   - a deck's own components/<Name>.vue and the addon's are two files of one name: the first one found is used and
//     the other ignored (with a console warning at build), and which comes first depends on where the files lie.
// → [{ code: 'shadowed-component', level: 'warning', msg }]. A deck keeps its own by giving it another name.
export function shadowedComponents(dir, setupSources, addons) {
  const list = Array.isArray(addons) ? addons : typeof addons === 'string' ? [addons] : [];
  const shipped = {};
  for (const a of list.map(String)) {
    const pkg = addonPackage(dir, a);
    const comps = pkg && join(pkg.root, 'components');
    if (!comps || !existsSync(comps)) continue;
    for (const f of readdirSync(comps)) if (/\.vue$/.test(f)) shipped[f.slice(0, -4)] ??= pkg.name;
  }
  const out = [];
  const registered = new Set();
  // a registration commented out (`// app.component('X', …)`, `/* … */`) is not one
  const uncommented = (src) => String(src).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
  for (const src of [].concat(setupSources)) for (const m of uncommented(src).matchAll(/\.component\(\s*(['"])([\w-]+)\1\s*,/g)) registered.add(m[2]);
  for (const n of [...registered].sort()) if (shipped[n]) out.push({ code: 'shadowed-component', level: 'warning', msg: `<${n}>: the deck registers its own in setup/, and ${shipped[n]} ships one of that name: Slidev compiles the tag to the addon's, and the deck's registration is never used. Rename the deck's component (and its tags) to keep it, or delete it to take the addon's` });
  const own = join(dir, 'components');
  if (existsSync(own)) for (const f of readdirSync(own).sort()) {
    const n = f.replace(/\.vue$/, '');
    if (f.endsWith('.vue') && shipped[n] && !registered.has(n)) out.push({ code: 'shadowed-component', level: 'warning', msg: `<${n}>: the deck's components/${f} and ${shipped[n]}'s have one name: Slidev uses whichever it finds first (which depends on where the files lie) and ignores the other. Rename the deck's component (and its tags) to keep it, or delete it to take the addon's` });
  }
  return out;
}

export function readSetup(dir) {
  const setup = join(dir, 'setup');
  if (!existsSync(setup)) return [];
  return readdirSync(setup).filter((f) => SETUP_FILE.test(f)).sort().map((f) => readFileSync(join(setup, f), 'utf8'));
}

// ---- the check -------------------------------------------------------------------
const STOP_OFFSET = [0.6, -0.35, 0];   // space.js DEFAULTS.stopOffset
export const REACH = 30;               // how near a place counts as here (a station's look.target, a form left on)
const FAR = 400;                       // the camera's far plane (space.js)
const POSE = { dist: 9, yaw: -20, pitch: 6 };   // space.js DEFAULTS.pose
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const COLOUR_KEYS = Object.keys(DEFAULT_PALETTE);

// `loaded`: the deck as loadDeck() read it, its `src:` includes followed; without it the deck is `deck`'s text
// alone and `pages` the texts of what it includes.
export function checkStage({ space, records = null, deck = '', pages = [], loaded = null, plugins = null, extraTypes = [], deckOwn = {}, deckRegistered = [], deckEnterable = [], deckClocks: clocks = [], palettes = [], publicDir = null, components = null, tier = null, fileBytes = null } = {}) {
  const issues = [];
  const add = (code, msg, where = {}, level = 'error') => issues.push({ ...where, code, level, msg });
  const types = { ...CORE_TYPES };
  const slides = loaded ? loaded.slides : deckSlides(deck);
  const head = (loaded ? loaded.head : slides[0]?.fm) || {};
  const texts = loaded ? loaded.files.map((f) => f.text) : [deck, ...pages];
  const slideAt = (s) => ({ slide: s.no, line: s.line, ...(s.file ? { file: s.file } : {}) });
  if (loaded) {
    for (const e of loaded.errors) add(e.code, e.msg, { file: e.file ?? undefined, line: e.line });
    if (!slides.length) add('no-slides', `the deck holds no slide${loaded.errors.length ? ' (its includes did not load)' : ''}: nothing to check, and Slidev would show nothing`);
  }
  const cfg = (head.stage && typeof head.stage === 'object') ? head.stage : {};
  for (const p of plugins ?? [].concat(cfg.plugins || []).map(String)) {
    if (PLUGIN_TYPES[p]) Object.assign(types, PLUGIN_TYPES[p]);
    else add('unknown-plugin', `unknown plugin: ${p} (shipped: ${Object.keys(PLUGIN_TYPES).join(', ')})`);
  }
  for (const [t, fields] of Object.entries(deckOwn)) types[t] = fields;
  for (const t of extraTypes) types[t] ??= ['pos'];
  // the headmatter is the entry's own first slide, whatever that slide pulls in
  checkConfig(cfg, palettes, add, { slide: 1, line: loaded ? loaded.headLine : (slides[0]?.line ?? 1) });
  checkKitClass(slides, add, slideAt);
  if (loaded) {
    // each slide's tags, from its own text: a page included twice is read twice, under each slide it makes, and
    // what Slidev never shows (a slide a `#range` leaves out, a hidden one, the text of a slide that is a `src:`) not at all
    for (const s of slides) {
      if (components) checkCount(s.body, null, components, add, s);
      checkTakeover(s.body, null, add, s);
    }
  } else {
    if (components) checkCount(deck, slides, components, add);
    checkTakeover(deck, slides, add);
    for (const pg of pages) checkTakeover(pg, null, add);
  }

  const recordIds = new Set(((records && (records.records || records.states)) || []).map((r) => String(r.id)));
  if (!space || !Array.isArray(space.stations) || !space.stations.length) {
    add('no-stations', 'space: no stations');
    return result(issues, { stations: 0, objects: 0 });
  }
  const stations = new Map(), anchors = new Map(), forms = [];
  const placed = space.stations.filter((st) => isVec(st?.pos)).map((st) => ({ id: String(st.id), pos: st.pos }));
  let objects = 0;
  for (const st of space.stations) {
    const name = st.id ?? '(no id)', where = { station: String(name) };
    if (st.id == null || stations.has(String(st.id))) add('duplicate-station', `station id missing or duplicate: ${name}`, where);
    stations.set(String(st.id), st);
    const sp = isVec(st.pos) ? st.pos : null;
    if (!sp) add('bad-vector', `${name}: pos must be [x, y, z]`, where);
    if (!st.look || typeof st.look.dist !== 'number') add('missing-look', `${name}: look.dist missing`, where);
    if (st.look?.target && !isVec(st.look.target)) add('bad-vector', `${name}: look.target must be [x, y, z]`, where);
    else if (sp && isVec(st.look?.target)) {
      // an offset written as a place (LPPM, 16 Dec: `at: lis` looked about 240 off; space.js adds the target to pos).
      // Both readings, each by the station nearest to it (rc.9: LPPM's `rings` looks 47 from its pos read as a place,
      // past REACH, but read as an offset 810 from every station)
      const t = st.look.target, rel = plus(sp, t), off = len(t), asPlace = len(minus(t, sp));
      // At (or near) the origin pos + target is the target: the two readings are one, and nothing can be said
      // (review S5: a hub at the origin looking across at a station was told to write the vector it had).
      const a = nearestStation(placed, t), r = nearestStation(placed, rel), own = String(st.id);
      if (off > REACH && len(sp) > REACH && a && r && (a.d <= REACH || (r.d > REACH && a.d < r.d))) {
        const at = (n) => (n.d <= REACH ? (n.id === own ? '' : `, at station ${n.id}`) : `, ${round(n.d)} from the nearest station${n.id === own ? ', its own' : ` (${n.id})`}`);
        add('absolute-look-target', `${name}: look.target ${vec(t)} is an offset from pos ${vec(sp)}: the camera looks at ${vec(rel)}, ${round(off)} from the station${at(r)}; read as a place it is ${round(asPlace)} from pos${a.id === own ? '' : `, ${round(a.d)} from station ${a.id}`}. If the place is meant, write ${vec(minus(t, sp))}`, where, 'warning');
      }
    }
    for (const o of st.objects || []) {
      objects++;
      const req = types[o.type];
      if (!req) { add('unknown-type', `${name}: unknown object type ${o.type} (registered in the deck's setup/, or --types ${o.type})`, where); continue; }
      for (const k of req) if (o[k] === undefined) add('missing-field', `${name}/${o.type}: missing ${k}`, where);
      const op = o.pos === undefined ? [0, 0, 0] : (isVec(o.pos) ? o.pos : null);
      if (!op) add('bad-vector', `${name}/${o.type}: pos must be [x, y, z]`, where);
      if (o.type === 'page' && typeof o.src === 'string') {
        if (!o.src.startsWith('/')) add('bad-src', `${name}/page: src must start with / (it is resolved against the deck's base): ${o.src}`, where);
        else if (publicDir && !existsSync(join(publicDir, o.src))) add('missing-file', `${name}/page: no such file under public: ${o.src}`, where);
      }
      const at = sp && op ? plus(sp, op) : null;
      const inside = o.enterable === true || ENTERABLE.includes(o.type) || deckEnterable.includes(o.type);
      if (at && typeof o.radius === 'number' && o.radius > 0 && !inside) forms.push({ station: String(name), type: o.type, at, radius: o.radius });
      for (const id of anchorIds(o)) {
        anchors.set(id, anchorAt(o, id, at));
        if (records && o.type !== 'orbs' && !recordIds.has(id)) add('unknown-record', `${name}/${o.type}: no record with id ${id}`, where);
      }
    }
  }
  const used = new Set(space.stations.flatMap((st) => (st.objects || []).map((o) => o.type)));
  // a type the deck's setup/ registers and nothing uses (deckRegistered: its own registrations, not an addon's)
  const named = texts.join('\n');
  for (const t of new Set(deckRegistered)) {
    if (used.has(t) || new RegExp(`\\btype\\s*[:=]\\s*['"]?${t.replace(/[-$]/g, '\\$&')}(?![\\w-])`).test(named)) continue;
    add('unused-type', `the deck's setup/ registers type ${t} and no station's object or slide uses it: drop the registration and its builder, or use it`, {}, 'warning');
  }
  for (const c of clocks) {
    if (used.has(c.type)) add('unsaid-clock', `builder ${c.type} moves on its own clock and never says so (${c.why}): shots, stills and the cover's title take it as standing mid-fill. Give its api a busy (a value or a function), true while it moves`, {}, 'warning');
  }
  if (space.hero != null && !stations.has(String(space.hero))) add('unknown-station', `space.hero is not a station: ${space.hero}`);
  const firstId = space.stations[0].id;
  const heroId = [space.hero, cfg.hero, 'hero'].find((h) => h != null && stations.has(String(h)));
  const poses = { wide: { station: heroId ?? firstId }, ...(space.poses || {}) };
  for (const [k, p] of Object.entries(space.poses || {})) {
    const s = p?.station ?? p?.at;
    if (s != null && !Array.isArray(s) && !stations.has(String(s))) add('unknown-station', `pose ${k}: station ${s} does not exist`);
  }

  // what a name stands for, and where the camera stands for a pose: space.js
  // resolve() and applyPose(), without the idle sway
  const names = [...stations.keys()].map((n) => [n, 'station']).concat([...anchors.keys()].map((n) => [n, 'anchor']), Object.keys(poses).map((n) => [n, 'pose']));
  // StagePhoto places, from the deck and its pages: pose targets as well
  const placeItems = deckPlaceList(...texts), placeList = placeItems.map((p) => p.id);
  const places = new Set(placeList), knownGroups = new Set(placeItems.map((p) => p.group).filter(Boolean));
  for (const id of places) {
    if (placeList.indexOf(id) !== placeList.lastIndexOf(id)) add('duplicate-place', `StagePhoto place-id used twice: ${id} (the second replaces the first)`);
    if (stations.has(id)) add('place-is-station', `StagePhoto place-id is also a station id: ${id}`);
  }
  // the groups slides name, from each slide's frontmatter as Slidev merges it
  const groups = loaded ? [...new Set(slides.flatMap((s) => Object.keys(placesDecl(s.fm.places) || {})))] : deckPlaceGroups(deck, ...pages);
  for (const g of groups) {
    if (!knownGroups.has(g)) add('unknown-group', `places: no StagePhoto place in group ${g}${knownGroups.size ? ` (groups: ${[...knownGroups].join(', ')})` : ''}`);
  }
  for (const id of places) if (!stations.has(id)) names.push([id, 'place']);
  // → { target, cam }: where the camera looks and where it stands, or null where `at` resolves to nothing
  const pose = (p) => {
    let at = p.at, { dist, yaw, pitch } = p, offset = null;
    if (typeof at === 'string' && poses[at] && !stations.has(at)) {
      const n = poses[at] || {};
      dist ??= n.dist; yaw ??= n.yaw; pitch ??= n.pitch; offset = isVec(n.offset) ? n.offset : null;
      at = n.station ?? n.at ?? firstId;
    }
    let t;
    if (Array.isArray(at)) { if (!isVec(at)) return null; t = at; }
    else if (stations.has(String(at))) {
      const st = stations.get(String(at)), look = st.look || {};
      if (!isVec(st.pos)) return null;
      t = plus(st.pos, offset || (isVec(look.target) ? look.target : [0, 0, 0]));
      dist ??= look.dist; yaw ??= look.yaw; pitch ??= look.pitch;
    } else if (anchors.get(String(at))) t = plus(anchors.get(String(at)), STOP_OFFSET);
    else return null;
    const d = num(dist, POSE.dist), y = num(yaw, POSE.yaw) * Math.PI / 180, q = num(pitch, POSE.pitch) * Math.PI / 180;
    return { target: t, cam: plus(t, [d * Math.sin(y) * Math.cos(q), d * Math.sin(q), d * Math.cos(y) * Math.cos(q)]) };
  };
  const camera = (p) => pose(p)?.cam ?? null;
  // where each slide's camera ends (its path's last key, else its last stop, else its pose), carried over a slide
  // without a pose; null before the first or where it does not resolve
  const ends = [];
  let lastEnd = null;
  let nPoses = 0, nStops = 0;
  for (const s of slides) {
    const sp = s.fm.space;
    ends[s.no - 1] = lastEnd;
    if (sp != null && typeof sp === 'object' && !Array.isArray(sp)) {
      const keys = Array.isArray(sp.path) && sp.path.every((x) => Array.isArray(x) && x.length === 2 && x[1] && typeof x[1] === 'object') ? sp.path : null;
      const stopList = Array.isArray(sp.stops) ? sp.stops : [];
      const last = keys && keys.length ? { ...sp, ...keys.reduce((a, b) => (b[0] >= a[0] ? b : a))[1] } : stopList.length ? { ...sp, at: stopList[stopList.length - 1] } : sp;
      if (last.at != null) lastEnd = pose(last) ?? lastEnd;
      ends[s.no - 1] = lastEnd;
    }
    if (sp == null) continue;
    const where = slideAt(s);
    if (typeof sp !== 'object' || Array.isArray(sp)) { add('bad-pose', `slide ${s.no}: space must be a map ({ at: …, dist: … })`, where); continue; }
    for (const k of Object.keys(sp)) if (!SPACE_KEYS.includes(k)) add('unknown-key', `slide ${s.no}: space.${k} is read by nothing (space keys: ${SPACE_KEYS.join(', ')})`, where, 'warning');
    for (const msg of badSlideValues(sp)) add('bad-value', `slide ${s.no}: ${msg}`, where, 'warning');
    for (const k of ['dist', 'yaw', 'pitch', 'sway', 'dim', 'asof', 'rateEase']) if (sp[k] != null && typeof sp[k] !== 'number') add('bad-pose', `slide ${s.no}: space.${k} must be a number: ${sp[k]}`, where);
    if (typeof sp.dist === 'number' && !(sp.dist > 0)) add('bad-pose', `slide ${s.no}: space.dist must be above 0: ${sp.dist}`, where);
    if (typeof sp.pitch === 'number' && Math.abs(sp.pitch) >= 90) add('bad-pose', `slide ${s.no}: space.pitch must lie within ±90: ${sp.pitch}`, where);
    if (typeof sp.dim === 'number' && (sp.dim < 0 || sp.dim > 1)) add('bad-pose', `slide ${s.no}: space.dim must lie within 0..1: ${sp.dim}`, where);
    const looks = [];
    for (const k of ['rate', 'cameraRate', 'ambient']) {
      const v = sp[k];
      const ok = v == null || typeof v === 'number' || (Array.isArray(v) && v.every((x) => Array.isArray(x) && x.length === 2 && x.every((n) => typeof n === 'number')));
      if (!ok) add('bad-pose', `slide ${s.no}: space.${k} must be a number or keyframes [[seconds, ${k === 'ambient' ? 'level' : 'rate'}], …]`, where);
    }
    if (sp.path != null) {
      if (!Array.isArray(sp.path) || !sp.path.every((x) => Array.isArray(x) && x.length === 2 && typeof x[0] === 'number' && x[1] && typeof x[1] === 'object')) add('bad-pose', `slide ${s.no}: space.path must be keyframes [[seconds, { at, dist, yaw, pitch }], …]`, where);
      else for (const [, kp] of sp.path) {
        if (kp.at == null || Array.isArray(kp.at)) continue;
        if (!names.some(([n]) => n === String(kp.at))) {
          const near = nearest(String(kp.at), names);
          add('unknown-station', `slide ${s.no}: a path key's at does not resolve: ${kp.at}${near ? ` (did you mean ${near[0]}?)` : ''}`, where);
        }
      }
    }
    if (sp.at != null) {
      nPoses++;
      if (Array.isArray(sp.at)) { if (!isVec(sp.at)) add('bad-vector', `slide ${s.no}: space.at must be [x, y, z] or a name: [${sp.at.join(', ')}]`, where); }
      else if (!names.some(([n]) => n === String(sp.at))) {
        const near = nearest(String(sp.at), names);
        add(near?.[1] === 'pose' ? 'unknown-pose' : 'unknown-station', `slide ${s.no}: space.at does not resolve: ${sp.at} (not a station, anchor, named pose or StagePhoto place${near ? `; did you mean ${near[0]}?` : ''})`, where);
      }
      looks.push(sp.at);
    }
    for (const id of Array.isArray(sp.stops) ? sp.stops : []) {
      nStops++;
      if (!anchors.has(String(id))) {
        const near = nearest(String(id), names.filter(([, k]) => k === 'anchor'));
        add('missing-anchor', `slide ${s.no}: stop is not an anchor in the space: ${id}${near ? ` (did you mean ${near[0]}?)` : ''}`, where);
      } else looks.push(id);
    }
    // the camera of each pose this slide takes: the slide's own, then one per stop
    for (const at of looks) {
      const cam = camera({ ...sp, at });
      if (!cam) continue;
      for (const f of forms) {
        const d = Math.hypot(cam[0] - f.at[0], cam[1] - f.at[1], cam[2] - f.at[2]);
        if (d < f.radius) add('camera-inside-form', `slide ${s.no}: the camera at ${Array.isArray(at) ? `[${at.join(', ')}]` : at} stands inside ${f.type} of station ${f.station} (${d.toFixed(1)} from its centre, radius ${f.radius}): every grain of it is drawn across the screen`, where, 'warning');
      }
    }
  }
  // the grains each slide lights, against its tier's budget (stage/budget.js)
  const T = Math.max(0, Math.min(GRAIN_BUDGET.length - 1, Math.round(Number(tier ?? (cfg.tier === '' || cfg.tier == null ? 0 : cfg.tier)) || 0)));
  const all = space.stations.flatMap((st) => (Array.isArray(st.objects) ? st.objects : []));
  const steps = slideSteps(slides.map((s) => s.body), slides.map((s) => s.fm.steps ?? null));
  const stepped = new Set(steps.flatMap((o) => Object.keys(o)));
  // the dust's density as the engine takes it: the look's, under the deck's own options
  let density = 1;
  try { density = Number({ ...resolveLook(cfg.palette, typeof cfg.look === 'string' ? cfg.look : ''), ...(cfg.options || {}) }.density ?? 1) || 1; } catch { /* an unknown palette is its own problem */ }
  let grains = 0;
  const uncounted = new Set();
  slides.forEach((s, i) => {
    const lit = litGrains({ objects: all, steps: steps[i], tier: T, stepped, fileBytes: fileBytes || (() => null), density, extra: [{ name: 'takeover', grains: takeoverGrains(s.body, T) }] });
    grains = Math.max(grains, lit.total);
    for (const u of lit.uncounted) uncounted.add(u);
    if (lit.total > GRAIN_BUDGET[T]) {
      const top = lit.top.slice(0, 4).map((p) => `${p.name} ${grainCount(p.grains)}`).join(', ');
      const not = lit.uncounted.length ? `; not counted: ${[...new Set(lit.uncounted)].join(', ')} (no \`grains\`)` : '';
      add('grain-budget', `slide ${s.no}: ~${grainCount(lit.total)} grains lit at tier ${T}, over the ${grainCount(GRAIN_BUDGET[T])} budget (${top}${not}): a laptop's GPU goes white under them; thin a form, let one go, or record the slide (space.recorded)`, slideAt(s), 'warning');
    }
  });
  checkStepsLeftOn({ slides, steps, stepped, stations, ends, add, half: viewHalfAngle(cfg.options?.fov, head.aspectRatio) });
  return result(issues, { stations: stations.size, objects, places: places.size, poses: nPoses, stops: nStops, slides: slides.length, grains, tier: T, uncounted: [...uncounted] });
}

// A form a step put on stays on for every later slide that does not set it (stage/steps.js stepsAt): LPPM's slide 9
// put the board and the photographs away by hand. On a slide that does not set it, a form whose station stands
// farther than REACH from where the camera looks at the slide's end, and nearer to the camera than its far plane, is
// drawn in that slide's world. Once per form and the slide that set it; the later slides it stays on through are named.
function checkStepsLeftOn({ slides, steps, stepped, stations, ends, add, half = viewHalfAngle() }) {
  const placed = [...stations].filter(([, st]) => isVec(st.pos)).map(([id, st]) => ({ id, pos: st.pos }));
  const own = slides.map((s) => slideSteps([s.body], [s.fm.steps ?? null])[0]);   // what each slide sets itself
  const forms = new Map();   // step key → [{ station, type, pos }]
  for (const [id, st] of stations) {
    if (!isVec(st.pos)) continue;
    for (const o of st.objects || []) {
      const key = stepKey(o);
      if (key == null || !stepped.has(key)) continue;
      if (!forms.has(key)) forms.set(key, []);
      forms.get(key).push({ station: id, type: o.type, pos: st.pos, radius: typeof o.radius === 'number' && o.radius > 0 ? o.radius : 0 });
    }
  }
  const said = new Map();   // `${key}@${slide that set it}` → the warning's where and its later slides
  slides.forEach((s, i) => {
    const end = ends[i];
    if (!end) return;
    for (const [key, list] of forms) {
      const step = steps[i][key];
      if (!(step > 0) || key in own[i]) continue;
      let from = i;
      while (from > 0 && !(key in own[from])) from--;
      if (!(key in own[from])) continue;   // on from the deck's start: never set by a slide
      // by the station nearest to where the camera looks (rc.9: LPPM's team station stands 20 from the globe, inside
      // REACH, and its board was drawn beside the globe), and as before by REACH
      const near = nearestStation(placed, end.target);
      // and in view (review S6: MasterTalk's crossing 77° off the axis is behind the frame's edge): the angle at the camera
      // between where it looks and the form under half the view's diagonal, plus 5° and the form's radius as seen
      const out = list.filter((f) => { const d = len(minus(f.pos, end.target)); return (d > REACH || (near && d > near.d + 1e-6)) && len(minus(f.pos, end.cam)) < FAR && offAxis(end, f) < half + 5 + seen(end, f); });
      if (!out.length) continue;
      const id = `${key}@${from}`;
      if (said.has(id)) { said.get(id).later.push(s.no); continue; }
      const f = out[0], d = len(minus(f.pos, end.target));
      said.set(id, { slide: s, key, step, from: slides[from].no, f, d, deg: offAxis(end, f), nearer: near && d > near.d + 1e-6 ? near : null, later: [] });
    }
  });
  for (const w of said.values()) {
    const also = w.later.length ? ` (also on slide${w.later.length > 1 ? 's' : ''} ${w.later.join(', ')})` : '';
    add('step-left-on', `slide ${w.slide.no}: steps.${w.key} is ${w.step} since slide ${w.from}: its ${w.f.type} at station ${w.f.station} stands ${round(w.d)} from where the camera looks${w.nearer ? ` (the nearest station there is ${w.nearer.id}, ${round(w.nearer.d)} from it)` : ''}, ${Math.round(w.deg)}° off the view's axis, inside the far plane: it is drawn in this slide's world. If it should be gone, set ${w.key}: 0 on slide ${w.slide.no}${also}`, { slide: w.slide.no, line: w.slide.line, ...(w.slide.file ? { file: w.slide.file } : {}) }, 'warning');
  }
}

// A deck that dropped its own Count.vue for the addon's <StageCount> and kept
// a <Count> tag: Vue resolves it to nothing, and the number is gone. (A tag
// quoted in backticks, as in a deck's `info:`, is prose.)
// `one`: the slide `deck` is the body of (its lines counted from its bodyLine, in its file), else `slides` name them.
function checkCount(deck, slides, components, add, one = null) {
  if (components.includes('Count')) return;
  const lines = String(deck).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (!/(^|[^`])<Count[\s/>]/.test(lines[i])) continue;
    const s = one ?? slides.filter((x) => x.line <= i + 1).at(-1);
    const where = { slide: s?.no ?? 1, line: one ? one.bodyLine + i : i + 1, ...(one?.file ? { file: one.file } : {}) };
    add('unknown-component', `slide ${s?.no ?? 1}: <Count> is registered nowhere in the deck (no app.component('Count', …) in setup/, no components/Count.vue); the addon's counter is <StageCount>: rename the tag`, where, 'warning');
  }
}

// A <StageTakeover look="…"> (or :look="'…'") the element does not have: the slide would warn in the console and
// take 'overlay', which is not the look the talk asked for. And an `n` the check cannot read as a number (a bound
// expression): the grain budget then counts the default. `slides`: the deck's (to name the slide), null for a page.
// Each tag is read whole (stage/budget.js takeoverTags: over lines, a `>` inside an attribute).
// kit-class: Slidev's two-cols and two-cols-header layouts put a slide's `class:` on their columns and only its
// `layoutClass:` on the layout's root (@slidev/client layouts/two-cols.vue), so `class: stage-plain` leaves the root
// (its face and colour, and the header of two-cols-header) to the CSS kit, and `class: stage-kit` under
// stage.kit: opt-in gives the root none of it. These layouts take the kit's class as `layoutClass:`.
export const COLUMN_LAYOUTS = ['two-cols', 'two-cols-header'];
const KIT_CLASSES = ['stage-plain', 'stage-kit'];
function checkKitClass(slides, add, slideAt) {
  const words = (v) => (typeof v === 'string' ? v.split(/\s+/).filter(Boolean) : Array.isArray(v) ? v.map(String) : []);
  for (const s of slides) {
    if (!COLUMN_LAYOUTS.includes(s.fm.layout)) continue;
    const cls = words(s.fm.class), root = words(s.fm.layoutClass);
    for (const k of KIT_CLASSES) {
      if (cls.includes(k) && !root.includes(k)) add('kit-class', `slide ${s.no}: layout ${s.fm.layout} puts class: on its columns, not on the layout, so ${k} does not reach the slide's root${s.fm.layout === 'two-cols-header' ? ' or its header' : ''}: write layoutClass: ${k}`, slideAt(s), 'warning');
    }
  }
}

// `one`: the slide `src` is the body of, as in checkCount.
function checkTakeover(src, slides, add, one = null) {
  for (const t of takeoverTags(src)) {
    const s = one ?? (slides ? slides.filter((x) => x.line <= t.line).at(-1) : null);
    const line = one ? one.bodyLine - 1 + t.line : t.line;
    const where = s ? { slide: s.no, line, ...(one?.file ? { file: one.file } : {}) } : { line }, at = s ? `slide ${s.no}: ` : '';
    if (t.look != null) {
      try { takeoverLook(t.look); } catch (e) { add('bad-prop', `${at}<StageTakeover>: ${e.message.replace(/^takeover: /, '')}`, where); }
    }
    if (t.nText != null && t.n == null) add('bad-prop', `${at}<StageTakeover>: :n="${t.nText}" is not a number the check can read: counted as ${TAKEOVER_N.toLocaleString('en').replace(/,/g, ' ')} in the grain budget`, where, 'warning');
  }
}

function checkConfig(cfg, palettes, add, head) {
  for (const k of Object.keys(cfg)) if (!STAGE_KEYS.includes(k)) add('unknown-key', `stage.${k} is read by nothing (stage keys: ${STAGE_KEYS.join(', ')})`, head, 'warning');
  if (cfg.kit != null && cfg.kit !== 'opt-in' && cfg.kit !== 'all') add('bad-value', `stage.kit is ${JSON.stringify(cfg.kit)}: the stage reads opt-in (the CSS kit's look only on slides with class stage-kit) or all (every slide, the default), and takes all`, head, 'warning');
  const known = new Set([...Object.keys(PALETTES), ...palettes]);
  const named = (n, what) => { if (!known.has(n)) add('unknown-palette', `${what} is no palette: ${n} (palettes: ${[...known].join(', ')}; a deck adds its own with definePalette in setup/)`, head); };
  const p = cfg.palette;
  if (typeof p === 'string') named(p, 'stage.palette');
  else if (p && typeof p === 'object' && !Array.isArray(p)) {
    if (p.base != null) named(String(p.base), 'stage.palette.base');
    for (const [k, v] of Object.entries(p)) {
      if (k === 'base') continue;
      if (!COLOUR_KEYS.includes(k)) add('unknown-palette', `stage.palette.${k} is no colour of a palette (${COLOUR_KEYS.join(', ')})`, head);
      else if (typeof v !== 'string' || !HEX.test(v.trim())) add('bad-colour', `stage.palette.${k} must be #rgb or #rrggbb: ${v}`, head);
    }
  }
  const o = cfg.options;
  if (o != null && (typeof o !== 'object' || Array.isArray(o))) add('unknown-option', 'stage.options must be a map ({ bloom: 0.5, … })', head);
  else for (const k of Object.keys(o || {})) if (!OPTION_KEYS.includes(k)) {
    const near = nearest(k, OPTION_KEYS.map((n) => [n, 'option']));
    add('unknown-option', `stage.options.${k} is no engine option${near ? ` (did you mean ${near[0]}?)` : ''}; options: ${OPTION_KEYS.join(', ')}`, head);
  }
  if (o && typeof o === 'object' && !Array.isArray(o)) for (const msg of badOptionValues(o)) add('bad-value', msg, head, 'warning');
}

// bad-value: what the stage would drop of a slide's dip and rest (stage/dip.js dipOf, stage/rest.js restOf), and the
// deck options that turn the watchdog off for a whole talk
const isSec = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const DIP_KEYS = ['down', 'hold', 'up'];
export function badSlideValues(sp) {
  const out = [];
  const d = sp.dip;
  if (d != null && d !== true && d !== false) {
    if (typeof d !== 'object' || Array.isArray(d)) out.push(`space.dip is ${JSON.stringify(d)}: the stage reads true, false or { down, hold, up } in seconds, and drops it (no dip)`);
    else {
      const wrong = Object.entries(d).filter(([k, v]) => !DIP_KEYS.includes(k) || !isSec(v)).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
      if (wrong.length) out.push(`space.dip has ${wrong.join(', ')}: its keys are ${DIP_KEYS.join(', ')}, each seconds from 0; the rest take their defaults (0.5, 1.1, 1.6)`);
    }
  }
  const r = sp.rest;
  if (r != null && r !== true && r !== false && !isSec(r)) out.push(`space.rest is ${JSON.stringify(r)}: the stage reads true, false or seconds from 0, and drops it (the world does not rest)`);
  return out;
}
function badOptionValues(o) {
  const out = [];
  if (o?.guard === 'hold') out.push("stage.options.guard: hold would hold the guard and keep the watchdog off for the whole talk, so a slow venue machine never goes to its plates; the stage ignores it in a deck. To rehearse, put ?stage-guard=hold in the address");
  if (o?.watchdog === false) out.push('stage.options.watchdog: false keeps the watchdog and the stall guard off for the whole talk: a machine that stays slow, or stops drawing, keeps its world instead of going to its plates');
  return out;
}

const format = (p) => (p.slide != null && !/^slide \d+:/.test(p.msg) ? `slide ${p.slide}: ${p.msg}` : p.msg);
function result(issues, stats) {
  const errors = issues.filter((p) => p.level === 'error'), warnings = issues.filter((p) => p.level !== 'error');
  return { ...stats, issues, problems: errors.map(format), warnings: warnings.map(format) };
}
// Half the view's diagonal angle, in degrees: the engine's vertical fov (stage.options.fov, 50) widened by the deck's
// aspect (its aspectRatio, `16/9` as Slidev writes it, else 16:9)
export function viewHalfAngle(fov, aspect) {
  const f = typeof fov === 'number' && fov > 0 && fov < 180 ? fov : 50;
  let a = typeof aspect === 'number' ? aspect : NaN;
  if (typeof aspect === 'string') { const m = /^\s*([\d.]+)\s*[/:]\s*([\d.]+)\s*$/.exec(aspect); a = m ? Number(m[1]) / Number(m[2]) : Number(aspect); }
  if (!(a > 0)) a = 16 / 9;
  return Math.atan(Math.tan(f * Math.PI / 360) * Math.hypot(1, a)) * 180 / Math.PI;
}
// the angle at the camera between where it looks and a form, in degrees; how wide the form's radius is from there
const angle = (u, v) => Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / ((len(u) * len(v)) || 1)))) * 180 / Math.PI;
const offAxis = (end, f) => angle(minus(end.target, end.cam), minus(f.pos, end.cam));
const seen = (end, f) => (f.radius ? Math.atan2(f.radius, len(minus(f.pos, end.cam))) * 180 / Math.PI : 0);
// the station nearest to p, { id, d } (the first of equals), null with none
function nearestStation(list, p) {
  let best = null;
  for (const s of list) { const d = len(minus(s.pos, p)); if (!best || d < best.d) best = { id: s.id, d }; }
  return best;
}
const isVec = (v) => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const round = (n) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1));
const vec = (a) => `[${a.map((n) => +n.toFixed(3)).join(', ')}]`;
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
// where an anchor stands: an orb's own pos, or the object itself
function anchorAt(o, id, at) {
  if (!at) return null;
  if (o.type === 'orbs') { const it = (o.items || []).find((x) => x && String(x.id) === id); return it && isVec(it.pos) ? plus(at, it.pos) : at; }
  return at;
}
// the closest of `names` to `s`, if it is close enough to be a typo
function nearest(s, names) {
  let best = null, bd = Infinity;
  for (const n of names) { const d = edits(s.toLowerCase(), n[0].toLowerCase()); if (d < bd) { bd = d; best = n; } }
  return best && bd <= Math.max(1, Math.floor(s.length / 3)) ? best : null;
}
// edits between two names, a swap of neighbours counting one (mrak → mark)
function edits(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

export function parseArgs(argv) {
  const out = { dir: '.', deck: null, space: null, records: null, plugins: null, types: [], json: false, tier: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--deck') out.deck = argv[++i];
    else if (a === '--space') out.space = argv[++i];
    else if (a === '--records') out.records = argv[++i];
    else if (a === '--plugins') out.plugins = argv[++i].split(',').filter(Boolean);
    else if (a === '--types') out.types = argv[++i].split(',').filter(Boolean);
    else if (a === '--json') out.json = true;
    else if (a === '--tier') out.tier = Number(argv[++i]);
    else if (a === '-h' || a === '--help') out.help = true;
    else if (!a.startsWith('-')) out.dir = a;
    else { console.error(`unknown option ${a}`); process.exit(2); }
  }
  return out;
}

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log('usage: slidev-stage-check [deck-dir] [--deck deck.md] [--space data/space.json] [--records data/records.json] [--plugins hadron] [--types a,b] [--tier 0..3] [--json]');
    return 0;
  }
  const fail = (msg) => { if (args.json) console.log(JSON.stringify({ ok: false, error: msg })); else console.error(msg); return 2; };
  const dir = resolve(args.dir);
  const deckFile = args.deck ? resolve(dir, args.deck) : DECK_NAMES.map((n) => join(dir, n)).find(existsSync);
  if (!deckFile || !existsSync(deckFile)) return fail(`no deck found in ${dir} (looked for ${DECK_NAMES.join(', ')})`);
  // the deck as Slidev loads it: its `src:` includes followed (a generated entry holds little but those)
  const loaded = loadDeck(deckFile);
  const cfg = (loaded.head.stage && typeof loaded.head.stage === 'object' && !Array.isArray(loaded.head.stage)) ? loaded.head.stage : {};
  const publicDir = join(dir, 'public');
  const spacePath = join(publicDir, args.space || (typeof cfg.space === 'string' ? cfg.space : 'data/space.json'));
  const recordsRel = args.records || (typeof cfg.records === 'string' ? cfg.records : null);
  let space, records = null;
  try { space = JSON.parse(readFileSync(spacePath, 'utf8')); } catch (e) { return fail(`cannot read ${spacePath}: ${e.message}`); }
  if (recordsRel) {
    try { records = JSON.parse(readFileSync(join(publicDir, recordsRel), 'utf8')); } catch (e) { return fail(`cannot read ${recordsRel}: ${e.message}`); }
  }
  const plugins = args.plugins || [].concat(cfg.plugins || []).map(String);
  const setup = readSetup(dir);
  const own = deckTypes(setup);
  // the types the deck's addons declare (their package.json); the deck's own setup/ wins a name both have
  const addons = addonTypes(dir, loaded.head.addons);
  // the pages the deck pulls in are read with it (loadDeck): their slides' poses, and their StagePhoto places as pose targets
  const r = checkStage({ space, records, loaded, plugins, extraTypes: args.types, deckOwn: { ...addons.types, ...own.types }, deckRegistered: Object.keys(own.types), deckEnterable: [...addons.enterable, ...own.enterable], deckClocks: deckClocks(setup), palettes: own.palettes, publicDir, components: deckComponents(setup, dir), tier: args.tier,
    fileBytes: (p) => { try { return statSync(join(publicDir, String(p).replace(/^\//, ''))).size; } catch { return null; } } });
  for (const why of addons.unread) { const p = { code: 'addon-types', level: 'warning', msg: `an addon's builder types could not be read: ${why}` }; r.issues.push(p); r.warnings.push(p.msg); }
  for (const p of shadowedComponents(dir, setup, loaded.head.addons)) { r.issues.push(p); r.warnings.push(p.msg); }
  const stats = { stations: r.stations, objects: r.objects, places: r.places, poses: r.poses, stops: r.stops, slides: r.slides, grains: r.grains, tier: r.tier, uncounted: r.uncounted, deckTypes: Object.keys(own.types), addonTypes: addons.from };
  // the grain figure is a floor where the deck's own types say no `grains`
  const grainLine = `grains: at most ~${Math.round(r.grains / 1000)}k lit on a slide at tier ${r.tier} (budget ${Math.round(GRAIN_BUDGET[r.tier] / 1000)}k)${r.uncounted?.length ? `, not counting ${r.uncounted.join(', ')} (give their objects \`grains\` to count them)` : ''}`;
  if (args.json) {
    console.log(JSON.stringify({ ok: r.problems.length === 0, deck: deckFile, problems: r.issues, stats }, null, 2));
    return r.problems.length ? 1 : 0;
  }
  if (r.warnings.length) console.error(r.warnings.map((w) => `warning: ${w}`).join('\n'));
  console.error(grainLine);
  if (r.problems.length) {
    console.error(r.problems.join('\n'));
    console.error(`\n${r.problems.length} problem(s) in the stage.`);
    return 1;
  }
  const own_ = (stats.deckTypes.length ? `; the deck's own types: ${stats.deckTypes.join(', ')}` : '') + (Object.keys(addons.from).length ? `; its addons' types: ${Object.keys(addons.from).join(', ')}` : '');
  const places_ = r.places ? `, ${r.places} StagePhoto place(s)` : '';
  console.log(`stage ok: ${r.stations} station(s), ${r.objects} object(s)${places_}; ${r.poses} pose(s) and ${r.stops} stop(s) in the deck's ${r.slides} slide(s) resolve${own_}`);
  return 0;
}

// run as a script (through a package manager's shim too: compare real paths)
const invoked = (() => { try { return pathToFileURL(realpathSync(process.argv[1] || '')).href; } catch { return ''; } })();
if (import.meta.url === invoked) process.exit(main());
