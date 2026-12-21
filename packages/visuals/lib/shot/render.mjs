// `visuals render <shot>` (design §13.6): the shot's deck built and recorded by the installed stage's recorder
// (slidev-stage-record: a fake clock stepped exactly 1/fps a frame, Math.random seeded), the events taken from the
// recorder's event log where the stage keeps one, else from the shot's own schedule through the warp (marked
// scheduled, not observed), the sound mixed by ffmpeg from the cues bound to those events, and the outputs:
//
//   <id>.mp4          the picture, x264 (the finale's settings: slow, crf 18, maxrate 8M, BT.709), the mix muxed in
//   <id>.m4a          the mix set to the loudness target (−16 LUFS, −1 dBTP), as muxed
//   <id>.deck.m4a     the mix at the spec's own levels, the hits baked in: for a deck that plays it beside the clip
//   <id>.events.json  each event: output time and frame, world time, source observed | scheduled
//   <id>.sheet.png    a contact sheet of the frames at the events
//   <id>.report.json  the event times, the cuts (each cue's start and end), loudness and true peak, the stall check,
//                     the stage the render ran on, the renderer, the comparison with the shot's reference
//
// Determinism: the same shot, stage and renderer give the same events and the same audio bytes (the mix has no
// randomness and ffmpeg runs bit-exact); the video's encoder bytes may differ, so two renders are compared by SSIM.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, copyFileSync, realpathSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { tmpdir, homedir } from 'node:os'
import { compileShot } from './shots.mjs'
import { planAudio, mixDeck, master, measure, ffmpegBin } from './audio.mjs'
import { soundPath } from './sounds.mjs'
import { ssimFrames, lumaAt, decode, envelopeOffset, localOffset, levelStep, shortTerm } from './compare.mjs'
import { planShot } from './plan.mjs'

const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const r3 = (x) => Math.round(x * 1000) / 1000
const ENV_BIN = join(homedir(), 'micromamba', 'envs', 'outreach_talks', 'bin')

// the stage the package resolves (the current pin): its folder, version, and what its recorder takes
export function stageOf(root) {
  const link = join(root, 'node_modules', 'slidev-addon-stage')
  const dir = realpathSync(link)
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const rec = join(dir, 'bin', 'record.mjs')
  const src = readFileSync(rec, 'utf8')
  const git = spawnSync('git', ['-C', dir, 'describe', '--tags', '--match', 'v1.*', '--always', '--dirty'], { encoding: 'utf8' })
  const head = spawnSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' })
  return { dir, version: pkg.version, git: git.status === 0 ? git.stdout.trim() : null, commit: head.status === 0 ? head.stdout.trim() : null, recorder: rec, events: /['"]--events['"]/.test(src) }
}

// the recorder's event log (slidev-addon-stage rc.10 --events): [{ name, frame, t, world, slide, click, detail, take,
// clicks }] (or { events: [...] }) → the entries in order; frame null where the take ended before it
export function readEventLog(file) {
  if (!file || !existsSync(file)) return null
  const j = JSON.parse(readFileSync(file, 'utf8'))
  return (Array.isArray(j) ? j : j.events || []).filter((e) => e && typeof e.name === 'string')
}

export const CHECK = { warn: 1, error: 3 }   // frames between an observed event and its schedule

// events for the outputs. Observed from the log where it has them: a builder's own entry under the event's name (the
// lhcb detector's crossing: the event itself), else <ShotCues>' `shot:<name>` (the stage's clock running the shot's
// own cue); scheduled otherwise. Each observed one is checked against its schedule: more than CHECK.warn frames apart
// is a warning, more than CHECK.error an error.
export function eventsOf(plan, log, fps) {
  const out = {}, warnings = [], errors = []
  const first = (name) => log?.find((e) => e.name === name && Number.isFinite(e.frame))
  for (const [name, e] of Object.entries(plan.events)) {
    const own = first(name), cue = own ? null : first(`shot:${name}`), o = own || cue
    if (o && name !== 'open' && name !== 'end') {
      const delta = o.frame - e.frame
      out[name] = { ...e, frame: o.frame, frameT: r3(o.frame / fps), world: o.world ?? e.world, source: own ? 'observed' : 'observed-cue', by: own ? (o.detail?.name ?? o.detail?.collision ?? 'a builder') : 'ShotCues', scheduled: { frame: e.frame, t: e.frameT, world: e.world }, delta }
      const say = `${name}: observed on frame ${o.frame} (world ${r3(o.world)}), scheduled ${e.frame} (world ${r3(e.world)}): ${delta > 0 ? '+' : ''}${delta} frame(s)`
      if (Math.abs(delta) > CHECK.error) errors.push(say)
      else if (Math.abs(delta) > CHECK.warn) warnings.push(say)
    } else out[name] = { ...e, source: name === 'open' || name === 'end' ? 'shot' : 'scheduled' }
  }
  return { events: out, warnings, errors }
}

function sh(cmd, args, what, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts })
  if (r.status !== 0) throw new Error(`${what}: ${cmd} exited ${r.status}${r.stderr ? `\n${String(r.stderr).split('\n').slice(-12).join('\n')}` : ''}`)
  return r
}

