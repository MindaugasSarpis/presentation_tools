// The music cues' schedules: <ClipCue> (the slide's clip starts so that its own hit lands on a downbeat of the playing
// music) and <BeatCue> (a sound on a run of beats after entry, the bed ducked under them). Pure, with the music, the
// timers and the clip handed in, so node can hold them to account (test/clip-cues.test.mjs).
// From MasterTalk's setup/ClipCue.vue and setup/HeartCue.vue (talks/2026_00_00_MasterTalk, Act 4, 4 Dec 2026), which
// were built on its setup/CrossingCue.vue. What changed: the track, the bars file and the sound are the deck's to
// name (the talk's defaults were its own bed); the clip's rate is set on its first `timeupdate` past 0.3 s instead of a
// per-frame sample; the debug globals (window.__mtClip, window.__mtHeart) are one record, window.__visualsCues[name].
// Every time is set on the audio clock (music.accent), never on the world's or on frames. None of this moves the
// deck or changes its clicks: a cue plays a clip or a sound, no more.
//
//   cueRate(musicLeft, clipLeft, limit = 0.06) → the clip's rate so that clipLeft s of clip take musicLeft s, within
//                                        ±limit (pitch kept), or null when either is 1 s away or less
//   planClipCue(g, now, { hit, lead, maxWait }) → { downbeat, index, start } in music seconds (start = downbeat − hit,
//                                        the downbeat the first heard one at least hit + lead s ahead), or null
//                                        without a music clock (now == null) or a downbeat
//   runClipCue({ bars, clock, accent, hit, lead, maxWait, late, play, onDownbeat, timers, record }) → stop()
//   nudgeClip(video, { clock, downbeat, hit, timers, record }) → stop(): on the clip's first timeupdate past 0.3 s, its
//                                        rate set by cueRate and back to 1 at the downbeat
//   beatTimes(first, beat, gaps)        → [first, first + gaps[0]·beat, …]
//   planBeatCue(g, now, { after, gaps, maxWait, perBar, bar }) → { beats, beat, duckAt, restoreAt } or null
//   runBeatCue({ bars, clock, accent, after, gaps, duck, level, levelNow, setLevel, maxWait, perBar, bar, late, beat, timers, record }) → stop()
//   cueRecord(name, rec)                → rec, kept as window.__visualsCues[name] (the last run of each named cue)
import { nextDownbeat, barOf } from './bars.js'

export const RATE_LIMIT = 0.06
export const BAR = 2   // s a bar when a bars file gives none (120 beats a minute in 4/4); MasterTalk's bed: 3.0005
export const DUCK_SHARE = 0.6   // <BeatCue> without a `duck`: the bed under the beats at this share of its level
const TIMERS = { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t) }

export function cueRate(musicLeft, clipLeft, limit = RATE_LIMIT) {
  if (!(musicLeft > 1) || !(clipLeft > 1)) return null
  return Math.max(1 - limit, Math.min(1 + limit, clipLeft / musicLeft))
}

export function planClipCue(g, now, { hit, lead = 0.6, maxWait = 6.6 } = {}) {
  if (now == null || !Number.isFinite(hit)) return null
  const pick = nextDownbeat(g, now + hit + lead, { lead: 0, maxWait })
  return pick ? { downbeat: pick[0], index: pick[1], start: pick[0] - hit } : null
}

export function cueRecord(name, rec) {
  if (typeof globalThis !== 'undefined') (globalThis.__visualsCues ??= {})[name] = rec
  return rec
}

