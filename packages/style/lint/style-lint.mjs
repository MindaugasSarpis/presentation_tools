// What a machine can see of the style: lint(text, file) gives [{ line, rule, message }].
// Colours are checked in every file; the prose rules in .md and .txt files, outside code, mathematics, comments,
// addresses and front matter. A line with "style-lint-ignore" is passed over.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const tokens = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../tokens.json'), 'utf8'))
const known = new Set(['#000000', '#ffffff'])
const rgbKey = (s) => s.match(/[\d.]+/g).slice(0, 3).join(',');
(function walk(o) {
  for (const v of Object.values(o)) {
    if (v && typeof v === 'object') walk(v)
    else if (/^#[0-9a-f]{6}$/i.test(v)) { known.add(v.toLowerCase()); known.add([1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).join(',')) }
    else if (/^rgba?\(/.test(v)) known.add(rgbKey(v))
  }
})(tokens)
known.add('0,0,0'); known.add('255,255,255')

const COLOUR = /(?<![\w&/-])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b0x[0-9a-f]{6}\b|\brgba?\([\d\s.,%/]+\)/gi
const full = (h) => (h.length < 7 ? '#' + [...h.slice(1, 4)].map((c) => c + c).join('') : h.slice(0, 7))
const isToken = (c) => known.has(/^rgb/i.test(c) ? rgbKey(c) : full(c.toLowerCase().replace(/^0x/, '#')))

const UNIT = 'eV|keV|MeV|GeV|TeV|mm|cm|km|nm|μm|µm|fm|pm|ms|μs|µs|ns|ps|fs|Hz|kHz|MHz|GHz|kg|mg|T|mT|K|V|kV|MV|A|mA|W|kW|MW|J|N|Pa|mb|μb|nb|pb|fb|kB|MB|GB|TB|°C|mrad|rad'
const PROSE = [
  ['minus', /(?<![\w.\-–−/)\]=<>&#:])-(?=\d)/g, 'a hyphen before a number: write the minus sign −'],
  ['unit', new RegExp(`(?<![\\w.#/-])\\d+(?:\\.\\d+)?(?:${UNIT})(?![\\w-])`, 'g'), 'no space between the number and its unit'],
  ['word', /\b(?:simply|obviously|clearly|trivially|of course|needless to say|it is easy to see|easily seen|just note|seamless(?:ly)?|leverag(?:e|es|ing)|delve|unlock(?:s|ing)?|powerful|game.changer|in a nutshell)\b/gi, 'a filler or advertising word'],
  ['emoji', /(?![\d#*©®™↔↕↩↪])\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/gu, 'an emoji'],
]

const blank = (s) => s.replace(/[^\n]/g, ' ')
const NOT_PROSE = /^(?:math|code|code-block|code-cell|mermaid|raw|anywidget|iframe|bibliography|toctree|tableofcontents|include|literalinclude)\b/
function proseOf(text) {
  let t = text.replace(/^---\n[\s\S]*?\n---(?=\n|$)/, blank).replace(/<!--[\s\S]*?-->/g, blank)
  // fences: code is blanked; a directive that holds prose keeps its body, without its first line and options
  const lines = t.split('\n'), open = []
  t = lines.map((l) => {
    const m = l.match(/^\s*(`{3,}|~{3,}|:{3,})\s*(.*)$/)
    const top = open.at(-1)
    if (m && top && m[1][0] === top.mark[0] && m[1].length >= top.mark.length && !m[2]) { open.pop(); return blank(l) }
    if (top?.code) return blank(l)
    if (m && (m[2] || m[1][0] !== ':')) {
      const d = m[2].match(/^\{([\w:-]+)\}/)
      open.push({ mark: m[1], code: !d || NOT_PROSE.test(d[1]) }); return blank(l)
    }
    return top && /^\s*:[\w-]+:/.test(l) ? blank(l) : l
  }).join('\n')
  return t.replace(/\$\$[\s\S]*?\$\$/g, blank).replace(/(`+)[^`](?:[\s\S]*?[^`])?\1(?!`)/g, blank)
    .replace(/(?<![\\$])\$(?!\s)(?:\\.|[^$\\\n])+\$/g, blank)
    .replace(/\]\([^)\n]*\)/g, blank).replace(/https?:\/\/\S+/g, blank).replace(/<[^>]*>/g, blank)
}

export function lint(text, file = '') {
  const found = [], raw = text.split('\n')
  const scan = (body, rule, re, message) => body.split('\n').forEach((l, i) => {
    if (/style-lint-ignore/.test(raw[i])) return
    for (const m of l.matchAll(re)) {
      if (rule === 'colour' && isToken(m[0])) continue
      found.push({ line: i + 1, rule, message: `${message} (${m[0]})` })
    }
  })
  scan(text, 'colour', COLOUR, 'a colour that is not in tokens.json')
  if (/\.(md|txt)$/i.test(file)) { const p = proseOf(text); for (const [r, re, m] of PROSE) scan(p, r, re, m) }
  return found.sort((a, b) => a.line - b.line)
}
