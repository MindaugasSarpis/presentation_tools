<script setup>
// <AugustasLabels of="aug" :aside="$clicks > 0" :pose="{ at: [-0.75, 0, 1.45], dist: 12.8, yaw: 8, pitch: 52 }" />
// The words of the `augustas-flow` world (augustas-flow/input/flow.json, the same file the builder draws from): the
// three layers' names, the input, the output, the log, the title (the name and its spelt-out form, top left), and the
// names of the twelve parts at the 18 px floor, each lit with its part. As LPPM's slide 10 had them (its
// setup/AugustasWords.vue, 17 Dec 2026), folded in here:
//   - a gate's and an agent part's name hangs under the front edge of its terrace, a tool's stands on its terrace in
//     front of it (the builder's `w-<id>` pins: layout.js wordAnchors); the long ones on two lines (`lines`);
//   - the words come up with their terrace (the tools first, as the form is built), a part's name stands at 0.8 and
//     goes to full white with a soft glow while its part is lit (the pin event's `lit`): a tool while it works, the
//     agent's parts as its light goes round, a gate as the result reaches it; the output's name glows with `flash`;
//   - as the form draws back (the builder's step 2) the words go out in the first part of the way, and the name alone
//     comes in again small at the form's left (it does not travel across the field).
// Where no frame is drawn (the fallback's plate or still, print) everything stands where `pose` puts it (give the
// camera the slide settles on, `at` relative to the object), at full strength. `aside`: true there once the slide's
// click is done; the live world says it itself.
// `title`: false leaves the name and its line out. `shown`: false hides all. `small`: true adds the output's two words
// ("observed", "predicted"). `lines`: { <part id>: ['line', …] } over the defaults. `object`: the deck's own `work`,
// `aside` or `geo`, when it sets them on the object. `aspect`: the slide's width over its height (16/9). `fov`: the
// stage camera's, in degrees (default: the running stage's, else 50).
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { configs } from '@slidev/client'
import flow from '../augustas-flow/input/flow.json'
import { layout, labels as labelsOf, placeAt, toObject, smooth, fields, wordAnchors, PART_LINES } from '../augustas-flow/layout.js'
import { project, stageFov } from '../lib/engine/labels.js'
import { PIN_EVENT } from '../lib/pins.js'

const props = defineProps({
  of: { type: String, default: 'aug' },
  pose: { type: Object, default: null },
  aside: { type: Boolean, default: false },
  shown: { type: Boolean, default: true },
  title: { type: Boolean, default: true },
  small: { type: Boolean, default: false },
  lines: { type: Object, default: null },
  object: { type: Object, default: null },
  aspect: { type: Number, default: 16 / 9 },
  fov: { type: Number, default: null },
})
const OBJ = fields(props.object || {})   // as the builder reads the object (a slip in a deck takes the default)
const L = layout(flow, OBJ)
const W = wordAnchors(L)

const labelOf = Object.fromEntries(labelsOf(flow).map((l) => [l.id, l]))
const linesOf = (id) => props.lines?.[id] || PART_LINES[id] || [labelOf[id]?.text || id]
// the parts: their terrace (0 tools, 1 agent, 2 physicists), the light's index, how the name hangs
const parts = [
  ...L.tools.map((n, k) => ({ id: n.id, tier: 0, li: k, kind: 'tool' })),
  ...L.nodes.map((n, k) => ({ id: n.id, tier: 1, li: 4 + k, kind: 'under' })),
  ...L.gates.map((n, k) => ({ id: n.id, tier: 2, li: 8 + k, kind: 'under' })),
]
// the other words: the layers' names, the input, the log, the output (and its two words)
const others = [
  ...flow.layers.map((l, k) => ({ id: l.id, text: l.label, kind: 'layer', tier: k })),
  { id: 'data', text: flow.input.label, kind: 'io', tier: 0 },
  { id: 'log', text: flow.log.label, kind: 'io', tier: 0 },
  { id: 'spectrum', text: flow.output.label, kind: 'io-end', tier: 2 },
  ...(props.small ? [{ id: 'observed', text: flow.output.observed.label, kind: 'small', tier: 2 }, { id: 'predicted', text: flow.output.predicted.label, kind: 'small', tier: 2 }] : []),
]
// the spelt-out form, the letters of the name set apart
const spelt = flow.spelt.split(' ').map((w) => (/^[A-Z]/.test(w) ? `<b>${w[0]}</b>${w.slice(1)}` : w)).join(' ')

