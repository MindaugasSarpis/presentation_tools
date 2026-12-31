<script setup>
// <ClipLoop src="finale_loop.mp4" />: when the slide's clip ends, a looping clip takes over, so the picture goes on
// moving. Cut the loop to begin on the frame after the clip's last one and the hand-over is not seen. The loop's
// address is the clip's own with the file's name changed (the release, the local encode or the venue copy, whichever
// the player's chain settled on), loaded beside the clip as soon as the clip's address is known. Silent; hidden and
// reset when the slide is left. Off the live slide (print, the overview, a preview) it does nothing.
// From MasterTalk's setup/ClipLoop.vue (talks/2026_00_00_MasterTalk, Act 4, 4 Dec 2026), a copy of
// talks/2026_11_18_Tokyo/setup/ClipLoop.vue (238c22d). What changed: the talk's copy looked for the clip and its end on
// a 40 ms timer; this one hears the player's media events caught on the slide's page (lib/clip-time.js watchClipLoop,
// on lib/clip-end.js's end rule), and a refused play() is tried again on the clip's next event; a loop file that
// fails to load is not tried again on the timer.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { watchClipLoop } from '../lib/clip-time.js'

const props = defineProps({
  src: { type: String, required: true },   // the loop's file name, beside the clip's
  lead: { type: Number, default: 0.12 },   // s before the clip's end at which the loop starts
})
const { $renderContext } = useSlideContext()
const nav = useNav()
const active = useIsSlideActive()
const live = computed(() => ['slide', 'presenter'].includes($renderContext?.value) && !nav.isPrintMode?.value)
const root = ref(null), loop = ref(null)
const on = ref(false)
let off = null

function stop() {
  off?.(); off = null
  on.value = false
  const v = loop.value
  if (v) { try { v.pause(); v.currentTime = 0 } catch { /* gone */ } }
}
function arm() {
  stop()
  if (!active.value || !live.value) return
  const page = root.value?.closest('.slidev-page') || root.value?.parentElement
  off = watchClipLoop(page, {
    lead: () => props.lead, file: () => props.src,
    load: (u) => { const v = loop.value; if (v) { v.src = u; v.load() } },
    start: () => {
      const v = loop.value
      if (!v) return
      try { v.currentTime = 0 } catch { /* not loaded yet */ }
      return v.play().then(() => { on.value = true })
    },
    find: () => page?.querySelector('.video-player video') || null,
    broken: () => !!loop.value?.error,   // the loop's file failed (missing from the zip): no retry every 0.1 s
  })
}
onMounted(() => watch([active, live], arm, { immediate: true, flush: 'post' }))
onBeforeUnmount(stop)
</script>

<template>
  <div ref="root" class="clip-loop" :class="{ on }" aria-hidden="true">
    <video ref="loop" muted loop playsinline webkit-playsinline preload="auto" />
  </div>
</template>

<style>
.slidev-layout .clip-loop { position: absolute; inset: 0; z-index: 2; pointer-events: none; opacity: 0; }
.slidev-layout .clip-loop.on { opacity: 1; transition: opacity 0.25s linear; }
.slidev-layout .clip-loop video { display: block; width: 100%; height: 100%; object-fit: cover; }
</style>
