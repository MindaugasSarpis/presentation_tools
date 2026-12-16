<script setup>
// <ShotCues :cues='[{ "w": 14.86, "steps": { "det": 1 } }, { "w": 17.42, "emit": "crossing" }, …]' />
// The slide `visuals render` generates for a shot (lib/shot/plan.mjs deckOf) carries one of these: it plays the
// shot's cues on the world's clock, the stage's own features only.
//   - { w, steps }: the steps set at world second w from the slide's opening (setStepLater: a slowed world brings
//     them later in output time, a frozen one holds them);
//   - { w, emit }: the shot's event of that name. Where the stage has an event log (emitEvent, recorded by the
//     recorder with --events), the event goes into it from inside the world's frame, so the log has the output
//     frame that shows it. On a stage without one nothing is emitted, and the render reports the event as
//     scheduled, not observed;
//   - { w, bus, detail }: an event on the library's bus (lib/bus.js), as a builder of the library listens for it
//     (lhcb-shaded's `start` from a collision: { name, at, cross }); { w, set }: a value set on that bus
//     (bus.set(name, value): lhcb-shaded lets the crossing's light go when its collision's name goes to 0).
// Each { emit } and { bus } waits on a step bus of its own (shot-cue-<k>), so it fires in the world's frame,
// the same frame as a step due at that moment.
import { onMounted, onBeforeUnmount } from 'vue'
import * as stage from 'slidev-addon-stage'
import { bus } from '../lib/bus.js'

const props = defineProps({ cues: { type: Array, default: () => [] } })
const EMIT = 'emitEvent'   // looked up, not imported by name: a stage without the event log has none
let offs = []

onMounted(() => {
  const w0 = typeof stage.worldTime === 'function' ? stage.worldTime() : 0
  const emit = typeof stage[EMIT] === 'function' ? stage[EMIT] : null
  props.cues.forEach((c, k) => {
    const s = Math.max(0, Number(c.w) - w0)
    if (c.steps) { for (const [name, step] of Object.entries(c.steps)) offs.push(stage.setStepLater(name, step, s)); return }
    const name = `shot-cue-${k}`
    offs.push(stage.onStep(name, (v) => {
      if (!v) return
      if (c.emit && emit) emit(c.emit)
      if (c.bus) bus.emit(c.bus, { ...(c.detail || {}) })
      if (c.set) for (const [k, x] of Object.entries(c.set)) bus.set(k, x)
    }))
    offs.push(stage.setStepLater(name, 1, s))
  })
  if (typeof window !== 'undefined') window.__shotCues = { cues: props.cues.length, eventLog: !!emit, w0 }
})
onBeforeUnmount(() => { for (const off of offs) off?.(); offs = [] })
</script>

<template>
  <span class="shot-cues" style="display: none" />
</template>
