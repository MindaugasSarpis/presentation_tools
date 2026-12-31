<script setup>
// <AtClip :at="56" :until="61"><p>…</p></AtClip>: what it holds shows while the slide's clip is between `at` and
// `until` seconds of its own time, and fades out (0.6 s) once the clip passes `until`, so each number gives way to the
// next. Without `until` it stays once shown. From MasterTalk's setup/AtClip.vue (talks/2026_00_00_MasterTalk, 3–4 Dec
// 2026: Act 1's numbers at their time codes). What changed: the talk's copy read the clip every frame while the slide
// was up; this one hears the player's own media events, caught on the slide's page (lib/clip-time.js, as <AtClipEnd>
// does), and while the clip plays sets one timer for the next edge at the clip's rate, so a number lands on its second,
// not on the next timeupdate. A clip that starts late, is paused (P) or moved with [ and ] keeps the right number on
// its picture: each is an event. Entered again, it waits again. Print is now off the live slide too.
// Off the live slide (print, the overview, a preview) one without `until` shows at once, one with `until` only with
// `still` (a printed page shows one number, not the whole ladder). With no clip that has a frame (a 404, a file missing
// from the zip), the time since the slide opened less 3 s stands in for the clip's.
// No wrapper box (display: contents): place what it holds as on the slide.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { watchClipTime } from '../lib/clip-time.js'

const props = defineProps({
  at: { type: Number, required: true },      // s of the clip's own time
  until: { type: Number, default: null },    // s; none: stays once shown
  still: { type: Boolean, default: false },  // off the live slide, show one with `until` too
})
const { isPrintMode } = useNav()
const { $renderContext } = useSlideContext()
const active = useIsSlideActive()
const live = computed(() => ['slide', 'presenter'].includes($renderContext?.value) && !isPrintMode?.value)
const root = ref(null)
const on = ref(false)
const out = ref(false)
let off = null, outTimer = 0

function show(v) {
  if (v) { clearTimeout(outTimer); out.value = false; on.value = true; return }
  if (!on.value || out.value) return
  out.value = true
  outTimer = setTimeout(() => { on.value = false; out.value = false }, 600)
}
function stop() { off?.(); off = null; clearTimeout(outTimer); out.value = false }
function arm() {
  stop()
  if (!live.value) { on.value = props.until == null || props.still; return }
  on.value = false
  if (!active.value) return
  const page = root.value?.closest('.slidev-page') || root.value?.parentElement
  off = watchClipTime(page, {
    at: () => props.at, until: () => props.until, onChange: show,
    find: () => page?.querySelector('.video-player video') || null,
  })
}
onMounted(() => watch([active, live], arm, { immediate: true }))
onBeforeUnmount(stop)
</script>

<template>
  <div ref="root" class="at-clip" :class="{ out }"><slot v-if="on" /></div>
</template>

<style>
.at-clip { display: contents; }
.at-clip.out > * { animation: at-clip-out 0.6s ease forwards !important; }
@keyframes at-clip-out { from { opacity: 1; } to { opacity: 0; } }
</style>
