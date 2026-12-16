<script setup>
import { watch, onUnmounted } from 'vue'
import { useIsSlideActive, useSlideContext, onSlideLeave } from '@slidev/client'
import { setSteps, setStepLater } from '../stage/steps.js'
import { whenEntered } from '../stage/slide-hooks.js'

// <StageSteps :set="{ det: 1, ltFlag: 0 }" />: when its slide becomes the current
// one, each named form in the world goes to that step (stage/steps.js).
// :clicks="{ 1: { det: 2 } }": from that click on, these steps instead. A slide
// entered at a later click (stepping back into it) starts there too.
// :at="{ 14.92: { collision: 1 } }" (rc.10): these steps that many world seconds after the
// slide was entered (the world's clock: slowed with the slide's `rate`), each landing on the
// first frame at or past its time and carrying it (a detector's front starts at that instant):
// a start at a world time, with no poll, no music and no fallback timer. Leaving the slide
// first drops those still to come; entering it again schedules them again.
// (From the talks' setup/Grains.vue, Oct 2026.)
const props = defineProps({
  set: { type: Object, default: () => ({}) },
  clicks: { type: Object, default: () => ({}) },
  at: { type: Object, default: () => ({}) },
})
const { $clicks, $renderContext } = useSlideContext()
const active = useIsSlideActive()
const apply = () => {
  // only the live slide steers the world: the overview grid and the previews render
  // their copies with every click done, which would step a later slide's forms early
  if (!['slide', 'presenter'].includes($renderContext?.value)) return
  const steps = { ...props.set }
  for (const [at, part] of Object.entries(props.clicks)) if ($clicks.value >= Number(at)) Object.assign(steps, part)
  setSteps(steps)
}
let later = []
const drop = () => { for (const off of later) off(); later = [] }
const schedule = () => {
  drop()
  if (!['slide', 'presenter'].includes($renderContext?.value)) return
  for (const [s, part] of Object.entries(props.at)) {
    const t = Number(s)
    if (!Number.isFinite(t) || t < 0) continue
    for (const [name, step] of Object.entries(part || {})) later.push(setStepLater(name, step, t))
  }
}
whenEntered(active, () => { apply(); schedule() })   // once per entry; a click within the slide is the watch below's
watch($clicks, () => { if (active.value) apply() })
onSlideLeave(drop)
onUnmounted(drop)
</script>

<template><span class="stage-steps" aria-hidden="true" /></template>
