// What <AtClip>, <ClipLoop> and <EndDrift> wait on: the slide's clip at a second of its own time, at its end, or
// ended. Pure, so node can hold it to account (test/clip-cues.test.mjs, with fake media elements and fake timers).
// Like lib/clip-end.js (<AtClipEnd>) they hear the player's own media events, captured on the slide's page as they
// go down to the <video> (media events do not bubble): one listener set, whenever the player mounts its element.
//
//   slideClipOf(event)                 → the media element the event is from, when it is the slide's clip: a <video>
//                                        (or its <source>) inside the player's root `.video-player`; a <ClipLoop>'s
//                                        own <video> and any other media on the page are not the clip
//   clipSecond(media)                  → the clip's second: Infinity once ended, null before it has a frame
//                                        (readyState < 2: loading, a 404, a file missing from the zip)
//   inWindow(t, at, until?)            → at ≤ t < until (no until: at ≤ t)
//   nextEdge(t, at, until?)            → the next second after t at which inWindow changes, or null
//   watchClipTime(el, { at, until, onChange, find, fallbackAfter, timers }) → off()
//   loopSrc(clipSrc, file)             → the clip's address with its file name changed to `file`
//   watchClipLoop(el, { lead, file, load, start, find, broken, timers, retryMs }) → off()
//   watchClipEnded(el, { ended, find })                  → off()
//   clipOn(el, { find, timeout, timers })                → Promise<the slide's clip, or null>
//   driftHeld({ reduced, stage, loc })                   → whether <EndDrift> holds still: under prefers-reduced-motion
//                                        (`reduced`, or the URL's stage-force=reduced-motion) unless the stage's
//                                        motion is 'floor' (the URL's stage-motion, else the deck's `stage.motion`),
//                                        the rule the stage's own still follows (StageLiving: 'respect' stops it)
//
// watchClipTime: onChange(true/false) as the clip enters and leaves [at, until). It reads the clip on its events
// (timeupdate, seeked, play, pause, ratechange, ended, …) and, while the clip plays, sets one timer for the next edge
// at the clip's rate, so a number lands on its second rather than on the next timeupdate (a browser sends one every
// 15–250 ms); the timer reads the clip again when it fires, and none runs while the clip is paused, waiting for data
// or ended. A paused clip, a seek with [ and ], a late start keep the right state: each is an event. Without `until`
// the content stays once shown, and the watch ends there. With no clip that has a frame, the time since the watch
// began less `fallbackAfter` s (3) stands in for the clip's (the talk's rule: a 404 or a missing file still shows
// the numbers, 3 s late); a clip that gets its frame later takes over on its first event. `find()` is read once, at
// the start, for a clip that loaded before the slide was entered (a clip held on its first frame sends nothing).
import { atClipEnd } from './clip-end.js'

export const TIME_EVENTS = ['loadeddata', 'canplay', 'play', 'playing', 'pause', 'waiting', 'seeking', 'seeked', 'timeupdate', 'ratechange', 'durationchange', 'ended', 'emptied', 'error']
const TIMERS = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (t) => clearTimeout(t),
  now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
}

export function slideClipOf(e) {
  const t = e?.target
  const m = t?.tagName === 'SOURCE' ? t.parentElement : t
  if (!m || !('currentTime' in m)) return null
  if (typeof m.closest === 'function' && !m.closest('.video-player')) return null
  return m
}

export function clipSecond(m) {
  if (!m || !(m.readyState >= 2)) return null
  if (m.ended) return Infinity
  const t = Number(m.currentTime)
  return Number.isFinite(t) ? t : null
}

export const inWindow = (t, at, until = null) => t != null && t >= at && (until == null || t < until)

export function nextEdge(t, at, until = null) {
  if (t < at) return at
  if (until != null && t < until) return until
  return null
}

const fnOf = (v) => (typeof v === 'function' ? v : () => v)
const listen = (el, events, fn) => {
  for (const t of events) el.addEventListener(t, fn, true)
  return () => { for (const t of events) el.removeEventListener(t, fn, true) }
}

export function watchClipTime(el, { at, until = null, onChange, find = null, fallbackAfter = 3, timers = TIMERS } = {}) {
  const atOf = fnOf(at), untilOf = fnOf(until)
  let media = null, shown = null, timer = 0, done = false, unlisten = () => {}
  try { media = find?.() || null } catch { media = null }
  const t0 = timers.now()
  const set = (v) => { if (v !== shown) { shown = v; onChange?.(v) } }
  const clear = () => { if (timer) timers.clear(timer); timer = 0 }
  const off = () => { done = true; clear(); unlisten() }
  function check() {
    clear()
    if (done) return
    const a = Number(atOf()), u = untilOf() == null ? null : Number(untilOf())
    const ct = clipSecond(media)
    const t = ct != null ? ct : (timers.now() - t0) / 1000 - fallbackAfter
    const due = inWindow(t, a, u)
    set(due)
    if (due && u == null) { off(); return }   // shown for good: nothing more to watch
    const edge = nextEdge(t, a, u)
    if (edge == null) return
    if (ct != null) {
      // on the clip: a timer only while it runs (a pause, a stall, a seek or the end each send an event)
      if (media.paused || media.ended || media.seeking || !(media.readyState >= 3)) return
      const rate = media.playbackRate > 0 ? media.playbackRate : 1
      timer = timers.set(check, Math.max(10, ((edge - t) / rate) * 1000 + 5))
    } else {
      timer = timers.set(check, Math.max(10, (edge - t) * 1000 + 5))
    }
  }
  if (el?.addEventListener) unlisten = listen(el, TIME_EVENTS, (e) => { const m = slideClipOf(e); if (m) { media = m; check() } })
  check()
  return off
}

