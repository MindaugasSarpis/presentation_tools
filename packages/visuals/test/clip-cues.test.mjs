// The clip-time and music-time cues harvested from MasterTalk (talks/2026_00_00_MasterTalk/setup, Dec 2026):
// <AtClip>, <ClipLoop>, <EndDrift> (lib/clip-time.js), <ClipCue>, <BeatCue> (lib/cues.js on lib/bars.js) and the
// voices of kit/sfx.js. Fake media elements, fake timers and a fake AudioContext; the .vue files are held to the
// logic by their source. None of these may move the deck or change its clicks.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { slideClipOf, clipSecond, inWindow, nextEdge, watchClipTime, loopSrc, watchClipLoop, watchClipEnded, clipOn, driftFrames, driftHeld } from '../lib/clip-time.js'
import { browserChecks } from '../lib/core/mount.js'
import { loadBars, heard, nextDownbeat, barOf } from '../lib/bars.js'
import { cueRate, planClipCue, runClipCue, nudgeClip, beatTimes, planBeatCue, runBeatCue, cueRecord, RATE_LIMIT } from '../lib/cues.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(ROOT, p), 'utf8')
const code = (src) => src.replace(/^\s*\/\/.*$/gm, '')   // the source without its comment lines (the headers name the talk's globals)

// ---- fakes -----------------------------------------------------------------------------------------------------
function fakeTimers() {
  let now = 0, id = 0
  const due = new Map()
  return {
    now: () => now,
    set: (fn, ms) => { due.set(++id, { fn, at: now + ms }); return id },
    clear: (t) => due.delete(t),
    get pending() { return [...due.values()].map((d) => d.at).sort((a, b) => a - b) },
    // run the clock on to `to` ms, firing what falls due on the way, in order
    run(to) {
      for (;;) {
        const next = [...due.entries()].sort((a, b) => a[1].at - b[1].at)[0]
        if (!next || next[1].at > to) break
        due.delete(next[0]); now = next[1].at; next[1].fn()
      }
      now = to
    },
  }
}
// a page that hears its media's events as capture listeners do
function fakePage() {
  const ls = new Map()
  return {
    addEventListener(t, fn, capture) { assert.equal(capture, true, 'captured on the way down'); (ls.get(t) ?? ls.set(t, new Set()).get(t)).add(fn) },
    removeEventListener(t, fn) { ls.get(t)?.delete(fn) },
    send(t, target) { for (const fn of [...(ls.get(t) || [])]) fn({ type: t, target }) },
    get listening() { return [...ls.values()].reduce((n, s) => n + s.size, 0) },
  }
}
// the slide's clip: in the player's root unless `inPlayer` is false
function fakeClip({ duration = 60, inPlayer = true, src = 'https://x/rel/clip.mp4' } = {}) {
  return {
    currentTime: 0, duration, ended: false, paused: true, seeking: false, readyState: 4, playbackRate: 1, currentSrc: src,
    closest: (sel) => (sel === '.video-player' && inPlayer ? {} : null),
  }
}

// ---- AtClip ----------------------------------------------------------------------------------------------------
test('clip time: the window, its edges, a clip with no frame, and only the slide\'s clip counts', () => {
  assert.equal(inWindow(5, 5, 8), true); assert.equal(inWindow(8, 5, 8), false); assert.equal(inWindow(4.99, 5), false)
  assert.equal(inWindow(Infinity, 5), true, 'ended: past every `at`'); assert.equal(inWindow(Infinity, 5, 8), false)
  assert.equal(inWindow(null, 0), false)
  assert.equal(nextEdge(2, 5, 8), 5); assert.equal(nextEdge(6, 5, 8), 8); assert.equal(nextEdge(9, 5, 8), null); assert.equal(nextEdge(6, 5), null)
  const c = fakeClip(); c.currentTime = 3
  assert.equal(clipSecond(c), 3)
  assert.equal(clipSecond({ ...c, readyState: 1 }), null, 'no frame yet: no clip time')
  assert.equal(clipSecond({ ...c, ended: true }), Infinity)
  assert.equal(slideClipOf({ target: c }), c)
  assert.equal(slideClipOf({ target: { tagName: 'SOURCE', parentElement: c } }), c, 'a <source>\'s event is its clip\'s')
  assert.equal(slideClipOf({ target: fakeClip({ inPlayer: false }) }), null, 'a <ClipLoop>\'s own <video> is not the clip')
  assert.equal(slideClipOf({ target: { tagName: 'DIV' } }), null)
})

test('AtClip: shown from `at` to `until` on the clip\'s own time, landing on its second by a timer at the clip\'s rate', () => {
  const tm = fakeTimers(), page = fakePage(), clip = fakeClip()
  const seen = []
  const off = watchClipTime(page, { at: 5, until: 8, onChange: (v) => seen.push([tm.now(), v]), timers: tm })
  assert.deepEqual(seen, [[0, false]])
  // the clip plays from 0: one timer to 5 s, not a poll
  clip.paused = false; page.send('playing', clip)
  assert.deepEqual(tm.pending, [5005])
  clip.currentTime = 5.001; tm.run(5005)
  assert.deepEqual(seen.at(-1), [5005, true])
  assert.deepEqual(tm.pending, [5005 + 2999 + 5], 'the next edge: until')
  // a faster clip: the edge comes sooner
  clip.currentTime = 6; clip.playbackRate = 2; page.send('ratechange', clip)
  assert.deepEqual(tm.pending, [5005 + 1005])
  // paused (P): no timer at all; the window holds
  clip.paused = true; page.send('pause', clip)
  assert.deepEqual(tm.pending, [])
  // a seek back with [ before `at`: hidden again; forward past `until`: hidden
  clip.currentTime = 2; page.send('seeked', clip)
  assert.equal(seen.at(-1)[1], false)
  clip.currentTime = 6.5; page.send('seeked', clip); assert.equal(seen.at(-1)[1], true)
  clip.currentTime = 9; page.send('timeupdate', clip); assert.equal(seen.at(-1)[1], false)
  // ended: a window with `until` is over
  clip.currentTime = 6; page.send('timeupdate', clip); assert.equal(seen.at(-1)[1], true)
  clip.ended = true; page.send('ended', clip); assert.equal(seen.at(-1)[1], false)
  // the slide left: nothing listens, nothing waits
  off(); assert.equal(page.listening, 0); assert.deepEqual(tm.pending, [])
  // another media element on the page is not the clip
  const other = fakeClip({ inPlayer: false }); other.currentTime = 6
  const seen2 = []
  const off2 = watchClipTime(page, { at: 5, until: 8, onChange: (v) => seen2.push(v), timers: tm })
  page.send('timeupdate', other); assert.deepEqual(seen2, [false])
  off2()
})

