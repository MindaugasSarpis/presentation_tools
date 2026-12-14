<script setup>
// <PentaquarkChannelLabels of="channels" :pose="{ at: [0, 0.4, 0.3], dist: 13, yaw: 30, pitch: 36 }" :shown="$clicks > 0" />
// The words of the `pentaquark-channels` field: under each tower its channel (the decaying hadron, then the
// final state), at the left of each row the system a state would show in, and the legend that says what
// height and colour mean. They read the same table as the builder (pentaquark-channels/input/channels.json).
// Each label follows its tile on screen (the builder's pins) and comes up with its own tower (the pin event's
// `levels`): the known channels first, then the searched, then the open field.
// Where no frame is drawn (the fallback's plate or still, print) they stand where `pose` puts them: give the
// camera the plate or the still ends on (`at` relative to the object, as the visual's presets give it). They do
// not follow a plate's camera while it plays: with a moving path they are a little off until it has come to rest.
// Turned on by `shown` with no frame drawn, they come up in the builder's order by the clock (the plate plays the
// same order); shown from the start (print, a slide opened at its last click) they all stand at once.
// `legend`: false leaves the legend out. `shown`: false hides them all (a slide's click turns them on).
// `object`: the deck's own pitch, stagger, width or timing, when it sets them on the object (the fallback's
// places and turns then match). `aspect`: the slide's width over its height (16/9; 9/5 on an LED wall).
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import table from '../pentaquark-channels/input/channels.json'
import { layout, levelsAt, span, STAGES } from '../pentaquark-channels/layout.js'
import meta from '../pentaquark-channels/visual.json'

const props = defineProps({
  of: { type: String, default: 'channels' },
  pose: { type: Object, default: null },
  legend: { type: Boolean, default: true },
  shown: { type: Boolean, default: true },
  object: { type: Object, default: null },
  aspect: { type: Number, default: 16 / 9 },
})
// the table's markup → HTML: _x a subscript, ^x a superscript ({…} for more than one character), ~X an overline
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const html = (s) => esc(String(s))
  .replace(/~([A-Za-zΑ-Ωα-ω])/g, '<span class="pcl-bar">$1</span>')
  .replace(/_\{([^}]*)\}|_(\S)/g, (_, a, b) => `<sub>${a ?? b}</sub>`)
  .replace(/\^\{([^}]*)\}|\^(\S)/g, (_, a, b) => `<sup>${a ?? b}</sup>`)
