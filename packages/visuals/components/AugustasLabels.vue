<script setup>
// <AugustasLabels of="aug" :aside="$clicks > 0" :pose="{ at: [-0.75, 0, 1.45], dist: 12.8, yaw: 8, pitch: 52 }" />
// The words of the `augustas-flow` world: the three layers' names, each part's name under it, the input, the
// output and the log (augustas-flow/input/flow.json, the same file the builder draws from), and the title: the
// name and its spelt-out form, top left.
// Each word follows its part on screen (the builder's pins) and comes up with the form (the pin event's `levels`).
// As the form draws back (the builder's step 2) the parts' names and the title go out, and the name alone comes
// in again at the form's left, small (it does not travel across the field).
// Where no frame is drawn (the fallback's plate or still, print) they stand where `pose` puts them: give the
// camera the slide settles on (`at` relative to the object). `aside`: true there once the slide's click is done
// (the form's place behind the field, the name alone); the live world says it itself.
// `title`: false leaves the name and its line out (a deck that sets them itself). `shown`: false hides all.
// `object`: the deck's own `work`, `aside` or `geo`, when it sets them on the object. `aspect`: the slide's
// width over its height (16/9).
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import flow from '../augustas-flow/input/flow.json'
import { layout, labels as labelsOf, placeAt, toObject, smooth, fields } from '../augustas-flow/layout.js'

const props = defineProps({
  of: { type: String, default: 'aug' },
  pose: { type: Object, default: null },
  aside: { type: Boolean, default: false },
  shown: { type: Boolean, default: true },
  title: { type: Boolean, default: true },
  object: { type: Object, default: null },
  aspect: { type: Number, default: 16 / 9 },
})
const OBJ = fields(props.object || {})   // as the builder reads the object (a slip in a deck takes the default)
const L = layout(flow, OBJ)
const items = labelsOf(flow)
// the spelt-out form, the letters of the name set apart
const spelt = flow.spelt.split(' ').map((w) => (/^[A-Z]/.test(w) ? `<b>${w[0]}</b>${w.slice(1)}` : w)).join(' ')

// where a point of the object's frame falls on screen for `pose` (the stage's camera: 50° high; `aspect` wide)
function project(p) {
  const P = props.pose; if (!P) return null
  const D = Math.PI / 180, y = (P.yaw || 0) * D, q = (P.pitch || 0) * D, at = P.at || [0, 0, 0]
  const cam = [at[0] + P.dist * Math.sin(y) * Math.cos(q), at[1] + P.dist * Math.sin(q), at[2] + P.dist * Math.cos(y) * Math.cos(q)]
  const f = [at[0] - cam[0], at[1] - cam[1], at[2] - cam[2]], fl = Math.hypot(...f); f.forEach((v, i) => { f[i] = v / fl })
  const r = [-f[2], 0, f[0]]; const rl = Math.hypot(...r) || 1; r[0] /= rl; r[2] /= rl
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  const d = [p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]]
  const z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; if (z <= 0.1) return null
  const t = Math.tan(25 * D)
  return [0.5 + (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (z * t * props.aspect) / 2, 0.5 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t) / 2]
}
const stillAt = (aside) => { const P = placeAt(aside ? 1 : 0, OBJ); return Object.fromEntries(Object.entries(L.anchors).map(([id, p]) => [id, project(toObject(p, P))])) }
const still = computed(() => stillAt(props.aside))

const pins = reactive({})
const levels = reactive({ show: 1, aside: 0 })
const live = ref(false)
// what stands under the slide (the stage marks <html>): while the world runs, the words wait for its pins
const world = ref(false)
const readLayer = () => { world.value = /^world/.test(document.documentElement.dataset.stageLayer || '') }
let quiet = 0, watcher = null
function onPin(e) {
  const d = e.detail; if (d?.name !== props.of) return
  for (const [id, p] of Object.entries(d.pins || {})) pins[id] = p
  if (d.levels) Object.assign(levels, d.levels)
  live.value = true
  clearTimeout(quiet)
  // no frame for a while (the world hidden, or resting under a plate): back to the still's places
  quiet = setTimeout(() => { live.value = false }, 1500)
}
onMounted(() => {
  window.addEventListener('slidev-visuals:pin', onPin)
  readLayer()
  watcher = new MutationObserver(readLayer); watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-stage-layer'] })
})
onBeforeUnmount(() => { window.removeEventListener('slidev-visuals:pin', onPin); clearTimeout(quiet); watcher?.disconnect() })