test('AtClip: without `until` it stays once shown, a re-entry waits again, a late clip and the no-clip clock', () => {
  const tm = fakeTimers(), page = fakePage(), clip = fakeClip()
  let shown = null
  const enter = (o = {}) => { shown = null; return watchClipTime(page, { at: 2, onChange: (v) => { shown = v }, timers: tm, ...o }) }
  // the clip already loaded and held on its first frame before entry (a cued clip sends nothing): read once at the start
  let off = enter({ find: () => clip })
  assert.equal(shown, false)
  assert.deepEqual(tm.pending, [], 'held on its first frame: nothing to time')
  clip.paused = false; clip.currentTime = 2.2; page.send('timeupdate', clip)
  assert.equal(shown, true)
  assert.equal(page.listening, 0, 'shown for good: the watch ends')
  clip.currentTime = 0.5; page.send('seeked', clip); assert.equal(shown, true, 'stays')
  off()
  // entered again: waits again
  clip.currentTime = 0; clip.paused = true
  off = enter(); assert.equal(shown, false); off()
  // no clip with a frame (a 404, missing from the zip): the time since entry less 3 s stands in
  const t0 = tm.now()
  off = enter()
  assert.deepEqual(tm.pending, [t0 + 5005], 'at 2 s of a clock that starts 3 s late')
  tm.run(t0 + 5004); assert.equal(shown, false)
  tm.run(t0 + 5005); assert.equal(shown, true)
  off()
  // a clip that gets its frame late takes over on its first event
  const late = fakeClip(); late.readyState = 0
  const t1 = tm.now()
  off = enter({ find: () => late })
  late.readyState = 4; late.currentTime = 0.4; late.paused = false; page.send('loadeddata', late)
  assert.deepEqual(tm.pending, [t1 + 1605], 'on the clip now: 1.6 s to go')
  off()
})

