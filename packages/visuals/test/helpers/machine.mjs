// Runs a state machine (lib/engine/steps.js) frame by frame as the stage's shell does: a new bus value first, then the
// frame, dt from the last one. → (t, stepper) → { levels, raw, t0 } (a level per part)
export function ticker(m, n) {
  let last = null
  return (t, s) => {
    const dt = last == null ? 0 : Math.max(0, t - last); last = t
    if (s.fresh) { s.fresh = false; m.fresh(t, s.step, s.prev) }
    m.frame(t, dt, s.step)
    return { levels: Array.from({ length: n }, (_, i) => m.channel(i, 'level')), raw: Array.from({ length: n }, (_, i) => m.raw(i)), t0: m.out.t0 }
  }
}
