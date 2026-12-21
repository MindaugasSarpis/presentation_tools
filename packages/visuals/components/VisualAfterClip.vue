<script setup>
// <VisualAfterClip visual="lhc-fcc-rings" preset="after" station="rings" :steps="{ rings: 2 }" />
// On a slide whose clip ends on a view the world can draw: as the clip ends, the live world takes the
// picture over and goes on moving. The slide's own `space:` stands at the clip's last view (the visual's
// preset for it), so the world, resting under the clip, already holds that frame. Then, at the clip's end:
//   1. the camera takes the preset's `path`, in the deck's world: at the visual's place at `station` (the station's
//      pos, plus its object's of the visual's type; the stage's `space.station(id)`, rc.10), else at `origin`
//      (`:origin="[1000, 0, 0]"`, as before, and for a stage older than rc.10). A path
//      whose first two keys are both at 0 s starts at the second one at the speed the first gives it, so
//      the picture does not stop between the clip's last frame and the live one;
//   2. `steps` are set (the form's own motion);
//   3. the world wakes (the stage rests under a clip that covers the slide: it is told the cover is off). The
//      stage has no call that wakes it: `space.rest` and <StageRest> (rc.9) only rest it, so the videos addon's
//      cover event stays the lever, on every stage;
//   4. the clip fades out over `fade` s (0.3: its last frame stands still over a picture that already moves).
// Until then it lays a black ground between the world and the clip (put it BEFORE the <VideoPlayer> in the
// slide), so nothing of the world shows through the clip's own fade-in. A clip that cannot play (a load
// error) is handed over at once: the slide is then the live world.
// The clip comes back when the slide is entered again, not as it is left: a leaving slide stays on screen
// through its page transition, and the clip's last frame must not come up over the live picture then.
// Only where the world runs: without WebGL, in the stage's recorded and light modes, while a plate stands
// in for the world, in print and in the presenter's preview, nothing happens and the clip holds its last
// frame, as it did before.
// NO CLICKS on this slide (`clicks:`, v-click, <StageSteps :clicks>): on a click the stage gives the camera
// the slide's own `space:` again, and the picture would cut back to the clip's last view.
// `space` adds to the pose handed over (the slide's own `rate`, `steady`, `clock`, if it sets any).
import { onBeforeUnmount, ref, watch } from 'vue'
import { useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { setSteps } from 'slidev-addon-stage'
import { originAt, presetPose } from '../lib/presets.js'

const props = defineProps({
  visual: { type: String, required: true },
  preset: { type: String, default: 'after' },
  station: { type: String, default: '' },   // the station the visual stands at; wins over `origin` where the stage knows it
  origin: { type: Array, default: () => [0, 0, 0] },
  steps: { type: Object, default: () => ({}) },
  fade: { type: Number, default: 0.3 },      // s: short. The clip's last frame stands still while the live picture already moves on, so a long cross-fade shows the two apart (1.6 s: a double image)
  lead: { type: Number, default: 0.05 },     // s before the clip's end
  ambient: { type: Number, default: 0 },     // the slide's own `ambient`, kept
  space: { type: Object, default: () => ({}) },
})
const { isPrintMode } = useNav()
const { $renderContext, $page } = useSlideContext()
const active = useIsSlideActive()
const root = ref(null)
const ground = ref(false)   // the black ground is up: from the slide's opening to the hand-off
let video = null, shell = null, raf = 0, handed = false, kept = null

// the stage's engine, only while the world itself is what stands under the slide (html[data-stage-layer]:
// not a plate, a still, or a world being rebuilt behind one)
const stage = () => {
  const el = document.querySelector('.stage'), html = document.documentElement
  if (!el || el.dataset.stageFallback || html.dataset.stageFallback) return null
  if (!['world', 'world-floor'].includes(html.dataset.stageLayer)) return null
  return el.__space || null
}
let warned = false
// where the visual stands: at its station, as the stage has it, else `origin`
function originOf(api) {
  if (!props.station) return props.origin
  const at = originAt(props.visual, typeof api.station === 'function' ? api.station(props.station) : null)
  if (at) return at
  if (!warned) { warned = true; console.warn(`VisualAfterClip: no station "${props.station}" on the stage (or a stage before rc.10, without space.station): :origin is used`) }
  return props.origin
}
function hand() {
  const api = stage(), pose = api && presetPose(props.visual, props.preset, originOf(api))
  if (!api || !pose) return false
  api.setPose({ ...pose, sway: 0, ambient: props.ambient, ...props.space }, { key: `after-clip:${$page?.value ?? ''}` })
  setSteps(props.steps)
  window.dispatchEvent(new CustomEvent('slidev-videos:cover', { detail: { covered: false, src: video?.currentSrc || '', fit: 'cover', by: 'visual-after-clip' } }))
  ground.value = false
  // two frames on, the world has drawn the path's first frame: the clip goes
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!handed || !shell) return
    kept = { transition: shell.style.transition, opacity: shell.style.opacity }
    shell.style.transition = `opacity ${props.fade}s ease-in-out`
    shell.style.opacity = '0'
  }))
  return true
}
function tick() {
  raf = requestAnimationFrame(tick)
  if (handed) return
  if (!video) {
    const page = root.value?.closest('.slidev-page') || root.value?.parentElement
    video = page?.querySelector('video') || null
    if (!video) return
    shell = video.closest('.slidev-video-player, .video-player') || video
  }
  const d = video.duration
  // a clip that cannot play has no end to wait for: the world takes the slide now (or, with no world, shows through)
  if (video.error) { handed = hand(); if (!handed) ground.value = false; return }
  if (video.ended || (Number.isFinite(d) && d > 0 && video.currentTime >= d - props.lead)) handed = hand()
}
// the clip as the player has it (its opacity as before the hand-off)
function restore() {
  if (shell && kept) { shell.style.transition = kept.transition; shell.style.opacity = kept.opacity }
  video = null; shell = null; kept = null; handed = false
}
watch(active, (on) => {
  cancelAnimationFrame(raf); raf = 0
  if (!on) return   // left: the clip stays as it is (faded out) while the slide's page transition runs
  restore()
  if ($renderContext?.value === 'slide' && !isPrintMode?.value) { ground.value = true; raf = requestAnimationFrame(tick) }
}, { immediate: true })
onBeforeUnmount(() => { cancelAnimationFrame(raf); restore(); ground.value = false })
</script>

<template>
  <div ref="root" class="visual-after-clip" :class="{ up: ground }" aria-hidden="true" />
</template>

<style>
/* at once, no fade: the world under it cuts to the clip's last view as the slide opens */
.slidev-layout .visual-after-clip { position: absolute; inset: 0; z-index: 0; pointer-events: none; background: var(--stage-bg, #000); visibility: hidden; }
.slidev-layout .visual-after-clip.up { visibility: visible; }
</style>