test('AtClip.vue: on the player\'s events, no frame loop, the talk\'s print and preview rules', () => {
  const src = read('components/AtClip.vue')
  assert.doesNotMatch(code(src), /requestAnimationFrame|setInterval/)
  assert.match(src, /at: \{ type: Number, required: true \}/)
  assert.match(src, /until: \{ type: Number, default: null \}/)
  assert.match(src, /still: \{ type: Boolean, default: false \}/)
  assert.match(src, /if \(!live\.value\) \{ on\.value = props\.until == null \|\| props\.still; return \}/)
  assert.match(src, /\['slide', 'presenter'\]\.includes\(\$renderContext\?\.value\) && !isPrintMode\?\.value/)
  assert.match(src, /watchClipTime\(page, \{\n\s+at: \(\) => props\.at, until: \(\) => props\.until, onChange: show,/)
  assert.match(src, /class="at-clip" :class="\{ out \}"><slot v-if="on" \/>/)
})

// ---- ClipLoop and EndDrift -------------------------------------------------------------------------------------
test('ClipLoop: the loop beside the clip, loaded as its address is known, started at the clip\'s end; a refused play tries again', async () => {
  assert.equal(loopSrc('https://github.com/o/r/releases/download/videos/finale.mp4', 'finale_loop.mp4'), 'https://github.com/o/r/releases/download/videos/finale_loop.mp4')
  assert.equal(loopSrc('/videos/finale.mp4?v=2#t', 'loop.mp4'), '/videos/loop.mp4?v=2#t')
  assert.equal(loopSrc('./videos/finale.mp4', 'loop.mp4'), './videos/loop.mp4')
  const page = fakePage(), clip = fakeClip({ duration: 20, src: '/videos/finale.mp4' })
  const loads = [], starts = []
  let refuse = true
  const tm = fakeTimers()
  const off = watchClipLoop(page, { lead: 0.12, file: 'finale_loop.mp4', load: (u) => loads.push(u), start: () => { starts.push(clip.currentTime); return refuse ? Promise.reject(new Error('NotAllowed')) : Promise.resolve() }, timers: tm })
  page.send('loadedmetadata', clip); page.send('timeupdate', clip)
  assert.deepEqual(loads, ['/videos/finale_loop.mp4'], 'once an address')
  clip.currentTime = 19.85; page.send('timeupdate', clip); assert.deepEqual(starts, [])
  clip.currentTime = 19.9; page.send('timeupdate', clip)
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(starts, [19.9])
  refuse = false
  clip.ended = true; page.send('ended', clip)
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(starts.length, 2, 'refused: the next event tried again')
  page.send('timeupdate', clip)
  await new Promise((r) => setTimeout(r, 0))
  assert.equal(starts.length, 2, 'started: once')
  // the loop's own <video> (in .clip-loop, not the player) is not heard
  const own = fakeClip({ inPlayer: false, src: '/videos/finale_loop.mp4' }); page.send('loadedmetadata', own)
  assert.equal(loads.length, 1)
  off(); assert.equal(page.listening, 0)
  const src = read('components/ClipLoop.vue')
  assert.doesNotMatch(code(src), /setInterval|requestAnimationFrame/)
  assert.match(src, /src: \{ type: String, required: true \}/)
  assert.match(src, /lead: \{ type: Number, default: 0\.12 \}/)
})

test('EndDrift: on the clip\'s own ended, once; the keyframes zoom in and sway', async () => {
  const page = fakePage(), clip = fakeClip()
  let n = 0
  const off = watchClipEnded(page, { ended: () => n++ })
  page.send('ended', fakeClip({ inPlayer: false })); assert.equal(n, 0)
  page.send('ended', clip); assert.equal(n, 0, 'an ended that the clip does not say')
  clip.ended = true; page.send('ended', clip); page.send('ended', clip)
  assert.equal(n, 1); assert.equal(page.listening, 0)
  off()
  let m = 0
  watchClipEnded(fakePage(), { ended: () => m++, find: () => ({ ended: true }) })
  assert.equal(m, 1, 'ended already, given by find()')
  const kf = driftFrames({ seconds: 90, zoom: 1.14, sway: 2.6, period: 24 })
  assert.equal(kf.length, 46)
  assert.equal(kf[0].transform, 'perspective(1800px) rotateY(0.000deg) scale(1.0000)')
  assert.match(kf.at(-1).transform, /scale\(1\.1400\)$/)
  const angles = kf.map((k) => Number(/rotateY\((-?[\d.]+)deg/.exec(k.transform)[1]))
  assert.ok(Math.max(...angles) <= 2.6 && Math.min(...angles) >= -2.6 && Math.max(...angles) > 2)
  const src = read('components/EndDrift.vue')
  assert.doesNotMatch(code(src), /setInterval|requestAnimationFrame/)
  assert.match(src, /layers: \{ type: String, default: '\.clip-loop, \.at-clip-end' \}/)
  // clipOn: the clip at once, or on its first event, or null after the wait
  const tm = fakeTimers(), p2 = fakePage()
  assert.equal(await clipOn(p2, { find: () => clip, timers: tm }), clip)
  const waiting = clipOn(p2, { timers: tm })
  p2.send('loadstart', clip)
  assert.equal(await waiting, clip); assert.equal(p2.listening, 0)
  const none = clipOn(p2, { timers: tm, timeout: 8000 }); tm.run(tm.now() + 8000)
  assert.equal(await none, null)
})

// ---- bars ------------------------------------------------------------------------------------------------------
const G = { downbeats: [0, 3, 6, 9, 12, 15, 18, 21, 24], heard: [[11, 19]], bar: 3 }

test('bars: the next downbeat the music marks, or the grid\'s past maxWait', async () => {
  assert.equal(heard(G, 12), true); assert.equal(heard(G, 9), false)
  assert.deepEqual(nextDownbeat(G, 7, { lead: 0, maxWait: 6.6 }), [12, 4], 'heard, 5 s away')
  assert.deepEqual(nextDownbeat(G, 4, { lead: 0, maxWait: 6.6 }), [6, 2], 'the heard one is 8 s away: the grid\'s next')
  assert.deepEqual(nextDownbeat(G, 20, { lead: 0, maxWait: 6.6 }), [21, 7], 'none heard ahead: the grid\'s')
  assert.deepEqual(nextDownbeat(G, 11.8, { lead: 0.3, maxWait: 6.6 }), [15, 5], '`lead` s at least')
  assert.equal(nextDownbeat(G, 30), null)
  assert.equal(barOf(G), 3)
  assert.equal(barOf({ downbeats: [0, 2.5, 5, 7.5] }), 2.5, 'from the downbeats')
  assert.equal(barOf({}), 2)
  const asked = []
  const g = await loadBars('audio/bed.bars.json', { base: '/deck/', fetch: async (u) => { asked.push(u); return { ok: true, json: async () => G } } })
  assert.deepEqual(g, G); assert.deepEqual(asked, ['/deck/audio/bed.bars.json'])
  await loadBars('audio/bed.bars.json', { base: '/deck/', fetch: async () => { throw new Error('twice') } })
  assert.equal(asked.length, 1, 'one fetch a URL')
  assert.deepEqual(await loadBars('missing.json', { fetch: async () => ({ ok: false }) }), { downbeats: [], heard: [], bar: null })
  assert.deepEqual(await loadBars('broken.json', { fetch: async () => { throw new Error('offline') } }), { downbeats: [], heard: [], bar: null })
})

// ---- ClipCue ---------------------------------------------------------------------------------------------------
// the music as the cues see it: a clock and accents that fire when the clock passes them
function fakeMusic(start = 0) {
  const m = { t: start, accents: [] }
  m.clock = () => m.t
  m.accent = (at, o) => { const a = { at, ...o, live: true }; m.accents.push(a); return () => { a.live = false } }
  m.to = (t) => { m.t = t; for (const a of m.accents.filter((x) => x.live && !x.done && x.at <= t)) { a.done = true; a.call?.() } }
  return m
}

test('ClipCue: the clip starts `hit` s before the downbeat, so its hit lands on it; the rate nudge stays within ±6 %', () => {
  assert.equal(RATE_LIMIT, 0.06)
  assert.equal(cueRate(10, 10), 1)
  assert.equal(cueRate(10, 10.3), 1.03)
  assert.equal(cueRate(10, 20), 1.06); assert.equal(cueRate(10, 5), 0.94)
  assert.equal(cueRate(1, 5), null, 'the downbeat a second away or less: no nudge'); assert.equal(cueRate(5, 0.8), null)
  const hit = 10.65
  const plan = planClipCue(G, 1, { hit, lead: 0.6, maxWait: 6.6 })
  assert.equal(plan.downbeat, 15, 'the first heard downbeat at least hit + lead ahead (12.25 → 15)')
  assert.equal(plan.start + hit, plan.downbeat)
  assert.equal(planClipCue(G, null, { hit }), null, 'no music clock: no plan')
  // the run: play() when the music reaches the start; the downbeat noted
  const mu = fakeMusic(1), tm = fakeTimers(), rec = {}
  let played = 0, downbeat = null
  const stop = runClipCue({ bars: G, clock: mu.clock, accent: mu.accent, hit, lead: 0.6, maxWait: 6.6, play: () => played++, onDownbeat: (d) => { downbeat = d }, timers: tm, record: rec })
  assert.equal(rec.mode, 'music'); assert.equal(rec.downbeat, 15)
  mu.to(4.34); assert.equal(played, 0)
  mu.to(4.36); assert.equal(played, 1); assert.equal(rec.playAt, 4.36)
  mu.to(15); assert.equal(downbeat, 15)
  stop()
  // a track restarted under it (the clock far short of the start when the accent comes): planned again
  const m2 = fakeMusic(1), r2 = {}
  let p2 = 0
  runClipCue({ bars: G, clock: m2.clock, accent: m2.accent, hit, play: () => p2++, timers: tm, record: r2 })
  const first = m2.accents.find((a) => a.live)
  m2.t = 0.2; first.call()
  assert.equal(p2, 0); assert.equal(first.live, false, 'the old accent let go')
  assert.equal(r2.downbeat, 12, 'planned again from 0.2 s')
})

test('ClipCue: no music, the clip plays `lead` s after entry; leaving cancels what is to come', () => {
  const tm = fakeTimers(), rec = {}
  let played = 0
  const stop = runClipCue({ bars: G, clock: () => null, accent: () => assert.fail('no accent without music'), hit: 10.65, lead: 0.6, play: () => played++, timers: tm, record: rec })
  assert.equal(rec.mode, 'timers'); assert.deepEqual(tm.pending, [600])
  tm.run(600); assert.equal(played, 1)
  stop()
  // left before the start: nothing plays, no accent stays
  const mu = fakeMusic(1), t2 = fakeTimers()
  let p = 0
  const stop2 = runClipCue({ bars: G, clock: mu.clock, accent: mu.accent, hit: 10.65, play: () => p++, onDownbeat: () => p++, timers: t2 })
  stop2()
  assert.ok(mu.accents.every((a) => !a.live)); mu.to(30); assert.equal(p, 0)
  const s3 = runClipCue({ bars: G, clock: () => null, accent: mu.accent, hit: 1, lead: 0.6, play: () => p++, timers: t2 })
  s3(); t2.run(1000); assert.equal(p, 0, 'the timer path cancelled too')
})

test('ClipCue: the nudge on the clip\'s first timeupdate past 0.3 s, back to 1 at the downbeat', () => {
  const tm = fakeTimers(), ls = new Map()
  const v = { currentTime: 0, playbackRate: 1, addEventListener: (t, fn) => ls.set(t, fn), removeEventListener: (t) => ls.delete(t) }
  const rec = {}
  let c = 4.5
  const stop = nudgeClip(v, { clock: () => c, downbeat: 15, hit: 10.65, timers: tm, record: rec })
  v.currentTime = 0.2; ls.get('timeupdate')(); assert.equal(v.playbackRate, 1, 'not yet running')
  v.currentTime = 0.4; c = 4.5; ls.get('timeupdate')()
  // 10.25 s of clip in 10.5 s of music: 0.976
  assert.equal(rec.rate, +(10.25 / 10.5).toFixed(4)); assert.equal(v.preservesPitch, true)
  assert.equal(rec.offset, 4.1)
  assert.equal(ls.has('timeupdate'), false, 'once')
  assert.deepEqual(tm.pending, [10500])
  tm.run(10500); assert.equal(v.playbackRate, 1)
  stop()
  // left mid-nudge: the rate back to 1 at once
  const v2 = { currentTime: 0.5, playbackRate: 1, addEventListener: (t, fn) => ls.set(t, fn), removeEventListener: (t) => ls.delete(t) }
  const stop2 = nudgeClip(v2, { clock: () => 0, downbeat: 20, hit: 19, timers: tm })
  ls.get('timeupdate')(); assert.equal(v2.playbackRate, 0.94)
  stop2(); assert.equal(v2.playbackRate, 1)
})

test('ClipCue.vue: track and bars required, the audience\'s window alone, the record by name', () => {
  const src = read('components/ClipCue.vue')
  assert.ok(src.includes('hit: { type: Number, required: true }'))
  assert.ok(src.includes('track: { type: String, required: true }'))
  assert.ok(src.includes('bars: { type: String, required: true }'))
  assert.doesNotMatch(code(src), /starfire|__mtClip|requestAnimationFrame|setInterval/)
  assert.match(src, /\$renderContext\?\.value === 'slide' && !nav\.isPresenter\?\.value && !nav\.isPrintMode\?\.value/)
  assert.match(src, /cueRecord\(props\.name,/)
  assert.doesNotMatch(src, /nav\.next|nav\.go|\$clicks|clicks\.value\s*=/, 'never moves the deck')
  const rec = cueRecord('test-cue', { mode: 'music' })
  assert.equal(globalThis.__visualsCues['test-cue'], rec)
})

// ---- BeatCue ---------------------------------------------------------------------------------------------------
test('BeatCue: the beats after entry, the bed ducked a beat before the first and back two beats after the last', () => {
  assert.deepEqual(beatTimes(12, 0.75, [2, 2, 4]), [12, 13.5, 15, 18])
  const plan = planBeatCue(G, 7, { after: 4, gaps: [2, 2, 4], maxWait: 6.6 })
  assert.deepEqual(plan.beats, [12, 13.5, 15, 18]); assert.equal(plan.beat, 0.75)
  assert.equal(plan.duckAt, 11.25); assert.equal(plan.restoreAt, 19.5)
  const mu = fakeMusic(7), rec = {}
  const beats = [], set = []
  let bed = 0.3
  const stop = runBeatCue({ bars: G, clock: mu.clock, accent: mu.accent, timers: fakeTimers(), after: 4, gaps: [2, 2, 4], level: 0.3, duck: 0.18, levelNow: () => bed, setLevel: (v) => { bed = v; set.push([mu.t, v]) }, beat: (i) => beats.push([i, mu.t]), record: rec })
  assert.equal(rec.mode, 'music'); assert.deepEqual(rec.beats, [12, 13.5, 15, 18])
  assert.equal(mu.accents.filter((a) => a.level != null).length, 0, 'no level accent: the stage keeps one a track, and a second drops the first')
  for (const t of [11.25, 12, 13.5, 15, 18, 19.5]) mu.to(t)
  assert.deepEqual(set, [[11.25, 0.18], [19.5, 0.3]])
  assert.deepEqual(beats, [[0, 12], [1, 13.5], [2, 15], [3, 18]])
  assert.deepEqual(rec.at, [12, 13.5, 15, 18])
  stop()
  assert.ok(mu.accents.every((a) => !a.live), 'left: every accent let go')
  assert.equal(set.length, 2, 'restored already: nothing more on leaving')
  // no level given: back to the bed's level at entry, the duck 0.6 of it; with no level known, no duck
  const m2 = fakeMusic(7), s2 = []
  runBeatCue({ bars: G, clock: m2.clock, accent: m2.accent, timers: fakeTimers(), levelNow: () => 0.5, setLevel: (v) => s2.push(v), beat: () => {} })
  m2.to(30); assert.deepEqual(s2, [0.3, 0.5])
  const m3 = fakeMusic(7), r3 = {}
  runBeatCue({ bars: G, clock: m3.clock, accent: m3.accent, timers: fakeTimers(), levelNow: () => null, setLevel: () => assert.fail('no duck'), beat: () => {}, record: r3 })
  m3.to(30); assert.equal(r3.duck, null)
  // left mid-run, ducked: the bed back at its level; left after the next slide set the bed: left alone
  const m5 = fakeMusic(7)
  let b5 = 0.3
  const stop5 = runBeatCue({ bars: G, clock: m5.clock, accent: m5.accent, timers: fakeTimers(), level: 0.3, levelNow: () => b5, setLevel: (v) => { b5 = v }, beat: () => {} })
  m5.to(12.5); assert.equal(b5, 0.18)
  stop5(); assert.equal(b5, 0.3)
  const m6 = fakeMusic(7)
  let b6 = 0.3
  const stop6 = runBeatCue({ bars: G, clock: m6.clock, accent: m6.accent, timers: fakeTimers(), level: 0.3, levelNow: () => b6, setLevel: (v) => { b6 = v }, beat: () => {} })
  m6.to(12.5); b6 = 0.7   // the next slide's <StageSoundtrack> came first
  stop6(); assert.equal(b6, 0.7)
  // a held or restarted track: a beat whose accent comes with the clock far short of it is skipped
  const m4 = fakeMusic(7), b4 = []
  runBeatCue({ bars: G, clock: m4.clock, accent: m4.accent, timers: fakeTimers(), level: 0.3, beat: (i) => b4.push(i) })
  m4.accents.find((a) => a.at === 12).call.call(null)
  assert.deepEqual(b4, [], '7 s on the clock at the 12 s beat: skipped')
})

test('BeatCue: no music, the same run on timers from entry, no duck; leaving cancels it', () => {
  const tm = fakeTimers(), rec = {}, beats = []
  const stop = runBeatCue({ bars: G, clock: () => null, accent: () => assert.fail('no accent without music'), after: 4, gaps: [2, 2, 4], beat: (i) => beats.push([i, tm.now()]), timers: tm, record: rec })
  assert.equal(rec.mode, 'timers'); assert.deepEqual(rec.beats, [4, 5.5, 7, 10])
  tm.run(7000)
  assert.deepEqual(beats, [[0, 4000], [1, 5500], [2, 7000]])
  stop(); tm.run(20000)
  assert.equal(beats.length, 3, 'left before the last')
  const src = read('components/BeatCue.vue')
  for (const p of ['track', 'bars']) assert.match(src, new RegExp(`${p}: \\{ type: String, required: true \\}`))
  for (const p of ['bar: { type: Number, default: 2 }', 'setLevel: (v) => { const t = trackOf(); if (t) music.set(t, v) }', 'after: { type: Number, default: 4 }', 'gaps: { type: Array, default: () => [2, 2, 4] }', 'level: { type: Number, default: null }', 'duck: { type: Number, default: null }', 'maxWait: { type: Number, default: 6.6 }', "sound: { type: [String, Function, Boolean], default: 'heartbeat' }", 'gain: { type: Number, default: 0.8 }'])
    assert.ok(src.includes(p), p)
  assert.match(src, /emit\('beat', \{ index: i, clock: clock\(\) \}\)/)
  assert.doesNotMatch(code(src), /starfire|__mtHeart|setInterval|requestAnimationFrame/)
  assert.doesNotMatch(src, /nav\.next|nav\.go|\$clicks/, 'never moves the deck')
})

// ---- sfx -------------------------------------------------------------------------------------------------------
function fakeAudio() {
  const edges = [], made = []
  const param = (v = 0) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} })
  const node = (kind, extra = {}) => {
    const n = { kind, connect(to) { edges.push([n, to]); return to }, disconnect() { n.gone = true }, ...extra }
    if (n.stop) n.stop = () => { n.stopped = true }
    made.push(n)
    return n
  }
  const ac = {
    currentTime: 1, sampleRate: 64,
    createGain: () => node('gain', { gain: param(1) }),
    createBiquadFilter: () => node('filter', { frequency: param(), Q: param() }),
    createOscillator: () => node('osc', { frequency: param(), start() {}, stop() {} }),
    createBufferSource: () => node('source', { start() {}, stop() {} }),
    createStereoPanner: () => node('pan', { pan: param() }),
    createBuffer: (ch, n, rate) => ({ sampleRate: rate, getChannelData: () => new Float32Array(n) }),
  }
  const out = node('stage-out')
  return { ac, out, edges, made, into: () => edges.filter(([, to]) => to === out).map(([n]) => n) }
}

test('sfx: every voice goes to the stage\'s output and nowhere else; nothing sounds when the stage gives none', async () => {
  const sfx = await import('../kit/sfx.js')
  const voices = ['swell', 'settle', 'converge', 'heartbeat', 'tick', 'glint', 'drone']
  // with no <Stage> (node): the stage gives no output, so no voice sounds
  for (const v of voices) assert.equal(sfx[v](), false, v)
  // the stage's rule, as <Stage> sets it (slidev-addon-stage's stageAudio, its slot on globalThis)
  const slot = globalThis[Symbol.for('slidev-addon-stage/stage-audio')]
  assert.ok(slot, 'the stage\'s slot is there once slidev-addon-stage has loaded')
  const a = fakeAudio()
  let given = null
  slot.fn = () => given
  assert.equal(sfx.heartbeat(), false, 'before a press, in the presenter\'s window, with sound: false: null, silent')
  given = { context: a.ac, out: a.out }
  for (const v of voices) {
    const before = a.edges.length
    assert.equal(sfx[v](), true, v)
    assert.ok(a.edges.length > before, `${v} made nodes`)
  }
  assert.ok(a.into().length >= voices.length, 'each voice ends in the stage\'s output')
  assert.ok(!a.edges.some(([, to]) => to?.kind === 'destination'), 'never the context\'s own destination')
  assert.ok(!('createMediaElementSource' in a.ac))
  const rec = globalThis.__visualsCues.sfx
  for (const v of voices) assert.equal(rec.played[v], 1, v)
  assert.equal(typeof rec.drone(), 'number')
  // a second drone() only moves its level
  const n = a.edges.length; sfx.drone(0.3); assert.equal(a.edges.length, n)
  sfx.droneOff(0.1, 0)
  // a builder's ctx as the source instead (useStageAudio); null gives the stage's back
  const b = fakeAudio()
  sfx.useStageAudio({ audio: () => ({ context: b.ac, out: b.out }) })
  assert.equal(sfx.glint(), true); assert.equal(b.into().length, 1)
  sfx.useStageAudio({ audio: () => null }); assert.equal(sfx.glint(), false)
  sfx.useStageAudio(null); given = null; assert.equal(sfx.glint(), false)
  slot.fn = () => { throw new Error('gone') }; assert.equal(sfx.swell(), false, 'a failing source is silence')
  slot.fn = null
  const src = readFileSync(join(ROOT, 'kit/sfx.js'), 'utf8')
  assert.doesNotMatch(code(src), /AudioContext|__mtGlints|__mtDrone/)
  assert.match(src, /stage\.stageAudio\(\)/)
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.exports['./kit/sfx'], './kit/sfx.js'); assert.ok(pkg.files.includes('kit/sfx.js'))
})

