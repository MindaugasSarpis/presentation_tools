// All generated files as { path: text }, from tokens.json alone.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { tokensCss, figureLookCss, notesCss, mkdocsCss } from './css.mjs'
import { mplstyle, pstylePy } from './mpl.mjs'
import { paletteJs, coloursJs } from './palette.mjs'
import { pstyleSty } from './tex.mjs'

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
export { NOTE } from './note.mjs'

// Reading a token that is not there throws with its name, so no file can hold "undefined".
const strict = (o, at = '') => new Proxy(o, {
  get(t, k) {
    if (typeof k === 'symbol' || k in Object.prototype) return Reflect.get(t, k)
    if (!(k in t)) throw new Error(`tokens.json: no ${at}${k}`)
    return t[k] && typeof t[k] === 'object' ? strict(t[k], `${at}${k}.`) : t[k]
  },
})

// What tokens.json has to hold. The generators cut colours apart, so a colour is #rrggbb; three are rgba(…).
const HEX = /^#[0-9a-f]{6}$/i, RGBA = /^rgba\(\d+, \d+, \d+, (0|1|0?\.\d+)\)$/, SIZE = /^\d*\.?\d+(rem|em|px|cm|mm)$/, NUM = /^\d*\.?\d+$/, TEXT = /\S/
const all = (keys, re) => Object.fromEntries(keys.split(' ').map((k) => [k, re]))
const SHAPE = {
  dark: { ...all('bg fg fg-2 dim accent warn ok c1 c2 c3 c4 c5 c6', HEX), ...all('hair hair-strong panel', RGBA) },
  light: all('bg fg dim accent warn ok c1 c2 c3 c4 c5 c6', HEX),
  code: all('fg comment keyword function string number', HEX),
  diagram: all('accent-pale', HEX),
  roles: { mark: /^c[1-6]$/ },
  mkdocs: { ...all('bg code check', HEX), rule: RGBA },
  font: all('sans mono figure figureMatplotlib notes', TEXT),
  slides: { ease: TEXT, type: all('lead big value table label note', SIZE), equation: all('xl lg key md sm xs number', SIZE) },
  figure: { ...all('pxPerPt text axisLabel title frame tickMajor tickMinor tickMajorWidth tickMinorWidth tickPad grid line marker markerEdge cap slideText', NUM), key: all('tickOff nameOff', NUM) },
  notes: {
    web: { light: all('fg link hair dim on', HEX), dark: all('fg link hair dim on', HEX), ...all('size sizePhone h2 small math mathPhone', SIZE), line: NUM },
    print: { link: HEX, ...all('textwidth textheight', SIZE), leading: NUM },
  },
}
function checked(o, shape, at = '') {
  for (const k of Object.keys(shape)) if (!(k in o)) throw new Error(`tokens.json: no ${at}${k}`)
  for (const [k, v] of Object.entries(o)) {
    const want = shape[k]
    if (!want) throw new Error(`tokens.json: ${at}${k} is used by no generator (gen/index.mjs, SHAPE)`)
    if (!(want instanceof RegExp)) checked(v, want, `${at}${k}.`)
    else if (typeof v === 'object' || !want.test(String(v))) throw new Error(`tokens.json: ${at}${k} is ${JSON.stringify(v)}${want === HEX ? ', not a colour #rrggbb' : want === RGBA ? ', not rgba(r, g, b, a)' : ''}`)
  }
}

export function files(tokens) {
  checked(tokens, SHAPE)
  const t = strict(tokens)
  return {
    'slidev/styles/tokens.css': tokensCss(t),
    'slidev/figure-look/figure-look.css': figureLookCss(t),
    'notes/notes.css': notesCss(t),
    'mkdocs/course.css': mkdocsCss(t),
    'notes/template/pstyle.sty': pstyleSty(t),
    'mpl/lecture.mplstyle': mplstyle(t, 'lecture'),
    'mpl/notes.mplstyle': mplstyle(t, 'notes'),
    'mpl/slide.mplstyle': mplstyle(t, 'slide'),
    'mpl/pstyle.py': pstylePy(t),
    'palette/palette.js': paletteJs(t),
    'look/colours.js': coloursJs(t),
  }
}
