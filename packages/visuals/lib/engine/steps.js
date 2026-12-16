// A scene's steps as a state machine (pure JS; the stage target runs it each frame, the tests in Node).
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
//                                  after another `stagger` s apart (the stage's rise motion draws them; scene.js revealOf)
//                                  A part that comes up by its order is whole at its entry's `at` (its grains do the
//                                  rest); any other part fades up over `over`.
//   hold: 0                        s the timeline stays busy after its last entry's end (the words still rising)
//   ease: linear | smooth          the fades' curve: smooth is smoothstep of the linear level (what a part is drawn at;
//                                  `raw` keeps the linear one)
//
//   machine(R) → { perPart, tick(t, s) → { show, levels, raw, angle, pivot, t0 }, busy(t) }
//   s: the stage's stepper ({ step, prev, fresh }); tick clears `fresh`. `show` is the one level when no state
//   shows a part on its own (perPart false); else `levels` holds a level per part, in the spec's order. `t0`: when the
//   timeline last began (the rise motion's clock and the labels'; null before any).
export const DEFAULT_FADE = 0.8

export function machine(R) {
  const keys = Object.keys(R.steps).map(Number).sort((a, b) => a - b)
  const ids = R.parts.map((p) => p.id)
  const states = Object.fromEntries(keys.map((k) => [k, R.steps[k]]))
  const NONE = { show: 'none', fade: DEFAULT_FADE }
  const stateAt = (k) => { let st = null, at = null; for (const key of keys) if (key <= k) { st = states[key]; at = key } return st ? { st, at } : { st: NONE, at: null } }
  const perPart = Object.values(states).some((s) => Array.isArray(s.show) || s.timeline?.length) || R.parts.some((p) => Array.isArray(p.show))
  const shows = (st, at, i) => {
    const own = R.parts[i].show
    if (Array.isArray(own) && !own.includes(at)) return false
    return st.show === 'all' || (Array.isArray(st.show) && st.show.includes(ids[i]))
  }
  const list = (x) => (Array.isArray(x) ? x : [x])
  // the entry that shows part i whole: its `targets` (scene.js) when resolved, else its `show` by name
  const wholeIn = (e, i) => (e.targets ? e.targets.some((x) => x.index === i && !x.where) : list(e.show).includes(ids[i]))
  const reveals = R.parts.map((p) => !!p.reveal)
  const smooth = (x) => x * x * (3 - 2 * x)
  let show = 0, last = null, amp = 0, swingFrom = null, tlStart = null, tlEnd = 0, tl = null, t0 = null
  const levels = new Float64Array(ids.length), eased = new Float64Array(ids.length)
  let cfg = Object.values(states).find((s) => s.swing)?.swing || null

  return {
    perPart,
    busy: (t) => tl != null && t - tlStart < tlEnd,
    tick(t, s) {
      const dt = Math.max(0, t - (last ?? t)); last = t
      if (s.fresh) {
        s.fresh = false
        const { st, at } = stateAt(s.step)
        if (st.swing && amp <= 0) swingFrom = t   // from rest: the swing starts at the pose it was at
        if (st.snap?.from?.includes(s.prev)) { show = 1; for (let i = 0; i < levels.length; i++) if (shows(st, at, i)) levels[i] = 1 }
        tl = st.timeline?.length ? st.timeline : null
        tlStart = t; tlEnd = tl ? Math.max(...tl.map((e) => e.end ?? (e.at ?? 0) + (e.over ?? 0))) + (st.hold ?? 0) : 0
        if (tl) t0 = t
      }
      const { st, at } = stateAt(s.step), fade = st.fade ?? DEFAULT_FADE, eases = st.ease === 'smooth'
      if (perPart) {
        for (let i = 0; i < levels.length; i++) {
          const entry = tl && tl.find((e) => wholeIn(e, i))
          if (entry) { const u = t - tlStart - (entry.at ?? 0); levels[i] = entry.over && !reveals[i] ? Math.min(1, Math.max(0, u / entry.over)) : u >= 0 ? 1 : 0 }
          else levels[i] = shows(st, at, i) ? Math.min(1, levels[i] + dt / fade) : Math.max(0, levels[i] - dt / fade)
        }
        if (eases) { for (let i = 0; i < levels.length; i++) eased[i] = smooth(levels[i]); show = Math.max(0, ...eased) }
        else show = Math.max(0, ...levels)
      } else show = st.show === 'all' ? Math.min(1, show + dt / fade) : Math.max(0, show - dt / fade)
      const raw = show
      if (eases && !perPart) show = smooth(show)
      if (st.swing) cfg = st.swing
      const deg = Number(cfg?.deg) || 0, period = Number(cfg?.period) || 96, ease = Number(cfg?.ease) || 12, settle = Number(cfg?.settle) || 3
      // the swing grows over `ease` s and dies away over `settle` s when its step is left: no snap back
      amp = st.swing ? Math.min(1, amp + dt / ease) : Math.max(0, amp - dt / settle)
      let angle = 0
      if (swingFrom != null && deg && amp > 0) angle = deg * Math.PI / 180 * Math.sin((t - swingFrom) / period * Math.PI * 2) * amp * amp * (3 - 2 * amp)
      return { show, levels: eases && perPart ? eased : levels, raw: perPart ? levels : [raw], angle, pivot: cfg?.pivot ?? null, t0 }
    },
  }
}
