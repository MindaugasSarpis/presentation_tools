// A collision's crossing on a downbeat of the playing music: <CollisionCue>'s schedule, pure, with the music, the
// timers, the run and the world's rate handed in, so node can hold it to account (test/lhc-collision.test.mjs).
// From MasterTalk's setup/CrossingCue.vue (talks/2026_00_00_MasterTalk @ ecf05a9, Act 3 beat 3.3, 4 Dec 2026). What
// changed: the track and the bars file are the deck's to name; the run is the unit's handle (lhc-collision/run.js
// collisionRunOf), read again at each use, not a material found in the scene; the rates and their times are options;
// the bed's levels default to its level at entry (the talk: 0.3 and 0.16) and are set from accents that only call
// (the talk's two level accents: the stage keeps one a track, so the second dropped the first, the dip); a music
// that stops after the plan no longer leaves the slide waiting (the watchdog below); the talk's own clock display is
// the deck's (onRelease); the record is window.__visualsCues[name], not a global of the talk's. Nothing here moves
// the deck or changes its clicks.
//
// The slide holds the world (`rate: [[0, 0]]`) with the bunches short of each other. From entry:
//   - the downbeat: the first the bars file marks heard at least `lead` s ahead (lib/bars.js nextDownbeat);
//   - `runIn` s before it, the release: the world runs at the rate that brings the bunches to the crossing on the
//     downbeat (at most `maxRate`), the run's crossing moved to match (run.crossIn). A run that is not short of its
//     crossing then (not started, or past it) is first stood `left` engine-s short;
//   - on the downbeat the world nearly stops (`freeze`), `burstAfter` s later it runs fast (`burst`) as the debris
//     flies out, and `settleAfter` s after the downbeat it is back at 1; the camera keeps `cameraRate` throughout;
//   - the bed dips to `duck` a bar before the downbeat and is back at `level` at the burst (with neither given and
//     no level read at entry, or no setLevel, no dip). stop() puts the bed back if it is still at the dip's level.
// Each step is set on the audio clock (music.accent, call only). Without a music clock at entry (no press yet,
// muted, no music on the slide) the same runs on timers, the crossing `lead` s in.
// The watchdog: each step also has a timer for the wall time the music should reach it at, `late` s on. A step not
// done by then means the music is not getting there (paused, stopped by the venue's machine, never begun: the
// stage's accent waits for a held track and does not call back): that step runs at once and the rest follow on
// timers at their distances from it; record.mode becomes 'timers' and record.fellBack names the step.
// A run built again under the cue (a lost context) is taken as it appears (onRunChange, and at each step) and stood
// where the schedule is: short of the crossing before the release, on its way in after it, past the crossing after
// the downbeat.
//
//   planCollisionCue(g, now, { lead, runIn, burstAfter, settleAfter, maxWait }) → { downbeat, index, release, burst,
//                                        settle, duckAt } in music seconds, or null without a clock or a downbeat
//   releaseRate(toCrossing, runIn, maxRate = 1.4) → { rate, crossIn }: the world's rate from the release and the
//                                        world-seconds to the crossing at it
//   runCollisionCue({ bars, clock, accent, run, setRate, … }) → stop()
//     run: the handle, or () => the handle now (collisionRunOf(name)); onRunChange(fn) → off: calls fn when a run
//     of that name starts (the component: the bus's `start`)
//     record: { mode ('music' | 'timers'), downbeat, rate, releasedAt, duck, fellBack ({ step, clock } or absent),
//               phase ('wait' | 'in' | 'frozen' | 'burst' | 'settled') }
import { nextDownbeat, barOf } from './bars.js'
import { DUCK_SHARE } from './cues.js'

const TIMERS = { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t) }
// the ease into the release's rate (`over` 0.06 s, from a held world) loses about half of it in world time
const EASE_LOSS = 0.03

export function planCollisionCue(g, now, { lead = 2.4, runIn = 1.5, burstAfter = 3.5, settleAfter = 7, maxWait = 6.6 } = {}) {
  if (now == null) return null
  const pick = nextDownbeat(g, now + Math.max(lead, runIn), { lead: 0, maxWait })
  if (!pick) return null
  const d = pick[0]
  return { downbeat: d, index: pick[1], release: d - runIn, burst: d + burstAfter, settle: d + settleAfter, duckAt: d - barOf(g) }
}

export function releaseRate(toCrossing, runIn = 1.5, maxRate = 1.4) {
  const R = Math.max(0.02, Number(toCrossing) || 0)
  const rate = Math.min(maxRate, R / runIn)
  return { rate, crossIn: rate * Math.max(0, runIn - EASE_LOSS) }
}