const o = { ...meta.object, ...(props.object || {}) }
const L = layout(table, o)
const half = (o.width ?? 0.8) / 2
const END = Math.max(0, span(L, o.timing))
const items = table.families.flatMap((f) => f.channels.map((c) => { const t = L.towers.find((t) => t.id === c.id); return { id: c.id, status: c.status, stage: STAGES[t.stage], parent: html(c.parent), final: html(c.final), t } }))
const rows = table.families.map((f, k) => ({ id: `row-${k}`, system: html(f.system), r: L.rows[k] }))
// the legend's words are the table's status classes, no more: what is published, as of the table's date
const LEGEND = [['observed', 'state observed'], ['evidence', 'evidence'], ['searched', 'searched, no signal'], ['decay_seen', 'decay seen, no search published'], ['unexplored', 'proposed, decay not yet published']]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const asOf = (() => { const [y, m, d] = String(table.as_of).split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}` })()

// where a point of the field falls on screen for `pose` (the stage's camera: 50° high; `aspect` wide)
function project(p) {
  const P = props.pose; if (!P) return null
  const D = Math.PI / 180, y = (P.yaw || 0) * D, q = (P.pitch || 0) * D, at = P.at || [0, 0, 0]
  const cam = [at[0] + P.dist * Math.sin(y) * Math.cos(q), at[1] + P.dist * Math.sin(q), at[2] + P.dist * Math.cos(y) * Math.cos(q)]
  const f = [at[0] - cam[0], at[1] - cam[1], at[2] - cam[2]], fl = Math.hypot(...f); f.forEach((v, i) => { f[i] = v / fl })
  const r = [f[2] * -1, 0, f[0]]; const rl = Math.hypot(...r) || 1; r[0] /= rl; r[2] /= rl   // f × up(0,1,0) = (−f.z, 0, f.x)
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  const d = [p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]]
  const z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; if (z <= 0.1) return null
  const t = Math.tan(25 * D)
  return [0.5 + (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t * props.aspect) / 2, 0.5 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t) / 2]
}
const still = {}
for (const it of items) still[it.id] = project([it.t.x, 0, it.t.z + half + 0.04])
for (const r of rows) still[r.id] = project([r.r.x, 0, r.r.z])

const pins = reactive({ ...still })
const ALL = () => ({ field: 1, known: 1, searched: 1, open: 1, ids: {} })
const levels = reactive(ALL())
const live = ref(false)
let quiet = 0, clock = 0
function onPin(e) {
  const d = e.detail; if (d?.name !== props.of) return
  for (const [id, p] of Object.entries(d.pins || {})) pins[id] = p
  if (d.levels) Object.assign(levels, d.levels)
  live.value = true
  cancelAnimationFrame(clock)
  clearTimeout(quiet)
  // no frame for a while (the world hidden, or resting under a plate): back to the still's places, all shown
  quiet = setTimeout(() => { live.value = false; Object.assign(pins, still); Object.assign(levels, ALL()) }, 1500)
}
// turned on with no frame drawn (a plate plays the order): the labels come up by the clock, as the builder would
watch(() => props.shown, (on) => {
  cancelAnimationFrame(clock)
  if (!on || live.value || typeof requestAnimationFrame !== 'function') return
  const t0 = performance.now()
  const tick = () => {
    if (live.value) return
    const e = (performance.now() - t0) / 1000
    Object.assign(levels, levelsAt(e, L, o.timing))
    if (e < END) clock = requestAnimationFrame(tick)   // until the whole order has played, whatever the timing
  }
  tick()
})
onMounted(() => window.addEventListener('slidev-visuals:pin', onPin))
onBeforeUnmount(() => { window.removeEventListener('slidev-visuals:pin', onPin); clearTimeout(quiet); cancelAnimationFrame(clock) })
const place = (id) => { const p = pins[id]; return p ? { left: `${(p[0] * 100).toFixed(2)}%`, top: `${(p[1] * 100).toFixed(2)}%` } : { display: 'none' } }
</script>

<template>
  <div class="pcl" :class="{ on: shown }">
    <div v-for="r in rows" :key="r.id" class="pcl-row" :style="{ ...place(r.id), opacity: levels.field }" v-html="r.system" />
    <div v-for="it in items" :key="it.id" class="pcl-ch" :class="`pcl-${it.status}`" :style="{ ...place(it.id), opacity: levels.ids?.[it.id] ?? levels[it.stage] }">
      <span v-html="it.parent" /> →<br><span v-html="it.final" />
    </div>
    <div v-if="legend" class="pcl-legend" :style="{ opacity: levels.field }">
      <div v-for="[k, words] in LEGEND" :key="k" :class="`pcl-${k}`"><i />{{ words }}</div>
      <div class="pcl-note">height and colour: status on {{ asOf }}<br>sources: LHCb, CMS, PDG 2026, proposals in print</div>
    </div>
  </div>
</template>

<style>
.slidev-layout .pcl { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.8s ease; text-transform: none; letter-spacing: 0; }
.slidev-layout .pcl.on { opacity: 1; }
.pcl-ch, .pcl-row { position: absolute; transform: translate(-50%, 0); white-space: nowrap; text-align: center; line-height: 1.08; text-shadow: 0 0 6px rgba(0, 2, 6, 0.95), 0 0 2px rgba(0, 2, 6, 1); }
.pcl-ch { font-size: 0.64rem; color: #cfe2ff; }
.pcl-ch.pcl-observed { font-size: 0.74rem; color: #fff; font-weight: 600; }
.pcl-ch.pcl-evidence { font-size: 0.68rem; color: #e6efff; }
.pcl-ch.pcl-decay_seen, .pcl-ch.pcl-unexplored { color: #9cc4ff; }
.pcl-row { transform: translate(-100%, -50%); font-size: 0.74rem; font-weight: 600; color: #fff; }
.pcl sub, .pcl sup { font-size: 0.72em; line-height: 0; }
/* an antiparticle's bar: drawn close over the letter (text-decoration's overline stands at the line's top, where it reads as part of the line above) */
.pcl-bar { position: relative; }
.pcl-bar::after { content: ''; position: absolute; left: 0.04em; right: 0.04em; top: 0.1em; border-top: 0.07em solid currentColor; }
.pcl-legend { position: absolute; right: 1.8rem; bottom: 1.3rem; font-size: 0.66rem; line-height: 1.5; color: #cfe2ff; text-align: left; }
.pcl-legend i { display: inline-block; width: 0.62rem; height: 0.62rem; margin-right: 0.45rem; vertical-align: -0.05rem; border: 1px solid currentColor; box-sizing: border-box; }
.pcl-legend .pcl-observed { color: #fff; } .pcl-legend .pcl-observed i { background: #fff; height: 1.0rem; vertical-align: -0.1rem; }
.pcl-legend .pcl-evidence { color: #e6efff; } .pcl-legend .pcl-evidence i { background: #cfe2ff; height: 0.8rem; }
.pcl-legend .pcl-searched i { background: #7fa9ff; border-color: #7fa9ff; }
.pcl-legend .pcl-decay_seen i { background: rgba(143, 182, 255, 0.45); height: 0.34rem; vertical-align: 0; }
.pcl-legend .pcl-unexplored i { border-style: dashed; background: none; height: 0.34rem; vertical-align: 0; }
.pcl-note { margin-top: 0.3rem; color: rgba(207, 226, 255, 0.7); font-size: 0.58rem; line-height: 1.35; }
</style>
