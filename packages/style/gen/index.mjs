// All generated files as { path: text }, from tokens.json alone.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { tokensCss, figureLookCss, notesCss } from './css.mjs'
import { mplstyle, pstylePy } from './mpl.mjs'
import { paletteJs } from './palette.mjs'
import { pstyleSty } from './tex.mjs'

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
export const NOTE = 'Generated from tokens.json by "presentation-style build": change the value there.'

// Reading a token that is not there throws with its name, so no file can hold "undefined".
const strict = (o, at = '') => new Proxy(o, {
  get(t, k) {
    if (typeof k === 'symbol' || k in Object.prototype) return Reflect.get(t, k)
    if (!(k in t)) throw new Error(`tokens.json: no ${at}${k}`)
    return t[k] && typeof t[k] === 'object' ? strict(t[k], `${at}${k}.`) : t[k]
  },
})

export function files(tokens) {
  const t = strict(tokens)
  return {
    'slidev/styles/tokens.css': tokensCss(t),
    'slidev/figure-look/figure-look.css': figureLookCss(t),
    'notes/notes.css': notesCss(t),
    'notes/template/pstyle.sty': pstyleSty(t),
    'mpl/lecture.mplstyle': mplstyle(t, 'lecture'),
    'mpl/notes.mplstyle': mplstyle(t, 'notes'),
    'mpl/slide.mplstyle': mplstyle(t, 'slide'),
    'mpl/pstyle.py': pstylePy(t),
    'palette/palette.js': paletteJs(t),
  }
}
