<script setup>
import { ref, watch, onMounted, onUnmounted, effectScope } from 'vue'
import { onSlideLeave, useIsSlideActive, useSlideContext, useNav } from '@slidev/client'
import { whenEntered, trackPrev } from '../stage/slide-hooks.js'
import { music, afterClips, loadsAhead, soundtrackState, installMusicPress, arrivalOf, applyArrival } from '../stage/soundtrack.js'
import { warmAudio } from '../stage/sound.js'
import { onSoundLevel, musicKeys, installSoundKeys } from '../stage/sound-level.js'
import { slaveRate } from '../stage/recorded.js'

// <StageSoundtrack src="audio/piece.m4a" :level="0.3" start /> on each slide that
// has the music: one piece across them (Innoday's and Užsikrauk karjerai's
// setup/Soundtrack.vue, Oct 2026). Going to a slide without one fades it out.
// Only the audience's window plays it; `+` / `-` scale every level
// (stage/sound-level.js). Fades and accents run on the audio clock
// (stage/soundtrack.js), and a slide's `space.clock: music` keeps the world on it.
//
//   src, level   the piece and its level on this slide (0..1; low under speech). With a drop, the level is the
//                drop's (its file at the peak): another piece playing keeps its own until the duck (rc.10)
//   start        on a forward arrival with nothing playing, `src` from its top
//   resync, tail, tailAt
//                (a finale) while `src` is still before `tailAt` s, cross-fade to
//                `tail` from its top; opened here with nothing playing, `tail`.
//                Two files, not a seek: a server without byte ranges cannot seek
//   clipAt       start `src` when the slide's clip reaches this second (0: on arriving). The track is unlocked
//                inside the press that brings the slide, and by every press while the slide waits on it, so a
//                browser that wants a gesture for sound (Safari) lets it play on the clip's second (rc.7); and
//                by the first press in the audience's window, for a slide brought from the presenter's (rc.8);
//                so is every track (`start`, drop, onClick), or the spare element it is made on after that press
//   onClick      { click, file, level, xfade }: on that click, a cross-fade into `file`
//   keys         `+` / `-` are the music's here, even over a clip
//   drop         { at, file, hit, duck, quiet, out?, fade?, xfade?, clock? } (the recorded or
//                live close): at `duck` s the music falls to `out` (default `quiet`) of its
//                level over `fade` ms; `file` (the track from `hit` s before its peak)
//                starts quiet so its peak lands at `at` s, and on the peak the level opens
//                again, set on the peak file's own clock (an accent: it lands on the music
//                whatever the frames do). `xfade` ms: the file comes in by a cross-fade.
//                The seconds are counted on `clock`: clip (the slide's clip, its rate nudged ±10 %
//                to stay on the music until the peak; the default on a slide with a clip, as the
//                talks had it), music (the audio clock since the slide opened; the default
//                without one), world (the world's time)
const props = defineProps({
  src: { type: String, required: true },
  tail: { type: String, default: '' },
  tailAt: { type: Number, default: 0 },
  level: { type: Number, default: 0.9 },
  start: { type: Boolean, default: false },
  resync: { type: Boolean, default: false },
  keys: { type: Boolean, default: false },
  drop: { type: Object, default: null },
  clipAt: { type: Number, default: null },
  onClick: { type: Object, default: null },
})
const { $renderContext, $page, $clicks } = useSlideContext()
const nav = useNav()
const page = () => $page?.value ?? $page
// the audience's window only: not the presenter, the overview, a preview or print
const live = () => $renderContext?.value === 'slide' && !nav.isPrintMode?.value && !nav.isPresenter?.value
// G.hist.prev: the slide before the current one, kept before any slide's entry runs (trackPrev)
const G = soundtrackState()
if (props.keys) musicKeys(page())
// once a page, for its life (a scope of its own: not stopped with the component that made it)
if (live() && !G.hist) G.hist = effectScope(true).run(() => trackPrev(() => nav.currentSlideNo?.value))
installSoundKeys()

const root = ref(null)
const clipOf = () => root.value?.closest('.slidev-page')?.querySelector('.video-player video') || null
const unlock = () => { const c = warmAudio(); c?.state === 'suspended' && c.resume().catch(() => {}) }

