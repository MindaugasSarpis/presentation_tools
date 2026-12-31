// A scene's labels (design §3.6): words pinned to anchors, drawn as HTML by <VisualLabels> (components/), each
// coming up with what it names. Pure JS: the stage target sends the levels with its pins, the component places and
// fades the words, the shot writer (bin/visuals.mjs) finds their boxes.
//
//   labelsOf(R) → { labels: [{ key, anchor, html, text, side, class, style, level }], legend: { entries, note, style,
//                   level } | null, levels(e, out?) → levels, span, rising, follow }
//
// A spec's `labels` entries take three shapes:
//   { anchor, text, side?, class?, rise-with?, style? }                one label at an anchor
//   { each: <part> | <part>.rows, text, class?, side?, rise-with?, markup?, style?, styles? }
//                                one per item (anchored at the item's id) or per row (`row-<k>`) of a part whose form
//                                lays out items (a tower-field); `text` and `class` are templates: {field} is the item's
//                                (or row's) own field, {path|date} an input path
//   { legend: { entries: [{ class, text, style?, swatch? }], note?, style? }, rise-with?, markup? }
// `text` is HTML; what a template fills in is escaped, and with `markup: scripts` the table's markup becomes HTML
// (_x a subscript, ^x a superscript, {…} for more than one character, ~X an overline). `style`, `styles` (by class),
// a legend entry's `style` and `swatch` are CSS properties (STYLE_KEYS).
//
// Levels (`rise-with: <part>`): a label of an item rises with its item's tower, one of a row, the legend or a single
// label with the part itself. When is the timeline's (scene.js revealOf): the entry that lands the part, and each
// group's entry, carry `labels: { lag, over }`: a label comes up from lag s after its item (or the part) starts, over
// `over` s. levels(e) → { <part>: …, <group name>: … (its items' least), ids: { <item id>: … } }, 0..1 each, e s after
// the timeline began; `out` (0..1, the part going away) scales them all. `span`: s until the timeline is done.
// A part with no timeline of its own (a ring, a line: shown by a step's list) gives its labels its own level:
// `follow` lists those parts; the stage target adds each one's linear level to the pins' levels (stage.js), and
// where no frame is drawn followLevels(R, step) says which stand at a step (<VisualLabels :step>).
import { evaluate } from './expr.js'
import { stateAt, shows } from './steps.js'

