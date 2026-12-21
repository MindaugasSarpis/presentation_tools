// The shader lint `visuals check` runs over a unit's own files: GLSL's pow(x, y) is undefined for x < 0
// (NaN on some drivers, 0 or garbage on others), and two of LPPM's builders took it of a base a deck's
// value could make negative. A base passes when it is wrapped whole in max(…), abs(…) or clamp(…), or is a
// non-negative number; anything else is flagged, even one that is ≥ 0 by the maths (1.0 - dot(n, v) of
// two unit vectors goes below 0 by a rounding). The engine's own looks have the same rule in their test
// (test/engine.test.mjs, "GLSL: max(…, 0.0) before pow").
// Node built-ins only.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const FILES = /\.(m?js|glsl|frag|vert|vs|fs)$/;
const SKIP = new Set(['node_modules', 'golden', 'input']);
const GUARDS = /^(max|abs|clamp)\s*\(/;
const NUMBER = /^\+?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

// The argument that starts at i (just past an opening paren): its text and the index of the comma or
// closing paren that ends it, or null if the text ends first.
function argAt(src, i) {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') { if (depth === 0) return { text: src.slice(i, j), end: j }; depth--; }
    else if (c === ',' && depth === 0) return { text: src.slice(i, j), end: j };
  }
  return null;
}

// Is the base guarded: one max/abs/clamp call that spans all of it, or a non-negative number?
export function guarded(base) {
  const b = base.trim();
  if (NUMBER.test(b)) return true;
  const m = b.match(GUARDS);
  if (!m) return false;
  // the call's closing paren must be the base's last character: `max(a, 0.0) - b` is not guarded
  let depth = 0;
  for (let j = m[0].length - 1; j < b.length; j++) {
    if (b[j] === '(') depth++;
    else if (b[j] === ')' && --depth === 0) return j === b.length - 1;
  }
  return false;
}

// Comments blanked, newlines kept (so line numbers hold): a comment that names pow(q, 2.0) is not a call.
const uncomment = (src) => src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, ' '));

// Every pow( in a text whose base is not guarded: [{ line, base, text }]. A `.pow(` (JS's Math.pow) or
// a name that ends in pow (`mypow(`) is not GLSL's pow and is left alone, and so is a comment.
export function powFindings(text) {
  const out = [], src = uncomment(String(text)), lines = String(text).split('\n');
  for (const m of src.matchAll(/(?<![\w.$])pow\s*\(/g)) {
    const a = argAt(src, m.index + m[0].length);
    if (!a || guarded(a.text)) continue;
    const line = src.slice(0, m.index).split('\n').length;
    out.push({ line, base: a.text.trim().replace(/\s+/g, ' '), text: lines[line - 1].trim() });
  }
  return out;
}

// The files of a unit the lint reads: its .js, .mjs and shader files, in its folder and below
// (golden/, input/ and node_modules/ aside).
export function shaderFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(join(d, e.name)); }
      else if (FILES.test(e.name)) out.push(join(d, e.name));
    }
  };
  walk(dir);
  return out;
}

// A unit's findings: [{ file (relative to its folder), line, base, text }].
export function lintUnitShaders(dir) {
  return shaderFiles(dir).flatMap((f) => powFindings(readFileSync(f, 'utf8')).map((x) => ({ file: relative(dir, f), ...x })));
}

export const describe = (x) => `${x.file}:${x.line}: pow(${x.base}, …): the base is not in max(…, 0.0), abs(…) or clamp(…) (pow of a negative base is undefined)`;
