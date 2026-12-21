<script setup>
// <AtClipEnd :lead="4"> … </AtClipEnd>: what it wraps comes in only as the slide's clip ends: once the clip is
// within `lead` seconds of its end, or has ended. From LDFK's AtClipEnd.vue (2 Dec 2026), which LPPM kept a copy
// of (slide 14: three lines 4 s before the clip's end, the ring names at 1.5 s, "Thank you" 2.5 s after them with
// `style="transition-delay: 2.5s"`). It hears the player's own `timeupdate` and `ended` (lib/clip-end.js), caught on
// the slide's page as they go down to the <video>: no timer, no search for the element.
// Hidden again when the slide is left, so a visit back plays the same order. Off the live slide (the overview, print,
// the presenter's next-slide preview) it shows at once, so the still and the PDF carry it.
// A full-frame wrapper (inset 0, over the clip): place what it wraps within it, as on the slide.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { watchClipEnd } from '../lib/clip-end.js'

const props = defineProps({
  lead: { type: Number, default: 0.8 },   // s before the clip's end
})
const { isPrintMode } = useNav()
const { $renderContext } = useSlideContext()
const active = useIsSlideActive()
const live = computed(() => ['slide', 'presenter'].includes($renderContext?.value) && !isPrintMode?.value)
const root = ref(null)
const at = ref(false)
let off = null

function stop() { off?.(); off = null }
function arm() {
  stop()
  if (!live.value) return
  at.value = false
  if (!active.value) return
  const page = root.value?.closest('.slidev-page') || root.value?.parentElement
  off = watchClipEnd(page, { lead: () => props.lead, show: () => { at.value = true } })
}
onMounted(() => watch([active, live], arm, { immediate: true }))
onBeforeUnmount(stop)

const shown = computed(() => !live.value || at.value)
</script>

<template>
  <div ref="root" class="at-clip-end" :class="{ on: shown }"><slot /></div>
</template>

<style>
.slidev-layout .at-clip-end { position: absolute; inset: 0; pointer-events: none; z-index: 26; opacity: 0; transition: opacity 1.2s ease; }
.slidev-layout .at-clip-end.on { opacity: 1; }
</style>
