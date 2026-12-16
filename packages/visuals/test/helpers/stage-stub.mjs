// A stand-in for slidev-addon-stage in Node (the tests): the step bus and stepper() as the stage has them, and its grain helpers
// (packages/stage/stage/steps.js), without Vue or a page.
const state = new Map(), subs = new Map()
export const stepOf = (name) => state.get(name)
export const hasStep = (name) => state.has(name)
export function onStep(name, fn) {
  if (!subs.has(name)) subs.set(name, new Set())
  subs.get(name).add(fn)
  return () => subs.get(name).delete(fn)
}
export function setStep(name, k) { state.set(name, k); for (const fn of [...(subs.get(name) || [])]) fn(k) }
export function stepper(name, initial = 0) {
  const s = { step: state.get(name) ?? initial, prev: initial, fresh: state.has(name), off: () => {} }
  s.off = onStep(name, (k) => { s.prev = s.step; s.step = k; s.fresh = true })
  return s
}
// the stage's twinkle level (stage/twinkle.js): one uniform object every builder shares
export const twinkleUniform = { value: 1 }
export function resetSteps() { state.clear(); subs.clear() }
// the stage's grain helpers as they are (packages/stage/stage/grains.js: three and the page-wide twinkle uniform only)
export { GRAIN_GLSL, GRAIN_FRAG, NEAR, grainMaterial, grainPoints, grainGeometry } from '../../../stage/stage/grains.js'