export function runCollisionCue({
  bars, clock, accent, run, setRate,
  lead = 2.4, runIn = 1.5, left = 0.27, freeze = 0.03, burst = 2.2, burstAfter = 3.5, settleAfter = 7, maxRate = 1.4, cameraRate = 1,
  level = null, duck = null, levelNow = null, setLevel = null, maxWait = 6.6, late = 0.5,
  here = () => true, onRelease = null, onRunChange = null, timers = TIMERS, now = () => performance.now(), record = {},
}) {
  let cancels = [], ts = [], live = true, restore = null
  const drop = () => { for (const c of cancels) { try { c?.() } catch { /* gone */ } } cancels = []; for (const t of ts) timers.clear(t); ts = [] }
  const ok = () => live && here()
  const rate = (r, over) => setRate?.(r, { over, camera: cameraRate })
  const theRun = () => (typeof run === 'function' ? run() : run) || null

  // where the schedule is: the phase, when it began (wall ms), and in 'in' the rate and the wall time of the crossing
  let phase = 'wait', phaseAt = now(), inRate = 0, dueAt = 0
  const to = (p) => { phase = p; phaseAt = now(); record.phase = p }
  record.phase = phase
  // a run that took the place of the one the cue knew (the world built again) is stood where the schedule is
  let known = theRun()
  const place = (r) => {
    const since = (now() - phaseAt) / 1000, A = r.approach
    if (phase === 'wait') { r.standShort(left, { force: true }); return }
    if (phase === 'in') r.restart(Math.max(0, A - inRate * Math.max(0, (dueAt - now()) / 1000)), { quiet: true })
    else if (phase === 'frozen') r.restart(A + freeze * since, { quiet: true })
    else if (phase === 'burst') r.restart(A + freeze * burstAfter + burst * since, { quiet: true })
    else r.restart(A + freeze * burstAfter + burst * Math.max(0, settleAfter - burstAfter) + since, { quiet: true })
    r.release?.()   // past the release nothing holds the run (its own `hold`)
  }
  const current = () => {
    const r = theRun()
    if (r && r !== known) { known = r; if (live) place(r) }
    return r
  }
  const offRun = onRunChange?.(() => { if (live) current() })

  const release = () => {
    if (!ok()) return
    const r = current()
    // not short of its crossing (never started, or run past it under a world that was not held): stood short first.
    // With no run at all (the world is being built again) the world is let go as for one `left` short: the run
    // that appears is put on its way in (place)
    let d = r ? r.toCrossing() : left
    if (r && !(d > 0.02)) { r.standShort(left, { force: true }); d = r.toCrossing() }
    const { rate: k, crossIn } = releaseRate(d, runIn, maxRate)
    r?.crossIn(crossIn)
    r?.release?.()   // a run standing on its own `hold` goes on with the world
    record.rate = k; record.releasedAt = clock()
    inRate = k; dueAt = now() + runIn * 1000; to('in')
    rate(k, 0.06)
    onRelease?.({ rate: k, runIn })
  }
  const back = level ?? levelNow?.() ?? null
  const under = duck ?? (back != null ? +(back * DUCK_SHARE).toFixed(3) : null)
  const ducks = under != null && back != null && typeof setLevel === 'function'
  // the steps, by their seconds from the downbeat
  const steps = [
    { name: 'release', off: -runIn, fn: release },
    { name: 'freeze', off: 0, fn: () => { if (!ok()) return; to('frozen'); current(); rate(freeze, 0.15) } },
    { name: 'burst', off: burstAfter, fn: () => { if (restore && live) { setLevel(back); restore = null } if (!ok()) return; to('burst'); current(); rate(burst, 0.8) } },
    { name: 'settle', off: settleAfter, fn: () => { if (!ok()) return; to('settled'); current(); rate(1, 2.0) } },
  ]
  const runStep = (st) => { if (!live || st.done) return; st.done = true; st.fn() }
  // every step not yet run goes on timers, counted from `from` s off the downbeat (the steps are not in time
  // order: with a bar shorter than `runIn` the dip comes after the release)
  const onTimers = (i, from) => {
    drop()
    record.mode = 'timers'
    steps.forEach((st) => { if (!st.done) ts.push(timers.set(() => runStep(st), Math.max(0, (st.off - from) * 1000))) })
  }

  const plan = planCollisionCue(bars, clock(), { lead, runIn, burstAfter, settleAfter, maxWait })
  if (!plan) {
    record.mode = 'timers'; record.downbeat = null; record.duck = null
    onTimers(0, -Math.max(lead, runIn))
  } else {
    record.mode = 'music'; record.downbeat = plan.downbeat
    record.duck = ducks ? { at: plan.duckAt, level: under, restoreAt: plan.burst, back } : null
    if (ducks) {
      steps.unshift({ name: 'duck', off: plan.duckAt - plan.downbeat, fn: () => { if (!ok()) return; setLevel(under) } })
      // on leaving mid-run: back to `level`, unless something else (the next slide's music) has set the bed since
      restore = () => { if (levelNow?.() === under) setLevel(back) }
    }
    const c0 = clock()
    steps.forEach((st, i) => {
      const at = plan.downbeat + st.off
      cancels.push(accent(at, { call: () => runStep(st) }))
      // the watchdog: the music should have brought this step by now
      ts.push(timers.set(() => {
        if (!live || st.done) return
        record.fellBack = { step: st.name, clock: clock() }
        onTimers(i, st.off)
      }, Math.max(0, at - c0) * 1000 + late * 1000))
    })
  }
  return () => {
    if (!live) return
    live = false
    drop()
    try { offRun?.() } catch { /* the bus's */ }
    try { restore?.() } catch { /* the music's */ }
    restore = null
  }
}
