// `visuals render` end to end on the test shot (shots/test-rings): two renders give the same events and the same
// audio bytes, the same pictures (the recorder's frame hashes, rc.10; SSIM where it has none), the events observed in
// the stage's log on their scheduled frames, and the rings' step shows first on its frame. It
// records with the stage's recorder on the GPU (in the render slot): it runs only with VISUALS_RENDER=1 and a
// renderer the launcher reaches, and is skipped otherwise.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { ssimFrames } from '../lib/shot/compare.mjs'
import { ffmpegBin } from '../lib/shot/audio.mjs'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const skip = process.env.VISUALS_RENDER !== '1' && 'set VISUALS_RENDER=1 to record (the GPU, the render slot, a few minutes)'

test('the test shot renders the same twice, its step on its scheduled frame', { skip, timeout: 30 * 60 * 1000 }, () => {
  const dirs = [1, 2].map(() => mkdtempSync(join(tmpdir(), 'shot-render-')))
  try {
    for (const out of dirs) {
      const r = spawnSync(process.execPath, [join(ROOT, 'bin', 'visuals.mjs'), 'render', 'test-rings', '--out', out], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      assert.equal(r.status, 0, `render: ${r.stdout}\n${r.stderr}`)
    }
    const [a, b] = dirs.map((d) => JSON.parse(readFileSync(join(d, 'test-rings.events.json'), 'utf8')))
    assert.deepEqual(a, b)
    const [ra, rb] = dirs.map((d) => JSON.parse(readFileSync(join(d, 'test-rings.report.json'), 'utf8')))
    if (ra.recorder.frameSha1) assert.deepEqual(ra.recorder.frameSha1, rb.recorder.frameSha1, 'the two takes\' frames differ')
    if (a.eventLog) for (const n of ['rise', 'swing']) { assert.match(a.events[n].source, /^observed/); assert.ok(Math.abs(a.events[n].delta) <= 1, `${n}: ${a.events[n].delta} frames from the schedule`) }
    for (const f of ['test-rings.m4a', 'test-rings.deck.m4a']) assert.ok(readFileSync(join(dirs[0], f)).equals(readFileSync(join(dirs[1], f))), `${f} differs`)
    const frames = Object.values(a.events).map((e) => e.frame)
    for (const s of ssimFrames(join(dirs[0], 'test-rings.mp4'), join(dirs[1], 'test-rings.mp4'), [...new Set(frames)].sort((x, y) => x - y))) assert.ok(s.all > 0.99, `frame ${s.frame}: SSIM ${s.all}`)
    // the rings' step 1 (world 0.5 s): the brightest pixel jumps on the frame the shot scheduled it for
    const ff = ffmpegBin()
    const r = spawnSync(ff, ['-v', 'info', '-i', join(dirs[0], 'test-rings.mp4'), '-vf', 'signalstats,metadata=mode=print:key=lavfi.signalstats.YMAX', '-frames:v', '60', '-f', 'null', '-'], { encoding: 'utf8' })
    const ymax = [...r.stderr.matchAll(/YMAX=(\d+)/g)].map((m) => Number(m[1]))
    const first = ymax.findIndex((y, i) => i > 0 && y - ymax[i - 1] >= 6)
    assert.ok(Math.abs(first - a.events.rise.frame) <= 1, `the step shows first on frame ${first}, scheduled for ${a.events.rise.frame}`)
  } finally { for (const d of dirs) rmSync(d, { recursive: true, force: true }) }
})