// ---- the new components compile ----------------------------------------------------------------------------------
function compilerSfc() {
  let dir = ROOT
  for (let i = 0; i < 6; i++) {
    const store = join(dir, 'node_modules', '.pnpm')
    if (existsSync(store)) {
      const hit = readdirSync(store).filter((d) => d.startsWith('@vue+compiler-sfc@')).sort().pop()
      if (hit) { const pkg = join(store, hit, 'node_modules', '@vue', 'compiler-sfc'); return createRequire(pathToFileURL(join(pkg, 'package.json')))(pkg) }
    }
    dir = dirname(dir)
  }
  return null
}
test('AtClip, ClipLoop, EndDrift, ClipCue and BeatCue compile', (t) => {
  const sfc = compilerSfc()
  if (!sfc) { t.skip('@vue/compiler-sfc not installed'); return }
  for (const f of ['AtClip.vue', 'ClipLoop.vue', 'EndDrift.vue', 'ClipCue.vue', 'BeatCue.vue']) {
    const { descriptor, errors } = sfc.parse(read(`components/${f}`), { filename: f })
    assert.deepEqual(errors, [], f)
    const id = f.replace(/\W/g, '')
    const script = sfc.compileScript(descriptor, { id, inlineTemplate: false })
    const tpl = sfc.compileTemplate({ id, filename: f, source: descriptor.template.content, compilerOptions: { bindingMetadata: script.bindings } })
    assert.deepEqual(tpl.errors, [], f)
  }
})

