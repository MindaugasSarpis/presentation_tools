<!--
  DemoSym — a label with symbols, from the kit's markup (fmt.js, sym()):
  *…* italic, _x subscript, ^x superscript, x~ a hat, x̄ a bar (the
  letter and U+0304), [top|bottom] stacked.

    <DemoSym text="*σ_i* = 0.724 °C" />               HTML, in a control or a readout
    <text …><DemoSym svg text="*μ* (°C)" /></text>     tspans inside an SVG <text>

  Symbols are set in the figures' italic (Figure Serif), as on the plots'
  axes; the words around them keep the type of their place. A stacked
  fraction is drawn in HTML only; in SVG it falls back to "top / bottom", so
  a plot's label should name a derivative in words.
-->
<script>
import { h } from 'vue'
import { sym } from '../../demo/fmt.js'
import '../../demo/demo.css'

const TALL = /[A-Z\u0391-\u03a9bdfhklt]/           // the letters a hat or a bar stands higher over

function html(pieces) {
  return pieces.map((p) => {
    if (p.frac) return h('span', { class: 'dm-frac' }, [h('span', { class: 'dm-frac-top' }, html(p.frac[0])), h('span', { class: 'dm-frac-bot' }, html(p.frac[1]))])
    let node = p.i ? h('i', { class: 'dm-i' }, p.t) : p.t
    if (p.hat) node = h('span', { class: ['dm-hat', TALL.test(p.t) ? 'dm-hat-tall' : ''] }, [node])
    if (p.bar) node = h('span', { class: ['dm-over', TALL.test(p.t) ? 'dm-over-tall' : ''] }, [node])
    if (p.pos) node = h(p.pos, { class: 'dm-pos' }, [node])
    return node
  })
}

function svg(pieces, size) {
  const out = []
  let back = 0                                   // dy owed to return to the baseline
  let gap = 0                                    // dx owed after a hat: an empty tspan has no letter to move
  const add = (t, attrs = {}) => {
    const a = { ...attrs }
    if (back || a.dy) a.dy = (a.dy || 0) + back
    if (gap) a.dx = (a.dx || 0) + gap
    back = gap = 0
    out.push(h('tspan', a, t))
  }
  for (const p of pieces) {
    if (p.frac) { out.push(...svg(p.frac[0], size)); add(' / '); out.push(...svg(p.frac[1], size)); continue }
    const style = p.i ? { 'font-style': 'italic' } : {}
    if (p.pos) {
      const shift = (p.pos === 'sub' ? 0.26 : -0.42) * size
      add(p.t, { ...style, 'font-size': 0.72 * size, dy: shift })
      back = -shift
    } else if (p.hat) {
      const lift = (TALL.test(p.t) ? -0.5 : -0.3) * size
      add(p.t, style)
      add('^', { 'font-size': 0.8 * size, dx: -0.47 * size, dy: lift })
      back = -lift
      gap = 0.07 * size
    } else if (p.bar) {
      // the font's own en dash, lifted over the letter
      const lift = (TALL.test(p.t) ? -0.58 : -0.33) * size
      add(p.t, style)
      add('–', { dx: -0.47 * size, dy: lift })
      back = -lift
    } else add(p.t, style)
  }
  if (back) add('\u200b')
  return out
}

export default {
  name: 'DemoSym',
  props: {
    text: { type: String, default: '' },
    svg: { type: Boolean, default: false },
    size: { type: Number, default: 13.75 },       // px of the surrounding SVG text
  },
  render() {
    const pieces = sym(this.text)
    return this.svg ? h('tspan', svg(pieces, this.size)) : h('span', { class: 'dm-sym' }, html(pieces))
  },
}
</script>
