// A stand-in for slidev-addon-stage in Node (the tests): the step bus and stepper() as the stage has them, and its grain helpers
// (packages/stage/stage/steps.js), without Vue or a page.
const state = new Map(), subs = new Map()
export const stepOf = (name) => state.get(name)
export const hasStep = (name) => state.has(name)
export function onStep(name, fn) {
  if (!subs.has(name)) subs.set(name, new Set())
  subs.get(name).add(fn)
  return () => subs.get(name)?.delete(fn)
}
// { at }: the world time a scheduled step was due at (the stage's tickSteps); a stepper keeps it as `at`
export function setStep(name, k, { at = null } = {}) { state.set(name, k); for (const fn of [...(subs.get(name) || [])]) fn(k, at) }
export function stepper(name, initial = 0) {
  const s = { step: state.get(name) ?? initial, prev: initial, fresh: state.has(name), at: null, off: () => {} }
  s.off = onStep(name, (k, at) => { s.prev = s.step; s.step = k; s.at = at ?? null; s.fresh = true })
  return s
}
// the stage's twinkle level (stage/twinkle.js): one uniform object every builder shares
export const twinkleUniform = { value: 1 }
export function resetSteps() { state.clear(); subs.clear(); waiting.clear() }
// a step scheduled and not yet due (the stage's setStepLater / setStepAt): a test says which names wait
const waiting = new Set()
export const stepWaiting = (name) => waiting.has(name)
export function setWaiting(name, on = true) { if (on) waiting.add(name); else waiting.delete(name) }
// the stage's grain helpers as they are (packages/stage/stage/grains.js: three and the page-wide twinkle uniform only)
export { GRAIN_GLSL, GRAIN_FRAG, NEAR, grainMaterial, grainPoints, grainGeometry } from '../../../stage/stage/grains.js'