// ---- review fixes ---------------------------------------------------------------------------------------------
test('ClipLoop: a timer for the lead edge at the clip\'s rate, so the loop starts inside a lead shorter than timeupdate\'s step', async () => {
  const tm = fakeTimers(), page = fakePage(), clip = fakeClip({ duration: 20, src: '/v/a.mp4' })
  const starts = []
  const off = watchClipLoop(page, { lead: 0.12, file: 'loop.mp4', load: () => {}, start: () => { starts.push(clip.currentTime) }, timers: tm })
  clip.paused = false; clip.currentTime = 19.6; page.send('timeupdate', clip)
  // 19.88 − 19.6 = 0.28 s of clip: the timer, not the next timeupdate (which may come only at the end)
  assert.deepEqual(tm.pending.map(Math.round), [285])
  clip.playbackRate = 2; page.send('ratechange', clip)
  assert.deepEqual(tm.pending.map(Math.round), [145], 'at the clip\'s rate')
  clip.currentTime = 19.885; tm.run(146)
  await new Promise((r) => setTimeout(r, 0))
  assert.deepEqual(starts, [19.885])
  assert.deepEqual(tm.pending, [])
  off()
  // paused: no timer
  const p2 = fakePage(), c2 = fakeClip({ duration: 20, src: '/v/a.mp4' })
  const off2 = watchClipLoop(p2, { lead: 0.12, file: 'loop.mp4', load: () => {}, start: () => {}, timers: tm })
  c2.currentTime = 10; p2.send('timeupdate', c2); assert.deepEqual(tm.pending, [])
  off2()
})

test('ClipLoop: a play() refused once the clip has ended is tried again, with no event to bring it, until the watch ends', async () => {
  const tm = fakeTimers(), page = fakePage(), clip = fakeClip({ duration: 20, src: '/v/a.mp4' })
  let tries = 0, refuse = true
  const off = watchClipLoop(page, { lead: 0.12, file: 'loop.mp4', load: () => {}, start: () => { tries++; return refuse ? Promise.reject(new Error('NotAllowed')) : Promise.resolve() }, timers: tm, retryMs: 100 })
  clip.currentTime = 20; clip.ended = true; page.send('ended', clip)
  const flush = () => new Promise((r) => setTimeout(r, 0))
  await flush(); assert.equal(tries, 1)
  for (let i = 0; i < 3; i++) { tm.run(tm.now() + 100); await flush() }
  assert.equal(tries, 4, 'tried every 100 ms')
  refuse = false
  tm.run(tm.now() + 100); await flush()
  assert.equal(tries, 5); assert.deepEqual(tm.pending, [], 'started: no more tries')
  off()
  // left while refused: the tries stop
  const p2 = fakePage(), c2 = fakeClip({ duration: 20, src: '/v/a.mp4' })
  let t2 = 0
  const off2 = watchClipLoop(p2, { file: 'loop.mp4', load: () => {}, start: () => { t2++; return Promise.reject(new Error('x')) }, timers: tm })
  c2.ended = true; p2.send('ended', c2); await flush()
  off2(); assert.deepEqual(tm.pending, []); tm.run(tm.now() + 1000); await flush()
  assert.equal(t2, 1)
})