export async function renderShot(root, id, { units, sounds, out, tier, fps, size, gl, audioOnly = false, compare = true, log = console.log, keep = false } = {}) {
  const ff = ffmpegBin()
  // the spec with the command line's overrides
  const res0 = compileShot(root, id, { units, sounds })
  const spec = res0.shot.spec
  const render = { ...(spec.render || {}), ...(fps ? { fps } : {}), ...(size ? { size } : {}), ...(tier != null ? { tier } : {}) }
  const S = { ...spec, render }
  const plan = planShot(S, { units })
  const F = plan.fps, N = Math.round(spec.length * F), [W, H] = render.size || [1920, 1080]
  out ||= join(root, 'shots', id, 'render')
  mkdirSync(out, { recursive: true })
  const stage = stageOf(root)
  log(`shot ${id}: ${spec.length} s, ${N} frames at ${F} fps, ${W}x${H}, tier ${render.tier ?? 'auto'}; stage ${stage.version} (${stage.git || '?'}), event log: ${stage.events ? 'yes' : 'no (events scheduled, not observed)'}`)
  for (const w of plan.warnings) log(`  warning: ${w}`)

  // ---- the picture ----
  let take = null, recIndex = null, eventLog = null
  const work = mkdtempSync(join(root, `.render-${id}-`))
  try {
    if (!audioOnly) {
      // a deck directly under the package: `addons: [./]` is the package
      const deckDir = mkdtempSync(join(root, `.shot-${id}-`))
      try {
        writeFileSync(join(deckDir, 'slides.md'), plan.deck.md)
        mkdirSync(join(deckDir, 'public', 'data'), { recursive: true })
        writeFileSync(join(deckDir, 'public', 'data', 'space.json'), JSON.stringify(plan.deck.spaceJson, null, 2) + '\n')
        copyFileSync(join(deckDir, 'slides.md'), join(out, `${id}.deck.md`))
        const env = { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}` }
        log('  build the deck')
        sh(join(root, 'node_modules', '.bin', 'slidev'), ['build', join(deckDir, 'slides.md'), '--out', join(work, 'dist'), '--base', '/'], 'the deck\'s build', { cwd: root, env, stdio: ['ignore', 'ignore', 'pipe'] })
      } finally { if (!keep) rmSync(deckDir, { recursive: true, force: true }) }
      take = join(work, 'take')
      const args = [stage.recorder, join(work, 'dist'), take, '--slides', '1', '--clicks', 'none', '--hold', '3600', '--max', String(spec.length), '--fps', String(F), '--size', `${W}x${H}`, '--seed', '1']
      if (gl) args.push('--gl', gl)
      if (stage.events) args.push('--events', join(take, 'events.json'))
      log(`  record: slidev-stage-record ${args.slice(1).map((a) => a.replace(work, '…')).join(' ')}`)
      const env = { ...process.env, PATH: `${ENV_BIN}:${process.env.PATH}` }
      const r = spawnSync(process.execPath, args, { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 1 << 28 })
      log(String(r.stdout).split('\n').filter(Boolean).map((l) => `    ${l}`).join('\n'))
      if (r.status !== 0) throw new Error(`the recorder exited ${r.status}: ${String(r.stderr).slice(-1200)}`)
      recIndex = JSON.parse(readFileSync(join(take, 'index.json'), 'utf8'))
      const seg = recIndex.segments.find((s) => s.slide === 1 && s.file)
      if (!seg) throw new Error('the recorder wrote no take of the shot\'s slide')
      if (seg.frames !== N) throw new Error(`the take has ${seg.frames} frames, the shot ${N}`)
      eventLog = stage.events ? readEventLog(join(take, 'events.json')) : null
      // the world seconds the slide had run before the take's first frame (rc.10's index.json): the plan's own lead
      if (seg.lead != null && Math.abs(seg.lead - plan.lead) > 1e-9) plan.warnings.push(`the take's lead is ${seg.lead} s, the plan's ${plan.lead} s: frames are counted ${Math.round((seg.lead - plan.lead) * F)} apart`)
    }
    const { events, warnings: evWarnings, errors: evErrors } = eventsOf(plan, eventLog, F)
    for (const w of evWarnings) log(`  warning: ${w}`)
    for (const e of evErrors) log(`  ERROR: ${e}`)

    // ---- the sound ----
    let audio = null
    if (spec.audio) {
      const inputs = {}
      for (const [k, i] of Object.entries(spec.audio.inputs || {})) {
        if (i.sound) {
          const s = sounds.find((x) => x.id === i.sound)
          const p = await soundPath(s, { make: true, log })
          if (!p.path) throw new Error(`audio.inputs.${k} (${i.sound}): ${p.why}`)
          inputs[k] = { file: p.path, seconds: s.spec.file.seconds, channels: s.spec.file.channels, sha256: s.spec.file.sha256, sound: s.id, licence: s.spec.licence, credit: s.spec.credit }
        } else {
          if (!existsSync(i.file) || sha(i.file) !== i.sha256) throw new Error(`audio.inputs.${k}: ${i.file} is missing or not its pinned sha256`)
          inputs[k] = { ...i }
        }
      }
      const ap = planAudio({ ...spec.audio, inputs }, { events, length: spec.length })
      log(`  mix ${ap.voices.length} cue(s): ${ap.voices.map((v) => `${v.id} at ${r3(v.start / ap.rate)} s`).join(', ')}`)
      const deck = mixDeck(ap, join(work, 'mix', id), { ffmpeg: ff })
      copyFileSync(deck.m4a, join(out, `${id}.deck.m4a`))
      const m = master(deck.wav, join(out, `${id}.m4a`), { target: ap.loudness.target ?? -16, truePeak: ap.loudness.truePeak ?? -1, ffmpeg: ff })
      audio = {
        plan: ap,
        deck: { file: `${id}.deck.m4a`, sha256: sha(join(out, `${id}.deck.m4a`)), wavSha256: deck.sha256.wav, ...measure(join(out, `${id}.deck.m4a`), { ffmpeg: ff }) },
        video: { file: `${id}.m4a`, sha256: m.sha256, normalization: m.normalization, before: m.measuredIn, ...measure(join(out, `${id}.m4a`), { ffmpeg: ff }) },
        cuts: ap.voices.map((v) => ({ cue: v.id, sound: v.sound, start: r3(v.start / ap.rate), end: r3((v.start + v.to - v.from) / ap.rate), startSample: v.start, source: { from: r3(v.from / ap.rate), to: r3(v.to / ap.rate) }, bound: v.bound, boundSource: v.bound ? events[v.bound.event]?.source : null })),
        inputs: Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, { sound: i.sound || null, sha256: i.sha256, licence: i.licence || null, credit: i.credit || null }])),
      }
    }

    // ---- the outputs ----
    const outputs = {}
    if (take) {
      const v = join(out, `${id}.mp4`)
      const args = ['-v', 'error', '-y', '-i', join(take, '01.mp4'), ...(audio ? ['-i', join(out, `${id}.m4a`)] : []), '-map', '0:v', ...(audio ? ['-map', '1:a', '-c:a', 'copy'] : ['-an']),
        '-frames:v', String(N), '-r', String(F), '-c:v', 'libx264', '-preset', 'slow', '-crf', String(render.crf ?? 18), '-maxrate', render.maxrate || '8M', '-bufsize', '16M',
        '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709', '-movflags', '+faststart', v]
      sh(ff, args, 'the encode')
      outputs.mp4 = { file: `${id}.mp4`, sha256: sha(v), frames: N }
      // the contact sheet at the events
      const at = [...new Set(Object.entries(events).filter(([n]) => n !== 'open').map(([, e]) => Math.min(N - 1, Math.max(0, e.frame))))].sort((a, b) => a - b)
      if (at.length) {
        const cols = Math.min(4, at.length), rows = Math.ceil(at.length / cols)
        sh(ff, ['-v', 'error', '-y', '-i', v, '-vf', `select='${at.map((n) => `eq(n\\,${n})`).join('+')}',scale=480:-2,tile=${cols}x${rows}:padding=4:color=black`, '-fps_mode', 'passthrough', '-frames:v', '1', join(out, `${id}.sheet.png`)], 'the contact sheet')
        outputs.sheet = { file: `${id}.sheet.png`, frames: at, names: at.map((f) => Object.entries(events).filter(([n, e]) => n !== 'open' && Math.min(N - 1, e.frame) === f).map(([n]) => n)) }
      }
    }
    const evOut = Object.fromEntries(Object.entries(events).map(([n, e]) => [n, { t: e.frameT, frame: e.frame, world: e.world, exact: e.t, source: e.source, ...(e.by ? { by: e.by } : {}), ...(e.scheduled ? { scheduled: e.scheduled, delta: e.delta } : {}) }]))
    const logged = (eventLog || []).filter((e) => !e.name.startsWith('shot:')).map((e) => ({ name: e.name, frame: e.frame, t: e.t, world: e.world, detail: e.detail }))
    writeFileSync(join(out, `${id}.events.json`), JSON.stringify({ shot: id, fps: F, frames: N, eventLog: !!eventLog,
      note: eventLog ? 'observed: a builder\'s own entry under the event\'s name in the recorder\'s event log (source observed), else the shot\'s cue as the stage\'s clock ran it (observed-cue), else the schedule; each observed one with its schedule and the frames between' : 'scheduled, not observed: the stage has no event log; each frame is the shot\'s own schedule through the warp on the stage\'s clock (lib/shot/warp.mjs stageFrame)',
      events: evOut, log: logged }, null, 2) + '\n')

    // ---- the comparison with the reference ----
    let comparison = null
    if (compare && spec.reference) comparison = compareWith(spec, { out, id, events, audio, outputs, ff, log, F, N })

    const report = {
      shot: id, title: spec.title, source: res0.shot.source, length: spec.length, fps: F, frames: N, size: [W, H], tier: render.tier ?? null,
      stage: { version: stage.version, git: stage.git, commit: stage.commit, dir: stage.dir.replace(homedir(), '~'), eventLog: stage.events },
      recorder: recIndex ? (() => { const g = recIndex.segments.find((x) => x.slide === 1 && x.file) || {}; return { renderer: recIndex.renderer, backend: recIndex.backend, browser: recIndex.browser, encoder: recIndex.encoder, look: recIndex.look, secondsPerFrame: recIndex.secondsPerFrame, errors: recIndex.errors, lead: g.lead ?? null, world0: g.world0 ?? null, sha1: g.sha1 ?? null, frameSha1: g.frameSha1 || null } })() : null,
      events: evOut, eventCheck: { warn: `more than ${CHECK.warn} frame(s) from the schedule`, error: `more than ${CHECK.error}`, warnings: evWarnings, errors: evErrors },
      warp: { keys: plan.warp.keys, anchor: plan.warp.anchor, anchorT: plan.warp.anchorT, stalls: plan.stalls },
      warnings: plan.warnings,
      audio: audio && { clock: spec.audio.clock || 'frame', cuts: audio.cuts, deck: audio.deck, video: audio.video, inputs: audio.inputs },
      outputs, comparison, missing: spec.missing || [],
    }
    writeFileSync(join(out, `${id}.report.json`), JSON.stringify(report, null, 2) + '\n')
    report.failed = evErrors.length > 0
    return report
  } finally { if (!keep) rmSync(work, { recursive: true, force: true }); else log(`  kept ${work}`) }
}

function refPath(file) {
  const p = file.replace(/^~(?=\/)/, homedir())
  return existsSync(p) ? p : null
}

export function compareWith(spec, { out, id, events, audio, outputs, ff, log, F, N }) {
  const ref = spec.reference, res = {}
  if (ref.events) {
    res.events = Object.fromEntries(Object.entries(ref.events).map(([n, r]) => {
      const e = events[n]
      if (!e) return [n, { reference: r, render: null }]
      return [n, { reference: r, render: { frame: e.frame, t: e.frameT, source: e.source }, frames: r.frame != null ? e.frame - r.frame : null, seconds: r.t != null ? r3(e.frameT - r.t) : null }]
    }))
  }
  const rv = ref.video && refPath(ref.video.file)
  if (ref.video && !rv) res.video = { skipped: `${ref.video.file} is not here (${ref.video.release ? `gh release download ${ref.video.release} --repo ${ref.video.repo} --pattern ${ref.video.file.split('/').pop()}` : 'fetch it'})` }
  else if (rv && outputs.mp4) {
    if (sha(rv) !== ref.video.sha256) res.video = { skipped: `${rv} is not the pinned ${ref.video.sha256.slice(0, 12)}…` }
    else {
      // the frames at the reference's own events, and the frames the spec lists: frame k of each
      const named = Object.entries(ref.events || {}).filter(([, r]) => r.frame != null)
      const frames = [...new Set([...(ref.frames || []), ...named.map(([, r]) => r.frame)])].filter((f) => f < N).sort((a, b) => a - b)
      const ssim = ssimFrames(join(out, outputs.mp4.file), rv, frames, { ffmpeg: ff })
      // and at the events: the render's event frame against the reference's
      const evPairs = named.filter(([n]) => events[n] && events[n].frame < N).map(([n, r]) => ({ n, a: events[n].frame, b: r.frame }))
      const atEvents = evPairs.length ? ssimFrames(join(out, outputs.mp4.file), rv, evPairs.map((p) => p.a), { ffmpeg: ff, bFrames: evPairs.map((p) => p.b) }) : []
      res.video = {
        file: ref.video.file, sha256: ref.video.sha256,
        sameFrame: ssim.map((s) => ({ frame: s.frame, ssimY: s.y, ssimAll: s.all })),
        atEvents: atEvents.map((s, k) => ({ event: evPairs.find((p) => p.a === s.frame && p.b === s.ref)?.n ?? null, frame: s.frame, refFrame: s.ref, ssimY: s.y, ssimAll: s.all })),
        luma: { render: lumaAt(join(out, outputs.mp4.file), frames, { ffmpeg: ff }), reference: lumaAt(rv, frames, { ffmpeg: ff }) },
      }
    }
  }
  const ra = ref.audio && refPath(ref.audio.file)
  if (ref.audio && !ra) res.audio = { skipped: `${ref.audio.file} is not here${ref.audio.from ? ` (${ref.audio.from})` : ''}` }
  else if (ra && audio) {
    if (sha(ra) !== ref.audio.sha256) res.audio = { skipped: `${ra} is not the pinned ${ref.audio.sha256.slice(0, 12)}…` }
    else {
      const mine = decode(join(out, `${id}.deck.m4a`), { ffmpeg: ff })
      const theirs = decode(ra, { ffmpeg: ff, length: Math.max(1, (N / F) - (ref.audio.offset ?? 0)) })
      // the global offset: where the reference's 0 falls in the render (output s)
      const g = envelopeOffset(mine, theirs, { maxLag: 10 })
      const offset = g.lag
      const base = ref.audio.offset ?? offset   // output s at the reference file's 0
      const cuts = Object.entries(ref.audio.cuts || {}).map(([name, c]) => {
        const tb = typeof c === 'number' ? c : c.t, kind = typeof c === 'number' ? 'xcorr' : c.kind || 'xcorr'
        // the samples round the cut, found in the render: its time there against where the reference puts it
        const loc = localOffset(mine, theirs, tb + base, tb, { search: 0.1 })
        const row = { cut: name, kind, reference: tb, expectedAt: r3(tb + base), xcorr: loc.lag == null ? null : { at: r3(tb + base + loc.lag), offByMs: +(1000 * loc.lag).toFixed(2), r: +loc.r.toFixed(4) } }
        // a rise or a fall: the steepest step of the 1 ms level in each file, the render's against the reference's
        if (kind !== 'xcorr') {
          const a = levelStep(mine, tb + base, { kind }), b = levelStep(theirs, tb, { kind })
          row.step = a.t == null || b.t == null ? null : { render: r3(a.t), reference: r3(b.t), offByMs: +(1000 * ((a.t - base) - b.t)).toFixed(2), db: [a.db, b.db] }
        }
        return row
      })
      const checks = [1.5, 4, 8, 15.5, 17.5, 20, 24, 28, 32, 41].filter((t) => t + offset + 1.5 < N / F)
      const lm = shortTerm(mine, 48000, checks.map((t) => t + offset)), lt = shortTerm(theirs, 48000, checks)
      res.audio = {
        file: ref.audio.file, sha256: ref.audio.sha256, sameBytes: false,
        offset: { seconds: r3(offset), r: +g.r.toFixed(4), expected: ref.audio.offset ?? null },
        cuts,
        shortTerm: checks.map((t, k) => ({ t, render: lm[k].lufs, reference: lt[k].lufs, diff: +(lm[k].lufs - lt[k].lufs).toFixed(2) })),
        note: 'the reference\'s 0 at output s offset.expected (the deck\'s drop), checked by the 10 ms loudness envelopes (offset.seconds); each cut: the samples round it found in the render by cross-correlation (±0.1 s; offByMs against where the reference puts it), and for a rise or fall the steepest step of the 1 ms level in each file; short-term loudness of mono decodes at the same file time',
      }
    }
  }
  log(`  compared with the reference: ${Object.keys(res).join(', ')}`)
  return res
}
