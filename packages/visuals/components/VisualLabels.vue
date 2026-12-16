<script setup>
// <VisualLabels of="channels" unit="pentaquark-channels" :pose="{ at: [-0.75, 0, 1.45], dist: 12.8, yaw: 8, pitch: 52 }" :shown="$clicks > 0" />
// A spec unit's words (its scene.yaml `labels`, compiled into scene.json; lib/engine/labels.js): each label at its
// anchor, a row's name at its row, the legend in the corner. Each follows its anchor on screen (the builder's pins,
// `slidev-visuals:pin` of the object named `of`) and comes up with what it names (the pin event's `levels`: a channel
// with its own tower, the rows and the legend with the field).
// Where no frame is drawn (the fallback's plate or still, print) they stand where `pose` puts them: give the camera
// the plate or the still ends on (`at` relative to the object, as the visual's presets give it). They do not follow a
// plate's camera while it plays: with a moving path they are a little off until it has come to rest.
// Turned on by `shown` with no frame drawn, they come up in the timeline's order by the clock (the plate plays the
// same order); shown from the start (print, a slide opened at its last click) they all stand at once.
// `legend`: false leaves the legend out. `shown`: false hides them all (a slide's click turns them on).
// `object`: the deck's own fields of the object (pitch, timing, …), so the fallback's places and turns match.
// `aspect`: the slide's width over its height (16/9; 9/5 on an LED wall). `fov`: the stage camera's (50°).
// `measure`: the words laid out but not drawn (transparent): the preview deck's shots measure their boxes for the
// gate's lint (golden/labels.json), with the picture untouched.
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { resolve } from '../lib/engine/scene.js'
import { labelsOf, levelOf, project } from '../lib/engine/labels.js'

const props = defineProps({
  of: { type: String, default: null },
  unit: { type: String, required: true },
  pose: { type: Object, default: null },
  legend: { type: Boolean, default: true },
  shown: { type: Boolean, default: true },
  object: { type: Object, default: null },
  aspect: { type: Number, default: 16 / 9 },
  fov: { type: Number, default: 50 },
  measure: { type: Boolean, default: false },
})
const SCENES = import.meta.glob('../*/scene.json', { eager: true, import: 'default' })
const scene = SCENES[`../${props.unit}/scene.json`]
if (!scene) throw new Error(`<VisualLabels>: no spec unit '${props.unit}' (a folder with a scene.json)`)
const R = resolve(scene, props.object || {})
const model = labelsOf(R)
const name = props.of || props.object?.name || scene.name
const SIDE = { below: 'vl-below', left: 'vl-left', right: 'vl-right', above: 'vl-above' }

const still = {}
for (const l of model.labels) still[l.anchor] = R.anchors[l.anchor] ? project(R.anchors[l.anchor], props.pose, { aspect: props.aspect, fov: props.fov }) : null
const pins = reactive({ ...still })
const ALL = () => ({ ...model.levels(Infinity), ids: {} })
const levels = reactive(ALL())
const live = ref(false)
let quiet = 0, clock = 0
function onPin(e) {
  const d = e.detail; if (d?.name !== name) return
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
  if (!on || live.value || typeof requestAnimationFrame !== 'function' || !model.rising.length) return
  const t0 = performance.now()
  const tick = () => {
    if (live.value) return
    const e = (performance.now() - t0) / 1000
    Object.assign(levels, model.levels(e))
    if (e < model.span) clock = requestAnimationFrame(tick)   // until the whole order has played
  }
  tick()
})
onMounted(() => window.addEventListener('slidev-visuals:pin', onPin))
onBeforeUnmount(() => { window.removeEventListener('slidev-visuals:pin', onPin); clearTimeout(quiet); cancelAnimationFrame(clock) })
const place = (id) => { const p = pins[id]; return p ? { left: `${(p[0] * 100).toFixed(2)}%`, top: `${(p[1] * 100).toFixed(2)}%` } : { display: 'none' } }
const legendLevel = computed(() => (model.legend ? levelOf(levels, model.legend.level) : 1))
</script>

<template>
  <div class="vl" :class="{ on: shown, 'vl-measure': measure }">
    <div v-for="l in model.labels" :key="l.key" class="vl-label" :class="[SIDE[l.side], l.class && `vl-${l.class}`]" :style="{ ...l.style, ...place(l.anchor), opacity: levelOf(levels, l.level) }" v-html="l.html" />
    <div v-if="legend && model.legend" class="vl-legend" :style="{ ...model.legend.style, opacity: legendLevel }">
      <div v-for="(e, k) in model.legend.entries" :key="k" :class="e.class && `vl-${e.class}`" :style="e.style"><i :style="e.swatch" /><span v-html="e.html" /></div>
      <div v-if="model.legend.note" class="vl-note" v-html="model.legend.note" />
    </div>
  </div>
</template>

<style>
.slidev-layout .vl { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 0.8s ease; text-transform: none; letter-spacing: 0; }
.slidev-layout .vl.on { opacity: 1; }
.vl-label { position: absolute; white-space: nowrap; text-align: center; line-height: 1.08; text-shadow: 0 0 6px rgba(0, 2, 6, 0.95), 0 0 2px rgba(0, 2, 6, 1); }
.vl-below { transform: translate(-50%, 0); }
.vl-left { transform: translate(-100%, -50%); }
.vl-right { transform: translate(0, -50%); }
.vl-above { transform: translate(-50%, -100%); }
.vl sub, .vl sup { font-size: 0.72em; line-height: 0; }
/* an antiparticle's bar: drawn close over the letter (text-decoration's overline stands at the line's top, where it reads as part of the line above) */
.vl-bar { position: relative; }
.vl-bar::after { content: ''; position: absolute; left: 0.04em; right: 0.04em; top: 0.1em; border-top: 0.07em solid currentColor; }
.vl-legend { position: absolute; right: 1.8rem; bottom: 1.3rem; font-size: 0.66rem; line-height: 1.5; color: #cfe2ff; text-align: left; }
.vl-legend i { display: inline-block; width: 0.62rem; height: 0.62rem; margin-right: 0.45rem; vertical-align: -0.05rem; border: 1px solid currentColor; box-sizing: border-box; }
.vl-note { margin-top: 0.3rem; color: rgba(207, 226, 255, 0.7); font-size: 0.58rem; line-height: 1.35; }
/* laid out, not drawn: the shots measure the boxes over the picture as it is. Fixed to the slide (Slidev's scaled
   slide box is the containing block), so they stand as on a default slide whatever the slide's layout: a first slide
   is a cover, whose centred wrapper would hold them, and the preview leaves its layout be (the frame depends on it) */
.slidev-layout .vl.vl-measure { position: fixed; inset: 0; }
.vl.vl-measure, .vl.vl-measure * { color: transparent !important; text-shadow: none !important; border-color: transparent !important; background: none !important; }
.vl.vl-measure .vl-bar::after { border-top-color: transparent !important; }
</style>
