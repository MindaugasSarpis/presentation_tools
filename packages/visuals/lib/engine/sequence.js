// A forming sequence (pure JS): a scene that forms after a delay, lights things in order on a clock, turns, and on a
// later step plays a second clock (globe: the Earth appearing outward from Europe, the institutes lighting from CERN
// with Vilnius last, then the projects' arcs going out). A state machine the stage's shell (stage.js) runs each frame,
// as it runs the steps' (steps.js, where the interface is); the tests run it in Node. Its numbers are globe 2.0.0's
// controller's, in the same order of operations, so a migrated unit's uniforms are its builder's frame for frame.
//
// The spec's `sequence`:
//   rise: { over: 1.9, reveal: 1.2 }   from the forming the form comes up over `over` s (smootherstep): the channel
//                                    `rise` (0..1) and `reveal` (rise × reveal: a reveal outward that runs past 1, so
//                                    its far edge finishes)
//   clocks: { <name>: { at, fade?, busy? } }   seconds, as channels. A clock no state runs is the forming's: at
//                                    − `at` as the form forms, counting while it shows (formed whole: long run, the
//                                    `whole` offset past); busy: seconds from the forming the form is busy for
//                                    (unless formed whole: then the rise). A clock a state `run`s starts `at` s after
//                                    the state's arrival (or the forming, if later), runs while its state holds and
//                                    goes on after it for as long as its level fades out over `fade` s (the channel
//                                    named as the clock), then stops; back in its state before it has, it goes on.
//                                    busy: { part, plus }: busy until the part's duration (its form's) and `plus` s
//                                    after the clock starts
//   lit: { clock, after, rate }      the channel `lit` rises (at `rate` a second, exponentially) once the clock is past
//                                    `after` s (at once, formed whole), and falls so when the form is hidden… never:
//                                    it is set again as the form next forms
//   dim: { rate }                    the channel `dim` goes to its state's `dim` (default 1), at `rate` a second
//   far: { from: 40, over: 25 }      (m.far, read by the shell) it fades out from `from` units off the camera over `over`
//   whole: 1000                      a whole forming's long-run offset, s
//
// A step state (steps.<k>): show: none hides it at once (its state clocks stopped); otherwise it shows, and
//   form: { delay, whole }           arriving from hidden at this state: it forms `delay` s later; whole: formed as if
//                                    long under way (the forming clocks long run, lit up, dim at this state's)
//   turn: { from, by, tau, creep } | { to, hold, over, sway, start }   motions/turn.js
//   dim: d, run: [clock, …]
//
//   sequence(R) → the machine (steps.js) with busyUntil(); out: { shown, lon (the longitude at the centre, the turn),
//   channels: { rise, reveal, lit, dim, <clock>: seconds, <clock>.fade: level } }. A part's channels (`channels: { level,
//   clock, dim, lit }`) name the ones that drive it. Its pins are sent while it shows and its first part's level is over
//   ½. A frame first begins the sequence (begin, below) and takes at most 0.25 s of world time.
import { sm5, near, isTo, easeAt, toAt } from './motions/turn.js'
import { stateAt } from './steps.js'

