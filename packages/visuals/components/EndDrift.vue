<script setup>
// <EndDrift :at="[52, 46]" :zoom="1.14" :sway="2.6" :seconds="90" />: once the slide's clip has ended, the picture and
// everything laid over it (the clip, its <ClipLoop>, the words of each <AtClipEnd>) go on moving together: a slow zoom
// towards `at` (per cent of the frame) and a gentle turn to and fro about the upright axis, as a camera drifting round
// a flat thing. One transform, the same on each layer, so words stay on the places they name. Undone when the slide is
// left. Off the live slide (print, the overview, a preview) it does nothing. Under prefers-reduced-motion it holds
// still, as the stage's own still does (`stage.motion: respect`, the default); a deck with `stage.motion: floor` (or
// the URL's `stage-motion=floor`) drifts all the same (lib/clip-time.js driftHeld).
// From MasterTalk's setup/EndDrift.vue (talks/2026_00_00_MasterTalk, Act 4, 4 Dec 2026), a copy of
// talks/2026_11_18_Tokyo/setup/EndDrift.vue (238c22d). What changed: the talk's copy looked at the clip's `ended` on a
// 200 ms timer; this one hears the clip's `ended` event caught on the slide's page (lib/clip-time.js watchClipEnded),
// and the layers it moves are a prop (`layers`, a selector within the slide's page; the clip's <video> always moves);
// it holds still under prefers-reduced-motion (Web Animations are not reached by the kit's reduced-motion CSS).
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { configs, useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { watchClipEnded, driftFrames, driftHeld } from '../lib/clip-time.js'
import { browserChecks } from '../lib/core/mount.js'

const props = defineProps({
  at: { type: Array, default: () => [50, 50] },   // the zoom's origin, per cent of the frame
  zoom: { type: Number, default: 1.12 },
  sway: { type: Number, default: 2.5 },      // degrees each way
  period: { type: Number, default: 24 },     // s for one to and fro
  seconds: { type: Number, default: 90 },
  delay: { type: Number, default: 1.5 },     // s after the clip's end
  layers: { type: String, default: '.clip-loop, .at-clip-end' },
})
const { $renderContext } = useSlideContext()
const nav = useNav()
const active = useIsSlideActive()
const live = computed(() => ['slide', 'presenter'].includes($renderContext?.value) && !nav.isPrintMode?.value)
const root = ref(null)
let off = null, anims = []

function drift(page) {
  const video = page?.querySelector('.video-player video')
  if (!video || anims.length) return
  const kf = driftFrames({ seconds: props.seconds, zoom: props.zoom, sway: props.sway, period: props.period })
  const els = [video, ...(props.layers ? page.querySelectorAll(props.layers) : [])]
  for (const el of els) {
    el.style.transformOrigin = `${props.at[0]}% ${props.at[1]}%`
    try { anims.push(el.animate(kf, { duration: props.seconds * 1000, delay: props.delay * 1000, easing: 'linear', fill: 'forwards' })) } catch { /* no Web Animations */ }
  }
  if (video.parentElement) video.parentElement.style.overflow = 'hidden'
}
function stop() { off?.(); off = null; for (const a of anims) { try { a.cancel() } catch { /* gone */ } } anims = [] }
function arm() {
  stop()
  if (!active.value || !live.value) return
  if (driftHeld({ reduced: browserChecks().reducedMotion(), stage: configs?.stage })) return   // reduced motion: still
  const page = root.value?.closest('.slidev-page') || root.value?.parentElement
  // only an `ended` heard on this entry starts it: a clip that ended on an earlier visit is not read
  off = watchClipEnded(page, { ended: () => drift(page) })
}
onMounted(() => watch([active, live], arm, { immediate: true }))
onBeforeUnmount(stop)
</script>

<template><span ref="root" class="end-drift" aria-hidden="true" /></template>
