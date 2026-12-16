// A shot's sound (lib/shot/audio.mjs): cues bound to events placed in output samples, their gains and ducks as
// sample-exact envelopes, the ffmpeg filtergraph built from them, and a mix that gives the same bytes twice.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir, homedir } from 'node:os'
import { planAudio, gainExpr, filtergraph, mixDeck, parseClock, ffmpegBin } from '../lib/shot/audio.mjs'

const EV = { crossing: { t: 18.0, frameT: 18.08, world: 17.42 }, bloom: { t: 22.2, frameT: 22.22, world: 17.99 }, open: { t: 0, frameT: 0, world: 0 } }

test('clock strings: m:ss.xx and seconds', () => {
  assert.equal(parseClock('1:21.38'), 81.38)
  assert.equal(parseClock('0:00.5'), 0.5)
  assert.equal(parseClock(12.5), 12.5)
  assert.equal(parseClock('1:02:03'), 3723)
  assert.throws(() => parseClock('x'), /clock/)
})

test('cues: placed at an event\'s frame time with an offset, or ended on one; from and gain', () => {
  const p = planAudio({
    inputs: { boom: { file: '/b.wav', seconds: 12, channels: 1 }, riser: { file: '/r.wav', seconds: 3.2, channels: 1 }, music: { file: '/m.mp3', seconds: 341, channels: 2 } },
    cues: [
      { sound: 'music', from: '1:21.38', at: 'crossing', offset: -11.86, gain: -15.5, fade: { in: 0.1 } },
      { sound: 'riser', ends: 'crossing', offset: -0.14, gain: -13 },
      { sound: 'boom', at: 'crossing', gain: -1 },
    ],
  }, { events: EV, length: 49.36 })
  const [m, r, b] = p.voices
  assert.equal(p.rate, 48000)
  assert.equal(m.start, Math.round((18.08 - 11.86) * 48000))
  assert.equal(m.from, Math.round(81.38 * 48000))
  assert.equal(r.start, Math.round((18.08 - 0.14) * 48000) - Math.round(3.2 * 48000))
  assert.equal(b.start, Math.round(18.08 * 48000))
  assert.equal(b.id, 'boom')
  // the music runs to the shot's end, not the track's
  assert.equal(m.to, m.from + (p.samples - m.start))
  // event times in the plan: what the cue was bound to, for the report
  assert.deepEqual(b.bound, { event: 'crossing', t: 18.08 })
})

test('gain envelopes: dB keys linear in dB, ducks as products, written in output seconds', () => {
  const p = planAudio({
    inputs: { music: { file: '/m.mp3', seconds: 341, channels: 2 }, boom: { file: '/b.wav', seconds: 12, channels: 1 } },
    cues: [
      { id: 'music', sound: 'music', at: 0, gain: { keys: [[0, -10], [10, 0]] } },
      { sound: 'boom', at: 'crossing' },
    ],
    ducks: [
      { target: 'music', from: 'crossing', offset: -3.34, to: 'crossing', toOffset: -0.14, db: -4, shape: 'raised-cosine' },
      { target: 'music', from: 'crossing', offset: -0.14, to: 'crossing', db: -9, shape: 'hold' },
      { target: 'music', from: 'crossing', to: 'bloom', db: -6, shape: 'sin2' },
      { under: 'boom', db: -3, attack: 0.05, hold: 2, release: 1, targets: ['music'] },
    ],
  }, { events: EV, length: 30 })
  const music = p.voices[0]
  const g = (t) => music.envelope(t)
  const db = (x) => 20 * Math.log10(x)
  assert.ok(Math.abs(db(g(5)) - -5) < 1e-9)
  // the raised cosine: halfway down its 3.2 s at -2 dB, at its end -4 (and the keys at 0 dB by then)
  assert.ok(Math.abs(db(g(18.08 - 0.14 - 1.6)) - -2) < 1e-6)
  // the breath: -9 dB; the boom's duck (-3) starts its attack 50 ms before the crossing, inside the breath
  assert.ok(Math.abs(db(g(18.0)) - (-9)) < 1e-6)
  assert.ok(Math.abs(db(g(18.06)) - (-9 - 3 * 0.6)) < 1e-6)
  // after the crossing: amplitude a0 + (1 - a0) sin² from -6 dB, under the boom's duck (held 2 s, then released over 1 s)
  const a0 = 10 ** (-6 / 20)
  const u = (19.5 - 18.08) / (22.22 - 18.08)
  assert.ok(Math.abs(g(19.5) - (a0 + (1 - a0) * Math.sin(Math.PI / 2 * u) ** 2) * 10 ** (-3 / 20)) < 1e-9)
  assert.ok(Math.abs(db(g(25)) - 0) < 1e-9)
  // the expression ffmpeg evaluates gives the same numbers
  const expr = gainExpr(music)
  assert.match(expr, /^[-+*/().,0-9a-zA-Z_ ]+$/)
})