function arrive() {
  unlock()
  music.unhold()   // a pause held on the slide before does not carry on to this one
  const prev = G.hist?.prev ?? null
  // start, resync's tail (opened here: the build onward), or the slide's level; on a drop slide another piece keeps
  // its level until the drop takes it (rc.10: stage/soundtrack.js arrivalOf)
  applyArrival(music, arrivalOf(props, { forward: prev == null || prev < page(), playing: music.live(), current: music.current?.src ?? null, currentTime: music.current?.e?.currentTime ?? 0 }))
}

let cueRaf = 0
function watchCue() {
  cancelAnimationFrame(cueRaf)
  const me = page()
  const tick = () => {
    if (nav.currentSlideNo?.value !== me) return
    const v = clipOf()
    if (v && (v.ended || v.currentTime >= props.clipAt)) {
      if (!(music.live() && music.current === music.track(props.src))) { unlock(); music.begin(props.src, props.level) }
      return
    }
    cueRaf = requestAnimationFrame(tick)
  }
  cueRaf = requestAnimationFrame(tick)
}

// the drop: its seconds read each frame on its clock; the peak's opening is an accent
let dropRaf = 0, dropClip = null, cancelOpen = null
function endDrop() {
  cancelAnimationFrame(dropRaf); dropRaf = 0
  cancelOpen?.(); cancelOpen = null
  if (dropClip) { try { dropClip.playbackRate = 1 } catch { /* gone */ } }
  dropClip = null
}
function startDrop() {
  endDrop()
  // the talks' default: the slide's clip; a live slide (no clip) counts on the audio clock
  const d = props.drop, me = page()
  const mode = d.clock || (clipOf() ? 'clip' : 'music')
  const ac = warmAudio()
  const a0 = ac ? ac.currentTime : performance.now() / 1000
  const world = () => globalThis.__stage?.state?.()?.elapsed
  const w0 = world()
  const V = () => {
    if (mode === 'clip') { dropClip ||= clipOf(); return dropClip && !dropClip.paused ? dropClip.currentTime : null }
    if (mode === 'world') { const w = world(); return w0 != null && w != null ? w - w0 : null }
    return (ac ? ac.currentTime : performance.now() / 1000) - a0
  }
  const peak = music.track(d.file)
  let phase = 0
  const tick = () => {
    if (nav.currentSlideNo?.value !== me) return endDrop()
    const v = V()
    if (v != null) {
      if (phase === 0 && v >= d.duck && v < d.at) { music.fadeTo(props.level * (d.out ?? d.quiet), d.fade ?? 1000); phase = 1 }
      if (phase <= 1 && v >= d.at - d.hit && v < d.at) {
        music.crossfade(d.file, props.level * d.quiet, d.xfade || 0, { out: d.xfade || 250 })
        cancelOpen = music.accent(d.file, d.hit, { level: props.level })
        phase = 2
      }
      if (phase === 2 && mode === 'clip' && dropClip) {
        // the clip where the music is: ahead, it slows; behind, it hurries
        const m = music.musicClock(d.file)
        // (the clip's second v belongs at the peak file's m plus where it started; never a seek: a nudge, as Innoday's)
        if (m != null) dropClip.playbackRate = m >= d.hit ? 1 : slaveRate(v, m + d.at - d.hit, 0, { seekOver: Infinity }).rate
        if (m != null && m >= d.hit) phase = 3
      } else if (phase === 2) phase = 3
    }
    if (phase < 3) dropRaf = requestAnimationFrame(tick)
    else if (dropClip) { try { dropClip.playbackRate = 1 } catch { /* gone */ } dropClip = null }
  }
  dropRaf = requestAnimationFrame(tick)
}

