// lhc-collision: one real proton-proton crossing at the LHC, drawn as grains in the black. Two bunches run in along
// the beam pipe and light its wall, they cross, each primary vertex flashes and the event's measured particles grow
// out of it at the speed of light, bending in the magnet, to where they stopped. From the talks' opening
// (outreach_talks components/lhc-opening @ 80237ff: index.js, collision.js, collision-cms.js, cms.js, sound.js;
// MasterTalk's beat 3.3). The talks' Lithuanian captions and LhcOpening.vue stay with the talks.
//
//   { type: lhc-collision, name, pos?,
//     event?: 'lb' | 'dijet' | 'cms'   which event (below); omitted: the deck's own (install's `event`), else 'lb'
//     approach?: 3.32   engine-s from the start to the crossing
//     lead?: 0          the run starts this many engine-s in (≥ approach: past the crossing, without the sound)
//     hold?:            the run stands still this many engine-s after its start, without slowing the world, until
//                       its step goes to another value over 0 (it goes on) or to 0 (it fades); what the bus says
//                       of a held run: run.js
//     bunch?: 8 (units/s), pipe?: 26 (half length of the drawn beam pipe), seed?,
//     tone?, muonTone?, bunchColor?   colours ('#rrggbb')
//     sound?: true, level?: 0.32      the synthesised swell, thump and drone (sound.js); `sound: false` for none
//   LHCb ('lb', 'dijet', a deck's own):
//     light?: 5.5 (units/s the debris runs out at), scale?: 0.5 (units per metre along the beam), stretch?: 2.4
//     (across it, as LHCb's event displays draw tracks), pipeR?: 0.22, flash?: 0.09, splashTone?
//   CMS ('cms'):
//     light?: 1.6, scale?: 1, pipeR?: 0.05, flash?: 0.012, grain?: 1.8 (px at 900 rows),
//     calo?: ['EB', 'EE', 'HB', 'HE', 'HO'], ecalTone?, hcalTone? }
//
// The events (input/, pinned in visual.json with their records and licences):
//   lb     LHCb 2012, 8 TeV, CERN Open Data record 28040: an anti-Λb⁰ → J/ψ p̄ K⁺ candidate, 65 good tracks, one vertex
//   dijet  LHCb 2012, record 24506: a dijet event, 237 good tracks, two vertices (the talks' opening); loads when asked for
//   cms    CMS 2012, record 300: a Higgs → 4 leptons candidate, drawn in CMS's solenoid; loads when asked for
//
// Steps, on the object's `name` (the stage's step bus: a slide's `steps: { crossing: 1 }`): over 0 starts the run,
// 0 lets it fade. Everything is a function of the engine clock, so a slide's `rate` slows the bunches, the flash and
// every particle together (the talks: rate 0.03 at the crossing while the camera's path orbits on `cameraRate: 1`).
// The run's events (start, cross, flyout, rate, retime, stop) are on lib/bus.js; lhcb-shaded's `pulse: <name>` hears
// them. A slide's cue reaches the live run with collisionRunOf(name) (run.js; <CollisionRun>, <CollisionCue>).
//
//   install(registerBuilder, { event, events })
//     event: the deck's own compact LHCb event (the format of input/lhcb-record-*.json)
//     events: { dijet?, cms? }, each () => Promise<event or its module>: where the two that load come from, for a
//       deck that serves them itself. One that does not load is said in the console; its form stays empty.
import { Group } from 'three'
import meta from './visual.json'
import EVENT_LB from './input/lhcb-record-28040.json'
import { buildLhcCollision } from './collision.js'
import { buildCmsCollision } from './collision-cms.js'
import { collisionSound } from './sound.js'

export { collisionRunOf } from './run.js'
export const VERSION = meta.version

let OWN = null   // install's event
const LOAD = {
  dijet: () => import('./input/lhcb-record-24506.json'),
  cms: () => import('./input/cms-record-300.json'),
}
let load = LOAD   // install's `events` in their place

// A drawing whose event is still loading: an empty group and `busy` until it is in, then the drawing itself. A step
// set meanwhile starts the run when the event arrives (the step buses keep the last value).
function later(o, ctx, load, build) {
  const g = new Group(), frame = { value: 1 }
  let inner = null, gone = false, failed = false
  // an event that does not load, or cannot be drawn, is said once and the form stops being busy: it stays empty
  const fail = (e) => { failed = true; console.warn(`lhc-collision: the event '${o.event}' did not load`, e) }
  Promise.resolve().then(load).then((m) => {
    if (gone) return
    inner = build({ ...o, pos: undefined, event: m.default ?? m }, ctx)
    g.add(inner.group)
    api.run = inner.api.run
  }).catch(fail)
  g.position.set(o.pos?.[0] || 0, o.pos?.[1] || 0, o.pos?.[2] || 0)
  const api = { busy: () => !failed && (!inner || inner.api.busy()), run: null }
  return {
    group: g, labels: [], api, frameScale: frame,
    update(t) { if (inner) { inner.frameScale.value = frame.value; inner.update(t) } },
    dispose() { gone = true; inner?.dispose() },
  }
}

function build(o, ctx) {
  const which = o.event
  let built
  if (which === 'cms') built = buildCmsCollision(o, ctx, () => Promise.resolve().then(load.cms))
  else if (which === 'dijet') built = later(o, ctx, load.dijet, buildLhcCollision)
  else if (which && typeof which === 'object') built = buildLhcCollision(o, ctx)
  else {
    if (which != null && which !== 'lb') console.warn(`lhc-collision: no event '${which}' (lb, dijet, cms): drawing 'lb'`)
    built = buildLhcCollision({ ...o, event: (which == null && OWN) || EVENT_LB }, ctx)
  }
  if (o.sound === false) return built
  const sound = collisionSound(ctx, o)
  const dispose = built.dispose
  return { ...built, dispose() { sound.dispose(); dispose?.() } }
}

export function install(registerBuilder, { event, events } = {}) {
  OWN = event || null
  load = { ...LOAD, ...(events || {}) }
  registerBuilder('lhc-collision', build, { fields: ['pos', 'name'], enterable: true })
}
