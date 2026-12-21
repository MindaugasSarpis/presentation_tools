<script setup>
// <ShotCues :cues='[{ "w": 14.86, "steps": { "det": 1 } }, { "w": 17.42, "emit": "crossing" }, …]' />
// The slide `visuals render` generates for a shot (lib/shot/plan.mjs deckOf) carries one of these: it plays the
// shot's cues on the world's clock, the stage's own features only.
//   - { w, steps }: the steps set at world second w from the slide's opening: setStepAt (rc.10: the step lands on the
//     first frame at or past w and carries w, so a builder starts at the instant), else setStepLater (a slowed world
//     brings them later in output time, a frozen one holds them);
//   - { w, emit }: the shot's event of that name, logged as `shot:<name>` at world w where the stage has an event log
//     (emitEvent; the recorder's --events gives the frame that reaches it): the stage's clock running the shot's own
//     schedule. What a builder logs under the plain name (lhcb-shaded's crossing) is the event itself; the render
//     prefers it. On a stage without a log nothing is emitted, and the render reports the event as scheduled;
//   - { w, bus, detail }: an event on the library's bus (lib/bus.js), as a builder of the library listens for it
//     (lhcb-shaded's `start` from a collision: { name, at, cross }); { w, set }: a value set on that bus
//     (bus.set(name, value): lhcb-shaded lets the crossing's light go when its collision's name goes to 0).
// Each { emit } and { bus } waits on a step bus of its own (shot-cue-<k>), so it fires in the world's frame,
// the same frame as a step due at that moment.
import { onMounted, onBeforeUnmount } from 'vue'
import * as stage from 'slidev-addon-stage'
import { bus } from '../lib/bus.js'

const props = defineProps({ cues: { type: Array, default: () => [] } })
const EMIT = 'emitEvent', AT = 'setStepAt'   // looked up, not imported by name: an older stage has neither
let offs = []

onMounted(() => {
  const w0 = typeof stage.worldTime === 'function' ? stage.worldTime() : 0
  const emit = typeof stage[EMIT] === 'function' ? stage[EMIT] : null
  const at = typeof stage[AT] === 'function' ? stage[AT] : null
  // a step at world w0 + w: exactly where the stage can (setStepAt; its own cancel or none), else w seconds from now
  const later = (name, step, w) => (at ? at(name, step, w0 + w) : stage.setStepLater(name, step, Math.max(0, w)))
  props.cues.forEach((c, k) => {
    const w = Number(c.w)
    if (c.steps) { for (const [name, step] of Object.entries(c.steps)) offs.push(later(name, step, w)); return }
    const name = `shot-cue-${k}`
    offs.push(stage.onStep(name, (v) => {
      if (!v) return
      if (c.emit && emit) emit(`shot:${c.emit}`, null, { world: w0 + w })
      if (c.bus) bus.emit(c.bus, { ...(c.detail || {}) })
      if (c.set) for (const [k, x] of Object.entries(c.set)) bus.set(k, x)
    }))
    offs.push(later(name, 1, w))
  })
  if (typeof window !== 'undefined') window.__shotCues = { cues: props.cues.length, eventLog: !!emit, w0 }
})
onBeforeUnmount(() => { for (const off of offs) if (typeof off === 'function') off(); offs = [] })
</script>

<template>
  <span class="shot-cues" style="display: none" />
</template>
