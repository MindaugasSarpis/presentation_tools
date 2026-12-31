<script setup>
// <ClipCue :hit="10.65" track="bed.m4a" bars="audio/bed.bars.json" />: the slide's clip, whose own sound has a hit
// `hit` s in, starts so that the hit lands on a downbeat of the playing music. Give the clip
// `<VideoPlayer … :autoplay="false">` (or <StageVideoPlayer>): it waits on its first frame. On entry this picks the
// first downbeat the bars file marks heard at least `hit` + `lead` s ahead (else the grid's next, past `maxWait`) and
// plays the clip at that downbeat less `hit`, set on the audio clock (the stage's music.accent, never the world's).
// Once the clip runs its rate is nudged (±6 % at most, pitch kept) so that the hit lands on the downbeat, and is back
// to 1 at the downbeat. Without music sounding (no press yet, muted) the clip plays `lead` s after entry. A music that
// stops after the cue has planned (paused, stalled, the track stopped by the machine) does not leave the clip on its
// first frame: `late` s past the planned start without the music bringing it, the clip plays then (the record's `mode`
// becomes 'timers', `fellBack` is { clock, downbeat }, and there is no rate nudge). Only the
// audience's window plays it, only on the current slide; leaving the slide cancels what is still to come. It plays
// the clip and nothing more: it never moves the deck or changes its clicks.
// window.__visualsCues[name]: { mode ('music' | 'timers'), downbeat, start, playAt (the music's clock at play()),
// offset (music minus clip time once the clip runs), rate, clipAtDownbeat, hitLate, fellBack }.
// From MasterTalk's setup/ClipCue.vue (talks/2026_00_00_MasterTalk, Act 4, 4 Dec 2026). What changed: `track` and
// `bars` are required (the talk's defaults were its own bed); the clip is found on the page's media events, not on
// animation frames; its rate is set on its first timeupdate past 0.3 s; the watchdog; the record was window.__mtClip. Its schedule
// is lib/cues.js (runClipCue, nudgeClip), on lib/bars.js.
import { nextTick, onUnmounted, ref } from 'vue'
import { onSlideLeave, useIsSlideActive, useNav, useSlideContext } from '@slidev/client'
import { whenEntered, music, musicClock } from 'slidev-addon-stage'
import { loadBars } from '../lib/bars.js'
import { runClipCue, nudgeClip, cueRecord } from '../lib/cues.js'
import { clipOn } from '../lib/clip-time.js'

const props = defineProps({
  hit: { type: Number, required: true },     // s into the clip
  track: { type: String, required: true },   // the music's file (or a part of its path), as <StageSoundtrack> plays it
  bars: { type: String, required: true },    // its bars file, under the deck's base
  lead: { type: Number, default: 0.6 },      // s at least from entry to the clip's start
  maxWait: { type: Number, default: 6.6 },   // s: a heard downbeat further than this gives way to the grid's next
  late: { type: Number, default: 0.5 },      // s past the planned start before the clip plays without the music (the watchdog)
  name: { type: String, default: 'clip-cue' },
})
const { $renderContext, $page } = useSlideContext()
const nav = useNav()
const page = () => $page?.value ?? $page
const live = () => $renderContext?.value === 'slide' && !nav.isPresenter?.value && !nav.isPrintMode?.value
const here = () => nav.currentSlideNo?.value === page()
const root = ref(null)
let run = 0, stopCue = null, stopNudge = null
function stop() {
  run++
  stopCue?.(); stopCue = null
  stopNudge?.(); stopNudge = null
}
async function arm() {
  stop()
  const id = run
  const rec = cueRecord(props.name, { mode: null, downbeat: null, start: null, playAt: null, offset: null })
  await nextTick()   // entered as it mounts (the deck opened on this slide): the page is there after this
  if (id !== run) return
  const el = root.value?.closest('.slidev-page') || root.value?.parentElement
  const [v, g] = await Promise.all([clipOn(el, { find: () => el?.querySelector('.video-player video') || null }), loadBars(props.bars)])
  if (id !== run || !here() || !v) return
  v.pause()
  try { v.currentTime = 0 } catch { /* not ready */ }
  const clock = () => musicClock(props.track)
  stopCue = runClipCue({
    bars: g, clock, accent: (at, o) => music.accent(props.track, at, o),
    hit: props.hit, lead: props.lead, maxWait: props.maxWait, late: props.late, record: rec,
    play: () => {
      if (id !== run || !here()) return
      try { v.currentTime = 0 } catch { /* not seekable yet */ }
      v.play()?.catch?.(() => {})
      stopNudge?.(); stopNudge = nudgeClip(v, { clock, downbeat: rec.downbeat, hit: props.hit, record: rec })
    },
    onDownbeat: () => { rec.clipAtDownbeat = +v.currentTime.toFixed(3); rec.hitLate = +(props.hit - v.currentTime).toFixed(3) },
  })
}
whenEntered(useIsSlideActive(), () => { if (live()) arm() })
onSlideLeave(stop)
onUnmounted(stop)
</script>

<template><span ref="root" class="clip-cue" aria-hidden="true" /></template>
