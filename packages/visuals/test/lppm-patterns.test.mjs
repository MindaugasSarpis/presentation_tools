// LPPM's iterated decisions as shot recipes (lib/engine/recipes/shot/, docs/visual-engine/lppm-patterns.md).
// A shot's `recipes:` is not expanded by the compiler yet (lppm-patterns.md, X1), so the shots keep their values
// written out; these fixtures hold each recipe to them: with its defaults it gives lppm-finale's values, and with
// test-rings' params it gives test-rings' (notes aside).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { parse } from 'yaml'
import { loadRecipe, fill, expandRecipes } from '../lib/engine/recipes.mjs'

const SHOT_RECIPES = new URL('../lib/engine/recipes/shot/', import.meta.url)
const shot = (id) => parse(readFileSync(new URL(`../shots/${id}/shot.yaml`, import.meta.url), 'utf8'))
const finale = shot('lppm-finale'), rings = shot('test-rings')

// a recipe's fragment with the params given and the defaults (as recipes.mjs does for a scene's use)
function expand(name, given = {}) {
  const r = loadRecipe(name, SHOT_RECIPES)
  assert.equal(r.for, 'shot', `${name} is a shot recipe`)
  const vars = {}
  for (const k of Object.keys(given)) assert.ok(k in r.params, `${name}: no param '${k}'`)
  for (const [k, p] of Object.entries(r.params)) {
    if (k in given) {
      if (r.check[k]) assert.ok(r.check[k](given[k]), `${name}.with.${k}: ${JSON.stringify(r.check[k].errors)}`)
      vars[k] = given[k]
    } else {
      assert.ok(!p.required, `${name}: missing param '${k}'`)
      vars[k] = 'default' in p ? structuredClone(p.default) : undefined
    }
  }
  return fill(r.fragment, vars, name)
}
const noNotes = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'note' ? undefined : v)))

test('every shot recipe loads against recipe.schema.json and says `for: shot`', () => {
  const names = readdirSync(SHOT_RECIPES).filter((f) => f.endsWith('.yaml')).map((f) => f.slice(0, -5)).sort()
  assert.deepEqual(names, ['collision-look', 'crossing-camera', 'crossing-slowmo', 'finale-hit'])
  for (const n of names) assert.equal(loadRecipe(n, SHOT_RECIPES).for, 'shot')
})

test('crossing-slowmo: its defaults are the finale\'s warp, test-rings\' params its warp', () => {
  assert.deepEqual(expand('crossing-slowmo').warp, noNotes(finale.warp))
  assert.deepEqual(
    expand('crossing-slowmo', { anchor: 'swing', ramp: { from: -0.6, to: 0 }, hold: 1.5, release: [[2.1, 1]] }).warp,
    rings.warp)
})

test('crossing-camera: from the cavern\'s vertex, the finale\'s six keys bound to the crossing', () => {
  const keys = expand('crossing-camera', { vertex: [1000, -480, 0] }).camera.keys
  const bound = noNotes(finale.camera.keys.filter((k) => k.at === 'crossing'))
  assert.equal(keys.length, 6)
  assert.deepEqual(keys, bound)
})

test('finale-hit: the riser cut 0.14 s before the crossing, the boom on it, the three ducks, the music placed', () => {
  const music = finale.audio.cues.find((c) => c.id === 'music')
  const a = expand('finale-hit', { tracks: [music] }).audio
  assert.deepEqual(noNotes(a.cues), noNotes(finale.audio.cues))
  assert.deepEqual(a.ducks, noNotes(finale.audio.ducks))
  // test-rings: the same hit on its swing, the riser 3 dB louder, no music to duck
  const b = expand('finale-hit', { event: 'swing', riserGain: -10, music: [] }).audio
  assert.deepEqual(b.cues, rings.audio.cues)
  assert.deepEqual(b.ducks, [])
})

test('collision-look: the finale\'s detector fields and its look', () => {
  const f = expand('collision-look', { station: 'cavern' })
  assert.deepEqual(f.units, { lhcb: noNotes(finale.units.lhcb) })
  assert.deepEqual(f.look, finale.look)
})

test('a scene spec cannot use a shot recipe, and a shot recipe cannot carry a scene section', () => {
  const { problems } = expandRecipes({ id: 'x', parts: [], recipes: [{ use: 'crossing-slowmo' }] })
  assert.match(problems.join('\n'), /no recipe 'crossing-slowmo'/)
  assert.throws(() => loadRecipe('finale-hit', new URL('./fixtures/bad-shot-recipe/', import.meta.url)), /fragment/)
})
