// A shot's sound (design §13.5): its inputs (pinned files, synthesised sounds: lib/shot/sounds.mjs), cues bound to
// events and placed in output samples, gains and ducks as sample-exact envelopes, mixed by ffmpeg (a filtergraph
// built from the cues), and the two masters: the deck's mix at the spec's own levels (<shot>.deck.m4a, the hits baked
// in, for a deck that plays it beside the clip) and the video's, set to the loudness target (<shot>.m4a, muxed).
//
//   planAudio(audio, { events, length, rate = 48000, clock = 'frame' }) → { rate, samples, inputs, voices, loudness }
//       audio.inputs: { <id>: { file, seconds, channels, sha256? } } (resolved by sounds.mjs from the spec's inputs)
//       audio.cues: [{ id?, sound, from?, to?, length?, at | ends, offset?, gain?, fade?: { in, out } }]
//         at/ends: an event (its output time: the first frame that shows it, `frameT`, under clock 'frame'; the
//         warp's exact `t` under 'exact') or output seconds; `ends` places the cue's end there. from/to: the source's
//         seconds or 'm:ss.xx'. gain: dB, or { keys: [[T, dB], …], clock?: output | cue } in output seconds (or
//         seconds from the cue's start), linear in dB between keys.
//         A cue runs to its source's end or the shot's, whichever is first; a mono source goes to both channels at
//         unity (ffmpeg's own upmix would set it 3 dB down).
//       audio.ducks: explicit envelopes on cues, each applying only inside its span, multiplied together:
//         { target, from, offset?, to, toOffset?, db, shape: linear | raised-cosine | hold | sin2 }
//           linear and raised-cosine go from 0 dB to `db` across the span (a raised cosine in dB); hold is `db`
//           throughout; sin2 rises from `db` to 0 dB as an amplitude a0 + (1 − a0) sin²(π/2 · u) (a0 = 10^(db/20))
//         { under: <cue>, db, attack, hold?, release, targets? }: the other cues (or `targets`) go down by `db`
//           over `attack` s before the cue, stay down `hold` s (default: the cue's length), come back over `release`
//   gainExpr(voice) → the voice's envelope as an ffmpeg expression of t (output seconds): what aeval multiplies by
//   filtergraph(plan) → the -filter_complex text: per cue aresample → atrim (samples) → channels → afade → adelay
//       (samples) → pts by sample → aeval (the envelope) → apad; then amix unscaled (normalize=0) → apad/atrim to the
//       shot's length
//   mixDeck(plan, base, { ffmpeg }) → { wav, m4a, sha256 }: base.wav (f32 48 kHz stereo) and base.m4a (AAC 160k);
//       bit-exact flags, so the same inputs give the same bytes
//   master(wav, out, { target, truePeak, ffmpeg }) → a gain to the target, with a look-ahead limiter where the true peak
//       would pass its ceiling, to AAC
//   measure(file, { ffmpeg }) → { lufs, truePeak, lra } (ebur128)

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'

export const RATE = 48000

export function ffmpegBin(env = process.env) {
  const dirs = [env.SLIDEV_VIDEOS_FFMPEG_DIR, env.CONDA_PREFIX && join(env.CONDA_PREFIX, 'bin'), join(homedir(), 'micromamba', 'envs', 'outreach_talks', 'bin')].filter(Boolean)
  for (const d of dirs) if (existsSync(join(d, 'ffmpeg'))) return join(d, 'ffmpeg')
  return 'ffmpeg'
}

export function parseClock(x) {
  if (typeof x === 'number' && Number.isFinite(x)) return x
  const s = String(x)
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(s)) throw new Error(`'${x}' is not a clock (seconds, m:ss.xx or h:mm:ss)`)
  return s.split(':').reduce((a, p) => a * 60 + Number(p), 0)
}

const r9 = (x) => Math.round(x * 1e9) / 1e9
const num = (x) => { const r = r9(x); return Object.is(r, -0) ? '0' : String(r) }

// a time: an event's (frame time or exact) or seconds, plus an offset
function timeOf(ref, offset, events, clock) {
  if (typeof ref === 'number') return { t: ref + Number(offset || 0), bound: null }
  const e = events[ref]
  if (!e) throw new Error(`no event '${ref}' (the events: ${Object.keys(events).join(', ')})`)
  const t0 = clock === 'exact' ? e.t : e.frameT ?? e.t
  return { t: t0 + Number(offset || 0), bound: { event: ref, t: r9(t0) } }
}

// ---- envelopes: a voice's gain is a product of segments, each a function of output time ----------------

