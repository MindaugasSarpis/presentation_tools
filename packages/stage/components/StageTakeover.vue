<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useIsSlideActive, useSlideContext, useNav } from '@slidev/client'
import { sampleFrame, buildTakeover, loadFrame, isClip, TAKEOVER } from '../elements/takeover/index.js'
import { builderOf } from '../stage/builders.js'
import { whenGateOpen } from '../stage/gate.js'
import { whenEntered } from '../stage/slide-hooks.js'
import { handOverWithout } from '../stage/fallback.js'
import { stageHandles, fellBack, waitForStage } from '../stage/hand-over.js'

// <StageTakeover src="figures/opener_last.jpg" :n="140000" />, on the slide after a clip.
// The element `takeover` (elements/takeover/: what it does, its builder, its plate); this is
// its slide surface. The slide opens on the clip's last frame (`src`: a still, or the clip
// itself held at its end), so nothing changes when the clip goes. Under it the frame is
// already grains in the world, each on its pixel's line of sight from the camera as it
// stands on this slide; after `hold` the still fades into them over `ms`, and then the
// slide's own `space: path`, if it has one, moves the camera through them. Leaving the
// slide, the grains go over `out`. The deck goes on only when the presenter presses.
// The grains are drawn by the stage's renderer (the builder registered as `takeover`: a
// talk's own, registered first, wins); nothing loads before the stage gate opens.
// Without a running world (no WebGL2, a lost context, a stall, recorded mode) the slide's
// recorded plate plays under the still, which fades onto it as live and is gone once the
// plate holds (handOverWithout, stage/fallback.js, as <StageDepthGrains>); with no plate,
// or reduced motion, the still stays. Printed, in the overview and the presenter's
// previews it is the still.
const props = defineProps({
  src: { type: String, required: true },
  n: { type: Number, default: TAKEOVER.grains },     // grains at tier 0; fewer on a lower tier
  size: { type: Number, default: TAKEOVER.size },
  gain: { type: Number, default: TAKEOVER.gain },
  near: { type: Number, default: TAKEOVER.near },    // the grains' depth, camera units
  far: { type: Number, default: TAKEOVER.far },
  relief: { type: Number, default: 0.85 },           // how much of near … far the picture's depth spans
  hold: { type: Number, default: 450 },              // ms of still before it lets go
  ms: { type: Number, default: 2400 },               // the dissolve
  out: { type: Number, default: 800 },               // ms the grains take to go when the slide is left
  alt: { type: String, default: '' },
})
const { $renderContext, $page, $frontmatter } = useSlideContext()
const nav = useNav()
const base = import.meta.env.BASE_URL
const url = (p) => (p.startsWith('/') || /^(https?|blob|data):/.test(p)) ? p : base + p
const live = computed(() => $renderContext?.value === 'slide')
const page = () => $page?.value ?? $page
const clip = isClip(props.src)
const root = ref(null)
const still = ref(true)
const fading = ref(false)

let run = 0, timers = [], marks = null, raf = 0
const later = (ms, fn) => timers.push(setTimeout(fn, ms))
const clear = () => { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf); raf = 0; marks?.disconnect(); marks = null }
const frames = (k) => new Promise((r) => { const f = () => (--k <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f) })

let loading = null
const load = () => (loading ||= new Promise((resolve) => whenGateOpen(resolve))
  .then(() => loadFrame(url(props.src)))
  .catch((e) => { console.warn('StageTakeover:', e); return null }))

// the grains, built once per world and tier (a rebuilt world comes back a tier lower: fewer
// grains, each a little larger, so the picture keeps its light)
const SHARE = [1, 0.7, 0.4, 0.25]
let made = null   // { tier, scene, b }
function drop() { try { made?.b.dispose() } catch {} made = null }
function grains(s, frame, rect) {
  const tier = s.h.tier ?? 0
  if (made && (made.tier !== tier || made.scene !== s.h.scene)) drop()
  if (!made) {
    const k = SHARE[Math.min(SHARE.length - 1, tier)]
    // sampled at the picture's own shape on the page, as the still covers it
    const w = 960, h = Math.max(1, Math.round(w * rect.height / Math.max(1, rect.width)))
    const sample = sampleFrame(frame, { n: Math.round(props.n * k), w, h })
    const build = builderOf('takeover') || buildTakeover
    const b = build({ sample, size: props.size / Math.sqrt(k), gain: props.gain, near: props.near, far: props.far, relief: props.relief, name: 'takeover:' + page() }, {})
    s.h.scene.add(b.group)
    made = { tier, scene: s.h.scene, b }
  }
  return made.b
}

