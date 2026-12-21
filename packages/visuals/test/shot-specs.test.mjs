// The shots in shots/ and the sounds in sounds/: each compiles to its committed shot.json and warp.png; the finale's
// plan puts fcc6's rate keys and event frames where the take had them; the synthesised sounds give their pinned bytes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { compileShot, checkShot, shotIds } from '../lib/shot/shots.mjs'
import { loadSounds, soundPath } from '../lib/shot/sounds.mjs'
import { loadVisuals } from '../lib/manifest.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const units = Object.fromEntries(loadVisuals(ROOT).map((v) => [v.id, v]))
const sounds = loadSounds(ROOT)

test('every shot compiles to its committed files', () => {
  assert.ok(shotIds(ROOT).includes('test-rings') && shotIds(ROOT).includes('lppm-finale'))
  for (const id of shotIds(ROOT)) {
    const c = checkShot(compileShot(ROOT, id, { units, sounds }))
    assert.ok(c.ok, `${id}: ${JSON.stringify(c.files)} (visuals compile ${id})`)
  }
})

test('the finale: fcc6\'s rate keys from the crossing on the stage\'s clock, its events on its frames', () => {
  const { json } = compileShot(ROOT, 'lppm-finale', { units, sounds })
  // karjera-slomo6.patch: 1/12 from 17.67 s, held to 20.28, 0.35 at 22.48, 1 at 24.427 (lhcb_to_fcc6.report.json)
  assert.deepEqual(json.warp.keys.map(([t]) => t), [0, 17.07, 17.67, 20.28, 22.48, 24.427])
  // the take's measured frames: the crossing 904 (a luma proxy), the debris' bloom 1111, the cascade 1322
  assert.ok(Math.abs(json.events.crossing.frame - 904) <= 1, `crossing ${json.events.crossing.frame}`)
  assert.ok(Math.abs(json.events.debris.frame - 1111) <= 1, `debris ${json.events.debris.frame}`)
  assert.ok(Math.abs(json.events.cascade.frame - 1322) <= 1, `cascade ${json.events.cascade.frame}`)
  // the boom on the crossing's frame, the music's 0 11.86 s before it: starfire_lhcb.m4a's CROSS
  const cue = (id) => json.audio.cues.find((c) => c.id === id)
  assert.equal(cue('boom').startT, json.events.crossing.frameT)
  assert.ok(Math.abs(cue('boom').startT - cue('music').startT - 11.86) < 1e-6)
  assert.ok(Math.abs(cue('riser').endT - (json.events.crossing.frameT - 0.14)) < 1e-6)
})

const python = join(homedir(), 'micromamba', 'envs', 'outreach_talks', 'bin', 'python')
const haveSynth = existsSync(python) && spawnSync(python, ['-c', 'import numpy, scipy'], { stdio: 'ignore' }).status === 0
test('the synthesised sounds give their pinned bytes', { skip: !haveSynth && 'no outreach env with numpy and scipy' }, async () => {
  for (const s of sounds.filter((x) => x.spec.synth)) {
    const p = await soundPath(s, { make: true })
    assert.ok(p.path, `${s.id}: ${p.why}`)
  }
})
