// The run every collision shares, on its uniforms uTime, uStart, uTc, uHide and uTail. From outreach_talks
// components/lhc-opening/collision.js @ 80237ff (`collisionRun`). What changed for the library:
//
//   - the step comes from the stage's step bus (a slide's `steps: { crossing: 1 }`, <StageSteps>, setStep) and, as in
//     the talks, from the collision bus (lib/bus.js `bus.set(name, k)`); a step from the stage is said on the
//     collision bus too, so a detector with `pulse: <name>` lets go with the collision either way;
//   - a step from 0 to any value over 0 starts the run; a step from one value over 0 to another does not start it
//     again (the talks' run started afresh on every truthy set of its bus): it lets a held run go (`hold`, below).
//     To start a live run again: handle.restart(), or <CollisionRun start>;
//   - `lead` (engine-s): the run starts that far in. Its `start` then names a start in the past (`at` is the world
//     time the run would have started at). With lead ≥ approach it starts past the crossing, the debris
//     `lead − approach` s old: `past` and `quiet`, the sound does not play (and a sound still playing stops);
//   - `hold` (engine-s after the run's start): the run's own clock stands there, without slowing the world, until
//     the step goes to another value over 0 (the run goes on from the held moment), to 0 (it fades), or
//     handle.release(). What the bus says of a held run:
//       hold < approach (the bunches stand short of the crossing): no `start` and no `cross` while it stands (a
//         detector pulsed by it stays dark, the sound stays silent); `held` when it comes to stand; on its release
//         `start`, with the crossing's true world time;
//       hold ≥ approach (the debris stands part way out): `start` and `cross` as the run-in plays, `held` when it
//         comes to stand ({ at, elapsed, cross }: a detector that follows the run stands `at − cross` s past the
//         crossing); on its release `retime`, the crossing's world time later by the time the run stood.
//     busy() is false while the run stands held (a shot need not wait for a run that will not move);
//   - the run keeps a clock of its own, 0 at its start: uTime is the run's seconds, not the world's, so uStart is 0
//     and uTc is `approach` whenever the step came. The shader's times stay small (in the talks they were the world's:
//     an hour and a half into a lecture a float's step is half a millisecond) and a held moment is the same numbers
//     in every run. The events below carry the world's times;
//   - the run says `stop` on the bus itself when its step goes to 0, and `retime` when its crossing is moved;
//   - collisionRunOf(name): the live run's handle, for a slide's cue (components/CollisionRun.vue, CollisionCue.vue).
//     The talks found the run by walking the scene for a material with uStart, uTc and uVB. A handle of a run that
//     was disposed (the world built again) is dead: dead() is true and it does nothing; read collisionRunOf(name)
//     again for the run that stands in its place.
//
// Said on the bus (lib/bus.js), each with the collision's `name`:
//   start  { at, cross, settle, quiet, past }   world times: the start, the crossing, the last particle stopped.
//                                         quiet: no new sound (a start past the crossing, or a live run moved:
//                                         standShort, restart(lead, { quiet: true })); past: the crossing is behind
//   held   { at, elapsed, cross }         the run came to stand at `elapsed` engine-s of its own (`hold`); cross:
//                                         the crossing's world time as it would be were the run let go at `at`
//   cross  { at }                         the crossing
//   flyout { at }                         the world running again after the crossing (rate over 0.6)
//   rate   { rate }                       the world's clock rate, when it changes
//   retime { cross }                      the crossing moved (crossIn, a hold past the crossing released)
//   stop   {}                             step 0
// settle(): engine-s from the crossing until the last particle has stopped and its splash has faded.
import { onStep, stepOf, hasStep } from 'slidev-addon-stage'
import { bus } from '../lib/bus.js'

const RUNS = new Map()   // name → the runs built with it, the last one first
export const collisionRunOf = (name) => RUNS.get(name)?.[0] ?? null
export const APPROACH = 3.32

