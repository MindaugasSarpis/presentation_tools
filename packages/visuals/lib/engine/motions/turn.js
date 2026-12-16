// The turn of a sphere frame about its own axis (design §3.3, the whole form's motions): the longitude C at the
// centre of the view, as a step state's `turn` says. Pure JS; sequence.js runs it, the stage turns the grains by
// Rz(roll) · Rx(tilt) · Ry(−C) (the shell, stage.js).
//
//   ease  { from, by, tau, creep }   C = base − by · (1 − e^(−x / tau)) − creep · x, x the seconds since it began:
//                                    `by` degrees, most of it in the first 3 tau, easing into a creep for as long as
//                                    the state holds. Formed at this state, it begins at `from` as the form appears;
//                                    arriving from a `to` state, it goes on from where it stands, creeping only
//   to    { to, hold, over, sway: { deg, period }, start }   from where it stands (brought within half a turn of
//                                    `to`; `start` when the form is formed at this state) it holds `hold` s, turns to
//                                    `to` over `over` s (smootherstep) and then sways `deg` from there, from rest
//                                    (1 − cos), once a `period`
//
//   isTo(turn) · easeAt(turn, base, by, x) · toAt(turn, from, x) · near(a, b) · sm5(x)
export const sm5 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10) }
export const near = (a, b) => b + ((a - b + 540) % 360) - 180   // a, brought within half a turn of b
export const isTo = (turn) => turn != null && turn.to != null

// x: seconds since the ease began (never negative)
export const easeAt = (turn, base, by, x) => base - by * (1 - Math.exp(-x / turn.tau)) - turn.creep * x

// x: seconds since the turn began, less its hold
export function toAt(turn, from, x) {
  const k = sm5(x / turn.over), y = Math.max(0, x - turn.over)
  const deg = turn.sway?.deg ?? 0, period = turn.sway?.period ?? 90
  return from + (turn.to - deg * (1 - Math.cos(2 * Math.PI * y / period)) - from) * k
}
