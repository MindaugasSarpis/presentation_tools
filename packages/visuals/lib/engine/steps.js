// A scene's steps as a state machine (pure JS; the stage's shell, stage.js, runs it each frame, the tests in Node).
//
// The step bus value k selects the state with the largest key ≤ k (none: hidden). A state:
//   show: all | none | [part, …]   which parts show (a part's own `show: [k, …]` narrows it to those bus values)
//   fade: 0.8                      seconds for a part to come up or go (world time)
//   snap: { from: [k, …] }         arriving from one of these steps, what shows is whole at once (a clip's hand-off:
//                                  the picture under the clip is already the live one)
//   swing: { deg, period, ease, settle: 3, pivot }   the whole form turns ±deg about the vertical through `pivot`
//                                  (an anchor or [x, y, z]) once a `period`, eased in over `ease` s from the pose it
//                                  was at; leaving it, the swing dies away over `settle` s
//   timeline: [{ at, show, over, stagger?, name?, tile?, labels? }]   on each arrival: what `show` names comes up from
//                                  `at` s over `over` s; `busy` until the last entry's `end` (scene.js), and `hold` s
//                                  more. `show`: a part, a list of parts, or `<part>.where(class=a|b)`: the items of a
//                                  part that comes up by its order (a tower-field) whose class is one of those, one
//                                  after another `stagger` s apart (the rise motion draws them; scene.js revealOf)
//                                  A part that comes up by its order is whole at its entry's `at` (its grains do the
//                                  rest); any other part fades up over `over`.
//   hold: 0                        s the timeline stays busy after its last entry's end (the words still rising)
//   ease: linear | smooth          the fades' curve: smooth is smoothstep of the linear level (what a part is drawn at;
//                                  `raw` keeps the linear one)
//
// A state machine, as the shell runs it (this one; the forming sequence, sequence.js):
//   m.fresh(t, step, prev)         the bus moved to `step` (from `prev`)
//   m.frame(t, dt, step)           on to world time t, dt s after the shell's last frame (run once the data is in)
//   m.out                          the frame's { shown (drawn at all), show (the one level, when not perPart), angle and
//                                  pivot (the swing), lon (a sphere frame's turn), t0 (when the timeline last began: the
//                                  rise motion's clock and the labels'; null before any) }
//   m.channel(i, key)              part i's level, clock, dim or lit (undefined: the look's default)
//   m.raw(i)                       part i's linear level (labels rise with it)
//   m.perPart                      a level per part (else one for every part: the grain looks' uShow)
//   m.on(step)                     whether the state at `step` shows the scene (busy while its data is on its way)
//   m.busy(t) · m.pinned()         busy at t (the last frame's time); whether the pins are sent
//   m.far                          { from, over }: it fades out that far from the camera; null: it does not
//
//   stateAt(states, k) → { at, st } | null   the state with the largest key ≤ k (both machines, the Scienced target)
//   shows(st, at, part)            whether state `st` (its key `at`) shows the part
export const DEFAULT_FADE = 0.8

export function stateAt(states, k) {
  let at = null
  for (const key of Object.keys(states).map(Number).sort((a, b) => a - b)) if (key <= k) at = key
  return at == null ? null : { at, st: states[at] }
}
export const shows = (st, at, part) => (!Array.isArray(part.show) || part.show.includes(at)) && (st.show === 'all' || (Array.isArray(st.show) && st.show.includes(part.id)))

export function machine(R) {
  const NONE = { at: null, st: { show: 'none', fade: DEFAULT_FADE } }
  const stateOf = (k) => stateAt(R.steps, k) || NONE
  const perPart = Object.values(R.steps).some((s) => Array.isArray(s.show) || s.timeline?.length) || R.parts.some((p) => Array.isArray(p.show))
  const list = (x) => (Array.isArray(x) ? x : [x])
  // the entry that shows part i whole: its `targets` (scene.js) when resolved, else its `show` by name
  const wholeIn = (e, i) => (e.targets ? e.targets.some((x) => x.index === i && !x.where) : list(e.show).includes(R.parts[i].id))
  const smooth = (x) => x * x * (3 - 2 * x)
  let show = 0, raw = 0, amp = 0, swingFrom = null, tlStart = null, tlEnd = 0, tl = null
  const levels = new Float64Array(R.parts.length), eased = new Float64Array(R.parts.length)
  let drawn = levels, cfg = Object.values(R.steps).find((s) => s.swing)?.swing || null
  const out = { shown: false, show: 0, angle: 0, pivot: null, t0: null }

  return {
    perPart, out, far: null,
    on: (k) => { const { st, at } = stateOf(k); return R.parts.some((p) => shows(st, at, p)) },
    busy: (t) => tl != null && t - tlStart < tlEnd,
    pinned: () => out.shown,
    channel: (i, key) => (key === 'level' ? (perPart ? drawn[i] : show) : undefined),
    raw: (i) => (perPart ? levels[i] : raw),
    fresh(t, step, prev) {
      const { st, at } = stateOf(step)
      if (st.swing && amp <= 0) swingFrom = t   // from rest: the swing starts at the pose it was at
      if (st.snap?.from?.includes(prev)) { show = 1; for (let i = 0; i < levels.length; i++) if (shows(st, at, R.parts[i])) levels[i] = 1 }
      tl = st.timeline?.length ? st.timeline : null
      tlStart = t; tlEnd = tl ? Math.max(...tl.map((e) => e.end ?? (e.at ?? 0) + (e.over ?? 0))) + (st.hold ?? 0) : 0
      if (tl) out.t0 = t
    },
    frame(t, dt, step) {
      const { st, at } = stateOf(step), fade = st.fade ?? DEFAULT_FADE, eases = st.ease === 'smooth'
      if (perPart) {
        for (let i = 0; i < levels.length; i++) {
          const entry = tl && tl.find((e) => wholeIn(e, i))
          if (entry) { const u = t - tlStart - (entry.at ?? 0); levels[i] = entry.over && !R.parts[i].reveal ? Math.min(1, Math.max(0, u / entry.over)) : u >= 0 ? 1 : 0 }
          else levels[i] = shows(st, at, R.parts[i]) ? Math.min(1, levels[i] + dt / fade) : Math.max(0, levels[i] - dt / fade)
        }
        if (eases) for (let i = 0; i < levels.length; i++) eased[i] = smooth(levels[i])
        drawn = eases ? eased : levels
        show = Math.max(0, ...drawn)
      } else show = st.show === 'all' ? Math.min(1, show + dt / fade) : Math.max(0, show - dt / fade)
      raw = show
      if (eases && !perPart) show = smooth(show)
      if (st.swing) cfg = st.swing
      const deg = Number(cfg?.deg) || 0, period = Number(cfg?.period) || 96, ease = Number(cfg?.ease) || 12, settle = Number(cfg?.settle) || 3
      // the swing grows over `ease` s and dies away over `settle` s when its step is left: no snap back
      amp = st.swing ? Math.min(1, amp + dt / ease) : Math.max(0, amp - dt / settle)
      out.angle = swingFrom != null && deg && amp > 0 ? deg * Math.PI / 180 * Math.sin((t - swingFrom) / period * Math.PI * 2) * amp * amp * (3 - 2 * amp) : 0
      out.pivot = cfg?.pivot ?? null
      out.show = show; out.shown = show > 0.002
    },
  }
}
