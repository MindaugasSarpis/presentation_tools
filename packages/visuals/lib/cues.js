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
//   runClipCue({ bars, clock, accent, hit, lead, maxWait, play, onDownbeat, timers, record }) → stop()
//   nudgeClip(video, { clock, downbeat, hit, timers, record }) → stop(): on the clip's first timeupdate past 0.3 s, its
//                                        rate set by cueRate and back to 1 at the downbeat
//   beatTimes(first, beat, gaps)        → [first, first + gaps[0]·beat, …]
//   planBeatCue(g, now, { after, gaps, maxWait, perBar, bar }) → { beats, beat, duckAt, restoreAt } or null
//   runBeatCue({ bars, clock, accent, after, gaps, duck, level, levelNow, setLevel, maxWait, perBar, bar, beat, timers, record }) → stop()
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

// The clip cue, from entry: with a music clock, play() at the planned start on the music (a held or restarted track,
// one whose clock is more than 0.5 s short of the start when the accent comes, is planned again); without one (no press
// yet, muted, no music on the slide), play() `lead` s after entry. onDownbeat(d) on the planned downbeat, for a
// check of where the clip stood. record: { mode, downbeat, start, playAt }.
export function runClipCue({ bars, clock, accent, hit, lead = 0.6, maxWait = 6.6, play, onDownbeat = null, timers = TIMERS, record = {} }) {
  let cancels = [], ts = [], live = true
  const drop = () => { for (const c of cancels) { try { c?.() } catch { /* gone */ } } cancels = []; for (const t of ts) timers.clear(t); ts = [] }
  const go = () => { if (!live) return; record.playAt = clock(); play() }
  const arm = () => {
    drop()
    const plan = planClipCue(bars, clock(), { hit, lead, maxWait })
    if (!plan) { record.mode = 'timers'; record.downbeat = null; record.start = null; ts.push(timers.set(go, lead * 1000)); return }
    record.mode = 'music'; record.downbeat = plan.downbeat; record.start = plan.start
    cancels.push(accent(plan.start, { call: () => {
      if (!live) return
      const c = clock()
      if (c == null || c < plan.start - 0.5) { arm(); return }
      go()
    } }))
    if (onDownbeat) cancels.push(accent(plan.downbeat, { call: () => { if (live) onDownbeat(plan.downbeat) } }))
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
// more than 0.5 s short of it is skipped: a held or restarted track), the bed at `duck` (default DUCK_SHARE of the
// level it comes back to) from a beat before the first to two beats after the last, then back at `level` (default the
// level levelNow() read at entry; with neither, or no setLevel, no duck);
// without one, the same run on timers from entry (`after` s, then the gaps at the bars file's beat, or `bar` s a bar
// when the file gives none), no duck. record: { mode, beats, at: [the music's clock at each beat], duck }.
// The duck and its restore are set by setLevel(level) from accents that only call (`call`, no `level`): the stage's
// music keeps one pending level accent a track, so two level accents armed together would drop the first (the duck),
// and either would drop a <StageSoundtrack>'s own. stop() puts the bed back at `level` if it is still at the duck's.
export function runBeatCue({ bars, clock, accent, after = 4, gaps = [2, 2, 4], duck = null, level = null, levelNow = null, setLevel = null, maxWait = 6.6, perBar = 4, bar = BAR, beat, timers = TIMERS, record = {} }) {
  let cancels = [], ts = [], live = true
  record.at = []
  const fire = (i) => { if (!live) return; record.at.push(clock()); beat?.(i) }
  let restore = null
  const plan = planBeatCue(bars, clock(), { after, gaps, maxWait, perBar, bar })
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
    if (ducks) {
      cancels.push(accent(plan.duckAt, { call: () => { if (live) setLevel(under) } }))
      // on leaving mid-run: back to `level`, unless something else (the next slide's music) has set the bed since
      restore = () => { if (levelNow?.() === under) setLevel(back) }
    }
    plan.beats.forEach((s, i) => cancels.push(accent(s, { call: () => {
      const c = clock()
      if (c == null || c < s - 0.5) return
      fire(i)
    } })))
    if (ducks) cancels.push(accent(plan.restoreAt, { call: () => { if (live) { setLevel(back); restore = null } } }))
    record.duck = ducks ? { at: plan.duckAt, level: under, restoreAt: plan.restoreAt, back } : null
  }
  return () => {
    if (!live) return
    live = false
    for (const c of cancels) { try { c?.() } catch { /* gone */ } }
    for (const t of ts) timers.clear(t)
    cancels = []; ts = []
    try { restore?.() } catch { /* the music's */ }
    restore = null
  }
}
