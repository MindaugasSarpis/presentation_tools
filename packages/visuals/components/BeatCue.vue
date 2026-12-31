<script setup>
// <BeatCue track="bed.m4a" bars="audio/bed.bars.json" />: a sound on a run of the music's beats after the slide is
// entered: the first on the first downbeat the bars file marks heard at least `after` s after entry (else the grid's
// next, past `maxWait`), the others `gaps` beats later (a beat a quarter of the bar; 2, 2, 4: slowing). Each is set on
// the audio clock (the stage's music.accent). The bed dips to `duck` from a beat before the first to two beats after
// the last, then comes back to `level`. Without music sounding (no press yet, muted) the same run on timers from entry,
// with no dip. A music that stops after the cue has planned (paused, stalled, the track stopped by the machine) does
// not hold the run: a step (the dip, a beat, the return) the music has not brought `late` s after its time runs then,
// and the rest follow on timers (the record's `mode` becomes 'timers', `fellBack` names the step), so the beats still
// sound and the bed still comes back. Only the audience's window, only the current slide; leaving it cancels what is still to come. It plays
// a sound and nothing more: it never moves the deck or changes its clicks.
// The sound: `sound="heartbeat"` (the default), "swell", "settle" or "glint", one of kit/sfx.js's voices at `gain`, on
// the stage's output; a function, called with the beat's index; or `:sound="false"` for none. Each beat also emits
// `beat` ({ index, clock }), for a deck that plays its own.
// window.__visualsCues[name]: { mode ('music' | 'timers'), beats (music seconds, or seconds after entry on timers),
// at (the music's clock at each beat played), duck ({ at, level, restoreAt, back } or null), fellBack }.
// From MasterTalk's setup/HeartCue.vue (talks/2026_00_00_MasterTalk, Act 4, 4 Dec 2026: the pentaquark's four
// heartbeats). What changed: `track` and `bars` are required (the talk's defaults were its own bed); the sound is the
// deck's to choose; `level` defaults to the bed's level at entry and `duck` to 0.6 of it (the talk: 0.3 and 0.18);
// the duck and its restore are set from accents that only call (the talk armed two level accents, and the stage's music
// keeps one a track: the restore dropped the duck, and the bed never dipped); leaving mid-run puts the bed back; the watchdog;
// `bar` (2 s) stands in when the bars file gives none (the talk's own bed: 3.0005 s); the record was window.__mtHeart. Its schedule is lib/cues.js (runBeatCue), on lib/bars.js.
import { onUnmounted } from 'vue'
import { onSlideLeave, useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { whenEntered, music, musicClock } from 'slidev-addon-stage'
import { loadBars } from '../lib/bars.js'
import { runBeatCue, cueRecord } from '../lib/cues.js'
import * as sfx from '../kit/sfx.js'

const VOICES = ['heartbeat', 'swell', 'settle', 'glint']
const props = defineProps({
  track: { type: String, required: true },   // the music's file (or a part of its path), as <StageSoundtrack> plays it
  bars: { type: String, required: true },    // its bars file, under the deck's base
  after: { type: Number, default: 4 },       // s after entry, at least, to the first beat
  gaps: { type: Array, default: () => [2, 2, 4] },   // beats between one sound and the next
  level: { type: Number, default: null },    // the bed's level after the run; none: its level at entry
  duck: { type: Number, default: null },     // the bed's level under the run; none: 0.6 of `level`
  maxWait: { type: Number, default: 6.6 },   // s: a heard downbeat further than this gives way to the grid's next
  sound: { type: [String, Function, Boolean], default: 'heartbeat' },
  gain: { type: Number, default: 0.8 },      // the voice's level (a kit/sfx.js voice)
  bar: { type: Number, default: 2 },         // s a bar when the bars file gives none (lib/cues.js BAR; MasterTalk's bed: 3.0005)
  late: { type: Number, default: 0.5 },      // s past a step's time before it runs without the music (the watchdog)
  name: { type: String, default: 'beat-cue' },
})
const emit = defineEmits(['beat'])
const { $renderContext, $page } = useSlideContext()
const nav = useNav()
const page = () => $page?.value ?? $page
const live = () => $renderContext?.value === 'slide' && !nav.isPresenter?.value && !nav.isPrintMode?.value
const here = () => nav.currentSlideNo?.value === page()
let run = 0, stopCue = null
function stop() { run++; stopCue?.(); stopCue = null }
function voice(i) {
  const s = props.sound
  if (typeof s === 'function') s(i)
  else if (typeof s === 'string' && VOICES.includes(s)) sfx[s](props.gain)
}
const trackOf = () => (music.tracks?.() || []).find((t) => String(t.src).includes(props.track)) || null
async function arm() {
  stop()
  const id = run
  const rec = cueRecord(props.name, { mode: null, beats: [], at: [] })
  const g = await loadBars(props.bars)
  if (id !== run || !here()) return
  const clock = () => musicClock(props.track)
  stopCue = runBeatCue({
    bars: g, clock, accent: (at, o) => music.accent(props.track, at, o),
    after: props.after, gaps: props.gaps, level: props.level, duck: props.duck, maxWait: props.maxWait, record: rec,
    bar: props.bar, late: props.late,
    levelNow: () => trackOf()?.level ?? null,
    setLevel: (v) => { const t = trackOf(); if (t) music.set(t, v) },
    beat: (i) => { if (id !== run || !here()) return; voice(i); emit('beat', { index: i, clock: clock() }) },
  })
}
whenEntered(useIsSlideActive(), () => { if (live()) arm() })
onSlideLeave(stop)
onUnmounted(stop)
</script>

<template><span class="beat-cue" aria-hidden="true" /></template>
