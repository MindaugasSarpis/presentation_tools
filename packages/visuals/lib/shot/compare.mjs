// A render against a reference (design §13.7): frames by SSIM (ffmpeg's ssim on the frames named), sound by
// cross-correlation (a global offset from the loudness envelopes, then each cut point by the samples round it),
// loudness at checkpoints. Node and ffmpeg.
//
//   decode(file, { ffmpeg, rate = 48000, mono = true, from, length }) → Float32Array
//   ssimFrames(a, b, frames, { ffmpeg, bFrames }) → [{ frame, y, u, v, all }]   frame n of a against bFrames[k] of b
//   lumaAt(file, frames, { ffmpeg }) → [{ frame, yavg }]                         signalstats YAVG at those frames
//   envelopeOffset(a, b, { rate, hop, maxLag }) → { lag (s: a's time − b's), r }
//   localOffset(a, b, ta, tb, { rate, before, after, search }) → { lag (s), r }   the window of b round tb found in a
//                                                                                 round ta: a's time of b's tb
import { spawnSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { ffmpegBin } from './audio.mjs'

export function decode(file, { ffmpeg = ffmpegBin(), rate = 48000, mono = true, from = null, length = null } = {}) {
  const args = ['-v', 'error', ...(from != null ? ['-ss', String(from)] : []), '-i', file, ...(length != null ? ['-t', String(length)] : []), '-ac', mono ? '1' : '2', '-ar', String(rate), '-f', 'f32le', '-']
  const r = spawnSync(ffmpeg, args, { maxBuffer: 1 << 30 })
  if (r.status !== 0) throw new Error(`decode ${file}: ${String(r.stderr).slice(-300)}`)
  const b = r.stdout
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}

export function ssimFrames(a, b, frames, { ffmpeg = ffmpegBin(), bFrames = frames, size = null } = {}) {
  if (!frames.length) return []
  const dir = mkdtempSync(join(tmpdir(), 'shot-ssim-'))
  try {
    const sel = (fs) => `select='${fs.map((n) => `eq(n\\,${n})`).join('+')}',setpts=N/TB`
    const scale = size ? `,scale=${size[0]}:${size[1]}:flags=bicubic` : ''
    const stats = join(dir, 'ssim.log')
    const g = `[0:v]${sel(frames)},format=yuv420p${scale}[a];[1:v]${sel(bFrames)},format=yuv420p${scale}[b];[a][b]ssim=stats_file=${stats}`
    const r = spawnSync(ffmpeg, ['-v', 'error', '-i', a, '-i', b, '-filter_complex', g, '-fps_mode', 'passthrough', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 })
    if (r.status !== 0) throw new Error(`ssim: ${r.stderr.slice(-400)}`)
    const lines = readFileSync(stats, 'utf8').trim().split('\n').filter(Boolean)
    // frames are taken in order, whatever order they were asked in
    const order = [...frames].map((f, i) => ({ f, i })).sort((x, y) => x.f - y.f)
    return lines.map((l, k) => {
      const v = (key) => Number((l.match(new RegExp(`${key}:([\\d.]+)`)) || [])[1])
      const o = order[k]
      return { frame: o?.f ?? null, ref: bFrames[o?.i] ?? null, y: v('Y'), u: v('U'), v: v('V'), all: v('All') }
    })
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

export function lumaAt(file, frames, { ffmpeg = ffmpegBin() } = {}) {
  if (!frames.length) return []
  const sel = `select='${frames.map((n) => `eq(n\\,${n})`).join('+')}',signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG`
  const r = spawnSync(ffmpeg, ['-v', 'info', '-i', file, '-vf', sel, '-fps_mode', 'passthrough', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 })
  const vals = [...String(r.stderr).matchAll(/YAVG=([\d.]+)/g)].map((m) => Number(m[1]))
  return [...frames].sort((x, y) => x - y).map((f, k) => ({ frame: f, yavg: vals[k] ?? null }))
}

// the RMS envelope at `hop` s, in dB
function envelope(x, rate, hop) {
  const n = Math.floor(rate * hop), m = Math.floor(x.length / n), out = new Float64Array(m)
  for (let i = 0; i < m; i++) { let s = 0; for (let j = i * n; j < (i + 1) * n; j++) s += x[j] * x[j]; out[i] = 10 * Math.log10(s / n + 1e-12) }
  return out
}

function ncc(a, b, ia, ib, len) {
  let sa = 0, sb = 0
  for (let k = 0; k < len; k++) { sa += a[ia + k]; sb += b[ib + k] }
  const ma = sa / len, mb = sb / len
  let num = 0, da = 0, db = 0
  for (let k = 0; k < len; k++) { const x = a[ia + k] - ma, y = b[ib + k] - mb; num += x * y; da += x * x; db += y * y }
  return num / Math.sqrt(da * db + 1e-30)
}

export function envelopeOffset(a, b, { rate = 48000, hop = 0.01, maxLag = 3 } = {}) {
  const ea = envelope(a, rate, hop), eb = envelope(b, rate, hop)
  const L = Math.round(maxLag / hop)
  let best = { lag: 0, r: -2 }
  for (let lag = -L; lag <= L; lag++) {
    const ia = Math.max(0, lag), ib = Math.max(0, -lag), len = Math.min(ea.length - ia, eb.length - ib)
    if (len < 100) continue
    const r = ncc(ea, eb, ia, ib, len)
    if (r > best.r) best = { lag: lag * hop, r }
  }
  return best
}

export function localOffset(a, b, ta, tb, { rate = 48000, before = 0.15, after = 0.25, search = 0.1 } = {}) {
  const ib = Math.round((tb - before) * rate), len = Math.round((before + after) * rate)
  if (ib < 0 || ib + len > b.length) return { lag: null, r: null }
  const S = Math.round(search * rate)
  let best = { lag: null, r: -2 }
  for (let d = -S; d <= S; d++) {
    const ia = Math.round((ta - before) * rate) + d
    if (ia < 0 || ia + len > a.length) continue
    const r = ncc(a, b, ia, ib, len)
    if (r > best.r) best = { lag: d / rate, r }
  }
  return best
}

// a level step round t: the 1 ms RMS level in dB, its steepest rise (or fall) within ±search → its time (s), the step (dB)
export function levelStep(x, t, { rate = 48000, search = 0.06, kind = 'rise', bin = 0.001, span = 3 } = {}) {
  const n = Math.round(bin * rate), a = Math.max(0, Math.round((t - search) * rate)), b = Math.min(x.length, Math.round((t + search) * rate))
  const lv = []
  for (let i = a; i + n <= b; i += n) { let e = 0; for (let j = i; j < i + n; j++) e += x[j] * x[j]; lv.push(10 * Math.log10(e / n + 1e-14)) }
  let best = { t: null, db: 0 }
  for (let i = span; i < lv.length; i++) {
    const d = lv[i] - lv[i - span]
    if (kind === 'rise' ? d > best.db : d < best.db) best = { t: (a + (i - span + 1) * n) / rate, db: d }
  }
  return { t: best.t, db: +best.db.toFixed(2) }
}

// BS.1770 short-term loudness (3 s windows) at the times asked, mono-summed as both channels: for checkpoints
export function shortTerm(x, rate, times, win = 3) {
  // K-weighting at 48 kHz (BS.1770's two biquads)
  const biq = (inp, b, a) => { const out = new Float64Array(inp.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < inp.length; i++) { const x0 = inp[i]; const y0 = b[0] * x0 + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; out[i] = y0; x2 = x1; x1 = x0; y2 = y1; y1 = y0 } return out }
  const k = biq(biq(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]), [1, -2, 1], [1, -1.99004745483398, 0.99007225036621])
  const c = new Float64Array(k.length + 1)
  for (let i = 0; i < k.length; i++) c[i + 1] = c[i] + k[i] * k[i]
  const w = Math.round(win * rate)
  return times.map((t) => {
    const a = Math.max(0, Math.round((t - win / 2) * rate)), b = Math.min(k.length, a + w)
    return { t, lufs: +(-0.691 + 10 * Math.log10((c[b] - c[a]) / Math.max(1, b - a) + 1e-12) + 10 * Math.log10(2)).toFixed(2) }
  })
}