export const STYLE_KEYS = ['font-size', 'font-weight', 'color', 'background', 'height', 'width', 'vertical-align', 'border-color', 'border-style', 'line-height', 'margin-top', 'opacity']
export const SIDES = ['below', 'left', 'right', 'above']

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
// the table's markup → HTML (pentaquark-channels/input/channels.json `markup`)
export const scripts = (s) => esc(String(s))
  .replace(/~([A-Za-zΑ-Ωα-ω])/g, '<span class="vl-bar">$1</span>')
  .replace(/_\{([^}]*)\}|_(\S)/g, (_, a, b) => `<sub>${a ?? b}</sub>`)
  .replace(/\^\{([^}]*)\}|\^(\S)/g, (_, a, b) => `<sup>${a ?? b}</sup>`)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const FILTERS = { date: (v) => { const [y, m, d] = String(v).split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}` } }
// the words of a label's HTML as the shots tool reads a box (slidev-stage-shots measure(): each text node's words,
// whitespace collapsed, joined by a space), so the shot writer can match its boxes with the labels
export const plain = (html) => String(html).split(/<[^>]*>/).map((t) => t.replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ')

function fill(tpl, own, R, markup) {
  return String(tpl).replace(/\{([A-Za-z0-9_.-]+)(?:\|([a-z]+))?\}/g, (_, path, filter) => {
    let v = own && path in own ? own[path] : evaluate(path, { vars: R.vars, inputs: Object.fromEntries(Object.entries(R.scene.inputs || {}).map(([k, i]) => [k, i.data])) }, `labels: {${path}}`)
    if (filter) v = FILTERS[filter] ? FILTERS[filter](v) : v
    return markup === 'scripts' ? scripts(v) : esc(v)
  })
}
const css = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => STYLE_KEYS.includes(k)))
const f = (e, t0, d) => Math.min(1, Math.max(0, (e - t0) / d))

export function labelsOf(R) {
  const parts = new Map(R.parts.map((p) => [p.id, p]))
  const labels = [], rising = new Set()
  let legend = null
  for (const [j, l] of (R.scene.labels || []).entries()) {
    const rise = l['rise-with'] ?? null
    if (rise) rising.add(rise)
    if (l.legend) {
      const g = l.legend
      legend = {
        entries: (g.entries || []).map((e) => ({ class: e.class ?? null, html: fill(e.text, null, R, l.markup), style: css(e.style), swatch: css(e.swatch) })),
        note: g.note ? fill(g.note, null, R, l.markup) : null, style: css(g.style), level: rise ? { part: rise } : null,
      }
      continue
    }
    if (l.each) {
      const [pid, what] = String(l.each).split('.')
      const p = parts.get(pid)
      if (!p?.layout) throw new Error(`labels[${j}]: each names '${l.each}', not a part that lays out items (a tower-field)`)
      const list = what === 'rows' ? p.layout.rows.map((r, k) => ({ anchor: `row-${k}`, own: r.row, row: k })) : p.layout.items.map((t) => ({ anchor: t.id, own: t.item, item: t }))
      for (const x of list) {
        const cls = l.class ? fill(l.class, x.own, R, null) : null
        const html = fill(l.text, x.own, R, l.markup)
        labels.push({
          key: x.anchor, anchor: x.anchor, html, text: plain(html), side: l.side ?? 'below', class: cls,
          style: { ...css(l.style), ...css(l.styles?.[cls]) },
          level: !rise ? null : x.item && rise === pid ? { part: rise, item: x.item.id, group: p.reveal?.groups[x.item.group]?.name ?? null } : { part: rise },
        })
      }
      continue
    }
    const html = fill(l.text, null, R, l.markup)
    labels.push({ key: `${l.anchor}#${j}`, anchor: l.anchor, html, text: plain(html), side: l.side ?? 'right', class: l.class ?? null, style: css(l.style), level: rise ? { part: rise } : null })
  }

  // when each rises: the part's own level from the entry that lands it, an item's from its group's entry
  const timed = [...rising].map((id) => parts.get(id)).filter((p) => p?.reveal)
  const levels = (e, out = 1) => {
    const lv = {}, ids = {}
    for (const p of timed) {
      const r = p.reveal, land = r.land.labels || {}
      lv[p.id] = f(e, r.land.at + (land.lag ?? 0), land.over ?? 1)
      for (const g of r.groups) if (g.name) lv[g.name] = 1
      for (const t of p.layout.items) {
        const g = r.groups[t.group], gl = g?.labels || {}
        ids[t.id] = f(e, (g ? g.at : r.land.at) + t.delay + (gl.lag ?? 0), gl.over ?? 1)
        if (g?.name) lv[g.name] = Math.min(lv[g.name], ids[t.id])
      }
    }
    lv.ids = ids
    if (out < 1) { for (const k of Object.keys(lv)) if (k !== 'ids') lv[k] *= out; for (const id in ids) ids[id] *= out }
    return lv
  }
  // the end of the timeline that plays the rising parts (scene.js: its entries' `end`, and the state's `hold`)
  let span = 0
  for (const p of timed) {
    const st = R.steps[p.reveal.step]
    span = Math.max(span, Math.max(...st.timeline.map((e) => e.end)) + (st.hold ?? 0))
  }
  const follow = [...rising].filter((id) => parts.get(id) && !parts.get(id).reveal)
  return { labels, legend, levels, span, rising: timed.map((p) => p.id), follow }
}