const fovNow = ref(props.fov ?? 50)
const stillAt = (aside) => {
  const P = placeAt(aside ? 1 : 0, OBJ), opt = { aspect: props.aspect, fov: fovNow.value }, out = {}
  for (const [id, p] of Object.entries(L.anchors)) out[id] = project(toObject(p, P), props.pose, opt)
  for (const [id, p] of Object.entries(W)) out['w-' + id] = project(toObject(p, P), props.pose, opt)
  return out
}
const still = computed(() => stillAt(props.aside))

const pins = reactive({})
const levels = reactive({ show: 1, aside: 0 })
const lit = reactive(new Array(12).fill(0))
const flash = ref(0)
const live = ref(false)
// what stands under the slide (the stage marks <html>): while the world runs, the words wait for its pins
const world = ref(false)
const readLayer = () => { world.value = /^world/.test(document.documentElement.dataset.stageLayer || '') }
let quiet = 0, watcher = null
function onPin(e) {
  const d = e.detail; if (d?.name !== props.of) return
  for (const [id, p] of Object.entries(d.pins || {})) pins[id] = p
  if (d.levels) Object.assign(levels, d.levels)
  if (d.lit) for (let i = 0; i < 12; i++) lit[i] = d.lit[i] || 0
  flash.value = d.flash || 0
  live.value = true
  clearTimeout(quiet)
  // no frame for a while (the world hidden, or resting under a plate): back to the still's places
  quiet = setTimeout(() => { live.value = false }, 1500)
}
onMounted(() => {
  if (props.fov == null) fovNow.value = stageFov(document, configs?.stage?.options?.fov)
  window.addEventListener(PIN_EVENT, onPin)
  readLayer()
  watcher = new MutationObserver(readLayer); watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['data-stage-layer'] })
})
onBeforeUnmount(() => { window.removeEventListener(PIN_EVENT, onPin); clearTimeout(quiet); watcher?.disconnect() })

const at = (id) => (live.value ? pins[id] : still.value[id]) || null
// no pins: over a running world nothing shows until its first frame says where (the form is coming up, or hidden);
// where no world runs (a plate, a still, print) the words stand at the pose's places
const lv = computed(() => (live.value ? levels : { show: world.value ? 0 : 1, aside: props.aside ? 1 : 0 }))
const place = (id) => { const p = at(id); return p ? { left: `${(p[0] * 100).toFixed(2)}%`, top: `${(p[1] * 100).toFixed(2)}%` } : { display: 'none' } }
// a terrace's words come up with it (the tools first); all go in the first part of the way back
const away = computed(() => 1 - smooth(lv.value.aside * 5))
const up = (tier) => smooth((lv.value.show - (0.3 + 0.2 * tier)) / 0.3) * away.value
// a dark halo round a part's name: the tools' second lines cross their terrace's front edge, and the halo breaks the
// edge's line behind the words
const HALO = '0 0 3px rgba(0, 2, 6, 1), 0 0 7px rgba(0, 2, 6, 1), 0 0 12px rgba(0, 2, 6, 0.85)'
const glow = (k) => (k > 0.02 ? `, 0 0 ${(12 * k).toFixed(1)}px rgba(150, 200, 255, ${(0.85 * k).toFixed(2)})` : '')
// a part's name: 0.8 at rest, full and white with a glow while its part is lit (at full strength where no world runs)
function partStyle(p) {
  const k = live.value ? Math.min(1, lit[p.li] * 1.4) : 0, rest = live.value ? 0.8 : 1
  const g = (a, b) => Math.round(a + (b - a) * k)
  return { ...place('w-' + p.id), opacity: up(p.tier) * (rest + (1 - rest) * k), color: `rgb(${g(207, 255)}, ${g(226, 255)}, 255)`, textShadow: HALO + glow(k) }
}
function otherStyle(o) {
  const k = o.id === 'spectrum' && live.value ? flash.value : 0
  return { ...place(o.id), opacity: up(o.tier), textShadow: '0 0 6px rgba(0, 2, 6, 0.95), 0 0 2px rgba(0, 2, 6, 1)' + glow(k) }
}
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
const speltOn = computed(() => lv.value.aside < 0.5)
</script>