export function collisionRun(o, ctx, uni, approach, settle) {
  const name = o.name
  if (!(Number.isFinite(approach) && approach > 0)) approach = APPROACH
  const hold = Number.isFinite(o.hold) ? Math.max(0, o.hold) : null
  // `shift`: engine-s the run's clock is behind the engine's: the engine's time at the run's start (less its lead),
  // growing while the run is held
  let now = 0, shift = 0, cur, curK, crossedHeard = false, flewHeard = false, heardRate = 1
  let held = false, heldAt = 0, tail0 = 1, released = false, said = false, gone = false, quietStart = false
  const rt = () => now - shift
  const live = () => !gone && uni.uStart.value >= 0 && uni.uHide.value < 0

  const say = (quiet, past) => {
    said = true
    const cross = shift + uni.uTc.value
    bus.emit('start', { name, at: shift, cross, settle: cross + settle(), quiet: !!(quiet || past), past: !!past })
  }
  function start(lead = 0, { quiet = false } = {}) {
    const L = Math.max(0, Number(lead) || 0)
    shift = now - L
    uni.uStart.value = 0; uni.uTc.value = approach; uni.uHide.value = -1; uni.uTime.value = hold != null ? Math.min(L, hold) : L
    const past = L >= approach
    crossedHeard = past; flewHeard = past; held = false; released = false; said = false; quietStart = !!quiet
    // a run that will stand short of its crossing says no start until it is let go: nothing follows it to a
    // crossing that does not come
    if (!(hold != null && hold < approach)) say(quiet, past)
  }
  // a held run goes on from the moment it stands at (or, not yet there, will not stop at it)
  function release() {
    if (hold == null || released || !live()) return false
    released = true; held = false
    // a run moved here quietly, or already past its crossing (built again under a cue), is let go as quietly:
    // a loud start would begin a swell whose crossing never comes
    const past = rt() >= uni.uTc.value
    if (!said) say(quietStart || past, past)
    else bus.emit('retime', { name, cross: shift + uni.uTc.value })
    return true
  }
  function apply(k) {
    const on = k > 0
    if (cur === on && (!on || k === curK)) return
    const was = cur
    cur = on; curK = k
    if (bus.state.get(name) !== k) bus.set(name, k)        // the detector's `pulse` listens there
    if (on && was === true) { release(); return }           // one value over 0 to another: no new start
    if (on) start(o.lead)
    else if (live()) { uni.uHide.value = rt(); held = false; bus.emit('stop', { name }) }
  }
  const offs = [onStep(name, apply), bus.listen(name, apply)]
  if (name != null) queueMicrotask(() => {
    if (cur !== undefined || gone) return
    if (hasStep(name)) apply(stepOf(name))
    else if (bus.state.has(name)) apply(bus.state.get(name))
  })

  const busy = () => {
    if (gone || uni.uStart.value < 0) return false
    if (uni.uHide.value >= 0) return rt() - uni.uHide.value < 1.7
    return !held && rt() - uni.uTc.value < settle()
  }
  const handle = {
    name, approach, uniforms: uni,
    dead: () => gone,
    started: live,
    held: () => held,
    // engine-s since the run's start, and until its crossing (negative past it)
    elapsed: () => (live() ? rt() : null),
    toCrossing: () => (live() ? uni.uTc.value - rt() : null),
    // start again, `lead` s in (a slide's cue, for a run whose step is on: the stage's step stays as it is).
    // quiet: the run is moved, not begun: its `start` is `quiet`, so the sound goes on as it is
    restart(lead = 0, { quiet = false } = {}) {
      if (gone) return false
      cur = true; if (curK == null || !(curK > 0)) curK = 1
      if (!bus.state.get(name)) bus.set(name, curK)
      start(lead, { quiet }); return true
    },
    // stand `left` engine-s short of the crossing, unless the run is already on its way in (force: wherever it is).
    // A live run still short of its crossing is moved quietly; one not started, or one past its crossing (the slide
    // opened again: the crossing comes a second time), starts here with its sound
    standShort(left = 0.27, { force = false } = {}) {
      if (gone) return false
      const d = handle.toCrossing()
      if (!force && d != null && d > 0.02 && d < approach + 0.2) return false
      return handle.restart(Math.max(0, approach - left), { quiet: live() && d != null && d > 0 })
    },
    // the crossing `s` engine-s from now (a cue lands it on a downbeat)
    crossIn(s) {
      if (!live() || crossedHeard) return false
      uni.uTc.value = rt() + Math.max(0, s)
      if (said) bus.emit('retime', { name, cross: uni.uTc.value + shift })
      return true
    },
    // let a held run go on (as a step to another value over 0 does)
    release,
  }
  if (name != null) RUNS.set(name, [handle, ...(RUNS.get(name) || [])])

  return {
    busy, handle,
    update(t) {
      if (gone) return
      now = t
      const was = held
      held = hold != null && !released && live() && t - shift >= hold - 1e-6
      if (held) shift = t - hold
      uni.uTime.value = held ? hold : t - shift
      if (held && !was) bus.emit('held', { name, at: t, elapsed: hold, cross: shift + uni.uTc.value })
      const rate = ctx.rate ? ctx.rate() : 1
      // the streak follows the world's rate, eased a frame at a time as in the talks. Held, the run looks as it does
      // in a world slowed to a stop (heads are points, no streaks): the streak dies away with the engine's time, not
      // with the count of frames, so a held moment is the same picture however many frames brought it
      if (held) {
        if (!was) { heldAt = t; tail0 = uni.uTail.value }
        uni.uTail.value = tail0 * Math.exp(-(t - heldAt) / 0.16)
      } else uni.uTail.value += (Math.min(3, rate) - uni.uTail.value) * 0.1
      if (Math.abs(rate - heardRate) > 0.05) { heardRate = rate; bus.emit('rate', { name, rate }) }
      if (!crossedHeard && live() && uni.uTime.value >= uni.uTc.value) { crossedHeard = true; bus.emit('cross', { name, at: t }) }
      // the fly-out: the world running again after the crossing (at once, with no rate)
      if (crossedHeard && !flewHeard && live() && !held && rate > 0.6) { flewHeard = true; bus.emit('flyout', { name, at: t }) }
    },
    dispose() {
      gone = true
      for (const off of offs.splice(0)) off()
      const l = (RUNS.get(name) || []).filter((h) => h !== handle)
      if (l.length) RUNS.set(name, l); else RUNS.delete(name)
    },
  }
}