test('BeatCue on the stage\'s own music: the bed dips under the run and comes back, and comes back if the slide is left', async () => {
  const { createMusic } = await import('slidev-addon-stage')
  const ctx = { currentTime: 100, state: 'running', destination: {}, createGain() { return { gain: { value: 1 }, connect() {} } } }
  const el = () => { const e = { currentTime: 0, paused: true, ended: false, volume: 1, src: '', on: {}, dataset: {} }; e.play = () => { e.paused = false; return Promise.resolve() }; e.pause = () => { e.paused = true }; e.load = () => {}; e.removeAttribute = () => {}; e.addEventListener = (k, f) => { (e.on[k] ||= []).push(f) }; e.fire = (k) => { for (const f of [...(e.on[k] || [])]) f() }; return e }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const run = async (leaveAt) => {
    // quiet: the stall watch stands down (it would hold node's process open)
    const m = createMusic({ context: () => ctx, audio: () => el(), level: () => 1, quiet: () => true })
    const src = 'audio/bed.m4a'
    ctx.currentTime = 100
    const t = m.begin(src, 0.3); t.e.currentTime = 10; t.e.fire('playing'); m.set(t, 0.3)
    // a downbeat at 10.8 s, a bar of 0.8 s: beats 10.8, 11.2, 11.6, 12.4; the duck at 10.6, back at 12.8
    const bars = { downbeats: [10.8], heard: [[10, 11]], bar: 0.8 }
    const levels = []
    const stop = runBeatCue({ bars, clock: () => m.musicClock(src), accent: (at, o) => m.accent(src, at, o), after: 0.3, gaps: [2, 2, 4], level: 0.3, duck: 0.12,
      levelNow: () => t.level, setLevel: (v) => m.set(t, v), beat: () => levels.push(t.level) })
    // the audio clock and the element's time run on together (the clock takes the element's again past 0.3 s apart)
    // at the wall's pace: the accents' timers count real milliseconds
    const w0 = performance.now()
    const until = async (sec) => { while (t.e.currentTime < sec) { const el2 = (performance.now() - w0) / 1000; ctx.currentTime = 100 + el2; t.e.currentTime = 10 + el2; await sleep(5) } }
    await until(10.75)
    const under = t.level
    if (leaveAt) { await until(leaveAt); stop(); return { under, after: t.level, levels } }
    await until(13.0)
    stop()
    return { under, after: t.level, levels }
  }
  const whole = await run(null)
  assert.equal(whole.under, 0.12, 'ducked from a beat before the first')
  assert.deepEqual(whole.levels, [0.12, 0.12, 0.12, 0.12], 'under every beat')
  assert.equal(whole.after, 0.3, 'back after the run')
  const left = await run(11.4)
  assert.equal(left.under, 0.12)
  assert.equal(left.after, 0.3, 'left mid-run: the bed back at its level')
})

test('BeatCue timers mode: the bar from the `bar` prop when the bars file gives none', () => {
  const tm = fakeTimers(), rec = {}
  runBeatCue({ bars: { downbeats: [], heard: [], bar: null }, clock: () => null, accent: () => {}, after: 4, gaps: [2, 2, 4], bar: 3.0005, beat: () => {}, timers: tm, record: rec })
  assert.deepEqual(rec.beats, [4, 5.5, 7.001, 10.001], 'MasterTalk\'s bed: 3.0005 s a bar')
  const r2 = {}
  runBeatCue({ bars: { downbeats: [], heard: [], bar: null }, clock: () => null, accent: () => {}, beat: () => {}, timers: tm, record: r2 })
  assert.deepEqual(r2.beats, [4, 5, 6, 8], 'the default, 2 s a bar')
})

// ---- the watchdogs: a music that stops after the plan ------------------------------------------------------------
test('ClipCue watchdog: an accent that never calls, the clip plays `late` s past its planned start', () => {
  const tm = fakeTimers(), rec = {}, cancelled = []
  let played = 0
  // the music's clock stands at 1 s and its accents never call back (a held, stalled or stopped track)
  const never = (at) => { const a = { at }; return () => cancelled.push(a.at) }
  const stop = runClipCue({ bars: G, clock: () => 1, accent: never, hit: 10.65, lead: 0.6, play: () => played++, onDownbeat: () => assert.fail('no downbeat check'), timers: tm, record: rec })
  assert.equal(rec.mode, 'music'); assert.equal(rec.start, 15 - 10.65)
  // the start is 3.35 s of music away: the watchdog 0.5 s after it
  assert.deepEqual(tm.pending.map(Math.round), [3850])
  tm.run(3849); assert.equal(played, 0)
  tm.run(3850); assert.equal(played, 1)
  assert.equal(rec.mode, 'timers'); assert.deepEqual(rec.fellBack, { clock: 1, downbeat: 15 })
  assert.equal(rec.downbeat, null, 'no nudge aims at a downbeat the music is not bringing')
  assert.deepEqual(cancelled.sort(), [4.35, 15].sort(), 'both accents let go')
  stop()
  // `late` is the component's to set
  const t2 = fakeTimers()
  runClipCue({ bars: G, clock: () => 1, accent: never, hit: 10.65, late: 1.2, play: () => {}, timers: t2 })
  assert.deepEqual(t2.pending.map(Math.round), [4550])
  // the music brings the start: the watchdog finds nothing to do, and the downbeat check still comes
  const mu = fakeMusic(1), t3 = fakeTimers(), r3 = {}
  let p3 = 0, d3 = null
  runClipCue({ bars: G, clock: mu.clock, accent: mu.accent, hit: 10.65, play: () => p3++, onDownbeat: (d) => { d3 = d }, timers: t3, record: r3 })
  mu.to(4.36); t3.run(3850); mu.to(15)
  assert.equal(p3, 1); assert.equal(r3.mode, 'music'); assert.equal(r3.fellBack, undefined); assert.equal(d3, 15)
  // planned again (a restarted track): the old watchdog goes with the old plan
  const m4 = fakeMusic(1), t4 = fakeTimers(), r4 = {}
  runClipCue({ bars: G, clock: m4.clock, accent: m4.accent, hit: 10.65, play: () => {}, timers: t4, record: r4 })
  m4.t = 0.2; m4.accents.find((a) => a.live).call()
  assert.equal(r4.downbeat, 12); assert.deepEqual(t4.pending.map(Math.round), [Math.round((12 - 10.65 - 0.2) * 1000 + 500)])
  // left before the watchdog: cancelled with the rest
  const t5 = fakeTimers()
  let p5 = 0
  const stop5 = runClipCue({ bars: G, clock: () => 1, accent: never, hit: 10.65, play: () => p5++, timers: t5 })
  stop5(); assert.deepEqual(t5.pending, []); t5.run(20000); assert.equal(p5, 0)
  const src = read('components/ClipCue.vue')
  assert.ok(src.includes('late: { type: Number, default: 0.5 }')); assert.match(src, /late: props\.late/)
})

