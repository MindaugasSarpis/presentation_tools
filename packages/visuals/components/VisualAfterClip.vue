<script setup>
// <VisualAfterClip visual="lhc-fcc-rings" preset="after" :origin="[800, 0, 0]" :steps="{ rings: 2 }" />
// On a slide whose clip ends on a view the world can draw: as the clip ends, the live world takes the
// picture over and goes on moving. The slide's own `space:` stands at the clip's last view (the visual's
// preset for it), so the world, resting under the clip, already holds that frame. Then, at the clip's end:
//   1. the camera takes the preset's `path`, in the deck's world (`origin`: the station's pos). A path
//      whose first two keys are both at 0 s starts at the second one at the speed the first gives it, so
//      the picture does not stop between the clip's last frame and the live one;
//   2. `steps` are set (the form's own motion);
//   3. the world wakes (the stage rests under a clip that covers the slide: it is told the cover is off);
//   4. the clip fades out over `fade` s (0.3: its last frame stands still over a picture that already moves).
// Until then it lays a black ground between the world and the clip (put it BEFORE the <VideoPlayer> in the
// slide), so nothing of the world shows through the clip's own fade-in.
// Leaving the slide puts the clip back. Without a running world (no WebGL, print, the presenter's
// preview) nothing happens: the clip holds its last frame, as it did before.
import { onBeforeUnmount, ref, watch } from 'vue'
import { useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { setSteps } from 'slidev-addon-stage'
import { presetPose } from '../lib/presets.js'

const props = defineProps({
  visual: { type: String, required: true },
  preset: { type: String, default: 'after' },
  origin: { type: Array, default: () => [0, 0, 0] },
  steps: { type: Object, default: () => ({}) },
  fade: { type: Number, default: 0.3 },      // s: short. The clip's last frame stands still while the live picture already moves on, so a long cross-fade shows the two apart (1.6 s: a double image)
  lead: { type: Number, default: 0.05 },     // s before the clip's end
  ambient: { type: Number, default: 0 },     // the slide's own `ambient`, kept
})
const { isPrintMode } = useNav()
const { $renderContext, $page } = useSlideContext()
const active = useIsSlideActive()
const root = ref(null)
const ground = ref(false)   // the black ground is up: from the slide's opening to the hand-off
let video = null, shell = null, raf = 0, handed = false, kept = null

const stage = () => {
  const el = document.querySelector('.stage')
  return el && !el.dataset.stageFallback && !document.documentElement.dataset.stageFallback ? el.__space || null : null
}
function hand() {
  const api = stage(), pose = presetPose(props.visual, props.preset, props.origin)
  if (!api || !pose) return false
  api.setPose({ ...pose, sway: 0, ambient: props.ambient }, { key: `after-clip:${$page?.value ?? ''}` })
  setSteps(props.steps)
  window.dispatchEvent(new CustomEvent('slidev-videos:cover', { detail: { covered: false, src: video.currentSrc || '', fit: 'cover', by: 'visual-after-clip' } }))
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
  if (video.ended || (Number.isFinite(d) && d > 0 && video.currentTime >= d - props.lead)) handed = hand() || handed
}
function back() {
  cancelAnimationFrame(raf); raf = 0
  if (shell && kept) { shell.style.transition = kept.transition; shell.style.opacity = kept.opacity }
  video = null; shell = null; kept = null; handed = false; ground.value = false
}
watch(active, (on) => {
  back()
  if (on && $renderContext?.value === 'slide' && !isPrintMode?.value) { ground.value = true; raf = requestAnimationFrame(tick) }
}, { immediate: true })
onBeforeUnmount(back)
</script>

<template>
  <div ref="root" class="visual-after-clip" :class="{ up: ground }" aria-hidden="true" />
</template>

<style>
.slidev-layout .visual-after-clip { position: absolute; inset: 0; z-index: 0; pointer-events: none; background: var(--stage-bg, #000); opacity: 0; visibility: hidden; }
.slidev-layout .visual-after-clip.up { opacity: 1; visibility: visible; transition: opacity 0.35s ease; }
</style>