watch(() => $clicks?.value, (c, was) => {
  const o = props.onClick
  if (!o || !live() || nav.currentSlideNo?.value !== page()) return
  if (c >= o.click && (was ?? 0) < o.click) music.crossfade(o.file, o.level ?? props.level, o.xfade ?? 600)
})
whenEntered(useIsSlideActive(), () => {
  if (!live()) return
  if (props.clipAt != null) {
    // (rc.7) inside the press that brought the slide: the track unlocked for the clip's second (Safari wants a gesture
    // for sound; the cue's own start runs on an animation frame, outside it), and at 0 s started here
    unlock(); music.prime(props.src)
    if (music.live() && music.current !== music.track(props.src)) music.fadeTo(0, 1200)
    if (props.clipAt <= 0) { if (!(music.live() && music.current === music.track(props.src))) music.begin(props.src, props.level) }
    else watchCue()
  }
  else arrive()
  if (props.drop) startDrop()
})
// the presenter's pause of this slide's clip (P, a click on it) holds the music; its play lets it
// go on. The clip's own end is not a pause of the presenter's (the music plays over a clip's
// ending), nor is the clip stopping because the slide went (the page is no longer the current one)
// (media events do not bubble, but a capture listener on the slide's page sees them, whenever the
// clip's element is made)
let offHold = null
function holdWithClip() {
  offHold?.(); offHold = null
  const host = root.value?.closest('.slidev-page'), me = page()
  if (!host) return
  const mine = (e) => e.target?.matches?.('.video-player video') && nav.currentSlideNo?.value === me
  const onPause = (e) => { if (mine(e) && !e.target.ended && !document.hidden) music.hold() }
  const onPlay = (e) => { if (mine(e)) music.unhold() }
  host.addEventListener('pause', onPause, true); host.addEventListener('play', onPlay, true)
  offHold = () => { host.removeEventListener('pause', onPause, true); host.removeEventListener('play', onPlay, true) }
}
onSlideLeave(() => { endDrop(); cancelAnimationFrame(cueRaf); music.unhold() })
// a drop's, a click's and a clipAt's files load ahead of their moment while the slide is the current
// one or the next, once no clip is buffering (rc.8: the clip being watched loads first; the review:
// not every slide's at once on mounting). The next slide's clipAt track so loads no later than the
// current clip settles; the press that leaves for it primes it whatever the clips do (onPress).
let offAfter = null
const ahead = () => [props.drop?.file, props.onClick?.file, props.clipAt != null ? props.src : null].filter(Boolean)
const stopAhead = watch(() => nav.currentSlideNo?.value, (n) => {
  offAfter?.(); offAfter = null
  if (live() && loadsAhead(n, page()) && ahead().length) offAfter = afterClips(() => { for (const f of ahead()) music.track(f) })
}, { immediate: true })
onMounted(() => {
  if (!live()) return
  holdWithClip()
  // a clipAt's track: unlocked (Safari: a gesture for sound) by the first press in this window, without
  // loading it, and primed (loaded and unlocked) by the presses on its slide and on the slide before
  if (props.clipAt != null) { if (!G.cues.has(props.src)) G.cues.set(props.src, new Set()); G.cues.get(props.src).add(page()) }
})
onUnmounted(() => { endDrop(); cancelAnimationFrame(cueRaf); offHold?.(); stopAhead(); offAfter?.() })
// a `+` / `-` (here or in the presenter's window): every track at its level times the new one
if (!G.level) G.level = onSoundLevel(() => music.relevel())

// the pages with a live <StageSoundtrack>, counted; leaving them fades the music out
let mine = null
onMounted(() => {
  if (!live()) return
  mine = page(); G.pages.set(mine, (G.pages.get(mine) || 0) + 1)
})
onUnmounted(() => {
  if (mine == null) return
  const c = (G.pages.get(mine) || 1) - 1
  if (c > 0) G.pages.set(mine, c); else G.pages.delete(mine)
})
let stop = null
onMounted(() => {
  if (!live()) return
  // the press that unlocks the music (stage/soundtrack.js installMusicPress): installed at the stage's boot, so a press
  // before any soundtrack mounted counts (rc.9); here for a deck without the stage. Once a window, for its life
  installMusicPress({ nav, live: () => !nav.isPrintMode?.value && !nav.isPresenter?.value })
  if (G.watching) return
  G.watching = true
  // A track held with its clip counts as playing: the slide's leave lets the hold go (and plays it) before or
  // after this watch runs (both are pre-flush watchers, ordered by the component that made them: this one is the
  // first-mounted soundtrack's), so either way the fade is set and it ends paused
  const off = watch(() => nav.currentSlideNo?.value, (n) => {
    const t = music.current
    // a track the browser refused goes too (rc.10 review): its level to 0, so the next press does not start it on a
    // slide without music, and the presenter's line and the audience's hint stop saying it waits
    // (rc.11 review) live: playing, or being loaded again by the music's watch (paused meanwhile: a leave then let it play on)
    if (!G.pages.has(n) && t && (music.live() || music.held === t || t.refused)) music.fade(t, 0, 1500, () => t.e.pause())
  })
  stop = () => { off(); G.watching = false }
})
onUnmounted(() => stop?.())
</script>

<template><span ref="root" class="stage-soundtrack" aria-hidden="true" /></template>
