// What a machine can see of the style: lint(text, file) gives [{ line, rule, message }].
// Colours are checked in every file; the prose rules in .md, .markdown and .txt files, outside code, mathematics,
// comments, addresses, HTML tags and front matter. A line with "style-lint-ignore" is passed over.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const tokens = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../tokens.json'), 'utf8'))
const known = new Set(['#000000', '#ffffff'])
const rgbKey = (s) => s.match(/\d+/g).slice(0, 3).join(',');
(function walk(o) {
  for (const v of Object.values(o)) {
    if (v && typeof v === 'object') walk(v)
    else if (/^#[0-9a-f]{6}$/i.test(v)) { known.add(v.toLowerCase()); known.add([1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).join(',')) }
    else if (/^rgba?\(/.test(v)) known.add(rgbKey(v))
  }
})(tokens)
known.add('0,0,0'); known.add('255,255,255')

// A colour with 3 or 4 digits, or written 0x…, looks like an id, an issue number or a bit mask: it counts only where
// the same declaration names a colour property before it.
const COLOUR = /(?<![\w&/.-]|url\(|\]\(|href=["'])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b0x[0-9a-f]{6}\b|\brgba?\(\s*\d+[\s,]+\d+[\s,]+\d+/gi
const NAMED = /(?:colou?r|background|fill|stroke|border|shadow|outline|tint|gradient|--[\w-]+\s*:)[^;{}]*$/i
const full = (h) => (h.length < 7 ? '#' + [...h.slice(1, 4)].map((c) => c + c).join('') : h.slice(0, 7))
const isToken = (c) => known.has(/^rgb/i.test(c) ? rgbKey(c) : full(c.toLowerCase().replace(/^0x/, '#')))
const isColour = (c, before) => (/^rgb/i.test(c) || (c[0] === '#' && c.length > 5) || NAMED.test(before))

const UNIT = 'eV|keV|MeV|GeV|TeV|mm|cm|km|nm|μm|µm|fm|pm|ms|μs|µs|ns|ps|fs|Hz|kHz|MHz|GHz|kg|mg|mT|kV|MV|mA|kW|MW|Pa|mb|μb|nb|pb|fb|kB|MB|GB|TB|°C|mrad|rad'
const LETTER = 'T|K|V|A|W|J|N' // "3A" is a figure and "4K" a screen: these count only after a decimal number
const PROSE = [
  ['minus', /(?<![\p{L}\p{N}\p{M}\uE000.\-–−/)\]=<>&#:%°^_*+±])-(?=\.?\d)/gu, 'a hyphen before a number: write the minus sign −'],
  ['unit', new RegExp(`(?<![\\w.#/-])(?:\\d+(?:\\.\\d+)?(?:${UNIT})|\\d+\\.\\d+(?:${LETTER}))(?![\\p{L}\\p{N}_])`, 'gu'), 'no space between the number and its unit'],
  ['word', /\b(?:simply(?! connected)|obviously|clearly|trivially|of course(?! [A-Z]+\d)|needless to say|it is easy to see|easily seen|just note|seamless(?:ly)?|leverag(?:e|es|ing)|delve|unlock(?:s|ing)?|powerful|game.changer|in a nutshell)\b/gi, 'a filler or advertising word'],
  ['emoji', /(?![\d#*©®™↔↕↩↪])\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/gu, 'an emoji'],
]

const blank = (s) => s.replace(/[^\n]/g, ' ')
const solid = (s) => blank(s).replace(/ $/, '\uE000') // something stood here: "$n$-3" is no minus sign
const CODE = /^(?:math|numeq|code|code-block|code-cell|mermaid|raw|anywidget|iframe|bibliography|toctree|tableofcontents|include|literalinclude)\b/
const TITLED = /^(?:note|tip|hint|important|warning|caution|danger|error|attention|seealso|admonition|dropdown|card|tab-item|exercise|solution|proof|prf:[\w-]+|topic|sidebar|margin|aside)$/
const KEY = /^[\w-]+:(?:\s|$)/

function proseOf(text) {
  const lines = text.split('\n'), open = []
  // blocks between two "---" that hold only keys: front matter, also of a later slide, and options of a directive
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*---\s*$/.test(lines[i])) continue
    let j = i + 1, first = ''
    while (j < lines.length && !/^\s*---\s*$/.test(lines[j]) && (!lines[j].trim() || KEY.test(lines[j].trim()) || (first && /^(\s|- |#|[\]}])/.test(lines[j])))) { first ||= lines[j].trim(); j++ }
    if (j < lines.length && first && /^\s*---\s*$/.test(lines[j])) { for (let k = i; k <= j; k++) lines[k] = blank(lines[k]); i = j }
  }
  // fences: code is blanked; a directive that holds prose keeps its body, its title and its caption
  let t = lines.map((l) => {
    const m = l.match(/^[\s>]*(?:[-*+]\s+|\d+[.)]\s+)?(`{3,}|~{3,}|:{3,})\s*(.*)$/), top = open.at(-1)
    if (m && top && m[1][0] === top.mark[0] && m[1].length >= top.mark.length && !m[2].trim()) { open.pop(); return blank(l) }
    if (top?.code) return blank(l)
    if (m && (m[2].trim() || m[1][0] !== ':') && !(m[1][0] === '`' && m[2].includes('`'))) {
      const d = m[2].match(/^\{([\w:-]+)\}\s*(.*)$/)
      open.push({ mark: m[1], code: d ? CODE.test(d[1]) : m[1][0] !== ':' })
      return d && TITLED.test(d[1]) ? blank(l.slice(0, l.length - d[2].length)) + d[2] : blank(l)
    }
    const o = top && l.match(/^(\s*:([\w-]+):)(.*)$/)
    if (o) return /^(caption|title|alt)$/.test(o[2]) ? blank(o[1]) + o[3] : blank(l)
    return /^(%|\+\+\+)/.test(l) ? blank(l) : l
  }).join('\n')
  return t.replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/\$\$[\s\S]*?\$\$/g, blank).replace(/\\begin\{(\w+\*?)\}[\s\S]*?\\end\{\1\}/g, blank)
    .replace(/(?<!`)(`+)(?!`)((?:(?!\n[ \t]*\n)[\s\S])*?[^`])\1(?!`)/g, solid)
    .replace(/<(style|script|code|pre)\b[^>]*>[\s\S]*?<\/\1>/gi, solid)
    .replace(/(?<![\\$])\$(?![\s$])(?:\\.|[^$\\\n]|\n(?![ \t]*\n))*?(?<!\s)\$(?![\d$])/g, solid)
    .replace(/(?<![\w.])@[A-Za-z][\w-]*(?::[\w-]+)+/g, solid) // the key of a citation, [@Author:1955ns]
    .replace(/\]\([^)\n]*\)/g, solid).replace(/https?:\/\/\S+/g, solid)
    .replace(/<\/?[A-Za-z][\w:.-]*(?=[\s/>@])(?:"[^"]*"|'[^']*'|(?!\n[ \t]*\n)[^'"<>])*>/g, blank)
}

export function lint(source, file = '') {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const found = [], raw = text.split('\n')
  const scan = (body, rule, re, message) => body.split('\n').forEach((l, i) => {
    if (/style-lint-ignore/.test(raw[i])) return
    for (const m of l.matchAll(re)) {
      if (rule === 'colour' && (!isColour(m[0], l.slice(0, m.index)) || isToken(m[0]))) continue
      found.push({ line: i + 1, rule, message: `${message} (${m[0]})` })
    }
  })
  scan(text, 'colour', COLOUR, 'a colour that is not in tokens.json')
  if (/\.(md|markdown|txt)$/i.test(file)) { const p = proseOf(text); for (const [r, re, m] of PROSE) scan(p, r, re, m) }
  return found.sort((a, b) => a.line - b.line)
}