test('BeatCue watchdog: accents that never call, the dip, the beats and the return still come on timers', () => {
  const tm = fakeTimers(), rec = {}, beats = [], set = []
  let bed = 0.3
  // planned from 7 s: the dip at 11.25, beats at 12, 13.5, 15, 18, the return at 19.5 (music seconds)
  const stop = runBeatCue({ bars: G, clock: () => 7, accent: () => () => {}, level: 0.3, duck: 0.18, levelNow: () => bed, setLevel: (v) => { bed = v; set.push([tm.now(), v]) }, beat: (i) => beats.push([i, tm.now()]), timers: tm, record: rec })
  assert.equal(rec.mode, 'music')
  tm.run(4749); assert.deepEqual(set, [])
  tm.run(30000)
  assert.equal(rec.mode, 'timers'); assert.deepEqual(rec.fellBack, { step: 'duck', clock: 7 })
  // the dip 0.5 s late (4.75 s), the rest at their distances from it
  assert.deepEqual(set, [[4750, 0.18], [13000, 0.3]])
  assert.deepEqual(beats, [[0, 5500], [1, 7000], [2, 8500], [3, 11500]])
  assert.equal(bed, 0.3, 'the bed back at its level')
  stop()
  // the music brings the dip and the first beat, then stops: the second beat falls back, the rest follow it
  const mu = fakeMusic(7), t2 = fakeTimers(), r2 = {}, b2 = []
  let l2 = 0.3
  runBeatCue({ bars: G, clock: mu.clock, accent: mu.accent, level: 0.3, levelNow: () => l2, setLevel: (v) => { l2 = v }, beat: (i) => b2.push([i, t2.now()]), timers: t2, record: r2 })
  mu.to(11.25); mu.to(12)
  t2.run(7000)   // the second beat (13.5 s of music) was due 6.5 s after entry: its watchdog at 7 s
  assert.deepEqual(r2.fellBack, { step: 'beat 1', clock: 12 }); assert.equal(r2.mode, 'timers')
  t2.run(30000)
  assert.deepEqual(b2, [[0, 0], [1, 7000], [2, 8500], [3, 11500]]); assert.equal(l2, 0.3)
  mu.to(30); assert.equal(b2.length, 4, 'the music coming back runs nothing twice')
  // every step on the music: no fall-back
  const m3 = fakeMusic(7), t3 = fakeTimers(), r3 = {}
  runBeatCue({ bars: G, clock: m3.clock, accent: m3.accent, level: 0.3, levelNow: () => 0.3, setLevel: () => {}, beat: () => {}, timers: t3, record: r3 })
  for (const t of [11.25, 12, 13.5, 15, 18, 19.5]) m3.to(t)
  t3.run(30000); assert.equal(r3.mode, 'music'); assert.equal(r3.fellBack, undefined)
  // left before any watchdog: none runs
  const t4 = fakeTimers()
  const stop4 = runBeatCue({ bars: G, clock: () => 7, accent: () => () => {}, level: 0.3, levelNow: () => 0.3, setLevel: () => assert.fail('left'), beat: () => assert.fail('left'), timers: t4 })
  stop4(); assert.deepEqual(t4.pending, []); t4.run(30000)
  const src = read('components/BeatCue.vue')
  assert.ok(src.includes('late: { type: Number, default: 0.5 }')); assert.match(src, /late: props\.late/)
})

// As the collision cue's case in test/lhc-collision.test.mjs: the stage's own music, with a context whose clock is
// set by hand and an element that plays when told; both run on at the wall's pace while the track plays.
async function stageBed() {
  const { createMusic } = await import('slidev-addon-stage')
  const ctx = { currentTime: 100, state: 'running', destination: {}, createGain() { return { gain: { value: 1 }, connect() {} } } }
  const el = () => { const e = { currentTime: 0, paused: true, ended: false, volume: 1, src: '', on: {}, dataset: {} }; e.play = () => { e.paused = false; return Promise.resolve() }; e.pause = () => { e.paused = true }; e.load = () => {}; e.removeAttribute = () => {}; e.addEventListener = (k, f) => { (e.on[k] ||= []).push(f) }; e.fire = (k) => { for (const f of [...(e.on[k] || [])]) f() }; return e }
  // quiet: the stall watch stands down (it would hold node's process open)
  const m = createMusic({ context: () => ctx, audio: () => el(), level: () => 1, quiet: () => true })
  const src = 'audio/bed.m4a'
  const t = m.begin(src, 0.3)
  t.e.currentTime = 10
  const b = { m, t, src, playing: false, w0: 0, w: 0 }
  b.sound = () => { t.e.paused = false; t.e.fire('playing'); m.set(t, 0.3); b.playing = true; b.w0 = performance.now() - (t.e.currentTime - 10) * 1000 }
  b.pause = () => { b.playing = false; t.e.paused = true; t.e.fire('pause') }
  b.clock = () => m.musicClock(src)
  b.accent = (at, o) => m.accent(src, at, o)
  b.since = () => +((performance.now() - b.w) / 1000).toFixed(2)
  // wall seconds since entry (b.w); stops early once done() holds
  b.until = async (wallEnd, done = () => false) => { while ((performance.now() - b.w) / 1000 < wallEnd && !done()) { if (b.playing) { const s = (performance.now() - b.w0) / 1000; ctx.currentTime = 100 + s; t.e.currentTime = 10 + s } await new Promise((r) => setTimeout(r, 5)) } }
  b.sound(); b.w = performance.now()
  return b
}
// a downbeat at 10.9 s: with hit 0.3 and lead 0.3 from 10 s the clip's start is at 10.6 s, 0.6 s after entry
const SHORT = { downbeats: [10.9], heard: [[10, 12]], bar: 0.4 }

// each cue's stop() is called after its test, pass or fail: a cue left running keeps the stage's accent re-arming
// every 40 ms, and a regression would hang the file instead of failing it
const stops = (t) => { const fs = []; t.after(() => { for (const f of fs) { try { f() } catch { /* stopped */ } } }); return (f) => { fs.push(f); return f } }

test('ClipCue on the stage\'s music: paused before the start, the clip still plays, `late` s after it', async (t) => {
  const keep = stops(t)
  const b = await stageBed(), rec = {}, at = []
  keep(runClipCue({ bars: SHORT, clock: b.clock, accent: b.accent, hit: 0.3, lead: 0.3, late: 0.15, play: () => at.push(b.since()), record: rec }))
  assert.equal(rec.mode, 'music'); assert.equal(+rec.start.toFixed(6), 10.6)
  await b.until(0.3); b.pause()
  await b.until(0.65)
  assert.deepEqual(at, [], 'the stage\'s accent waits for a paused track')
  await b.until(2.0, () => at.length > 0)
  assert.equal(at.length, 1); assert.ok(at[0] > 0.68 && at[0] < 1.2, `played at ${at[0]} s, wanted 0.75`)
  assert.equal(rec.mode, 'timers'); assert.deepEqual(rec.fellBack, { clock: null, downbeat: 10.9 })
  // the music comes back: the clip is not started again
  b.sound(); await b.until(b.since() + 0.4)
  assert.equal(at.length, 1)
  // the music plays through: the clip starts on it, the watchdog finds nothing to do
  const b2 = await stageBed(), r2 = {}, at2 = []
  keep(runClipCue({ bars: SHORT, clock: b2.clock, accent: b2.accent, hit: 0.3, lead: 0.3, late: 0.15, play: () => at2.push(b2.clock()), record: r2 }))
  await b2.until(1.3)
  assert.equal(at2.length, 1); assert.ok(at2[0] >= 10.6 && at2[0] < 10.75, `played at ${at2[0]} s of music`)
  assert.equal(r2.mode, 'music'); assert.equal(r2.fellBack, undefined)
  // paused and left before the watchdog: nothing plays
  const b3 = await stageBed(), at3 = []
  const stop3 = keep(runClipCue({ bars: SHORT, clock: b3.clock, accent: b3.accent, hit: 0.3, lead: 0.3, late: 0.15, play: () => at3.push(1) }))
  await b3.until(0.3); b3.pause(); await b3.until(0.6); stop3()
  await b3.until(1.3); assert.deepEqual(at3, [])
})

