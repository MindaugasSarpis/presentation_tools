// The time warp of a shot (lib/shot/warp.mjs): output time → world time through the stage's own rate keys
// (smoothstep between keys, the last holding), the stage's frame-stepped clock, and the stall check.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rateKeys, rateAt, worldAt, outputAt, anchorKeys, stageWorldAt, stageFrame, stageTime, stalls, warpPng, stepOf } from '../lib/shot/warp.mjs'
import { rampKeys, rampAt } from '../../stage/stage/clock.js'
import { decodePng } from '../lib/png.mjs'

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`)

test('rate keys are the stage\'s own: sorted, clamped, from 1 at 0', () => {
  const k = [[2, 0.25], [1, 1], [5, 20]]
  assert.deepEqual(rateKeys(k), rampKeys(k, 1))
  for (const t of [0, 0.5, 1, 1.3, 2, 3.7, 5, 9]) near(rateAt(rateKeys(k), t), rampAt(rampKeys(k, 1), t))
})

test('world time is the exact integral of the smoothstep rate', () => {
  const k = rateKeys([[1, 1], [2, 0.25], [4, 0.25], [5, 1]])
  near(worldAt(k, 1), 1)
  // a smoothstep from 1 to 0.25 over 1 s: the mean is the midpoint, 0.625
  near(worldAt(k, 2), 1.625)
  near(worldAt(k, 4), 1.625 + 0.5)
  near(worldAt(k, 5), 2.125 + 0.625)
  near(worldAt(k, 7), 2.75 + 2)
  // numerically, against the stage's rampAt
  let w = 0; const n = 200000, T = 6.3
  for (let i = 0; i < n; i++) w += rampAt(k, (i + 0.5) * T / n) * T / n
  near(worldAt(k, T), w, 1e-8)
})

test('output time is the inverse of world time; a stand-still gives its first moment', () => {
  const k = rateKeys([[1, 1], [2, 0.25], [4, 0.25], [5, 1]])
  for (const T of [0, 0.3, 1.5, 2.7, 4.2, 6]) near(outputAt(k, worldAt(k, T)), T, 1e-9)
  const z = rateKeys([[1, 1], [1.5, 0], [3, 0], [3.5, 1]])
  const W = worldAt(z, 2)
  // the smoothstep meets 0 with zero slope: W is flat to double precision within a few µs of 1.5
  near(outputAt(z, W), 1.5, 1e-4)
})

test('keys anchored on an event: the anchor\'s output time is solved so the event keeps its world time', () => {
  // fcc6's slow motion: the crossing at world 17.42, keys relative to its output time
  const rel = [[-0.9, 1], [-0.3, 1 / 12], [2.2, 1 / 12], [4.4, 0.35], [6.347, 1]]
  const { keys, anchorT } = anchorKeys(rel, 17.42)
  near(worldAt(keys, anchorT), 17.42, 1e-9)
  // the finale study's own arithmetic: 17.97 s by the integral (§3.4)
  near(anchorT, 17.97, 0.01)
  assert.equal(keys[0][0], 0)
  assert.ok(keys.every((x, i) => i === 0 || x[0] > keys[i - 1][0]))
})

const STEP = stepOf(50)
test('the stage\'s clock under the recorder: world time is the right-hand sum over one step a frame', () => {
  const k = rateKeys([[1, 1], [2, 0.25]])
  // at rate 1 the sum is the time on the frame grid
  near(stageWorldAt(k, 0.5, STEP), 0.5, 1e-12)
  near(stageWorldAt(k, 0.51, STEP), 0.5, 1e-12)
  // slowing down, the right-hand sum lags the integral by about half a frame times the change of rate
  const lag = worldAt(k, 3) - stageWorldAt(k, 3, STEP)
  // half a step times the drop: 0.01 × 0.75
  near(lag, 0.0075, 2e-4)
  // from 1 to 1/12 the event lags about 0.11 s of output at 1/12
  const s = rateKeys([[1, 1], [1.6, 1 / 12]])
  const W = worldAt(s, 1.6) + 0.1
  const late = stageTime(s, W, STEP) - outputAt(s, W)
  assert.ok(late > 0.09 && late < 0.13, `late ${late}`)
})

test('an event\'s frame: the first output frame that has the world past it (frame i: i steps)', () => {
  const k = rateKeys([[0, 1]])
  // world 1.0 is reached on step 50, which output frame 50 shows (frame 0 is the world at 0, index.json's world0):
  // the recorder's event log counts so (test-rings, rc.10: the rings' step at world 0.5 on frame 25)
  assert.equal(stageFrame(k, 1.0, { fps: 50 }), 50)
  assert.equal(stageFrame(k, 1.001, { fps: 50 }), 51)
  // a lead (the world ran before the take's first frame) moves the frame earlier
  assert.equal(stageFrame(k, 1.0, { fps: 50, phase: 0.04 }), 48)
  assert.equal(stageFrame(k, 0, { fps: 50 }), 0)
})

test('the stall check: a slow span is a stall unless the spec says hold', () => {
  const k = rateKeys([[1, 1], [1.2, 0.05], [4, 0.05], [4.2, 1]])
  const s = stalls(k, 6, { min: 0.1, window: 0.5 })
  assert.equal(s.length, 1)
  assert.ok(s[0].from >= 1 && s[0].from < 1.5 && s[0].to > 3.8 && s[0].to <= 4.3, JSON.stringify(s[0]))
  assert.equal(s[0].held, false)
  const h = stalls(k, 6, { min: 0.1, window: 0.5, holds: [[1, 4.5]] })
  assert.equal(h[0].held, true)
  assert.equal(stalls(rateKeys([[0, 1]]), 6, { min: 0.1 }).length, 0)
})

test('the warp\'s plot is a PNG of the size asked', () => {
  const k = rateKeys([[1, 1], [2, 0.25], [4, 0.25], [5, 1]])
  const png = warpPng(k, { length: 8, events: [{ name: 'crossing', t: 3, world: worldAt(k, 3) }], stalls: [], w: 400, h: 240 })
  const img = decodePng(png)
  assert.equal(img.w, 400); assert.equal(img.h, 240)
})