export const loopSrc = (clipSrc, file) => String(clipSrc).replace(/[^/?#]+(?=($|[?#]))/, file)

// <ClipLoop>: load(src) the loop beside the clip as soon as the clip's address is known (whichever copy the player's
// chain settled on), start() it once the clip is within `lead` s of its end or has ended. While the clip plays, one
// timer is set for that edge at the clip's own rate (a timeupdate comes every 15–250 ms, and a lead of 0.12 s would
// often fall between two); it reads the clip again when it fires. start() may return a promise: a refused play() is
// tried again every `retryMs` while the watch stands and the clip is at its end (no more events come once it ended).
// A loop that cannot play (the play's error a NotSupportedError, or `broken()` true: the loop's element has an `error`,
// a file missing from the zip) is not tried again on the timer: the clip holds its last frame. A later event of the
// clip's (a seek back, a new address) tries once more.
export function watchClipLoop(el, { lead = 0.12, file, load, start, find = null, broken = () => false, timers = TIMERS, retryMs = 100 } = {}) {
  const leadOf = fnOf(lead), fileOf = fnOf(file)
  let armed = '', started = false, done = false, timer = 0, clip = null
  const clear = () => { if (timer) timers.clear(timer); timer = 0 }
  const again = (ms) => { clear(); timer = timers.set(() => { timer = 0; check(clip) }, ms) }
  const go = () => {
    started = true
    clear()
    Promise.resolve().then(() => start?.()).catch((err) => {
      started = false
      if (done) return
      let gone = err?.name === 'NotSupportedError'
      try { gone ||= !!broken?.() } catch { /* the element's */ }
      if (!gone) again(retryMs)
    })
  }
  function check(m) {
    if (done || !m) return
    clip = m
    const at = m.currentSrc
    if (at && at !== armed) { armed = at; load?.(loopSrc(at, fileOf())) }
    if (started || !armed) return
    const l = Number(leadOf())
    if (atClipEnd(m, l)) { go(); return }
    clear()
    const d = m.duration
    if (m.paused || m.ended || m.seeking || !(m.readyState >= 3) || !Number.isFinite(d) || d <= 0) return
    const rate = m.playbackRate > 0 ? m.playbackRate : 1
    again(Math.max(10, ((d - l - m.currentTime) / rate) * 1000 + 5))
  }
  const unlisten = el?.addEventListener ? listen(el, TIME_EVENTS, (e) => check(slideClipOf(e))) : () => {}
  try { check(find?.() || null) } catch { /* no page yet */ }
  return () => { done = true; clear(); unlisten() }
}

// <ClipCue>: the slide's clip, at once when `find()` has it, else on its first media event caught on the page, or null
// after `timeout` ms (no clip on the slide)
export function clipOn(el, { find = null, timeout = 8000, timers = TIMERS } = {}) {
  return new Promise((resolve) => {
    let m = null
    try { m = find?.() || null } catch { m = null }
    if (m || !el?.addEventListener) return resolve(m)
    let timer = 0
    const done = (v) => { timers.clear(timer); unlisten(); resolve(v) }
    const unlisten = listen(el, ['loadstart', 'loadedmetadata', ...TIME_EVENTS], (e) => { const c = slideClipOf(e); if (c) done(c) })
    timer = timers.set(() => done(null), timeout)
  })
}

// <EndDrift>: ended() once, when the slide's clip has ended (its `ended` event, or ended already at the start)
export function watchClipEnded(el, { ended, find = null } = {}) {
  let done = false
  const fire = () => { if (!done) { done = true; unlisten(); ended?.() } }
  const unlisten = el?.addEventListener ? listen(el, ['ended'], (e) => { if (slideClipOf(e)?.ended) fire() }) : () => {}
  try { if (find?.()?.ended) fire() } catch { /* no page yet */ }
  return () => { done = true; unlisten() }
}

// <EndDrift>'s keyframes: a zoom towards the origin (1 → zoom, easing out) and a turn to and fro about the upright
// axis (sway degrees each way, one to and fro every `period` s, coming in over the first 6 s), one key every 2 s
export function driftHeld({ reduced = false, stage = null, loc = globalThis.location } = {}) {
  // the URL as the stage reads it (stage/diagnose.js stageOverrides): the query, and a query after the hash
  let q
  try { q = new URLSearchParams([loc?.search || '', (loc?.hash || '').split('?').slice(1).join('?')].map((x) => x.replace(/^\?/, '')).filter(Boolean).join('&')) } catch { q = new URLSearchParams() }
  const forced = (q.get('stage-force') || '').trim().toLowerCase() === 'reduced-motion'
  if (!reduced && !forced) return false
  const m = (q.get('stage-motion') || '').trim().toLowerCase()
  const motion = m === 'floor' || m === 'respect' ? m : (stage?.motion === 'floor' ? 'floor' : 'respect')
  return motion !== 'floor'
}

export function driftFrames({ seconds = 90, zoom = 1.12, sway = 2.5, period = 24 } = {}) {
  const n = Math.max(1, Math.round(seconds / 2)), out = []
  for (let i = 0; i <= n; i++) {
    const k = i / n, t = k * seconds
    const z = 1 + (zoom - 1) * (1 - Math.pow(1 - k, 1.6))
    const a = sway * Math.sin((2 * Math.PI * t) / period) * Math.min(1, t / 6)
    out.push({ transform: `perspective(1800px) rotateY(${a.toFixed(3)}deg) scale(${z.toFixed(4)})` })
  }
  return out
}
