// hex-board's reading of a deck's fields, plain functions (no browser, no three) that a test can hold to account:
// an `object-position` as CSS reads it, a photograph's texture cap by the stage's tier, and the deck's object made
// whole once at build so that nothing a frame reads can throw.
import { sane } from '../lib/defaults.js'
import { LAYOUT_DEFAULTS } from './layout.js'

// ---- object-position ----------------------------------------------------------------------------------------
// `pos` as CSS's object-position reads it → [x, y], shares of the room the image has to move in (0 the left or top
// edge, 1 the right or bottom). One value sets x, or with a keyword its own axis, the other centred ('30%' →
// [0.3, 0.5], 'top' → [0.5, 0]); two are x then y, or two keywords in either order ('center top', 'top left'); three
// or four are keywords with offsets from their edge ('right 10% bottom 20%' → [0.9, 0.8]). Percentages and 0; a px
// length has no meaning on a tile measured in its own widths and is read as a slip. Missing or a slip: `dflt`
// (a tile's is HexTile's '50% 22%', a photograph's '50% 50%').
const KX = { left: 0, right: 1 }, KY = { top: 0, bottom: 1 }
const share = (t) => { const m = /^([+-]?(?:\d+\.?\d*|\.\d+))%$/.exec(t); return m ? Number(m[1]) / 100 : /^[+-]?0*\.?0+$/.test(t) ? 0 : null }
export function objectPosition(pos, dflt = [0.5, 0.5]) {
  const t = String(pos ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  const no = () => [dflt[0], dflt[1]]
  if (!t.length || t.length > 4) return no()
  if (t.length === 1) {
    const v = share(t[0])
    return v != null ? [v, 0.5] : t[0] in KX ? [KX[t[0]], 0.5] : t[0] in KY ? [0.5, KY[t[0]]] : t[0] === 'center' ? [0.5, 0.5] : no()
  }
  if (t.length === 2) {
    let [a, b] = t
    const va = share(a), vb = share(b)
    if (va == null && vb == null && (a in KY || b in KX)) [a, b] = [b, a]   // two keywords, y's first
    const x = va ?? (a === 'center' ? 0.5 : KX[a]), y = vb ?? (b === 'center' ? 0.5 : KY[b])
    return x == null || y == null ? no() : [x, y]
  }
  // keywords, each with an offset from its edge, or `center` without one
  let x = null, y = null
  for (let i = 0; i < t.length; i++) {
    const k = t[i], o = i + 1 < t.length ? share(t[i + 1]) : null
    if (share(k) != null) return no()
    if (o != null) i++
    if (k === 'center') { if (o != null) return no(); if (x == null) x = 0.5; else if (y == null) y = 0.5; else return no(); continue }
    if (k in KX && x == null) x = k === 'left' ? (o ?? 0) : 1 - (o ?? 0)
    else if (k in KY && y == null) y = k === 'top' ? (o ?? 0) : 1 - (o ?? 0)
    else return no()
  }
  return [x ?? 0.5, y ?? 0.5]
}

// ---- a picture's size on the GPU --------------------------------------------------------------------------------
// A photograph's longest side by the stage's tier: the stage's own cap for its photographs (stage/space.js TIERS
// `placeTex`). A portrait on a tile is never shown larger than a tile comes forward (about a third of the frame's
// height at tier 0), so its cap is lower, but a 720 px portrait goes up as it is at tiers 0 and 1. The picture is
// made smaller when it is decoded (createImageBitmap), before it is uploaded.
export const TEX_CAP = { photo: [2048, 1536, 1024, 640], portrait: [1024, 1024, 512, 384] }
export function textureCap(kind, tier) {
  const caps = TEX_CAP[kind] || TEX_CAP.photo
  const k = Math.max(0, Math.min(caps.length - 1, Math.round(Number.isFinite(tier) ? tier : 0)))
  return caps[k]
}
// the size a picture w × h is made at under `cap` (its longest side), or null where it fits as it is
export function capped(w, h, cap) {
  const m = Math.max(w, h)
  if (!cap || m <= cap) return null
  const k = cap / m
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]
}

// ---- the deck's object, whole --------------------------------------------------------------------------------
// The board: every number and list of the defaults (visual.json `object`: tilt, sway, size, …) and each part of
// `layout` (layout.js LAYOUT_DEFAULTS) as lib/defaults.js `sane` makes them; `sharp` a number.
export function boardFields(o, defaults, sharp = 0.5) {
  const out = { ...o }
  for (const [k, d] of Object.entries(defaults)) if (typeof d === 'number' || Array.isArray(d)) out[k] = sane(o[k], d)
  out.layout = {}
  for (const k of Object.keys(LAYOUT_DEFAULTS)) out.layout[k] = sane(o.layout?.[k], LAYOUT_DEFAULTS[k])
  out.sharp = sane(o.sharp, sharp)
  return out
}

export const PANEL_DEFAULTS = { width: 4, height: 3, radius: 0.04, fit: '50% 50%', push: 0.06, pushOver: 30, origin: [0.5, 0.5], delay: 0, breathe: [0.012, 53], slide: [0, 0, 71], fade: 0.9, wait: 0.3, leave: 13, linger: 2.4, far: 90 }
// A photograph: PANEL_DEFAULTS under the deck's fields, each number and list whole; `fit` read as object-position
export function panelFields(o, sharp = 0.5) {
  const out = { ...PANEL_DEFAULTS, ...o }
  for (const [k, d] of Object.entries(PANEL_DEFAULTS)) if (typeof d === 'number' || Array.isArray(d)) out[k] = sane(o[k], d)
  out.sharp = sane(o.sharp, sharp)
  out.fitAt = objectPosition(o.fit, objectPosition(PANEL_DEFAULTS.fit))
  return out
}
