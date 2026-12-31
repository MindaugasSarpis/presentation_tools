<script setup>
import { watch, onUnmounted } from 'vue'
import { useIsSlideActive, useSlideContext, onSlideLeave } from '@slidev/client'
import { setSteps, setStepLater, atClickEntry, atClickMove, atStepsAll } from '../stage/steps.js'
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
// :at-click="0" (with :at): the timed steps belong to that click, as MasterTalk's <StepLater> had it: scheduled only
// on an entry at that click; a click away from it drops those still to come; back at it, they land at once. Reached
// by a click back after entering at a later click (stepping back into the slide), they land at once too: the click
// stands in the state the forward run settles in. A forward click onto it, the slide entered at an earlier click,
// runs nothing.
// (From the talks' setup/Grains.vue, Oct 2026.)
const props = defineProps({
  set: { type: Object, default: () => ({}) },
  clicks: { type: Object, default: () => ({}) },
  at: { type: Object, default: () => ({}) },
  atClick: { type: [Number, String], default: null },   // `:at-click="0"` or `at-click="0"`: steps.js atClickOf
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
let armed = false   // with atClick: entered at that click, so its timed steps are the slide's
whenEntered(active, () => {   // once per entry; a click within the slide is the watch below's
  apply()
  const e = atClickEntry(props.atClick, $clicks.value)
  armed = e.armed
  if (e.schedule) schedule()
  else drop()
})
watch($clicks, (k, old) => {
  if (!active.value) return
  apply()
  const move = atClickMove(props.atClick, k, armed, old)
  if (move === 'drop') drop()
  else if (move === 'land' && ['slide', 'presenter'].includes($renderContext?.value)) { drop(); setSteps(atStepsAll(props.at)) }
})
onSlideLeave(drop)
onUnmounted(drop)
</script>

<template><span class="stage-steps" aria-hidden="true" /></template>
