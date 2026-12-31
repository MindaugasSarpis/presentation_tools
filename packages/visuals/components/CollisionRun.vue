<script setup>
// <CollisionRun name="crossing" start />: the `lhc-collision` object of that name starts from its run-in each time
// this slide is entered. <CollisionRun name="crossing" :lead="3.05" /> on the slides after it: stepped into from the
// slide before with the run live, the run goes on as it is; opened directly, jumped to or stepped back into, the run
// starts `lead` engine-s in, so the slide stands as it would have after the forward step (3.05 of the default 3.32:
// the bunches 0.27 s short of the crossing; 40: on the settled debris). <CollisionRun name="crossing" stop /> lets it
// fade. It sets the stage's step for `name` (the same step a slide's `steps: { crossing: 1 }` sets) and reaches the
// run through the unit's handle (lhc-collision/run.js collisionRunOf). Only the audience's window; not in print. It
// never moves the deck.
// From MasterTalk's setup/Crossing.vue (talks/2026_00_00_MasterTalk @ 8edffc2, 27 Oct 2026). What changed: `name` is
// required; the step is the stage's (the talk set the opening's own bus); the run is found by its handle, not by a
// material in the scene; the slide before comes from lib/slide-from.js (the talk's setup/slideNav.js).
import { onUnmounted } from 'vue'
import { onSlideLeave, useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { whenEntered, setStep, stepOf } from 'slidev-addon-stage'
import { collisionRunOf } from '../lhc-collision/run.js'
import { slideFrom } from '../lib/slide-from.js'

const props = defineProps({
  name: { type: String, required: true },    // the lhc-collision object's `name`
  start: { type: Boolean, default: false },  // the run from its beginning, on every entry
  stop: { type: Boolean, default: false },   // the run fades
  lead: { type: Number, default: null },     // engine-s of the run this slide expects at its start
})
const { $renderContext, $page } = useSlideContext()
const nav = useNav()
const page = () => $page?.value ?? $page
const live = () => $renderContext?.value === 'slide' && !nav.isPresenter?.value && !nav.isPrintMode?.value
const from = slideFrom(() => nav.currentSlideNo?.value)
let wait = 0   // a newer entry or a leave ends an older one's wait
const WAIT_MS = 20000   // s of polling each frame for a world still booting, then once every SLOW_MS
const SLOW_MS = 1000
const end = () => { wait++ }

function enter() {
  end()
  if (props.stop) { setStep(props.name, 0); return }
  const lead = props.start ? 0 : props.lead
  if (lead == null) return
  if (!props.start && from.prev === page() - 1 && collisionRunOf(props.name)?.started()) return
  const now = collisionRunOf(props.name)
  // a run that is live is moved without its sound starting again (unless `start` asks for the run from its beginning)
  if (now) { now.restart(lead, { quiet: !props.start && now.started() }); if (!(stepOf(props.name) > 0)) setStep(props.name, 1); return }
  // a world still booting has no run yet (its builder starts it from the step once built): wait for it until the run
  // is there or the slide is left, each frame for the first 20 s, then once a second (a machine with no world, no
  // WebGL2 or reduced motion, never builds one; a world that boots late still gets its run moved)
  const id = wait, t0 = performance.now()
  const go = () => {
    if (id !== wait) return
    const run = collisionRunOf(props.name)
    if (!run) { if (performance.now() - t0 < WAIT_MS) requestAnimationFrame(go); else setTimeout(go, SLOW_MS); return }
    // the builder's microtask has started it from the step (with its sound): moved `lead` s in quietly; not yet
    // started, it starts there
    if (lead > 0 || !run.started()) run.restart(lead, { quiet: run.started() })
  }
  setStep(props.name, 1)
  go()
}
whenEntered(useIsSlideActive(), () => { if (live()) enter() })
onSlideLeave(end)
onUnmounted(end)
</script>

<template><span class="collision-run" aria-hidden="true" /></template>