// The clip cue, from entry: with a music clock, play() at the planned start on the music (an accent that comes with the
// clock more than 0.5 s short of the start is planned again; the stage's music.accent calls back only once the clock
// has reached `at`, so there this branch is not reached, and a restarted or crossfaded-away track is caught by the
// watchdog below); without one (no press yet, muted, no music on the slide), play() `lead` s after entry. onDownbeat(d) on the planned downbeat, for a
// check of where the clip stood. The watchdog (as lib/collision-cue.js): beside the accent, a timer for the wall time
// the music should reach the start at, `late` s on. A start the music has not brought by then (paused, stalled, ended,
// stopped by the venue's machine: the stage's accent waits for a held track) plays then, without the music: the
// accents are let go, record.mode becomes 'timers' and record.fellBack is { clock, downbeat } (the planned downbeat;
// record.downbeat is null, so no rate nudge aims at it). record: { mode, downbeat, start, playAt, fellBack }.
export function runClipCue({ bars, clock, accent, hit, lead = 0.6, maxWait = 6.6, late = 0.5, play, onDownbeat = null, timers = TIMERS, record = {} }) {
  let cancels = [], ts = [], live = true, played = false
  const drop = () => { for (const c of cancels) { try { c?.() } catch { /* gone */ } } cancels = []; for (const t of ts) timers.clear(t); ts = [] }
  const go = () => { if (!live || played) return; played = true; record.playAt = clock(); play() }
  const arm = () => {
    drop()
    const c0 = clock()
    const plan = planClipCue(bars, c0, { hit, lead, maxWait })
    if (!plan) { record.mode = 'timers'; record.downbeat = null; record.start = null; ts.push(timers.set(go, lead * 1000)); return }
    record.mode = 'music'; record.downbeat = plan.downbeat; record.start = plan.start
    cancels.push(accent(plan.start, { call: () => {
      if (!live) return
      const c = clock()
      if (c == null || c < plan.start - 0.5) { arm(); return }
      go()
    } }))
    if (onDownbeat) cancels.push(accent(plan.downbeat, { call: () => { if (live) onDownbeat(plan.downbeat) } }))
    // the watchdog: the music should have reached the start by now
    ts.push(timers.set(() => {
      if (!live || played) return
      drop()
      record.mode = 'timers'; record.fellBack = { clock: clock(), downbeat: plan.downbeat }; record.downbeat = null
      go()
    }, Math.max(0, plan.start - c0) * 1000 + late * 1000))
  }
  arm()
  return () => { live = false; drop() }
}

export function nudgeClip(video, { clock, downbeat, hit, timers = TIMERS, record = {} } = {}) {
  if (!video?.addEventListener) return () => {}
  let back = 0, set = false
  const reset = () => { if (back) timers.clear(back); back = 0; if (set) { try { video.playbackRate = 1 } catch { /* gone */ } set = false } }
  const on = () => {
    if (!(video.currentTime > 0.3)) return
    video.removeEventListener('timeupdate', on)
    const c = clock()
    if (c == null) return
    record.offset = +(c - video.currentTime).toFixed(3)   // music minus clip time: the hit is at offset + hit before the nudge
    if (downbeat == null) return
    const left = downbeat - c
    const r = cueRate(left, hit - video.currentTime)
    if (r == null) return
    try { video.preservesPitch = true } catch { /* not settable */ }
    video.playbackRate = r; set = true; record.rate = +r.toFixed(4)
    back = timers.set(() => { back = 0; reset() }, left * 1000)
  }
  video.addEventListener('timeupdate', on)
  return () => { video.removeEventListener('timeupdate', on); reset() }
}

export function beatTimes(first, beat, gaps = []) {
  const out = [first]
  for (const k of gaps) out.push(out[out.length - 1] + Number(k) * beat)
  return out
}

export function planBeatCue(g, now, { after = 4, gaps = [2, 2, 4], maxWait = 6.6, perBar = 4, bar = BAR } = {}) {
  if (now == null) return null
  const pick = nextDownbeat(g, now + after, { lead: 0, maxWait })
  if (!pick) return null
  const beat = barOf(g, bar) / perBar
  const beats = beatTimes(pick[0], beat, gaps).map((s) => +s.toFixed(3))
  return { beats, beat, duckAt: beats[0] - beat, restoreAt: beats[beats.length - 1] + 2 * beat }
}

