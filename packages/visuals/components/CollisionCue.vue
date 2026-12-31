<script setup>
// <CollisionCue name="crossing" track="bed.m4a" bars="audio/bed.bars.json" />: on this slide the `lhc-collision`
// object of that name crosses on a downbeat of the playing music, and its thump (the unit's sound, on the run's
// `cross`) lands with it. The slide holds the world with the bunches short of each other: `space: { rate: [[0, 0]] }`
// (a plain `rate: 0` eases down on a slide opened directly and lets the run slip past the crossing), after a slide
// that ran them in. On entry the cue picks the first downbeat the bars file marks heard at least `lead` s ahead and,
// `runIn` s before it (the stage's music.accent, on the audio clock), lets the world run at the rate that brings the
// bunches to the crossing on that downbeat. On the downbeat the world nearly stops (`freeze`), `burstAfter` s later
// it runs fast (`burst`) as the debris flies out, and `settleAfter` s after the downbeat it is back at 1; the camera
// keeps `cameraRate` (the slide's `path` runs on). The bed dips to `duck` a bar before the crossing and comes back
// to `level` at the burst (and on leaving, if it is still dipped).
// The run on entry: one the slide before ran in is left on its way; one that is past its crossing, or that this cue
// has to start itself (the slide reloaded or opened directly, a world still booting), is set `left` engine-s short
// of its crossing. A run built again while the cue waits (a lost context) is taken and set where the schedule is.
// Without music sounding (no press yet, muted) the same happens on timers, the crossing `lead` s in. A music that
// stops after the cue has planned (paused, the track stopped by the machine) does not hold the slide: a step the
// music has not brought `late` s after its time runs then, and the rest follow on timers (the record's `mode`
// becomes 'timers', `fellBack` names the step).
// Only the audience's window, only the current slide; leaving it cancels what is still to come. It changes the
// world's rate and the bed's level and nothing more: it never moves the deck or changes its clicks.
// Emits `release` ({ rate, runIn }: the world let go, for a deck's own clock display) and `cross` ({ clock }).
// window.__visualsCues[name]: { mode ('music' | 'timers'), downbeat, rate, releasedAt, duck, fellBack, phase,
// crossAt (the music's clock at the run's crossing), crossWall }.
// From MasterTalk's setup/CrossingCue.vue (talks/2026_00_00_MasterTalk @ ecf05a9, Act 3 beat 3.3, 4 Dec 2026). What
// changed: `name`, `track` and `bars` are required (the talk's defaults were its own collision and bed); the rates and
// their times are props; `level` defaults to the bed's level at entry and `duck` to 0.6 of it (the talk: 0.3 and
// 0.16), and the dip is set from accents that only call (the talk's two level accents: the stage keeps one a track,
// so the second dropped the dip); the watchdog; the talk's ns clock is the deck's to drive from `release`; the record
// was a global of the talk's. Its schedule is lib/collision-cue.js, on lib/bars.js; the run is the unit's handle
// (lhc-collision/run.js), read at each use.
import { onUnmounted } from 'vue'
import { onSlideLeave, useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { whenEntered, setStep, music, musicClock } from 'slidev-addon-stage'
import { bus } from '../lib/bus.js'
import { loadBars } from '../lib/bars.js'
import { cueRecord } from '../lib/cues.js'
import { runCollisionCue } from '../lib/collision-cue.js'
import { collisionRunOf } from '../lhc-collision/run.js'

const props = defineProps({
  name: { type: String, required: true },      // the lhc-collision object's `name`
  track: { type: String, required: true },     // the music's file (or a part of its path), as <StageSoundtrack> plays it
  bars: { type: String, required: true },      // its bars file, under the deck's base
  runIn: { type: Number, default: 1.5 },       // wall s from the release to the crossing
  lead: { type: Number, default: 2.4 },        // s from entry to the crossing, at least
  left: { type: Number, default: 0.27 },       // engine-s short of the crossing the run stands at when the slide is opened directly
  freeze: { type: Number, default: 0.03 },     // the world's rate from the downbeat
  burst: { type: Number, default: 2.2 },       // … from `burstAfter` s after it
  burstAfter: { type: Number, default: 3.5 },
  settleAfter: { type: Number, default: 7 },   // s after the downbeat the world is back at rate 1
  cameraRate: { type: Number, default: 1 },    // the camera's rate throughout
  level: { type: Number, default: null },      // the bed's level after the crossing; none: its level at entry
  duck: { type: Number, default: null },       // the bed's level from a bar before the crossing; none: 0.6 of `level`
  maxWait: { type: Number, default: 6.6 },     // s: a heard downbeat further than this gives way to the grid's next
  late: { type: Number, default: 0.5 },        // s past a step's time before it runs without the music (the watchdog)
})
const emit = defineEmits(['release', 'cross'])
const { $renderContext, $page } = useSlideContext()
const nav = useNav()
const page = () => $page?.value ?? $page
const live = () => $renderContext?.value === 'slide' && !nav.isPresenter?.value && !nav.isPrintMode?.value
const here = () => nav.currentSlideNo?.value === page()
const space = () => globalThis.__stage?.space
let wait = 0, stopCue = null, offCross = null
function stop() { wait++; stopCue?.(); stopCue = null; offCross?.(); offCross = null }

// the bed, as <StageSoundtrack> plays it
const bed = () => (music.tracks?.() || []).find((t) => String(t.src).includes(props.track)) || null

// the run, started and short of its crossing: at once, or once a world still booting has built it
function theRun(id) {
  return new Promise((resolve) => {
    // a run the slide before started is left as it is while it is on its way in. One this cue has to start (the
    // slide reloaded or opened directly: no run yet, or one never started) begins at 0 from the step, a full
    // run-in short of the crossing: that one is stood `left` short wherever it is
    const had = !!collisionRunOf(props.name)?.started()
    if (!had) setStep(props.name, 1)
    const t0 = performance.now()
    const look = () => {
      if (id !== wait) return resolve(null)
      const run = collisionRunOf(props.name)
      if (run) { run.standShort(props.left, { force: !had }); return resolve(run) }
      if (performance.now() - t0 > 20000) return resolve(null)
      requestAnimationFrame(look)
    }
    look()
  })
}
async function arm() {
  stop()
  const id = wait
  const rec = cueRecord(props.name, { mode: null, downbeat: null, rate: null, crossAt: null })
  const clock = () => musicClock(props.track)
  offCross = bus.on('cross', (e) => {
    if (e?.name !== props.name || rec.crossAt != null) return
    rec.crossAt = clock(); rec.crossWall = performance.now()
    emit('cross', { clock: rec.crossAt })
  })
  const [run, g] = await Promise.all([theRun(id), loadBars(props.bars)])
  if (id !== wait || !here() || !run) return
  stopCue = runCollisionCue({
    bars: g, clock, accent: (at, o) => music.accent(props.track, at, o),
    // read at each use: a world built again (a lost context) has a new run under the same name
    run: () => collisionRunOf(props.name),
    onRunChange: (fn) => bus.on('start', (e) => { if (e?.name === props.name) fn() }),
    setRate: (r, o) => space()?.setRate?.(r, o),
    lead: props.lead, runIn: props.runIn, left: props.left, freeze: props.freeze, burst: props.burst,
    burstAfter: props.burstAfter, settleAfter: props.settleAfter, cameraRate: props.cameraRate,
    level: props.level, duck: props.duck, maxWait: props.maxWait, late: props.late,
    levelNow: () => bed()?.level ?? null,
    setLevel: (v) => { const t = bed(); if (t) music.set(t, v) },
    here: () => id === wait && here(), onRelease: (e) => emit('release', e), record: rec,
  })
}
whenEntered(useIsSlideActive(), () => { if (live()) arm() })
onSlideLeave(stop)
onUnmounted(stop)
</script>

<template><span class="collision-cue" aria-hidden="true" /></template>
