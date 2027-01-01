// The slides of a markdown file as Slidev counts them (@slidev/parser 53 `parse`): `---` separators outside code fences and
// HTML comments, a frontmatter only where the next line is not blank, `hide`/`disabled` slides dropped. One splitter for
// what goes by slide numbers: the glossary's "first on", the style gate, the slides a change touches.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

// One line of the HTML-comment state machine of @slidev/parser: is the line
// still inside a comment at its end?
export function inCommentAfter(line, inComment) {
  let cursor = 0;
  while (cursor < line.length) {
    if (inComment) {
      const end = line.indexOf('-->', cursor);
      if (end < 0) return true;
      inComment = false;
      cursor = end + 3;
    } else {
      const start = line.indexOf('<!--', cursor);
      if (start < 0) return false;
      const end = line.indexOf('-->', start + 4);
      if (end < 0) return true;
      cursor = end + 3;
    }
  }
  return inComment;
}

// Each slide of one file: { raw, from, to } (its lines, 1-based, without gaps: a separator belongs to the slide after it).
function split(markdown) {
  const lines = markdown.split(/\r?\n/);
  const slides = [];
  let start = 0;
  let inComment = false;
  const slice = (end) => {
    if (start === end) return;
    slides.push({ raw: lines.slice(start, end).join('\n'), from: Math.max(1, lines[start].startsWith('---') ? start + 1 : start) });
    start = end + 1;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    if (inComment) {
      inComment = inCommentAfter(lines[i], true);
      continue;
    }
    if (line.startsWith('---')) {
      slice(i);
      if (line[3] !== '-' && lines[i + 1]?.trim()) {
        // frontmatter: up to the next bare `---`
        start = i;
        for (i += 1; i < lines.length; i++) if (lines[i].trimEnd() === '---') break;
      }
    } else if (line.trimStart().startsWith('```')) {
      const fence = line.match(/^\s*`+/)[0];
      let j = i + 1;
      while (j < lines.length && !lines[j].startsWith(fence)) j++;
      if (j !== lines.length) i = j;
    } else {
      inComment = inCommentAfter(lines[i], false);
    }
  }
  if (start <= lines.length - 1) slice(lines.length);
  if (slides.length) slides[0].from = 1;
  return slides.map((s, i) => ({ ...s, to: i + 1 < slides.length ? slides[i + 1].from - 1 : lines.length }));
}

function frontmatterOf(raw) {
  const m = raw.match(/^---.*\r?\n([\s\S]*?)---/);
  return m ? { fm: m[1], content: raw.slice(m[0].length) } : { fm: '', content: raw };
}

export const fmValue = (fm, key) => fm.match(new RegExp(`^${key}[ \\t]*:[ \\t]*(.*?)\\s*$`, 'm'))?.[1];
const truthy = (v) => v != null && !/^(false|null|~|0|''|""|)$/i.test(v);

const allSlides = (markdown) => split(markdown).map(({ raw, from, to }) => {
  const { fm, content } = frontmatterOf(raw);
  return { frontmatter: fm, content, from, to, src: fmValue(fm, 'src')?.replace(/^(["'])(.*)\1$/, '$2') || null, hidden: truthy(fmValue(fm, 'disabled')) || truthy(fmValue(fm, 'hide')) };
});
/** The slides of one file that are shown: { frontmatter, content, from, to, src } (`src`: the file it imports instead). */
export const sourceSlides = (markdown) => allSlides(markdown).filter((s) => !s.hidden).map(({ hidden, ...s }) => s);

// The range of `src: ./part.md#2-3,5-` (parseRangeString of @slidev/parser): numbers in the file, its hidden slides counted.
function inRange(n, range) {
  if (!range || range === 'all' || range === '*') return true;
  if (range === 'none') return false;
  return range.split(/[,;]/).some((p) => { const [a, b] = p.split('-'); return p.includes('-') ? n >= +a && (!b || n <= +b) : n === +p; });
}

/** The slides of `file` and of the files it imports, in order, each with its `file`. `content`: the folder of an absolute `src:`.
 *  An imported slide takes the settings of the slide that imports it, as in Slidev; `via`: those slides ({ file, from, to }). */
export function loadSlides(file, content, { range, chain = [file], settings = '', via = [] } = {}) {
  const out = [];
  for (const [i, { hidden, ...s }] of allSlides(readFileSync(file, 'utf8')).entries()) {
    if (hidden || !inRange(i + 1, range)) continue;
    if (!s.src) { out.push({ ...s, frontmatter: settings + s.frontmatter, file, via }); continue; }
    const [path, part] = s.src.split('#'), target = path.startsWith('/') ? join(content, path.slice(1)) : resolve(dirname(file), path);
    if (!chain.includes(target) && existsSync(target)) out.push(...loadSlides(target, content, { range: part, chain: [...chain, target],
      settings: settings + s.frontmatter.replace(/^src[ \t]*:.*(\r?\n|$)/m, ''), via: [...via, { file, from: s.from, to: s.to }] }));
  }
  return out;
}
