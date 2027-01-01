// The kit's symbol markup (demo/fmt.js).
import test from 'node:test'
import assert from 'node:assert/strict'
import { sym } from '../demo/fmt.js'

const X = 'x\u0304'
test('a bar over a letter: inside the stars, after them, in upright text and in a fraction; the letter stands alone', () => {
  const bar = { t: 'x', i: true, bar: true }
  assert.deepEqual(sym(`*${X}* = 7`), [bar, { t: ' = 7', i: false }])
  assert.deepEqual(sym('*x*\u0304 = 7'), [bar, { t: ' = 7', i: false }])
  assert.deepEqual(sym(`*x_i* − *${X}*`), [{ t: 'x', i: true }, { t: 'i', i: true, pos: 'sub' }, { t: ' − ', i: false }, bar])
  assert.deepEqual(sym(`a${X}b`), [{ t: 'a', i: false }, { t: 'x', i: false, bar: true }, { t: 'b', i: false }])
  assert.deepEqual(sym(`[*${X}*|2]`), [{ frac: [[bar], [{ t: '2', i: false }]] }])
  assert.deepEqual(sym('*\u0233*'), [{ t: 'y', i: true, bar: true }], 'ȳ, one sign')
  assert.deepEqual(sym('\u0304a'), [{ t: 'a', i: false }], 'nothing to stand over')
})

test('no bar: as before', () => {
  assert.deepEqual(sym('*σ_i* = 0.7, *b*~ y~'), [{ t: 'σ', i: true }, { t: 'i', i: true, pos: 'sub' }, { t: ' = 0.7, ', i: false }, { t: 'b', i: true, hat: true }, { t: ' ŷ', i: false }])
})