// Where the world cannot run: the still follows the layer and the slide's plate as Stage.vue
// and StagePlate.vue mark them on <html> (loading → playing → held, or the plate given up for
// the living still), until the slide is left
function without(id) {
  const html = document.documentElement
  let played = false, holdTimer = 0
  made?.b.stop()
  const follow = () => {
    if (id !== run) return
    played ||= html.dataset.stageLayer === 'plate' && ['playing', 'held'].includes(html.dataset.stagePlate)
    const h = handOverWithout(html.dataset.stageLayer, html.dataset.stagePlate, { played })
    if (h.still === 'gone') still.value = false
    else if (h.still === 'stay') { still.value = true; fading.value = false; clearTimeout(holdTimer); holdTimer = 0; played = false }
    else if (!holdTimer && !fading.value) { holdTimer = setTimeout(() => { if (id === run) fading.value = true }, props.hold); timers.push(holdTimer) }
  }
  marks = new MutationObserver(follow)
  marks.observe(html, { attributes: true, attributeFilter: ['data-stage-layer', 'data-stage-plate'] })
  // a task on: at slide enter <html> may still carry the slide before's plate until StagePlate publishes this one's
  later(0, follow)
}

async function takeOver() {
  const id = ++run
  clear()
  still.value = true; fading.value = false
  if (fellBack()) return without(id)
  const s = await waitForStage(() => id === run)
  if (id !== run || !live.value) return
  if (!s) { if (fellBack()) without(id); return }
  const frame = await load()
  if (id !== run || !live.value || !frame) return
  // the camera stands where this slide's pose puts it, under the still (a path starts at its first key)
  const sp = $frontmatter?.value?.space ?? $frontmatter?.space
  if (sp && !sp.path) s.api.setPose(sp, { immediate: true, key: nav.currentSlideNo?.value })
  await frames(2)
  if (id !== run || !live.value || !stageHandles()) return
  const rect = root.value?.getBoundingClientRect()
  if (!rect || !rect.width) return
  let b
  try { b = grains(s, frame, rect) } catch (e) {
    // a frame the canvas cannot read (a clip from another origin, or from file://): the still stays
    console.warn('StageTakeover: the frame cannot be read; give the clip\'s last frame as a still', e)
    return
  }
  b.place(s.camera, rect, s.canvas.getBoundingClientRect())
  later(props.hold, () => {
    if (id !== run) return
    fading.value = true
    const t0 = performance.now()
    const step = (now) => {
      if (id !== run) return
      const k = Math.min(1, (now - t0) / props.ms)
      b.reveal(Math.min(1, k * 1.3))
      if (k < 1) raf = requestAnimationFrame(step)
      else still.value = false
    }
    raf = requestAnimationFrame(step)
  })
}

// left: the grains, whole, go over `out`; then cleared
function leave() {
  if (!live.value) return
  const id = ++run
  clear()
  const b = made?.b
  if (!b || !b.group.visible) return
  b.reveal(1)
  const t0 = performance.now()
  const step = (now) => {
    if (id !== run) return
    const k = Math.min(1, (now - t0) / props.out)
    b.fade(1 - k)
    if (k < 1) raf = requestAnimationFrame(step)
    else b.stop()
  }
  raf = requestAnimationFrame(step)
}

const active = useIsSlideActive()
whenEntered(active, () => { if (live.value) takeOver() })
watch(active, (a, was) => { if (was && !a) leave() })

// the stage falls back after the hand-over began (a context lost for good, a stall): the plate or the still at once
const onFallback = () => {
  if (!live.value || nav.currentSlideNo?.value !== page()) return
  const id = ++run
  clear()
  still.value = true; fading.value = false
  without(id)
}
// a new world has none of the grains: on this slide, take over again
const onRebuilt = () => {
  made = null
  if (live.value && nav.currentSlideNo?.value === page()) takeOver()
}
// on the clip's slide, the frame is fetched and decoded ahead (an image: the clip is playing)
watch(() => nav.currentSlideNo?.value, (n) => { if (live.value && !clip && n === page() - 1) load() })
onMounted(() => {
  window.addEventListener('slidev-stage:rebuilt', onRebuilt)
  window.addEventListener('slidev-stage:fallback', onFallback)
})
onUnmounted(() => {
  window.removeEventListener('slidev-stage:rebuilt', onRebuilt)
  window.removeEventListener('slidev-stage:fallback', onFallback)
  run++; clear(); drop()
})

// a clip as the still: held at its last frame
const toEnd = (e) => { const v = e.target; if (Number.isFinite(v.duration)) v.currentTime = Math.max(0, v.duration - 0.04) }
</script>

<template>
  <div ref="root" class="stage-takeover">
    <template v-if="still">
      <video v-if="clip" class="st-still" :class="{ fading }" :src="url(src)" muted playsinline preload="auto" :aria-label="alt"
        :style="{ transitionDuration: ms + 'ms' }" @loadedmetadata="toEnd"></video>
      <img v-else class="st-still" :class="{ fading }" :src="url(src)" :alt="alt" :style="{ transitionDuration: ms + 'ms' }" />
    </template>
  </div>
</template>

<style>
.stage-takeover { position: absolute; inset: 0; pointer-events: none; }
.stage-takeover .st-still { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 1; transition-property: opacity; transition-timing-function: ease-in; }
.stage-takeover .st-still.fading { opacity: 0; }
html.print .stage-takeover .st-still { opacity: 1; }
</style>
