// Shots as specs (design §13): shots/<id>/shot.yaml (lib/engine/shot.schema.json) → shots/<id>/shot.json (the plan:
// events in world and output time and their frames, the warp's keys, the camera's path keys, the steps' schedule, the
// LOD's variants, the audio's cues placed in samples, the stall check) and shots/<id>/warp.png (the warp, plotted).
// Both are generated: `visuals compile <shot>` writes them, `--check` holds the committed ones to a fresh compile.
//
//   isShot(root, id) · shotIds(root) · loadShot(root, id) → { dir, file, source, spec }   (spec: its recipes expanded)
//   validateShot(spec) → [problem, …]
//   compileShot(root, id, { units, sounds }) → { plan, audio, json, png, warnings }
//   writeShot(res) · checkShot(res) → { ok, files }
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { parse } from 'yaml'
import Ajv2020 from 'ajv/dist/2020.js'
import { planShot, ShotError } from './plan.mjs'
import { planAudio } from './audio.mjs'
import { warpPng } from './warp.mjs'
import { decodePng, samePixels } from '../png.mjs'
import { expandShotRecipes } from '../engine/recipes.mjs'

const SCHEMA = JSON.parse(readFileSync(new URL('../engine/shot.schema.json', import.meta.url), 'utf8'))
let validator = null
const validate = () => (validator ||= new Ajv2020({ allErrors: true, strict: true, strictTypes: false, strictTuples: false, strictRequired: false }).compile(SCHEMA))
const sha = (b) => createHash('sha256').update(b).digest('hex')

export const isShot = (root, id) => existsSync(join(root, 'shots', id, 'shot.yaml'))
export const shotIds = (root) => (existsSync(join(root, 'shots')) ? readdirSync(join(root, 'shots')).filter((d) => isShot(root, d)).sort() : [])

export function loadShot(root, id) {
  const dir = join(root, 'shots', id), file = join(dir, 'shot.yaml')
  const text = readFileSync(file)
  let spec
  try { spec = parse(text.toString('utf8')) } catch (e) { throw new ShotError(id, `shot.yaml is not YAML: ${e.message.split('\n')[0]}`) }
  if (spec?.id !== id) throw new ShotError(id, `shot.yaml's id is ${JSON.stringify(spec?.id)}, not its folder's name`)
  // its recipes (lib/engine/recipes/shot/) expanded before anything reads it; `source` stays the yaml's hash
  const { spec: expanded, problems } = expandShotRecipes(spec)
  if (problems.length) throw new ShotError(id, problems)
  return { dir, file, source: sha(text), spec: expanded }
}

export function validateShot(spec) {
  const v = validate()
  if (v(spec)) return []
  const seen = new Set()
  return v.errors.filter((e) => e.keyword !== 'if').map((e) => `${e.instancePath.slice(1).replace(/\//g, '.') || 'the shot'}: ${e.message}${e.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ''}${e.params?.allowedValues ? ` (${e.params.allowedValues.join(', ')})` : ''}`).filter((s) => (seen.has(s) ? false : seen.add(s)))
}

// the audio's inputs as the plan needs them (durations and channels from the sounds' manifests; no file is read)
export function audioInputs(spec, sounds) {
  const out = {}
  for (const [k, i] of Object.entries(spec.audio?.inputs || {})) {
    if (i.sound) {
      const s = sounds.find((x) => x.id === i.sound)
      if (!s) throw new ShotError(spec.id, `audio.inputs.${k}: no sound '${i.sound}' (sounds/: ${sounds.map((x) => x.id).join(', ')})`)
      out[k] = { sound: s.id, version: s.spec.version, sha256: s.spec.file.sha256, seconds: s.spec.file.seconds, channels: s.spec.file.channels, licence: s.spec.licence, credit: s.spec.credit, private: !!s.spec.file.private }
    } else out[k] = { file: i.file, sha256: i.sha256, seconds: i.seconds, channels: i.channels }
  }
  return out
}

const r6 = (x) => Math.round(x * 1e6) / 1e6

export function compileShot(root, id, { units, sounds }) {
  const shot = loadShot(root, id)
  const problems = validateShot(shot.spec)
  if (problems.length) throw new ShotError(id, problems)
  const spec = shot.spec
  for (const [k, u] of Object.entries(spec.units)) if (!units[u.unit]) throw new ShotError(id, `units.${k}: no unit '${u.unit}' in the library (${Object.keys(units).join(', ')})`)
  const plan = planShot(spec, { units })
  let audio = null
  if (spec.audio) {
    const inputs = audioInputs(spec, sounds)
    try { audio = planAudio({ ...spec.audio, inputs }, { events: plan.events, length: spec.length }) } catch (e) { throw new ShotError(id, `audio: ${e.message}`) }
  }
  const json = {
    shot: 1, id, title: spec.title, source: shot.source,
    units: Object.fromEntries(Object.entries(spec.units).map(([k, u]) => [k, `${u.unit}@${units[u.unit].version}`])),
    length: spec.length, fps: plan.fps, frames: Math.round(spec.length * plan.fps),
    clock: 'events in world s from the slide\'s opening; t: output s through the warp; frame: the first output frame that shows it under the recorder (one world step of 1/fps a frame, frame i after i steps); frameT = frame / fps',
    events: plan.events,
    warp: plan.warp, stalls: plan.stalls, warnings: plan.warnings,
    camera: plan.camera, steps: plan.steps, lod: plan.lod,
    deck: { space: plan.deck.space, steps: plan.deck.steps, cues: plan.deck.cues, stations: plan.deck.stations, plugins: plan.deck.plugins },
    audio: audio && {
      rate: audio.rate, samples: audio.samples, loudness: audio.loudness, clock: spec.audio.clock || 'frame',
      inputs: audio.inputs.map(({ id: k, ...i }) => ({ id: k, ...i })),
      cues: audio.voices.map((v) => ({ id: v.id, sound: v.sound, start: v.start, startT: r6(v.start / audio.rate), from: v.from, to: v.to, fromT: r6(v.from / audio.rate), endT: r6((v.start + v.to - v.from) / audio.rate), bound: v.bound, segments: v.segments })),
    },
    missing: spec.missing || [],
  }
  const png = warpPng(plan.warp.keys, { length: spec.length, events: Object.entries(plan.events).filter(([n]) => n !== 'open' && n !== 'end').map(([name, e]) => ({ name, t: e.t, world: e.world })), stalls: plan.stalls })
  return { shot, plan, audio, json, text: JSON.stringify(json, null, 2) + '\n', png, warnings: plan.warnings }
}

export const shotFiles = (res) => ({ 'shot.json': Buffer.from(res.text), 'warp.png': res.png })
export function writeShot(res) { for (const [f, b] of Object.entries(shotFiles(res))) writeFileSync(join(res.shot.dir, f), b) }
export function checkShot(res) {
  const files = {}
  for (const [f, b] of Object.entries(shotFiles(res))) {
    const p = join(res.shot.dir, f)
    // a PNG by its pixels: zlib's bytes differ between Node versions (CI's 22, a workstation's 24) for the same image
    const same = (have) => have.equals(b) || (f.endsWith('.png') && (() => { try { return samePixels(decodePng(have), decodePng(b)) } catch { return false } })())
    files[f] = !existsSync(p) ? 'missing' : same(readFileSync(p)) ? 'same' : 'differs'
  }
  return { ok: Object.values(files).every((x) => x === 'same'), files }
}
