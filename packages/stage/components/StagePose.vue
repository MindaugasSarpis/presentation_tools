<script setup>
// <StagePose :at="1" pose="hlt2" :flight="3.5" />: from click `at` on, the camera flies (`flight` s) to `pose` (a
// named pose, a station, a record or [x, y, z], with `dist`, `yaw` and `pitch` if given) and stays there; below that
// click the slide's own `space` holds. Several on one slide: the highest `at` reached wins, a click back returns to
// the one before (or to the slide's `space`), and a slide entered at a later click starts at that click's pose.
// From MasterTalk's setup/ClickPose.vue (talks/2026_00_00_MasterTalk, 7 Dec 2026). What changed: the talk's copy set
// the pose itself on a 40 ms timer after each click, to come after the stage's own; this one only says what it wants
// (stage/click-pose.js), and the stage applies it where it applies the slide's pose, so nothing can put the slide's
// pose back after it. It never moves the deck or changes the slide's clicks. Only the live slide counts: the
// overview, the presenter's previews and print register nothing.
import { computed, onUnmounted, watch } from 'vue'
import { useNav, useSlideContext } from '@slidev/client'
import { addClickPose } from '../stage/click-pose.js'

const props = defineProps({
  at: { type: Number, default: 1 },
  pose: { type: [String, Array], required: true },
  dist: { type: Number, default: undefined },
  yaw: { type: Number, default: undefined },
  pitch: { type: Number, default: undefined },
  flight: { type: Number, default: 3.5 },
})
const { $renderContext, $page } = useSlideContext()
const nav = useNav()
const page = computed(() => Number($page?.value ?? $page))
const live = computed(() => ['slide', 'presenter'].includes($renderContext?.value) && !nav.isPrintMode?.value)
let off = () => {}
// by value: an inline `:pose="[x, y, z]"` is a new array on each render of the slide, and a new entry would start the
// flight under way over
const key = computed(() => JSON.stringify([live.value, page.value, props.at, props.pose, props.dist, props.yaw, props.pitch, props.flight]))
watch(key, () => {
  off()
  off = live.value ? addClickPose(page.value, { at: props.at, pose: props.pose, dist: props.dist, yaw: props.yaw, pitch: props.pitch, flight: props.flight }) : () => {}
}, { immediate: true })
onUnmounted(() => off())
</script>

<template><span class="stage-pose" aria-hidden="true" /></template>