// The beat cue, from entry: with a music clock, beat(i) on each planned beat (one whose accent comes with the clock
// more than 0.5 s short of it is skipped; the stage's music.accent calls back only once the clock has reached it, so
// there a held, restarted or crossfaded-away track is caught by the watchdog below), the bed at `duck` (default DUCK_SHARE of the
// level it comes back to) from a beat before the first to two beats after the last, then back at `level` (default the
// level levelNow() read at entry; with neither, or no setLevel, no duck);
// without one, the same run on timers from entry (`after` s, then the gaps at the bars file's beat, or `bar` s a bar
// when the file gives none), no duck. record: { mode, beats, at: [the music's clock at each beat], duck, fellBack }.
// The duck and its restore are set by setLevel(level) from accents that only call (`call`, no `level`): the stage's
// music keeps one pending level accent a track, so two level accents armed together would drop the first (the duck),
// and either would drop a <StageSoundtrack>'s own. stop() puts the bed back at `level` if it is still at the duck's.
// The watchdog (as <ClipCue>'s and lib/collision-cue.js's): each step (the duck, each beat, the restore) also has a
// timer for the wall time the music should reach it at, `late` s on. A step the music has not brought by then (the
// music paused, stalled or stopped after the plan) runs at once and the rest follow on timers at their distances from
// it, so the beats still sound and the bed still comes back; record.mode becomes 'timers' and record.fellBack is
// { step ('duck', 'beat 0', …, 'restore'), clock }.
export function runBeatCue({ bars, clock, accent, after = 4, gaps = [2, 2, 4], duck = null, level = null, levelNow = null, setLevel = null, maxWait = 6.6, perBar = 4, bar = BAR, late = 0.5, beat, timers = TIMERS, record = {} }) {
  let cancels = [], ts = [], live = true
  record.at = []
  const fire = (i) => { if (!live) return; record.at.push(clock()); beat?.(i) }
  const drop = () => { for (const c of cancels) { try { c?.() } catch { /* gone */ } } cancels = []; for (const t of ts) timers.clear(t); ts = [] }
  let restore = null
  const c0 = clock()
  const plan = planBeatCue(bars, c0, { after, gaps, maxWait, perBar, bar })
  if (!plan) {
    record.mode = 'timers'
    record.duck = null
    const len = barOf(bars, bar) / perBar
    record.beats = beatTimes(after, len, gaps).map((s) => +s.toFixed(3))
    record.beats.forEach((s, i) => ts.push(timers.set(() => fire(i), s * 1000)))
  } else {
    record.mode = 'music'
    record.beats = plan.beats
    const back = level ?? levelNow?.() ?? null
    const under = duck ?? (back != null ? +(back * DUCK_SHARE).toFixed(3) : null)
    const ducks = under != null && back != null && typeof setLevel === 'function'
    // the steps in music seconds; a beat's accent checks the clock first (a skipped beat counts as done)
    const steps = []
    if (ducks) {
      steps.push({ name: 'duck', at: plan.duckAt, fn: () => setLevel(under) })
      // on leaving mid-run: back to `level`, unless something else (the next slide's music) has set the bed since
      restore = () => { if (levelNow?.() === under) setLevel(back) }
    }
    plan.beats.forEach((s, i) => steps.push({ name: `beat ${i}`, at: s, beat: true, fn: () => fire(i) }))
    if (ducks) steps.push({ name: 'restore', at: plan.restoreAt, fn: () => { setLevel(back); restore = null } })
    const runStep = (st) => { if (!live || st.done) return; st.done = true; st.fn() }
    // every step not yet run goes on timers, counted from `from` (music s): the one that fell back runs at once
    const onTimers = (from) => {
      drop()
      record.mode = 'timers'
      for (const st of steps) if (!st.done) ts.push(timers.set(() => runStep(st), Math.max(0, (st.at - from) * 1000)))
    }
    for (const st of steps) {
      cancels.push(accent(st.at, { call: () => {
        if (!live || st.done) return
        if (st.beat) { const c = clock(); if (c == null || c < st.at - 0.5) { st.done = true; return } }
        runStep(st)
      } }))
      // the watchdog: the music should have brought this step by now
      ts.push(timers.set(() => {
        if (!live || st.done) return
        record.fellBack = { step: st.name, clock: clock() }
        onTimers(st.at)
      }, Math.max(0, st.at - c0) * 1000 + late * 1000))
    }
    record.duck = ducks ? { at: plan.duckAt, level: under, restoreAt: plan.restoreAt, back } : null
  }
  return () => {
    if (!live) return
    live = false
    drop()
    try { restore?.() } catch { /* the music's */ }
    restore = null
  }
}