const at = (id) => (live.value ? pins[id] : still.value[id]) || null
// no pins: over a running world nothing shows until its first frame says where (the form is coming up, or hidden);
// where no world runs (a plate, a still, print) the words stand at the pose's places
const lv = computed(() => (live.value ? levels : { show: world.value ? 0 : 1, aside: props.aside ? 1 : 0 }))
const place = (id) => { const p = at(id); return p ? { left: `${(p[0] * 100).toFixed(2)}%`, top: `${(p[1] * 100).toFixed(2)}%` } : { display: 'none' } }
// the parts' names go in the first part of the way back; they come up with the form, the lower terraces first
const words = computed(() => smooth((lv.value.show - 0.55) / 0.45) * (1 - smooth(lv.value.aside * 5)))
// the title: top left while the form is at work. As the form draws back the name does not travel (it would cross
// the field's first towers and their names): it goes out where it is and comes in at its place left of the form
const HOME = [0.036, 0.045]
const titleStyle = computed(() => {
  const a = lv.value.aside, p = at('tag'), there = a > 0.5 && !!p
  const fade = a < 0.5 ? 1 - smooth(a / 0.22) : smooth((a - 0.8) / 0.2)
  return there
    ? { left: `${(p[0] * 100).toFixed(2)}%`, top: `${(p[1] * 100).toFixed(2)}%`, fontSize: '0.45em', transform: 'translate(-100%, -50%)', opacity: fade }
    : { left: `${HOME[0] * 100}%`, top: `${HOME[1] * 100}%`, fontSize: '1em', transform: 'none', opacity: fade }
})
const speltStyle = computed(() => ({ opacity: lv.value.aside < 0.5 ? 1 : 0 }))
</script>

<template>
  <div class="agl" :class="{ on: shown }">
    <div v-for="it in items" v-show="words > 0.004" :key="it.id" class="agl-w" :class="`agl-${it.kind}`" :style="{ ...place(it.id), opacity: words }">{{ it.text }}</div>
    <div v-if="title" class="agl-title" :style="titleStyle">
      <div class="agl-name">{{ flow.name }}<div v-show="speltStyle.opacity > 0.004" class="agl-spelt" :style="speltStyle" v-html="spelt" /></div>
    </div>
  </div>
</template>

<style>
.slidev-layout .agl { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.8s ease; text-transform: none; letter-spacing: 0; font-size: 16px; }
.slidev-layout .agl.on { opacity: 1; }
.agl-w { position: absolute; white-space: nowrap; line-height: 1.1; text-shadow: 0 0 6px rgba(0, 2, 6, 0.95), 0 0 2px rgba(0, 2, 6, 1); }
/* a part's name: on its terrace, in front of the part */
.agl-part { transform: translate(-50%, -50%); font-size: 0.76em; color: #cfe2ff; text-align: center; }
/* the two words under the output's axis */
.agl-small { transform: translate(-50%, 0.25em); font-size: 0.68em; color: #cfe2ff; text-align: center; }
/* a layer's name: left of the terrace's far left corner */
.agl-layer { transform: translate(-100%, -50%); font-size: 0.95em; font-weight: 700; color: #fff; letter-spacing: 0.03em; }
/* the input and the log: under their left end; the output: over its right end */
.agl-io { transform: translate(0, 0.3em); font-size: 0.92em; font-weight: 600; color: #fff; }
.agl-io-end { transform: translate(-100%, -110%); font-size: 0.92em; font-weight: 600; color: #fff; }
.agl-title { position: absolute; white-space: nowrap; text-shadow: 0 0 8px rgba(0, 2, 6, 0.95), 0 0 2px rgba(0, 2, 6, 1); }
.agl-name { position: relative; font-size: 1.7em; font-weight: 700; letter-spacing: 0.08em; color: #fff; line-height: 1.1; }
/* the spelt-out form: on the name's line, to its right (out of the name's own box, so the name alone moves with the form) */
.agl-spelt { position: absolute; left: 100%; bottom: 0.1em; margin-left: 1.2em; font-size: 0.5em; font-weight: 400; letter-spacing: 0; line-height: 1.3; color: #b9d3ee; }
.agl-spelt b { color: #fff; font-weight: 700; }
</style>