test('the filtergraph: each cue trimmed in samples, placed by a sample delay, its envelope per sample, summed unscaled', () => {
  const p = planAudio({
    inputs: { boom: { file: '/b.wav', seconds: 12, channels: 1 }, music: { file: '/m.mp3', seconds: 341, channels: 2 } },
    cues: [{ sound: 'music', from: 81.38, at: 0, gain: -6 }, { sound: 'boom', at: 'crossing', gain: -1 }],
  }, { events: EV, length: 30 })
  const g = filtergraph(p)
  assert.match(g, /\[0:a\]aresample=48000[^;]*atrim=start_sample=3906240:end_sample=5346240/)
  assert.match(g, /\[1:a\]aresample=48000[^;]*pan=stereo\|c0=c0\|c1=c0/)
  assert.match(g, /adelay=delays=867840S:all=1/)
  assert.match(g, /aeval=exprs=/)
  assert.match(g, /amix=inputs=2:normalize=0:duration=longest:dropout_transition=0/)
  assert.match(g, /atrim=end_sample=1440000\[mix\]$/)
})

const ff = ffmpegBin()
const haveFfmpeg = spawnSync(ff, ['-version']).status === 0

test('the mix gives the same bytes twice', { skip: !haveFfmpeg && 'no ffmpeg' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'shot-audio-'))
  try {
    // two inputs: a tone and a noise burst, made by ffmpeg itself
    spawnSync(ff, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:sample_rate=44100:duration=6', '-ac', '2', join(dir, 'm.wav')])
    spawnSync(ff, ['-v', 'error', '-f', 'lavfi', '-i', 'anoisesrc=d=1:c=pink:r=48000:a=0.5:seed=3', join(dir, 'b.wav')])
    const p = planAudio({
      inputs: { music: { file: join(dir, 'm.wav'), seconds: 6, channels: 2 }, boom: { file: join(dir, 'b.wav'), seconds: 1, channels: 1 } },
      cues: [{ sound: 'music', at: 0, from: 0.5, gain: { keys: [[0, -12], [3, 0]] }, fade: { in: 0.1 } }, { sound: 'boom', at: 'crossing', offset: -16, gain: -6 }],
      ducks: [{ under: 'boom', db: -6, attack: 0.02, release: 0.5 }],
    }, { events: EV, length: 4 })
    const a = mixDeck(p, join(dir, 'run1', 'mix'), { ffmpeg: ff })
    const b = mixDeck(p, join(dir, 'run2', 'mix'), { ffmpeg: ff })
    assert.ok(existsSync(a.wav) && existsSync(a.m4a))
    assert.ok(readFileSync(a.wav).equals(readFileSync(b.wav)), 'the WAV mixes differ')
    assert.ok(readFileSync(a.m4a).equals(readFileSync(b.m4a)), 'the AAC files differ')
    // the boom lands where it was placed: silence of the music would show it; here, the mix's length
    const n = readFileSync(a.wav).length
    assert.ok(n > 4 * 48000 * 2 * 4)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('ffmpeg\'s envelope is the plan\'s, sample for sample, and a cue lands on its sample', { skip: !haveFfmpeg && 'no ffmpeg' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'shot-audio-'))
  try {
    // a constant 0.5 on both channels: the mix is 0.5 × the envelope, wherever the cue plays
    spawnSync(ff, ['-v', 'error', '-f', 'lavfi', '-i', 'aevalsrc=0.5|0.5:s=48000:d=3', '-c:a', 'pcm_f32le', join(dir, 'dc.wav')])
    const ev = { hit: { t: 1.234, frameT: 1.24, world: 1.2 } }
    const p = planAudio({
      inputs: { dc: { file: join(dir, 'dc.wav'), seconds: 3, channels: 2 } },
      cues: [{ sound: 'dc', at: 'hit', offset: -1, gain: { keys: [[0.5, -12], [2.5, 0]] } }],
      ducks: [{ target: 'dc', from: 'hit', to: 'hit', toOffset: 1, db: -6, shape: 'raised-cosine' }, { target: 'dc', from: 'hit', offset: 1, to: 'hit', toOffset: 1.5, db: -10, shape: 'sin2' }],
    }, { events: ev, length: 3.5 })
    const m = mixDeck(p, join(dir, 'out', 'mix'), { ffmpeg: ff })
    const raw = spawnSync(ff, ['-v', 'error', '-i', m.wav, '-f', 'f32le', '-'], { maxBuffer: 1 << 26 }).stdout
    const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4)
    const at = (n) => x[2 * n]
    const start = Math.round(0.24 * 48000)
    assert.equal(at(start - 1), 0)
    assert.ok(at(start) !== 0)
    // off the spans' edges, where a float's last bit decides the side
    for (const t of [0.3, 0.7, 1.25, 1.5, 1.9, 2.25, 2.4, 2.6, 3.1]) {
      const n = Math.round(t * 48000)
      assert.ok(Math.abs(at(n) - 0.5 * p.voices[0].envelope(n / 48000)) < 2e-6, `t ${t}: ${at(n)} vs ${0.5 * p.voices[0].envelope(n / 48000)}`)
    }
    // the source runs out 3 s after its start
    assert.equal(at(start + 3 * 48000 + 10), 0)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