test('BeatCue on the stage\'s music: paused before the dip, the beats still sound and the bed comes back', async (t) => {
  const keep = stops(t)
  const b = await stageBed(), rec = {}, beats = []
  // a downbeat at 10.8 s, a bar of 0.4 s: the dip at 10.7, beats at 10.8, 11.0, 11.2, 11.6, the return at 11.8
  const bars = { downbeats: [10.8], heard: [[10, 11]], bar: 0.4 }
  keep(runBeatCue({ bars, clock: b.clock, accent: b.accent, after: 0.3, level: 0.3, duck: 0.12, late: 0.15,
    levelNow: () => b.t.level, setLevel: (v) => b.m.set(b.t, v), beat: (i) => beats.push([i, b.t.level, b.since()]), record: rec }))
  assert.equal(rec.mode, 'music'); assert.deepEqual(rec.beats, [10.8, 11, 11.2, 11.6])
  await b.until(0.4); b.pause()
  await b.until(3.0, () => beats.length === 4 && b.t.level === 0.3)
  assert.equal(rec.mode, 'timers'); assert.deepEqual(rec.fellBack, { step: 'duck', clock: null })
  assert.deepEqual(beats.map((x) => x.slice(0, 2)), [[0, 0.12], [1, 0.12], [2, 0.12], [3, 0.12]], 'under the dip')
  // the dip was due at 0.7 s: run 0.15 s late, the beats 0.1, 0.3, 0.5 and 0.9 s after it
  for (const [k, want] of [0.95, 1.15, 1.35, 1.75].entries()) assert.ok(beats[k][2] > want - 0.08 && beats[k][2] < want + 0.45, `beat ${k} at ${beats[k][2]} s, wanted ${want}`)
  assert.equal(b.t.level, 0.3, 'the bed\'s level is back for when it sounds again')
})

test('EndDrift under prefers-reduced-motion: held still, as the stage\'s own still; `stage.motion: floor` drifts', () => {
  const at = (search = '', hash = '') => ({ search, hash })
  assert.equal(driftHeld({ reduced: false, loc: at() }), false, 'no reduced motion: it drifts')
  assert.equal(driftHeld({ reduced: true, loc: at() }), true, 'reduced motion, the stage\'s default (respect): still')
  assert.equal(driftHeld({ reduced: true, stage: { motion: 'respect' }, loc: at() }), true)
  assert.equal(driftHeld({ reduced: true, stage: { motion: 'floor' }, loc: at() }), false, 'the deck asks for motion all the same')
  assert.equal(driftHeld({ reduced: true, stage: { motion: 'floor' }, loc: at('?stage-motion=respect') }), true, 'the URL over the deck, as the stage reads it')
  assert.equal(driftHeld({ reduced: true, loc: at('', '#/4?stage-motion=floor') }), false, 'a query after the hash')
  assert.equal(driftHeld({ reduced: false, loc: at('?stage-force=reduced-motion') }), true, 'the stage\'s rehearsal of reduced motion')
  assert.equal(driftHeld({ reduced: true, loc: null }), true, 'no location (node): the media query alone')
  // the media query, through the same check <VisualCore> uses
  const win = (on) => ({ matchMedia: (q) => ({ matches: on && q === '(prefers-reduced-motion: reduce)' }) })
  assert.equal(driftHeld({ reduced: browserChecks(win(true)).reducedMotion(), loc: at() }), true)
  assert.equal(driftHeld({ reduced: browserChecks(win(false)).reducedMotion(), loc: at() }), false)
  // the component asks before it listens for the clip's end, so no animation is ever made
  const src = read('components/EndDrift.vue')
  const arm = src.slice(src.indexOf('function arm()'), src.indexOf('onMounted('))
  assert.match(arm, /if \(driftHeld\(\{ reduced: browserChecks\(\)\.reducedMotion\(\), stage: configs\?\.stage \}\)\) return/)
  assert.ok(arm.indexOf('driftHeld(') < arm.indexOf('watchClipEnded('), 'held before it listens')
})

test('ClipLoop: a loop that cannot play (NotSupportedError, or its element in error) is not tried again on the timer', async () => {
  const flush = () => new Promise((r) => setTimeout(r, 0))
  const tm = fakeTimers(), page = fakePage(), clip = fakeClip({ duration: 20, src: '/v/a.mp4' })
  let tries = 0
  const unsupported = () => { tries++; const e = new Error('no source'); e.name = 'NotSupportedError'; return Promise.reject(e) }
  const off = watchClipLoop(page, { file: 'loop.mp4', load: () => {}, start: unsupported, timers: tm, retryMs: 100 })
  clip.currentTime = 20; clip.ended = true; page.send('ended', clip); await flush()
  assert.equal(tries, 1); assert.deepEqual(tm.pending, [], 'no retry timer')
  tm.run(5000); await flush(); assert.equal(tries, 1)
  page.send('seeked', clip); await flush()
  assert.equal(tries, 2, 'a later event of the clip\'s tries once more')
  off()
  // a generic refusal, the loop's element in error (a 404 from the zip): no retry either
  const p2 = fakePage(), c2 = fakeClip({ duration: 20, src: '/v/a.mp4' })
  let t2 = 0, broken = true
  const off2 = watchClipLoop(p2, { file: 'loop.mp4', load: () => {}, start: () => { t2++; return Promise.reject(new Error('x')) }, broken: () => broken, timers: tm, retryMs: 100 })
  c2.ended = true; p2.send('ended', c2); await flush()
  assert.equal(t2, 1); assert.deepEqual(tm.pending, [])
  // not broken (a refusal for want of a press): tried again as before
  broken = false; p2.send('seeked', c2); await flush()
  assert.equal(t2, 2); assert.deepEqual(tm.pending.length, 1)
  off2()
  assert.match(read('components/ClipLoop.vue'), /broken: \(\) => !!loop\.value\?\.error/)
})

test('sfx drone(): on a new context (the output changed) the old drone is stopped and let go, the new one built there', async () => {
  const sfx = await import('../kit/sfx.js')
  const slot = globalThis[Symbol.for('slidev-addon-stage/stage-audio')]
  await new Promise((r) => setTimeout(r, 20))   // an earlier test's droneOff(…, 0) has run
  const a = fakeAudio(), b = fakeAudio()
  let given = { context: a.ac, out: a.out }
  slot.fn = () => given
  try {
    assert.equal(sfx.drone(), true)
    const old = a.made.filter((n) => n.kind !== 'stage-out')
    assert.ok(old.length > 0 && old.every((n) => !n.gone && !n.stopped), 'the first drone sounds')
    given = { context: b.ac, out: b.out }
    assert.equal(sfx.drone(), true)
    assert.ok(old.every((n) => n.gone), 'every node of the old drone disconnected')
    assert.ok(old.filter((n) => n.kind === 'osc' || n.kind === 'source').every((n) => n.stopped), 'its oscillators and noise stopped')
    assert.ok(b.into().length === 1, 'the new drone on the new context\'s output')
    // the same context again: only its level moves, nothing more is built or let go
    const n = b.edges.length; sfx.drone(0.3); assert.equal(b.edges.length, n)
    assert.ok(b.made.every((x) => !x.gone))
  } finally { sfx.droneOff(0.1, 0); await new Promise((r) => setTimeout(r, 20)); slot.fn = null }
})
