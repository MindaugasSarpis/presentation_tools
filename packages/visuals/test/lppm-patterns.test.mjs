// LPPM's iterated decisions as shot recipes (lib/engine/recipes/shot/, docs/visual-engine/lppm-patterns.md).
// lppm-finale uses them; test/fixtures/written-out/ holds the finale as it was before, every value written out. Each
// recipe with its defaults gives the written-out finale's values, and with test-rings' params test-rings' (notes
// aside); the finale compiles to the same shot.json as its written-out form, but for the yaml's hash.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { loadRecipe, fill, expandRecipes, expandShotRecipes } from '../lib/engine/recipes.mjs'
import { compileShot } from '../lib/shot/shots.mjs'
import { loadSounds } from '../lib/shot/sounds.mjs'
import { loadVisuals } from '../lib/manifest.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const WRITTEN = fileURLToPath(new URL('./fixtures/written-out/', import.meta.url))
const SHOT_RECIPES = new URL('../lib/engine/recipes/shot/', import.meta.url)
const yamlAt = (url) => parse(readFileSync(url, 'utf8'))
const finale = yamlAt(new URL('./fixtures/written-out/shots/lppm-finale/shot.yaml', import.meta.url))
const rings = yamlAt(new URL('../shots/test-rings/shot.yaml', import.meta.url))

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

test('every pattern the catalogue names, and every shot recipe, is a section of lppm-patterns.md', async () => {
  const { loadAccepted, mergeAccepted } = await import('../lib/catalogue.mjs')
  const doc = readFileSync(new URL('../../../docs/visual-engine/lppm-patterns.md', import.meta.url), 'utf8')
  const sections = new Set([...doc.matchAll(/^### ([a-z][a-z0-9-]*)$/gm)].map((m) => m[1]))
  const named = new Set(loadAccepted().flatMap((a) => [].concat(a.pattern || [])))
  for (const p of named) assert.ok(sections.has(p), `accepted.yaml names pattern '${p}', which lppm-patterns.md has no section for`)
  for (const f of readdirSync(SHOT_RECIPES)) assert.ok(sections.has(f.slice(0, -5)), f)
  // a link is a tag (`catalogue search pattern:<name>`) and a field; a unit is named by its id
  const [e] = mergeAccepted([{ id: 'globe', type: 'unit', tags: ['spec'], usedBy: [], releases: [], notes: '' }],
    [{ type: 'unit', file: 'globe', status: 'accepted', date: '2026-12-15', note: 'n', pattern: 'institutes-and-arcs' }])
  assert.deepEqual(e.pattern, ['institutes-and-arcs'])
  assert.ok(e.tags.includes('pattern:institutes-and-arcs'))
})

test('lppm-finale on the recipes compiles to its written-out form\'s shot.json, the yaml\'s hash aside, and the same warp.png', () => {
  const units = Object.fromEntries(loadVisuals(ROOT).map((v) => [v.id, v])), sounds = loadSounds(ROOT)
  const now = compileShot(ROOT, 'lppm-finale', { units, sounds }), before = compileShot(WRITTEN, 'lppm-finale', { units, sounds })
  assert.ok(yamlAt(new URL('../shots/lppm-finale/shot.yaml', import.meta.url)).recipes, 'the finale uses recipes')
  assert.notEqual(now.json.source, before.json.source)
  const hashless = (r) => r.text.replace(/"source": "[0-9a-f]{64}"/, '"source": ""')
  assert.equal(hashless(now), hashless(before))
  assert.ok(now.png.equals(before.png))
})

test('expandShotRecipes: lists and maps in the order written, a `use` in a list in place, a clash a problem', () => {
  const spec = {
    id: 's', events: { a: 1 },
    recipes: [{ use: 'collision-look', with: { station: 'st' } }],
    units: { other: { unit: 'globe', station: 'st' } },
    camera: { keys: [{ at: 0, pose: {} }, { use: 'crossing-camera', with: { event: 'a', vertex: [0, 0, 0], keys: [{ offset: 1, at: [1, 2, 3], dist: 4, yaw: 5, pitch: 6 }] } }, { at: 9, pose: {} }] },
    audio: { cues: [{ use: 'finale-hit', with: { event: 'a', music: [] } }] },
  }
  const { spec: x, problems } = expandShotRecipes(spec)
  assert.deepEqual(problems, [])
  assert.deepEqual(Object.keys(x), ['id', 'events', 'look', 'units', 'camera', 'audio'], 'look where `recipes:` stood')
  assert.deepEqual(Object.keys(x.units), ['lhcb', 'other'], '`recipes:` above `units:`: its unit first')
  assert.deepEqual(x.camera.keys.map((k) => k.at), [0, 'a', 9])
  assert.deepEqual(x.camera.keys[1].pose, { at: [1, 2, 3], dist: 4, yaw: 5, pitch: 6 })
  assert.deepEqual(x.audio.cues.map((c) => c.sound), ['riser', 'boom'])
  assert.deepEqual(x.audio.ducks, [])
  assert.deepEqual(expandShotRecipes(x), { spec: x, problems: [] }, 'a shot without recipes is as it is')
  // below its sections, a recipe's entries come after the shot's own
  const below = expandShotRecipes({ id: 's', units: { other: {} }, recipes: [{ use: 'collision-look', with: { station: 'st' } }] }).spec
  assert.deepEqual(Object.keys(below.units), ['other', 'lhcb'])
  // what the shot has already
  const clash = expandShotRecipes({ id: 's', warp: { keys: [] }, units: { lhcb: {} }, recipes: [{ use: 'crossing-slowmo' }, { use: 'collision-look', with: { station: 'st' } }] }).problems
  assert.ok(clash.some((p) => /warp is in the shot already/.test(p)) && clash.some((p) => /units\.lhcb is in the shot already/.test(p)), clash.join('; '))
  assert.match(expandShotRecipes({ id: 's', recipes: [{ use: 'clip-handoff' }] }).problems.join(), /no recipe 'clip-handoff'/)
  assert.match(expandShotRecipes({ id: 's', recipes: [{ use: 'finale-hit', with: { nope: 1 } }] }).problems.join(), /no param 'nope'/)
})