<template>
  <div class="agl" :class="{ on: shown }">
    <div v-for="o in others" v-show="up(o.tier) > 0.004" :key="o.id" class="agl-w" :class="`agl-${o.kind}`" :style="otherStyle(o)">{{ o.text }}</div>
    <div v-for="p in parts" v-show="up(p.tier) > 0.004" :key="p.id" class="agl-w agl-part" :class="`agl-${p.kind}`" :style="partStyle(p)">
      <div v-for="(line, i) in linesOf(p.id)" :key="i">{{ line }}</div>
    </div>
    <div v-if="title" class="agl-title" :style="titleStyle">
      <div class="agl-name">{{ flow.name }}<div v-show="speltOn" class="agl-spelt" v-html="spelt" /></div>
    </div>
  </div>
</template>

<style>
.slidev-layout .agl { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.8s ease; text-transform: none; letter-spacing: 0; font-size: 16px; }
.slidev-layout .agl.on { opacity: 1; }
.agl-w { position: absolute; white-space: nowrap; line-height: 1.1; text-shadow: 0 0 6px rgba(0, 2, 6, 0.95), 0 0 2px rgba(0, 2, 6, 1); }
/* a part's name, at the 18 px floor: under its terrace's front edge (a gate, the agent's parts), or on the terrace in
   front of it (a tool); the lines centred on the part's column; 18.3 px, so no rounding reads it under 18 */
.agl-part { font-size: 18.3px; font-weight: 500; line-height: 1.04; text-align: center; }
.agl-under { transform: translate(-50%, 7px); }
.agl-tool { transform: translate(-50%, 0); }
/* the two words under the output's axis (`small`) */
.agl-small { transform: translate(-50%, 0.25em); font-size: 0.68em; color: #cfe2ff; text-align: center; }
/* a layer's name: left of the terrace's far left corner */
.agl-layer { transform: translate(-100%, -50%); font-size: 1.2em; font-weight: 700; color: #fff; letter-spacing: 0.03em; }
/* the input and the log: under their left end; the output: over its right end */
.agl-io { transform: translate(0, 0.3em); font-size: 1.2em; font-weight: 600; color: #fff; }
.agl-io-end { transform: translate(-100%, -110%); font-size: 1.2em; font-weight: 600; color: #fff; }
.agl-title { position: absolute; white-space: nowrap; text-shadow: 0 0 8px rgba(0, 2, 6, 0.95), 0 0 2px rgba(0, 2, 6, 1); }
.agl-name { position: relative; font-size: 1.7em; font-weight: 700; letter-spacing: 0.08em; color: #fff; line-height: 1.1; }
/* the spelt-out form: on the name's line, to its right (out of the name's own box, so the name alone moves with the
   form), at 18 px, set a little tighter so it ends clear of the frame's right edge */
.agl-spelt { position: absolute; left: 100%; bottom: 0.1em; margin-left: 0.7em; font-size: 0.665em; font-weight: 400; letter-spacing: -0.012em; line-height: 1.3; color: #b9d3ee; }
.agl-spelt b { color: #fff; font-weight: 700; }
</style>