// a segment: { kind: 'keys', keys: [[t, dB]] } | { kind: 'span', a, b, shape, db } | { kind: 'under', a, b, c, d, db }
function segValue(s, t) {
  if (s.kind === 'const') return s.amp
  if (s.kind === 'keys') {
    const k = s.keys
    if (t <= k[0][0]) return 10 ** (k[0][1] / 20)
    for (let i = 1; i < k.length; i++) if (t < k[i][0]) { const u = (t - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return 10 ** ((k[i - 1][1] + (k[i][1] - k[i - 1][1]) * u) / 20) }
    return 10 ** (k[k.length - 1][1] / 20)
  }
  if (s.kind === 'span') {
    if (t < s.a || t >= s.b) return 1
    const u = (t - s.a) / (s.b - s.a)
    if (s.shape === 'hold') return 10 ** (s.db / 20)
    if (s.shape === 'linear') return 10 ** (s.db * u / 20)
    if (s.shape === 'raised-cosine') return 10 ** (s.db * (0.5 - 0.5 * Math.cos(Math.PI * u)) / 20)
    if (s.shape === 'sin2') { const a0 = 10 ** (s.db / 20); return a0 + (1 - a0) * Math.sin(Math.PI / 2 * u) ** 2 }
  }
  if (s.kind === 'under') {   // down over [a, b], held to c, back over [c, d]
    if (t < s.a || t >= s.d) return 1
    if (t < s.b) return 10 ** (s.db * (t - s.a) / (s.b - s.a) / 20)
    if (t < s.c) return 10 ** (s.db / 20)
    return 10 ** (s.db * (1 - (t - s.c) / (s.d - s.c)) / 20)
  }
  throw new Error(`envelope segment ${JSON.stringify(s)}`)
}

// the same as an ffmpeg expression of t (aeval); keys as a balanced tree of ifs, so a long list costs log n
function segExpr(s) {
  if (s.kind === 'const') return num(s.amp)
  if (s.kind === 'keys') {
    const k = s.keys
    const piece = (i) => `pow(10,(${num(k[i - 1][1])}+(${num(k[i][1] - k[i - 1][1])})*(t-${num(k[i - 1][0])})/${num(k[i][0] - k[i - 1][0])})/20)`
    const tree = (lo, hi) => (lo === hi ? piece(lo) : (() => { const m = (lo + hi) >> 1; return `if(lt(t,${num(k[m][0])}),${tree(lo, m)},${tree(m + 1, hi)})` })())
    const first = num(10 ** (k[0][1] / 20)), last = num(10 ** (k[k.length - 1][1] / 20))
    if (k.length === 1) return first
    return `if(lt(t,${num(k[0][0])}),${first},if(gte(t,${num(k[k.length - 1][0])}),${last},${tree(1, k.length - 1)}))`
  }
  if (s.kind === 'span') {
    const u = `(t-${num(s.a)})/${num(s.b - s.a)}`
    const inner = s.shape === 'hold' ? num(10 ** (s.db / 20))
      : s.shape === 'linear' ? `pow(10,${num(s.db)}*${u}/20)`
        : s.shape === 'raised-cosine' ? `pow(10,${num(s.db)}*(0.5-0.5*cos(PI*${u}))/20)`
          : `(${num(10 ** (s.db / 20))}+${num(1 - 10 ** (s.db / 20))}*pow(sin(PI/2*${u}),2))`
    return `if(between(t,${num(s.a)},${num(s.b)})*lt(t,${num(s.b)}),${inner},1)`
  }
  if (s.kind === 'under') {
    return `if(lt(t,${num(s.a)})+gte(t,${num(s.d)}),1,if(lt(t,${num(s.b)}),pow(10,${num(s.db)}*(t-${num(s.a)})/${num(s.b - s.a)}/20),if(lt(t,${num(s.c)}),${num(10 ** (s.db / 20))},pow(10,${num(s.db)}*(1-(t-${num(s.c)})/${num(s.d - s.c)})/20))))`
  }
  throw new Error(`envelope segment ${JSON.stringify(s)}`)
}

export const gainExpr = (v) => (v.segments.length ? v.segments.map(segExpr).map((e) => `(${e})`).join('*') : '1')

// ---- the plan ------------------------------------------------------------------------------------------

export function planAudio(audio, { events, length, rate = RATE, clock = audio?.clock || 'frame' } = {}) {
  const samples = Math.round(length * rate)
  const inputs = [], voices = []
  const used = (id) => {
    const i = audio.inputs?.[id]
    if (!i) throw new Error(`audio: no input '${id}' (the inputs: ${Object.keys(audio.inputs || {}).join(', ')})`)
    let k = inputs.findIndex((x) => x.id === id)
    if (k < 0) { inputs.push({ id, ...i }); k = inputs.length - 1 }
    return k
  }
  const ids = new Set()
  ;(audio.cues || []).forEach((c, n) => {
    const k = used(c.sound)
    const src = inputs[k]
    let id = c.id || c.sound
    if (ids.has(id)) id = `${id}${n}`
    ids.add(id)
    const from = Math.round(parseClock(c.from ?? 0) * rate)
    const srcEnd = Math.round((c.to != null ? parseClock(c.to) : c.length != null ? parseClock(c.from ?? 0) + Number(c.length) : Number(src.seconds)) * rate)
    if (!(srcEnd > from)) throw new Error(`audio.cues[${n}] (${id}): from ${c.from ?? 0} is at or past its end (${src.seconds} s)`)
    let start, bound
    if (c.ends != null) { const e = timeOf(c.ends, c.offset, events, clock); start = Math.round(e.t * rate) - (srcEnd - from); bound = e.bound }
    else if (c.at != null) { const e = timeOf(c.at, c.offset, events, clock); start = Math.round(e.t * rate); bound = e.bound }
    else throw new Error(`audio.cues[${n}] (${id}): needs at or ends`)
    // a cue that starts before the first frame loses its head; one past the end, everything
    let f = from
    if (start < 0) { f -= start; start = 0 }
    const to = Math.min(srcEnd, f + Math.max(0, samples - start))
    const segments = []
    const g = c.gain
    if (typeof g === 'number') { if (g !== 0) segments.push({ kind: 'const', amp: 10 ** (g / 20) }) }
    else if (g && Array.isArray(g.keys)) {
      const t0 = g.clock === 'cue' ? (start - (f - from)) / rate : 0   // the cue's own 0: its start, before a lost head
      segments.push({ kind: 'keys', keys: g.keys.map(([t, d]) => [Number(t) + t0, Number(d)]).sort((a, b) => a[0] - b[0]) })
    }
    else if (g != null) throw new Error(`audio.cues[${n}] (${id}): gain is dB or { keys: [[T, dB], …] }`)
    voices.push({ id, input: k, from: f, to, start, channels: src.channels, fade: c.fade || null, segments, bound, sound: c.sound })
  })
  const byId = (id) => voices.find((v) => v.id === id) || (() => { throw new Error(`audio.ducks: no cue '${id}' (the cues: ${voices.map((v) => v.id).join(', ')})`) })()
  ;(audio.ducks || []).forEach((d, n) => {
    if (d.under != null) {
      const u = byId(d.under)
      const a0 = u.start / rate, len = (u.to - u.from) / rate
      const seg = { kind: 'under', a: a0 - Number(d.attack ?? 0.05), b: a0, c: a0 + Number(d.hold ?? len), db: Number(d.db) }
      seg.d = seg.c + Number(d.release ?? 0.5)
      if (seg.b <= seg.a) seg.a = seg.b - 1e-6
      if (seg.d <= seg.c) seg.d = seg.c + 1e-6
      for (const v of voices) if (v !== u && (!d.targets || d.targets.includes(v.id))) v.segments.push(seg)
    } else if (d.target != null) {
      const v = byId(d.target)
      const a = timeOf(d.from, d.offset, events, clock).t, b = timeOf(d.to, d.toOffset, events, clock).t
      if (!(b > a)) throw new Error(`audio.ducks[${n}]: its span ${a.toFixed(3)}-${b.toFixed(3)} s is empty`)
      if (!['linear', 'raised-cosine', 'hold', 'sin2'].includes(d.shape || 'linear')) throw new Error(`audio.ducks[${n}]: shape is linear, raised-cosine, hold or sin2`)
      v.segments.push({ kind: 'span', a, b, db: Number(d.db), shape: d.shape || 'linear' })
    } else throw new Error(`audio.ducks[${n}]: needs under or target`)
  })
  for (const v of voices) v.envelope = (t) => v.segments.reduce((p, s) => p * segValue(s, t), 1)
  return { rate, samples, length, inputs, voices, loudness: audio.loudness || { target: -16, truePeak: -1 } }
}

// ---- ffmpeg ----------------------------------------------------------------------------------------------

export function filtergraph(plan) {
  const R = plan.rate, parts = [], labels = []
  plan.voices.forEach((v, n) => {
    const chain = [`aresample=${R}`, `atrim=start_sample=${v.from}:end_sample=${v.to}`, 'asetpts=PTS-STARTPTS',
      v.channels === 1 ? 'pan=stereo|c0=c0|c1=c0' : 'aformat=channel_layouts=stereo', 'aformat=sample_fmts=dbl']
    if (v.fade?.in) chain.push(`afade=t=in:ss=0:d=${num(v.fade.in)}`)
    if (v.fade?.out) chain.push(`afade=t=out:st=${num((v.to - v.from) / R - v.fade.out)}:d=${num(v.fade.out)}`)
    if (v.start > 0) chain.push(`adelay=delays=${v.start}S:all=1`)
    chain.push(`asetpts=N/${R}/TB`)
    const e = gainExpr(v)
    if (e !== '1') chain.push(`aeval=exprs='val(0)*(${e})|val(1)*(${e})':c=stereo`)
    parts.push(`[${v.input}:a]${chain.join(',')}[v${n}]`)
    labels.push(`[v${n}]`)
  })
  const tail = `apad=whole_len=${plan.samples},atrim=end_sample=${plan.samples}`
  if (!labels.length) return `anullsrc=r=${R}:cl=stereo,${tail}[mix]`
  parts.push(`${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=longest:dropout_transition=0,aformat=sample_fmts=flt:channel_layouts=stereo,${tail}[mix]`)
  return parts.join(';\n')
}

const BITEXACT = ['-fflags', '+bitexact', '-flags:a', '+bitexact', '-map_metadata', '-1']
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
function run(ff, args, what) {
  const r = spawnSync(ff, args, { encoding: 'utf8', maxBuffer: 1 << 26 })
  if (r.status !== 0) throw new Error(`${what}: ffmpeg exited ${r.status}: ${String(r.stderr).split('\n').filter(Boolean).slice(-6).join('\n')}`)
  return r
}

export function mixDeck(plan, base, { ffmpeg = ffmpegBin(), kbps = 160 } = {}) {
  mkdirSync(dirname(base), { recursive: true })
  const script = `${base}.filtergraph.txt`
  writeFileSync(script, filtergraph(plan) + '\n')
  const args = ['-v', 'error', '-y', ...plan.inputs.flatMap((i) => ['-i', i.file]), '-/filter_complex', script, '-map', '[mix]', ...BITEXACT, '-c:a', 'pcm_f32le', '-ar', String(plan.rate), `${base}.wav`]
  run(ffmpeg, args, 'the mix')
  run(ffmpeg, ['-v', 'error', '-y', '-i', `${base}.wav`, ...BITEXACT, '-c:a', 'aac', '-b:a', `${kbps}k`, '-movflags', '+faststart', `${base}.m4a`], 'the deck\'s AAC')
  return { wav: `${base}.wav`, m4a: `${base}.m4a`, filtergraph: script, sha256: { wav: sha(`${base}.wav`), m4a: sha(`${base}.m4a`) } }
}

export function measure(file, { ffmpeg = ffmpegBin(), chain = null } = {}) {
  const af = `${chain ? `${chain},` : ''}ebur128=peak=true:framelog=quiet`
  const r = spawnSync(ffmpeg, ['-hide_banner', '-nostats', '-i', file, '-af', af, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 })
  const s = String(r.stderr)
  const summary = s.slice(s.lastIndexOf('Summary:'))
  const grab = (re) => { const m = summary.match(re); return m ? Number(m[1]) : null }
  return { lufs: grab(/I:\s+(-?[\d.]+) LUFS/), lra: grab(/LRA:\s+(-?[\d.]+) LU/), truePeak: grab(/True peak:\s*\n\s*Peak:\s+(-?[\d.]+) dBFS/) }
}

// The video's master: a plain gain to the loudness target where the true peak allows it (linear); else the gain and a
// look-ahead limiter 1 dB under the true-peak ceiling (it sees samples, not the peaks between them), its delay
// compensated so nothing moves, the gain corrected for the loudness the limiter took (limited). Deterministic:
// fixed filters, bit-exact flags.
export function master(wav, out, { target = -16, truePeak = -1, ffmpeg = ffmpegBin(), kbps = 192 } = {}) {
  const m0 = measure(wav, { ffmpeg })
  let gain = target - m0.lufs, chain, normalization
  if (m0.truePeak + gain <= truePeak) { chain = `volume=${gain.toFixed(3)}dB`; normalization = 'linear' }
  else {
    normalization = 'limited'
    const limit = 10 ** ((truePeak - 1) / 20)
    const lim = (g) => `volume=${g.toFixed(3)}dB,alimiter=limit=${limit.toFixed(6)}:attack=5:release=80:level=false:latency=true`
    // the limiter takes loudness off the loudest moments: the gain corrected until within 0.1 LU (four passes at most)
    for (let k = 0; k < 4; k++) { const m = measure(wav, { ffmpeg, chain: lim(gain) }); if (Math.abs(target - m.lufs) < 0.1) break; gain += target - m.lufs }
    chain = lim(gain)
  }
  run(ffmpeg, ['-v', 'error', '-y', '-i', wav, '-af', chain, ...BITEXACT, '-c:a', 'aac', '-b:a', `${kbps}k`, '-movflags', '+faststart', out], 'the master')
  return { file: out, sha256: sha(out), normalization, gainDb: +gain.toFixed(3), chain, measuredIn: { lufs: m0.lufs, truePeak: m0.truePeak } }
}