// The levels of the parts whose labels follow them (labelsOf's `follow`) at a bus step, with no frame drawn: 1 where
// the step's state shows the part, 0 where it does not. → { <part>: 0 | 1 }
export function followLevels(R, follow, step) {
  const hit = stateAt(R.steps || {}, step), byId = new Map(R.parts.map((p) => [p.id, p]))
  return Object.fromEntries(follow.map((id) => [id, hit && byId.get(id) && shows(hit.st, hit.at, byId.get(id)) ? 1 : 0]))
}

// A label's level in a levels object (an item: its own, else its group's, else its part's).
export function levelOf(levels, level) {
  if (!level) return 1
  if (level.item != null && levels.ids?.[level.item] != null) return levels.ids[level.item]
  if (level.group != null && levels[level.group] != null) return levels[level.group]
  return levels[level.part] ?? 1
}

// Where a point of the object's frame falls on screen for a camera pose { at, dist, yaw, pitch } (the stage's
// camera: `fov`° high, `aspect` wide), as shares of the frame (0, 0 its top left); null behind the camera.
export function project(p, P, { aspect = 16 / 9, fov = 50 } = {}) {
  if (!P) return null
  const D = Math.PI / 180, y = (P.yaw || 0) * D, q = (P.pitch || 0) * D, at = P.at || [0, 0, 0]
  const cam = [at[0] + P.dist * Math.sin(y) * Math.cos(q), at[1] + P.dist * Math.sin(q), at[2] + P.dist * Math.cos(y) * Math.cos(q)]
  const fw = [at[0] - cam[0], at[1] - cam[1], at[2] - cam[2]], fl = Math.hypot(...fw); fw.forEach((v, i) => { fw[i] = v / fl })
  const r = [fw[2] * -1, 0, fw[0]]; const rl = Math.hypot(...r) || 1; r[0] /= rl; r[2] /= rl   // f × up(0,1,0) = (−f.z, 0, f.x)
  const u = [r[1] * fw[2] - r[2] * fw[1], r[2] * fw[0] - r[0] * fw[2], r[0] * fw[1] - r[1] * fw[0]]
  const d = [p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]]
  const z = d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2]; if (z <= 0.1) return null
  const t = Math.tan((fov / 2) * D)
  return [0.5 + (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t * aspect) / 2, 0.5 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t) / 2]
}

// The stage camera's vertical field of view in degrees, as the running stage resolved it (its canvas' `__space.options`),
// else the deck's `stage.options.fov` (rc.10 review: without WebGL there is no stage canvas, and that is where the
// fallback words are seen), else 50, the stage's default.
export function stageFov(doc = globalThis.document, deckFov) {
  for (const c of doc?.querySelectorAll?.('canvas') || []) { const f = Number(c.__space?.options?.fov); if (f > 0 && f < 180) return f }
  const d = Number(deckFov)
  return d > 0 && d < 180 ? d : 50
}

// The label boxes of one shot, for golden/labels.json (the gate's lint, checks/lint.mjs busy-behind-label): the
// shot's measured text boxes (slidev-stage-shots textBoxes: x, y the top left, w, h, in the frame's pixels) matched
// with the labels by their words, in order; a box's centre and size. The legend's entries are `legend:<class>`, its
// note `legend:note`. → [{ anchor, x, y, w, h }]
export function labelBoxes(model, textBoxes) {
  const want = [...model.labels.map((l) => [l.anchor, l.text])]
  if (model.legend) { for (const e of model.legend.entries) want.push([`legend:${e.class ?? ''}`, plain(e.html)]); if (model.legend.note) want.push(['legend:note', plain(model.legend.note)]) }
  const pool = (textBoxes || []).map((b) => ({ ...b, words: String(b.text).replace(/\s+/g, ' ').trim(), used: false }))
  const out = []
  for (const [anchor, text] of want) {
    const b = pool.find((x) => !x.used && x.words === text)
    if (!b) continue
    b.used = true
    out.push({ anchor, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), w: b.w, h: b.h })
  }
  return out
}

// Whether a scene has words for <VisualLabels> (the preview deck measures them, the shot writer writes their boxes).
export const hasLabels = (scene) => Array.isArray(scene?.labels) && scene.labels.length > 0