export function sequence(R) {
  const S = R.sequence || {}, steps = R.steps || {}
  const keys = Object.keys(steps).map(Number).sort((a, b) => a - b)
  const clocks = S.clocks || {}
  const runBy = new Set(keys.flatMap((k) => steps[k].run || []))
  const forming = Object.keys(clocks).filter((c) => !runBy.has(c)), running = Object.keys(clocks).filter((c) => runBy.has(c))
  const ease = keys.map((k) => steps[k].turn).find((x) => x && !isTo(x)) || { from: 0, by: 0, tau: 1, creep: 0 }
  const rise = { over: S.rise?.over ?? 1, reveal: S.rise?.reveal ?? 1 }, WHOLE = S.whole ?? 1000
  const lon0 = ease.from ?? 0
  let shown = false, whole = false, tForm = 0, begun = false, band = null, busyUntil = 0
  let cBase = lon0, cT = 0, cTurn = ease.by ?? 0, cNow = lon0, fFrom = lon0, fT = 0
  let lit = 0, dim = 1
  const start = Object.fromEntries(running.map((c) => [c, null])), fade = Object.fromEntries(running.map((c) => [c, 0]))
  const ch = { rise: 0, reveal: 0, lit: 0, dim: 1 }
  for (const c of Object.keys(clocks)) ch[c] = -1
  for (const c of running) ch[`${c}.fade`] = 0
  const out = { shown: false, lon: lon0, channels: ch }
  const names = R.parts.map((p) => p.channels || {})
  const channel = (i, key) => (names[i][key] == null ? undefined : ch[names[i][key]])
  const bandState = () => (band == null ? null : steps[band])
  const runs = (st, c) => !!st && (st.run || []).includes(c)
  const clockBusy = (c, s0) => {
    const b = clocks[c].busy
    if (b == null) return -Infinity
    return typeof b === 'number' ? s0 + b : s0 + (b.part ? R.durations?.[b.part] ?? 0 : 0) + (b.plus ?? 0)
  }

  function enter(at, t) {
    const turn = at.st.turn, prev = bandState()
    if (isTo(turn)) {
      fFrom = near(cNow, turn.to); fT = whole ? tForm : t
      const ends = []
      for (const c of at.st.run || []) { if (start[c] == null) start[c] = Math.max(t, tForm) + clocks[c].at; ends.push(clockBusy(c, start[c])) }
      busyUntil = Math.max(busyUntil, ...ends, fT + turn.hold + turn.over)
    } else {
      if (isTo(prev?.turn)) { cBase = cNow; cT = t; cTurn = 0 }   // back from a turn to a target: on from where it stands
      const ends = []
      for (const c of at.st.run || []) { if (start[c] == null) start[c] = Math.max(t, tForm) + clocks[c].at; ends.push(clockBusy(c, start[c])) }
      if (ends.length) busyUntil = Math.max(busyUntil, ...ends)
    }
    band = at.at
  }

  // the data came after the forming's start (a slow line, a page opened on its slide): the sequence starts now,
  // whole, not part-way through
  function begin(t) {
    if (!shown || begun) return
    begun = true
    const late = t - tForm
    if (late > 0) {
      tForm += late; cT += late
      if (isTo(bandState()?.turn) && whole) fT += late
      for (const c of running) if (start[c] != null) start[c] += late
      busyUntil += late
    }
  }

  return {
    out, perPart: true, far: { from: S.far?.from ?? 40, over: S.far?.over ?? 25 },
    channel, raw: (i) => channel(i, 'level'),
    on: () => out.shown,
    busy: (t) => out.shown && (t == null || t < busyUntil),
    pinned: () => out.shown && (channel(0, 'level') ?? 1) > 0.5,
    busyUntil: () => busyUntil,
    fresh(t, s) {
      const at = stateAt(steps, s)
      if (!at || at.st.show === 'none') {
        shown = false; band = null
        for (const c of running) { start[c] = null; fade[c] = 0 }
        out.shown = false
        return
      }
      if (!shown) {
        // from nothing: it forms, `delay` s on; formed whole at a state that says so
        const form = at.st.form || {}
        shown = true; whole = !!form.whole; begun = false
        tForm = t + (form.delay ?? 0)
        ch.reveal = 0; ch.rise = 0
        lit = whole ? 1 : 0; dim = whole ? at.st.dim ?? 1 : 1
        cBase = lon0; cT = tForm; cTurn = ease.by ?? 0; cNow = whole ? at.st.turn?.start ?? lon0 : lon0
        let b = whole ? rise.over : -Infinity
        if (!whole) for (const c of forming) if (typeof clocks[c].busy === 'number') b = Math.max(b, clocks[c].busy)
        busyUntil = tForm + (Number.isFinite(b) ? b : rise.over)
        band = null
      }
      if (band !== at.at) enter(at, t)
      out.shown = shown
    },
    frame(t, dt) {
      begin(t)
      dt = Math.min(0.25, dt)
      const e = t - tForm
      const show = shown ? sm5(e / rise.over) : 0
      ch.reveal = shown ? rise.reveal * show : 0
      ch.rise = show
      for (const c of forming) ch[c] = !shown ? -1 : whole ? e + WHOLE : e - clocks[c].at
      if (S.lit) {
        const on = shown && (whole || ch[S.lit.clock] > S.lit.after)
        lit += ((on ? 1 : 0) - lit) * Math.min(1, dt * S.lit.rate)
      }
      ch.lit = lit
      const st = bandState()
      if (S.dim) dim += ((st?.dim ?? 1) - dim) * Math.min(1, dt * S.dim.rate)
      ch.dim = dim
      const turn = st?.turn
      if (isTo(turn)) cNow = toAt(turn, fFrom, t - fT - turn.hold)
      else cNow = easeAt(ease, cBase, cTurn, Math.max(0, t - cT))
      out.lon = cNow
      for (const c of running) {
        const fadeTo = runs(st, c) && start[c] != null ? 1 : 0
        fade[c] = Math.max(0, Math.min(1, fade[c] + (fadeTo ? 1 : -1) * dt / clocks[c].fade))
        if (!fadeTo && fade[c] <= 0) start[c] = null
        ch[c] = start[c] == null ? -1 : t - start[c]
        ch[`${c}.fade`] = fade[c]
      }
    },
  }
}
