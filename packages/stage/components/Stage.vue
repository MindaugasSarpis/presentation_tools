<script setup>
import '@fontsource/space-grotesk/400.css'
import '@fontsource/space-grotesk/500.css'
import '@fontsource/space-grotesk/700.css'
import { ref, computed, watch, nextTick, onMounted, onUnmounted, inject } from 'vue'
import { useNav, configs } from '@slidev/client'
import { createSpace, usePlugin, resolvePalette, resolveLook, liftGround, paletteVars, warmAudio, startHum, stopHum, humProbe, playWhoosh, playRise, stageOut } from '../index.js'
import { setStageAudio } from '../stage/sound.js'
import StagePanel from './StagePanel.vue'
import StageLiving from './StageLiving.vue'
import StagePlate from './StagePlate.vue'
import StageCheck from './StageCheck.vue'
import { placeGroupsAt } from '../stage/place-groups.js'
import { scrimDim } from '../stage/scrim.js'
import { probeGL, stageDebugOn, debugLines, deviceInfo, pickTier, MAX_TIER, stageOverrides } from '../stage/diagnose.js'
import { createStallGuard, isBlank, STALL } from '../stage/stall.js'
import { stillsDir, stillUrl, inPrint } from '../stage/stills.js'
import { fallbackLayer, platesDir, plateRelease, plateLocalFirst, plateUrls, slideWorld } from '../stage/fallback.js'
import { musicClock, installMusicPress } from '../stage/soundtrack.js'
import { recordedOf, layerNow, slaveRate, plateStart, syncedVideo, syncOrigin } from '../stage/recorded.js'
import { modeStore, probePlates } from '../stage/modes.js'
import { heaviestSlide, checkInAddress } from '../stage/check-run.js'
import { setSteps, stepsAt, allSteps, deferSteps, releaseSteps, discardSteps, leaveDeferred } from '../stage/steps.js'
import { emitEvent, stageEvents, clearEvents, setEventWhere } from '../stage/event-log.js'
import { dipOf } from '../stage/dip.js'
import { clickPoseAt, clickPosesOf, onClickPoses, clickPlan, arrivalApply } from '../stage/click-pose.js'
import { restOf, restClaimed, onRestChange, restReady, REST_AFTER_S } from '../stage/rest.js'

// The persistent 3D world under a whole deck. The addon mounts it from its
// own global-bottom.vue whenever the headmatter has a `stage:` block:
//
//   addons: [slidev-addon-stage]
//   stage:
//     space: data/space.json     # the stations (under the deck's public/)
//     records: data/records.json # optional: things a stop can name, { states | records: [...], figures: {...} }
//     palette: blue              # a name, or { base, accent, dust, … }
//     look: broadcast            # a named look over any palette (stage/palette.js LOOKS)
//     plugins: [hadron]          # shipped plugins to load
//     hero: hero                 # the station the deck opens and closes on
//     sound: true                # false: silent. Or pick: { hum: true, flight: true, clip: true, level: 1 }
//     humAt: [hero]              # the hum plays while the camera is at these stations; all (or '*'): on every pose
//     videos: true               # stir the dust with slidev-addon-videos' transitions, rest under a covering clip
//     options: { bloom: 0.55, density: 1, nebula: 0.8, … }   # see stage/space.js DEFAULTS
//     auto: true                 # false: the deck mounts <Stage> itself (for the #hud slot)
//     tier: 2                    # pin the quality tier, 0 (full) … 3 (floor); default: from the device
//     stills: stills             # per-slide stills under public/ for print and the fallback (stage/stills.js); false: none
//     plates: videos             # the recorder's NN-plate.mp4 under public/, played where the world cannot run (stage/fallback.js); false: none
//     platesRelease: o/r@tag     # where the plates are pulled from (a URL, or a GitHub release); default: the videos addon's release
//     motion: respect            # under prefers-reduced-motion: respect (the still alone) or floor (the world, at its floor)
//     check: { slide: 7, lang: lt }   # the check (Shift+C, ?check): its heavy scene, its language (StageCheck.vue)
//
// Each slide steers the camera through its frontmatter:
//
//   space:
//     at: decay            # station id | record / anchor id | named pose | [x, y, z]
//     dist: 7  yaw: -25  pitch: 8  sway: 2.5
//     stops: [a, b, c]     # click k flies to stops[k-1] and shows its record
//     dim: 0.6             # how far the world is dimmed behind the slide, 0..1
//     steady: true         # no grain twinkles here (eased in over 0.6 s; stage/twinkle.js)
//     clock: music         # the world keeps the playing <StageSoundtrack>'s pace, not the wall's
//     recorded: plate      # the slide is its recording over the world (plate | clip | { kind, music, at }; stage/recorded.js)
//     rest: true           # the page is the picture: the world rests under it (stage/rest.js; <StageRest /> from a component)
//     dip: true            # through black to this slide: { down, hold, up } s (stage/dip.js; the camera holds, then cuts)
//   clicks: 3              # = stops.length
//
//   steps: { det: 1 }              # the step bus from this slide on, however it is reached
//                                  # (0 before the first slide that names it; stage/steps.js)
//   places: { inventions: true }   # photo places in group "inventions" show from here on
//                                  # (false hides them); before the first slide that names a
//                                  # group, it is the opposite (stage/place-groups.js)
//
// A machine that stays slow after the frame guard (the watchdog, stage/watchdog.js;
// `options.watchdog: false` turns it off) hands the slide to its plate and the world is
// built again a tier lower; at the last tier the plates stand in (fallback `slow`).
// A frame time that rises over minutes (a laptop heating; stage/heat.js) builds the world again a
// tier lower, without a plate; a second time says `slidev-stage:heat` with count 2.
// A slide without `space` keeps the previous pose. Without WebGL2 float
// render targets, or when the engine fails, the slide's recorded plate plays
// in the world's place, or its still breathes where there is no plate
// (stage/fallback.js: the layer is on <html> as data-stage-layer); under
// reduced motion the still stands alone. Why it fell back is on the root and
// on <html> as data-stage-fallback, as `slidev-stage:fallback` on window and
// in one console line; `?stage-debug` in the address shows it on screen
// (stage/diagnose.js). `?stage-force=<reason>` rehearses a fallback on a
// device that has no need of it (slidev-stage-shots --force puts it there),
// `stage-plates=off` and `stage-motion=floor|respect` stand in for the deck's
// keys for the session.
// Printed and exported (`slidev export`, /print, the browser exporter) every
// slide mounts its own global layers, so a world each would open a WebGL
// context per page: there, and with `static-ground`, the stage draws no world
// and touches no WebGL at all; print and the fallback show the slide's still
// when the deck has one (public/stills/NN.jpg, from `slidev-stage-shots --stills`).
//
// `dim` is the opacity of the scrim between the world and the slide, so body
// copy keeps its contrast over a busy pose. Without the key: 0 while a stop
// is active, 0.15 on cover / section / statement / fact / quote layouts, 0.6
// on content slides.

const CFG = (configs && configs.stage && typeof configs.stage === 'object') ? configs.stage : {}

const props = defineProps({
  space:   { type: String, default: '' },
  records: { type: String, default: '' },
  palette: { type: [String, Object], default: undefined },
  sound:   { type: Boolean, default: undefined },
  staticGround: { type: Boolean, default: false },
})

const spaceSrc = computed(() => props.space || CFG.space || 'data/space.json')
const recordsSrc = computed(() => props.records || (CFG.records === false ? '' : CFG.records) || '')
// The engine's options: what the palette brings, a named look over it
// (`look: broadcast`), the deck's own `options` over both. A look may lift
// the ground off near-black (`lift`), which the CSS takes up with the palette.
const LOOK = typeof CFG.look === 'string' ? CFG.look : ''
const OPTIONS = { ...resolveLook(props.palette ?? CFG.palette, LOOK), ...(CFG.options || {}) }
// `guard: 'hold'` holds the guard and keeps the watchdog off: for a rehearsal, from the address (?stage-guard=hold)
// only. In a deck it would keep a slow venue machine off its plates for the whole talk: the guard stays on
// (slidev-stage-check: bad-value)
if (OPTIONS.guard === 'hold') {
  console.warn("stage: options.guard: 'hold' is for rehearsal, from the address (?stage-guard=hold); the deck's is read as true")
  OPTIONS.guard = true
}
const palette = liftGround(resolvePalette(props.palette ?? CFG.palette), OPTIONS.lift)
const soundOn = computed(() => (props.sound ?? CFG.sound ?? true) !== false)
// which voices: the hum at a station, the whoosh of a flight, the rise of a clip condensing
const VOICES = { hum: true, flight: true, clip: true, level: 1, ...(CFG.sound && typeof CFG.sound === 'object' ? CFG.sound : {}) }
const withVideos = CFG.videos !== false
// Where the world cannot run (stage/fallback.js). `stage.motion`: respect (the
// default: under prefers-reduced-motion the still alone) or floor (the world
// all the same, at its floor — the engine's floor is T1 of the live fallback
// plan; until it lands the world runs as it does). `stage.plates`: the folder
// under public/ the recorder's NN-plate.mp4 are served from (default videos,
// false: none); `stage.platesRelease`: where they are pulled from, else the
// videos addon's own release, in the chain the player builds for a clip.
// `?stage-force`, `stage-plates=off`, `stage-motion` (and stage-post, stage-targets, stage-tier, stage-frame-delay,
// stage-guard) in the address: stage/diagnose.js
const OVERRIDES = typeof location !== 'undefined' ? stageOverrides(location) : {}
const MOTION = OVERRIDES.motion || (CFG.motion === 'floor' ? 'floor' : 'respect')
const PLATES = OVERRIDES.plates === false ? '' : platesDir(CFG.plates)
const PLATE_REMOTE = plateRelease(CFG.platesRelease, configs && configs.videos, import.meta.env)
const PLATE_LOCAL_FIRST = plateLocalFirst(import.meta.env)
const LAYER_OPTS = { motion: MOTION, plates: PLATES || false }

const root = ref(null)
const canvas = ref(null)
const nav = useNav()
// `?print` is the exporter's; the browser exporter and /print opened by hand are routes
const printRoute = () => !!nav.isPrintMode?.value || ['print', 'export'].includes(nav.currentRoute?.value?.name)
const data = ref(null)
const staticBg = ref(false)
const ready = ref(false)
const stopId = ref(null)
const arrived = ref(true)   // the HUD waits for the camera to land
let space = null
let spaceDef = null    // the space file as read (the check looks for its heaviest scene in it)
let humAt = new Set()
let humEverywhere = false

// ---- stills: print, export and the fallback --------------------------------------
const STILLS = stillsDir(CFG.stills)
const printing = ref(false)
const stillMissing = ref(new Set())
// Each print page carries its own nav (Slidev's PrintSlideClick provides it as
// the slide context); useNav() reads it from Slidev 52.19 on, but 52.14 returns
// the deck's, which stays at 1 on the print route: every page showed slide 1's
// still. Read the page's context first.
const pageCtx = inject('$$slidev-context', null)
const pageNo = computed(() => Number(pageCtx?.nav?.currentSlideNo) || nav.currentSlideNo.value || 1)
const stillSrc = computed(() => stillUrl(STILLS, printing.value ? pageNo.value : nav.currentSlideNo.value, base()))
const stillShown = computed(() => !!stillSrc.value && (printing.value || staticBg.value || modeStatic.value) && !stillMissing.value.has(stillSrc.value))
const onStillError = () => { stillMissing.value = new Set(stillMissing.value).add(stillSrc.value) }

// ---- what stands in for the world ---------------------------------------------
// The layer under the slide: world | world-floor | plate | living | still, on
// <html> as data-stage-layer for the tools and the tests. The base is the
// stage's own (what it could do); a slide whose plate no URL answered for
// (a clip slide has none) drops to the living still.
const layerBase = ref('world')
const plateMissing = ref(new Set())
const plateState = ref('none')          // StagePlate's: loading | playing | paused | held | none
// A slide may be its recording over a running world (`space.recorded`, stage/recorded.js), and the
// watchdog hands a slow slide to its plate (slowSlide): layerNow says which layer stands.
const slowSlide = ref(null)
// … and a slide whose hand-over (<StageTakeover>, <StageDepthGrains>) has waited 8 s for a world still
// booting plays its plate until the world runs (plates first: never a bare still where a plate exists)
const bootSlide = ref(null)
function onPlateWanted(e) {
  const no = e?.detail?.slide
  if (status.status === 'running' || status.status === 'fallback' || no !== nav.currentSlideNo.value) return
  bootSlide.value = no
  plateFrom.value = 0
}
// (not under the recorder, which sets __stageMaxDt: it films the world the plate is made of)
const recordedNow = () => (printing.value || globalThis.__stageMaxDt || !frontmatterSpace.value?.recorded ? null : recordedOf(frontmatterSpace.value))
// The mode (stage/modes.js: live | recorded | light | print, set by the R / L keys from setup/main.ts, in every window)
// says what stands under a slide when nothing slide-level does; the store is the page's, shared by its windows.
const modes = modeStore()
const mode = ref(modes.get())
const offMode = modes.on((m) => { mode.value = m })
const layer = computed(() => layerNow({ base: layerBase.value, slide: nav.currentSlideNo.value, recorded: recordedNow(), slowSlide: slowSlide.value ?? bootSlide.value, plateMissing: plateMissing.value, plates: !!PLATES, mode: mode.value }))
// the living still / the still alone over a running world (light, print): the canvas goes and the world rests behind it
// the base is a running world: `world`, or reduced motion's `world-floor`
const worldBase = computed(() => layerBase.value === 'world' || layerBase.value === 'world-floor')
const modeStatic = computed(() => worldBase.value && (layer.value === 'living' || layer.value === 'still'))
// over a running world the plate plays from its top (a recorded slide) or from where the slide is (the watchdog's)
const plateFrom = ref(null)
const onPlateExhausted = (no) => { plateMissing.value = new Set(plateMissing.value).add(no) }
const onPlateState = (s) => { plateState.value = s }
// a clip covers the slide (slidev-videos:cover): the world rests, and so do the living still and the plate
const covered = ref(false)
// the slide is its own picture and its wait is over: the world rests under it (`space.rest`, <StageRest />; below)
const restSlide = ref(false)
// the check's 5 s render runs (StageCheck.vue): the world draws, uncapped, whatever the mode
const checking = ref(false)
// the living still carries its own still; the plain one is for print and the still alone
const livingOn = computed(() => !printing.value && (layerBase.value === 'plate' || layerBase.value === 'living' || layer.value === 'living'))
// … and rests under a plate that is on screen, playing or holding its last frame: nothing of it shows
const livingRest = computed(() => covered.value || plateState.value === 'playing' || plateState.value === 'held')
// … and the world rests under a plate that stands for it on screen (a recorded slide, the watchdog's)
const recordedRest = computed(() => worldBase.value && ((layer.value === 'plate' && (plateState.value === 'playing' || plateState.value === 'held')) || modeStatic.value))

// ---- why it runs as it does ---------------------------------------------------
const debug = typeof location !== 'undefined' && stageDebugOn(location)
const debugText = ref('')
let glInfo = {}
const events = { contextLost: 0, shaderErrors: 0, lastShaderError: '' }
// the quality tier: from the device (pickTier), or `stage.tier`; one lower after each lost context
let tier = null
// The tier the deck started at, before a mode lowered it (a deck that boots in `recorded`, a rehearsal
// left < 30 min before, starts at MAX_TIER), and whether the tier now is the mode's doing alone: then L,
// or the check choosing live, builds the world again at the probed tier (or the check's) through the
// 'mode' road, not leaving a whole talk at the floor. A slow, a stall, a heat step or a lost context
// clears it: the machine lowered the tier, and that lowering stays.
let probedTier = null
let tierFromMode = false
// The tier the world had before the mode floored it (floorForRecorded): what L builds again. A tier the machine
// lowered (a slow, a stall, a heat step) before R is kept: L does not go back past it. A deck that boots in
// recorded: the probed tier.
let liveTier = null
let checkLift = false      // the check built the world again at liveTier to measure what L gives (StageCheck.vue); put back on close
let modeTarget = null      // the tier the 'mode' road builds at (rebuild())
const canvasKey = ref(0)
const MAX_RESTORES = 2
const status = { status: 'starting', reason: '', detail: '', forced: '' }   // forced: the ?stage-force reason, for the panel
function fallback(reason, detail = '') {
  if (status.status === 'fallback') return
  Object.assign(status, { status: 'fallback', reason, detail: String(detail || '').slice(0, 160) })
  staticBg.value = true
  ready.value = false
  assembled(true)
  // what stands in (never a world layer here: the world did not run)
  const l = fallbackLayer(reason, LAYER_OPTS)
  layerBase.value = l.startsWith('world') ? 'still' : l
  if (root.value) root.value.dataset.stageFallback = reason
  // on <html> for the player (advance-on-end goes on without a world only onto
  // a loaded plate) and the deck's own components, and as an event for whoever listens
  const html = document.documentElement
  html.dataset.stageFallback = reason
  console.warn(`stage: fallback — ${reason}${detail ? ` (${detail})` : ''}`)
  try { window.dispatchEvent(new CustomEvent('slidev-stage:fallback', { detail: { reason, detail, layer: layerBase.value } })) } catch {}
  renderDebug()
}
let fpsAt = 0, fpsFrames = 0, panelFps = null
function renderDebug() {
  if (!debug) return
  const h = canvas.value?.__space, c = canvas.value
  let sp = null
  if (h && status.status === 'running') {
    const now = performance.now()
    if (fpsAt) panelFps = (h.frames - fpsFrames) / ((now - fpsAt) / 1000)
    fpsAt = now; fpsFrames = h.frames
    sp = { tier: h.tier, targets: h.targets, post: h.post, sim: h.sim, dpr: h.dpr, canvas: c ? `${c.width}×${c.height}` : '', guard: h.guardStage,
      fps: panelFps, frames: h.frames, textures: h.renderer?.info?.memory?.textures, programs: h.renderer?.info?.programs?.length }
  }
  const ht = status.status === 'running' ? space?.heatState?.() : null
  if (sp && ht) sp.heat = `heat: baseline ${ht.baselineMs == null ? '?' : fix1(ht.baselineMs)} ms · now ${ht.nowMs == null ? '?' : fix1(ht.nowMs)} ms`
  debugText.value = debugLines({ ...status, gl: glInfo, space: sp, device: deviceInfo(), events, overrides: OVERRIDES }).join('\n')
}
// iOS drops a WebGL context under memory pressure; the canvas goes blank and
// the slide would sit on black. Stop drawing, show the static stage, and build
// the world again one tier lower on a fresh canvas, at most twice; after that
// the static stage stays.
let restoreTimer = 0
const onContextLost = (e) => {
  // only the live canvas counts: disposing the old one after a restore makes it
  // report a loss of its own, which must not step the tier down again
  e.target?.removeEventListener?.('webglcontextlost', onContextLost)
  if (e.target !== canvas.value || status.status !== 'running') return
  e.preventDefault?.()
  tierFromMode = false
  events.contextLost++
  space?.setPaused(true)
  if (tier >= MAX_TIER || events.contextLost > MAX_RESTORES) return fallback('context-lost', `tier ${tier}`)
  Object.assign(status, { status: 'restoring', reason: 'context-lost', detail: `rebuilding at tier ${tier + 1}` })
  staticBg.value = true
  ready.value = false
  layerBase.value = 'still'          // for the moment of the rebuild (not a fallback: the world comes back, or falls back then)
  if (root.value) root.value.dataset.stageFallback = 'context-lost'
  console.warn(`stage: context lost — rebuilding at tier ${tier + 1}`)
  renderDebug()
  const old = e.target
  const go = () => { clearTimeout(restoreTimer); old?.removeEventListener('webglcontextrestored', go); rebuild() }
  old?.addEventListener('webglcontextrestored', go, { once: true })
  restoreTimer = setTimeout(go, 1500)
}
// The watchdog (stage/watchdog.js): the machine stayed slow after the frame guard. The slide goes
// to its plate from where it is (when the deck has plates), and the world is built again a tier
// lower behind it, as after a lost context; at the last tier the plates stand in for the rest of
// the talk (fallback 'slow'). The audience's window only.
// A stall (stage/stall.js: the world stopped drawing, or drew blank) takes the same road, as reason 'stall'.
function onSlow(d = {}) {
  if (printing.value || nav.isPresenter?.value) return
  if (status.status !== 'running') return
  const why = d.reason === 'stall' ? 'stall' : 'slow'
  tierFromMode = false
  events[why] = (events[why] || 0) + 1
  console.warn(`stage: ${why} — ${why === 'stall' ? (d.detail || 'no frame') : `${d.fps ?? '?'} fps`} at tier ${tier}${tier < MAX_TIER ? `, rebuilding at tier ${tier + 1}` : ''}`)
  try { window.dispatchEvent(new CustomEvent(why === 'stall' ? 'slidev-stage:stall' : 'slidev-stage:slow', { detail: { ...d, tier } })) } catch {}
  if (PLATES) { slowSlide.value = nav.currentSlideNo.value; plateFrom.value = Math.max(0, (space?.realTime ?? 0) - entryReal) }
  if (tier >= MAX_TIER) { space?.setPaused(true); return fallback(why, `tier ${tier}`) }   // the plates for the rest: the world rests behind them
  Object.assign(status, { status: 'restoring', reason: why, detail: `rebuilding at tier ${tier + 1}` })
  renderDebug()
  clearTimeout(restoreTimer)
  // the world stays up until the plate stands over it (or is known missing: plates default to
  // videos/, and a deck that never recorded them 404s), at most 3 s; then it is built again
  if (!PLATES) return slowRebuild()
  slowWaiting = true
  restoreTimer = setTimeout(slowRebuild, 3000)
}
let slowWaiting = false
// The heat meter (stage/heat.js): the frame time rose over minutes, not seconds. The first time the
// world is built again one tier lower, with no plate (the slide is fine; heat is a trend) and not
// counted as a slow; the meter starts a new baseline in the new world. The second time (the step
// down did not hold) `slidev-stage:heat` says count 2 and nothing else happens here: the mode
// store (Task 7) takes count >= 2 to `recorded`. At the last tier the first goes straight to count 2.
let heatCount = 0
function onHeat(d = {}) {
  if (printing.value || nav.isPresenter?.value) return
  if (status.status !== 'running') return
  const count = tier >= MAX_TIER ? 2 : heatCount + 1
  heatCount = count
  tierFromMode = false
  events.heat = count
  console.warn(`stage: heat — ${fix1(d.baselineMs)} → ${fix1(d.nowMs)} ms at tier ${tier}${count === 1 ? `, rebuilding at tier ${tier + 1}` : ''}`)
  try { window.dispatchEvent(new CustomEvent('slidev-stage:heat', { detail: { ...d, tier, count } })) } catch {}
  if (count === 1) {
    Object.assign(status, { status: 'restoring', reason: 'heat', detail: `rebuilding at tier ${tier + 1}` })
    clearTimeout(restoreTimer)
    // the slide is covered for the moment of the rebuild as in onSlow (its plate, or the living still where
    // there is none), but it is not handed over: rebuild() gives it back to the world
    if (PLATES) { slowSlide.value = nav.currentSlideNo.value; plateFrom.value = Math.max(0, (space?.realTime ?? 0) - entryReal) }
    if (!PLATES) return slowRebuild()
    slowWaiting = true
    restoreTimer = setTimeout(slowRebuild, 3000)
  }
  renderDebug()
}
// `?stage-tier` in the address, else `stage.tier`: a pinned tier, or null (the device's)
function pinnedTier() {
  if (OVERRIDES.tier != null) return OVERRIDES.tier
  return Number.isFinite(Number(CFG.tier)) && CFG.tier !== null && CFG.tier !== '' ? Math.max(0, Math.min(MAX_TIER, Math.round(Number(CFG.tier)))) : null
}
const fix1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : '?')
// The stall guard (stage/stall.js): from a timer, since it is rAF that stops. It follows the
// watchdog's gate (the engine's: `options.watchdog: false` or an automated browser turns both off).
// Not expected to draw: a clip covers the slide, a recorded rest, a fallback or a rebuild, the
// recorder, print, the presenter's window; a hidden tab is the guard's own `visible`.
// The guard gives a world that boots or resumes the watchdog's grace (STALL.graceMs): ?stage-force=stall holds the
// loop once that is over (stallHoldAfter), for STALL_HOLD_MS: past the gap and a tick's lateness either side
const stall = createStallGuard()
const STALL_HOLD_MS = 2500
let stallTimer = 0, stallHeld = false, blankRun = 0
function stallTick() {
  if (!space || status.status !== 'running') { stall.reset(performance.now()); return }
  if (!space.stallGuardOn) return
  const paused = !!(space.paused || covered.value || recordedRest.value || globalThis.__stageMaxDt || printing.value || nav.isPresenter?.value)
  const now = performance.now()
  const visible = document.visibilityState !== 'hidden' && !document.hidden
  const verdict = stall.tick(now, { lastFrameMs: space.lastFrameAt(), visible, paused })
  const grace = stall.inGrace(now)   // a world just booted or resumed: no frame read as blank either
  const px = !paused && visible && !grace ? space.readBlank?.() : null
  if (verdict === 'stall') {
    stall.reset(now)
    onSlow({ reason: 'stall', detail: `no frame for ${Math.round(now - space.lastFrameAt())} ms` })
  } else if (px) {
    // two samples in a row (2 s apart): one white read is not a verdict
    blankRun = isBlank(px, true) ? blankRun + 1 : 0
    if (blankRun >= 2) { blankRun = 0; onSlow({ reason: 'stall', detail: 'the frame is blank' }) }
  } else if (paused || !visible || grace) blankRun = 0
}
function slowRebuild() {
  slowWaiting = false
  clearTimeout(restoreTimer)
  if (status.status !== 'restoring' || (status.reason !== 'slow' && status.reason !== 'stall' && status.reason !== 'heat' && status.reason !== 'mode')) return
  space?.setPaused(true)
  ready.value = false
  staticBg.value = true                      // the canvas goes; the plate (or the still) stands
  if (!PLATES || plateMissing.value.has(slowSlide.value)) layerBase.value = 'still'
  restoreTimer = setTimeout(rebuild, 50)
}
watch([plateState, plateMissing], () => { if (slowWaiting && (plateState.value === 'playing' || plateState.value === 'held' || plateMissing.value.has(slowSlide.value))) slowRebuild() })
async function rebuild() {
  if (status.status !== 'restoring') return
  try { space?.dispose() } catch { /* the context is gone */ }
  space = null
  const heatStep = status.reason === 'heat' || status.reason === 'mode'   // trends and the mode's: the world takes the slide back
  // the mode's road builds at its target (the floor, the probed tier, the check's); the others one step on
  tier = status.reason === 'mode' && modeTarget != null ? modeTarget : Math.min(MAX_TIER, tier + 1)
  modeTarget = null
  canvasKey.value++                  // a fresh canvas, a fresh context
  await nextTick()
  Object.assign(status, { status: 'starting', reason: '', detail: '' })
  staticBg.value = false
  if (root.value) delete root.value.dataset.stageFallback
  const html = document.documentElement
  delete html.dataset.stageFallback    // the plate's marks went with StagePlate: the layer was `still` while restoring
  await boot()
  if (heatStep) { slowSlide.value = null; plateFrom.value = null }   // heat is a trend: the world takes the slide back
  entryReal = 0   // the new world's clock starts at 0 on the slide it was rebuilt on
  if (space) try { window.dispatchEvent(new CustomEvent('slidev-stage:rebuilt', { detail: { tier } })) } catch {}
}

// The slide's frontmatter. On a print page, the page's own slide: Slidev 52.14's
// print route keeps nav.currentSlideRoute at slide 1, so a deck opening at
// dim: 1 printed every page under a near-opaque scrim (Užsikrauk karjerai's
// PDF, pages 5–15 near black). The page's context knows its slide.
const pageRoute = () => {
  const ctxRoute = pageCtx?.nav?.currentSlideRoute
  const r = ctxRoute?.value ?? ctxRoute
  if (r?.meta?.slide && Number(r.no) === pageNo.value) return r
  return (nav.slides.value || []).find((x) => Number(x?.no) === pageNo.value) || null
}
const frontmatter = computed(() => (printing.value ? pageRoute() : nav.currentSlideRoute.value)?.meta?.slide?.frontmatter || {})
const frontmatterSpace = computed(() => frontmatter.value.space || null)
const clicks = computed(() => nav.clicks.value || 0)
const clicksTotal = computed(() => nav.clicksTotal?.value || 0)   // on the root as data-clicks-total, for the headless tools

// Place groups: worked out from every slide's `places:` up to this one, so
// going back or jumping shows what that slide would have.
const placeDecls = computed(() => (nav.slides.value || []).map((r) => r?.meta?.slide?.frontmatter?.places ?? null))
function applyPlaces(immediate = false) {
  if (!space || !space.setPlaceGroups) return
  const groups = placeGroupsAt(placeDecls.value, nav.currentSlideNo.value || 1)
  space.setPlaceGroups(groups, { immediate })
  if (root.value) root.value.dataset.placeGroups = Object.entries(groups).map(([g, on]) => `${g}:${on ? 'on' : 'off'}`).join(' ')
}
watch(() => nav.currentSlideNo.value, () => applyPlaces(false))
// A slide's `steps:` (stage/steps.js stepsAt): the step bus as the deck stands at this slide,
// however it was reached. Synchronously on the change, so the slide's own <StageSteps> lands after.
const stepDecls = computed(() => (nav.slides.value || []).map((r) => r?.meta?.slide?.frontmatter?.steps ?? null))
// A slide reached through a dip (`space.dip`, stage/dip.js): in the audience's window the black over the slides
// (StageDip.vue reads html[data-stage-dip]), and its steps, the frontmatter's and its <StageSteps>', held back. One
// wall-clock timer at `down` marks the page black, lands the steps and tells the engine to cut, so the three cannot
// drift apart on a slow machine (the cut ran on the world's clock: at 3 fps it came as the black was opening). The
// presenter's window has no black and no deferral; its camera cuts on the same timer. A dip slide left before its
// page was black drops what it deferred: the next slide's steps follow. Not on the first slide shown.
let dipTimers = []
function startDip(d, black) {
  for (const t of dipTimers) clearTimeout(t)
  dipTimers = []
  const html = document.documentElement
  if (!d || !black) delete html.dataset.stageDip
  if (!d) return
  if (black) {
    html.style.setProperty('--stage-dip-down', `${d.down}s`)
    html.style.setProperty('--stage-dip-up', `${d.up}s`)
    html.dataset.stageDip = 'down'
  }
  dipTimers.push(setTimeout(() => {
    if (black) { html.dataset.stageDip = 'hold'; releaseSteps(); space?.cutDip?.() } else space?.cutDip?.()
  }, d.down * 1000))
  if (black) dipTimers.push(setTimeout(() => { html.dataset.stageDip = 'open' }, (d.down + d.hold) * 1000))
}
watch(() => nav.currentSlideNo.value, (n, was) => {
  if (printRoute()) return
  leaveDeferred(was == null || n > was)
  const d = was != null && typeof document !== 'undefined' ? dipOf((nav.slides.value || [])[n - 1]?.meta?.slide?.frontmatter?.space?.dip) : null
  const black = !!d && !nav.isPresenter?.value
  if (black) deferSteps()
  setSteps(stepsAt(stepDecls.value, n))
  if (typeof document !== 'undefined') startDip(d, black)
}, { immediate: true, flush: 'sync' })

// the engine time of the last pose or step change, for the probes' settle
let changedAt = 0

let lastClickPose = null   // the <StagePose> entry apply() set last, or null
let appliedSlide = null    // the slide apply() set a pose for on this visit (null since the slide changed)
let clickVisit = false     // a <StagePose> applied on this visit of the slide
watch(() => nav.currentSlideNo.value, () => { appliedSlide = null; clickVisit = false }, { flush: 'sync' })
function apply(immediate = false) {
  if (!space) return
  if (immediate) applyPlaces(true)
  changedAt = space.realTime ?? 0
  const sp = frontmatterSpace.value
  // `clock: music`: the world keeps the playing <StageSoundtrack>'s pace (a long frame cannot leave it behind)
  space.setClockSource(sp && sp.clock === 'music' ? () => musicClock() : null)
  const k = clicks.value
  const no = nav.currentSlideNo.value
  // a <StagePose> of this slide (stage/click-pose.js): its place over the slide's own `space` from its click on, the
  // slide's settled pose on the way back; null: the slide's own pose, as on a slide without one
  const plan = clickPlan({ space: sp, entries: clickPosesOf(no), k, visited: clickVisit, arrived: appliedSlide === no })
  appliedSlide = no
  lastClickPose = plan?.entry ?? null
  if (plan) {
    if (plan.entry) clickVisit = true
    stopId.value = null
    space.setStop(null)
    space.setPose(plan.pose, { immediate, key: no, withinSlide: plan.withinSlide })
    updateHum()
    return
  }
  if (!sp) { stopId.value = null; space.setStop(null); space.setRate(1); space.setSteady(false); updateHum(); return }
  const stops = Array.isArray(sp.stops) ? sp.stops : null
  if (stops && stops.length && k >= 1) {
    const id = stops[Math.min(k, stops.length) - 1]
    stopId.value = id
    space.setStop(id)
    space.setPose({ ...sp, at: id }, { immediate, key: nav.currentSlideNo.value })
    arrived.value = immediate || space.arrived
  } else {
    stopId.value = null
    space.setStop(null)
    space.setPose(sp, { immediate, key: nav.currentSlideNo.value })
  }
  updateHum()
}

// The hum: on while the pose is at a station that asks for it (on every
// pose, out in the open dust too, with `humAt: all`), after the
// first key press or pointer down (autoplay policy), with the tab visible,
// not under a playing clip, and never in the presenter window, so an audience
// window and a presenter window do not hum twice.
let audioUnlocked = false
// the stage's audio for a builder (ctx.audio()) and for code without a builder's ctx (stageAudio(), stage/sound.js):
// the context and the output once a press has unlocked it, never in the presenter's window or with `sound: false`
const audioNow = () => (soundOn.value && audioUnlocked && !nav.isPresenter?.value ? { context: warmAudio(), out: stageOut(VOICES.level) } : null)
let offStageAudio = null
function updateHum() {
  if (!soundOn.value) return
  const on = VOICES.hum !== false && audioUnlocked && !!space && !document.hidden && !covered.value && !nav.isPresenter?.value && frontmatterSpace.value?.hum !== false && (humEverywhere || humAt.has(space.atStation))
  if (on) startHum()
  else stopHum()
  if (root.value) root.value.dataset.hum = on ? 'on' : 'off'
}

watch([frontmatterSpace, clicks], () => apply(false))
// a <StagePose> mounted or changed on the current slide: applied again only when it changes the pose that holds
// (a slide's poses register as it mounts, often after its entry: the flight under way is not started over)
const offClickPoses = onClickPoses((page) => {
  if (page !== nav.currentSlideNo.value) return
  if (clickPoseAt(clickPosesOf(page), clicks.value) !== lastClickPose) apply(false)
})
// a slide with <StagePose>s whose arrival set no pose (no `space` here nor on the slide before, no click change)
watch(() => nav.currentSlideNo.value, (n) => {
  if (arrivalApply({ entries: clickPosesOf(n), slide: n, appliedSlide })) apply(false)
}, { flush: 'post' })
// While a stop is active the slide's own cards fade (the CSS kit keys on
// this), so the record and its figure have the screen.
watch(stopId, (id) => {
  if (id) document.documentElement.dataset.spaceStop = '1'
  else delete document.documentElement.dataset.spaceStop
})

const stopRecord = computed(() => (stopId.value && space) ? space.record(stopId.value) : null)
const stopFigure = computed(() => (stopId.value && data.value?.figures) ? data.value.figures[stopId.value] || null : null)

// The year the current slide is telling its story in (`space.asof`): a record
// whose `status_year` is later shows `status_before`, a `note` whose
// `note_year` is later is held back.
const asof = computed(() => Number(frontmatterSpace.value?.asof) || 9999)
const shown = computed(() => {
  const s = stopRecord.value
  if (!s) return null
  const out = { ...s }
  if (Number(s.status_year) > asof.value) out.status = s.status_before || 'observed'
  if (Number(s.note_year) > asof.value) out.note = ''
  return out
})
// The record's rows in the default HUD: `rows: [[label, value], …]` on the
// record, else the fields named in `stage.hud.fields`, else every plain field.
const HIDDEN = new Set(['id', 'pos', 'label', 'label_html', 'name', 'rows', 'status_year', 'status_before', 'note_year'])
const rows = computed(() => {
  const s = shown.value
  if (!s) return []
  if (Array.isArray(s.rows)) return s.rows.map((r) => [String(r[0]), String(r[1] ?? '')])
  const fields = Array.isArray(CFG.hud?.fields) ? CFG.hud.fields : Object.keys(s).filter((k) => !HIDDEN.has(k))
  return fields
    .filter((k) => s[k] != null && s[k] !== '' && typeof s[k] !== 'object')
    .map((k) => [k.replace(/_/g, ' '), String(s[k])])
})

// the slide's, none at a stop, the layout's, the deck's (stage/scrim.js)
const dim = computed(() => scrimDim({ space: frontmatterSpace.value, layout: frontmatter.value.layout, stage: CFG, stop: !!stopId.value }))
// The scene fades its labels with the scrim (see setDim).
watch(dim, (d) => space?.setDim(d))

const base = () => (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/')
// Public assets are written `/figures/…` in space.json; the deck is served
// under a base (`/<repo>/<talk>/` on GitHub Pages), so resolve against it.
const asset = (src) => (typeof src === 'string' && src.startsWith('/') ? base() + src.slice(1) : src)
const getJson = async (path) => {
  const r = await fetch(base() + String(path).replace(/^\//, ''))
  if (!r.ok) throw new Error(`${path}: ${r.status}`)
  return r.json()
}

async function boot() {
  if (space || staticBg.value || !canvas.value) return
  clearEvents()   // (rc.10) a world built again starts its clock at 0: the log with it
  // a print page: no world (one WebGL context per page would run out), its still instead
  if (printing.value) { staticBg.value = true; assembled(true); return }
  // ?stage-force=<reason> (stage/diagnose.js): the fallback that reason brings on a
  // device, rehearsed on this one — before the probe, whatever its GL. reduced-motion
  // goes the media query's way below (world-floor with `motion: floor`); context-lost
  // boots the world and loses its live context at the end of boot(), so the real
  // handler (onContextLost) takes it down the way iOS would
  const forced = OVERRIDES.force || ''
  status.forced = forced
  // reduced motion: the still alone, unless the deck says `motion: floor` — then
  // the world all the same (world-floor; its floor is T1's: for now it runs as it does)
  const reduced = forced === 'reduced-motion' || matchMedia('(prefers-reduced-motion: reduce)').matches
  const worldLayer = reduced ? fallbackLayer('reduced-motion', LAYER_OPTS) : 'world'
  if (worldLayer !== 'world' && worldLayer !== 'world-floor') return fallback('reduced-motion', forced === 'reduced-motion' ? 'forced' : '')
  if (forced && forced !== 'reduced-motion' && forced !== 'context-lost' && forced !== 'stall') return fallback(forced, 'forced')
  glInfo = probeGL(document)
  if (glInfo.reason) return fallback(glInfo.reason, glInfo.gpu)
  const first = tier == null
  if (tier == null) tier = pinnedTier() ?? pickTier(glInfo, deviceInfo())
  if (first) probedTier = tier
  // a deck that opens in recorded builds its world at the floor; L (or the check's live) builds it again at probedTier
  // (not while the check has lifted it to measure what L would give)
  if (mode.value === 'recorded' && tier < MAX_TIER && !checkLift) { tier = MAX_TIER; if (first) { tierFromMode = true; liveTier = probedTier } }
  let stage = 'plugin', failed = null
  try {
    for (const p of [].concat(CFG.plugins || [])) await usePlugin(p)
    stage = 'data'
    const [spaceDefOf, records] = await Promise.all([
      getJson(spaceSrc.value),
      recordsSrc.value ? getJson(recordsSrc.value).catch((e) => { console.warn('stage: records not loaded —', e.message); return null }) : null,
    ])
    stage = 'init'
    data.value = records
    spaceDef = spaceDefOf
    if (!canvas.value) return    // unmounted while the data came in
    space = createSpace(canvas.value, root.value, {
      space: spaceDefOf,
      records: records?.records || records?.states || [],
      palette,
      options: { ...OPTIONS, hero: CFG.hero, tier, ...(OVERRIDES.post === false ? { post: false } : {}), ...(OVERRIDES.targets ? { targets: OVERRIDES.targets } : {}), ...(OVERRIDES.frameDelay ? { frameDelay: OVERRIDES.frameDelay } : {}), ...(OVERRIDES.guard !== undefined ? { guard: OVERRIDES.guard } : {}), ...(forced === 'stall' && !stallHeld ? { stallHold: STALL_HOLD_MS, stallHoldAfter: STALL.graceMs + 500 } : {}) },
      asset,
      // a builder's ctx.audio(): the stage's context and output once a gesture has unlocked it
      audio: audioNow,
      onArrive: (target) => {
        arrived.value = true
        // for whoever waits on the camera (StagePhoto's arrive="camera")
        try { window.dispatchEvent(new CustomEvent('slidev-stage:arrive', { detail: { target } })) } catch {}
      },
      // what builds itself at the hero does so on arrival; the cover's title
      // waits for it (the CSS kit keys on html[data-space-assembled])
      onEvent: (e, detail) => {
        if (e === 'assembling') {
          assembled(false)
          if (root.value) root.value.dataset.assemblies = String(Number(root.value.dataset.assemblies || 0) + 1)   // for the probes
        } else if (e === 'assembled') assembled(true)
        else if (e === 'flight') onFlight(detail)
        else if (e === 'slow') onSlow(detail)
        else if (e === 'heat') onHeat(detail)
        else if (e === 'picture') onPicture(detail)
        else if (e === 'guard') { if (root.value) root.value.dataset.stageGuard = String(detail?.stage ?? 0); renderDebug() }   // the frame guard stepped (stage/guard.js), either way
        else if (e === 'fallback') failed = detail
        else if (e === 'stall-hold') { try { window.dispatchEvent(new CustomEvent('slidev-stage:stall-hold', { detail })) } catch {} }   // ?stage-force=stall, for the venue suite
        else if (e === 'shader-error') { events.shaderErrors++; events.lastShaderError = detail?.message || ''; renderDebug() }
      },
    })
  } catch (e) {
    failed = { reason: stage, detail: e?.message || String(e) }
    space = null
  }
  if (!space) return fallback(failed?.reason || stage, failed?.detail || '')
  canvas.value.addEventListener('webglcontextlost', onContextLost)
  if (forced === 'stall') stallHeld = true   // the hold is for the first world only: the rebuilt one runs
  stall.reset(performance.now())
  status.status = 'running'
  bootSlide.value = null
  layerBase.value = worldLayer
  if (debug) console.info('stage: running —', debugLines({ ...status, gl: glInfo, device: deviceInfo(), events }).slice(1, 3).join(' · '))
  const humList = [].concat(CFG.humAt ?? (space.hero != null ? [space.hero] : [])).map(String)
  humEverywhere = CFG.humAt === true || humList.some((s) => s === 'all' || s === '*')
  humAt = new Set(humList)
  ready.value = true
  if (root.value) root.value.__space = space
  space.setDim(dim.value)
  applyMode()
  apply(true)
  rest()          // a rebuild under a covering clip, or in a hidden tab, rests at once
  syncAway()
  // ?stage-force=context-lost: the world up, its live context is lost as past the
  // last restore, so onContextLost runs its final branch (no rebuild: the fallback)
  if (forced === 'context-lost') {
    events.contextLost = MAX_RESTORES
    console.warn('stage: forcing context-lost (?stage-force) — losing the live context')
    try {
      const gl = canvas.value.__space?.renderer?.getContext?.() || canvas.value.getContext('webgl2')
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch (e) { console.warn('stage: the context could not be lost —', e?.message || e) }
  }
}

// A picture layer (stage/layers.js, a builder's ctx.layer) shows over the world: the paper grain over the whole canvas
// fades out (0.4 s) while it does, and back when none shows. The layers are away while the world is not what shows.
const pictureGrain = ref('')   // '' | 'on' (resting) | 'off' (coming back, 450 ms)
let pictureTimer = 0
function onPicture(d) {
  clearTimeout(pictureTimer)
  if (d?.shows) { pictureGrain.value = 'on'; return }
  if (pictureGrain.value !== 'on') return
  pictureGrain.value = 'off'
  pictureTimer = setTimeout(() => { if (pictureGrain.value === 'off') pictureGrain.value = '' }, 450)
}
const syncAway = () => space?.setAway?.(layer.value !== 'world' && layer.value !== 'world-floor')
watch(layer, syncAway)

// html[data-space-assembled]: set while no assembly runs (and always without WebGL), so the cover's title shows
function assembled(on) {
  if (on) document.documentElement.dataset.spaceAssembled = '1'
  else delete document.documentElement.dataset.spaceAssembled
}
// A flight is heard as well as seen: never in the presenter window (two
// windows would sound twice), never under a clip, and not for the short hops
// between two poses at one station, which would make every click a whoosh.
const audible = () => soundOn.value && audioUnlocked && !document.hidden && !nav.isPresenter?.value
function onFlight(d) {
  if (root.value) root.value.dataset.flights = String(Number(root.value.dataset.flights || 0) + 1)
  if (!audible() || VOICES.flight === false || covered.value) return
  if (!d || d.distance < 6) return
  playWhoosh(d.seconds, { level: Math.min(1.2, 0.5 + d.distance / 60) })
}
// `c` builds again what stands at the station the pose is at
const onKey = (e) => {
  if (e.key !== 'c' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return   // Shift+C (with Caps Lock: 'c') is the check's
  const t = e.target
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
  space?.assemble()
}
// the first key press or pointer down unlocks audio (autoplay policy); the hum starts then
const onGesture = () => {
  if (!soundOn.value || audioUnlocked) return
  audioUnlocked = true
  warmAudio()
  stageOut(VOICES.level)   // every voice goes out through the stage's level
  updateHum()
}
// (not while the check measures the world: it draws under the overlay whatever the mode)
const rest = () => space?.setPaused(!checking.value && (document.hidden || covered.value || recordedRest.value || restSlide.value || status.status === 'fallback'))
// before it rests, the world stands where the slide settles (it would rest mid-flight, and the
// next slide cut back to a pose between the last two)
watch(recordedRest, (on) => { if (on) apply(true); rest() })

// A slide that is its own picture (`space.rest`, or a <StageRest /> on it; stage/rest.js) rests the world: its wait
// after entry (0.6 s for `rest: true`, as a covering clip's), then once the camera has landed and the rate and ambient
// ramps have run out (2 s past the wait at most) the world stops drawing where it is: the canvas keeps its last frame,
// and waking goes on from it. Leaving the slide wakes it at once, before whatever the next slide's clip announces: a
// state of its own, not the cover's, so no event order to get right. Never under the recorder: it films the world.
const restClaim = ref(restClaimed())
const offRest = onRestChange((on) => { restClaim.value = on })
let restTimer = 0
const restWanted = computed(() => !printing.value && (restOf(frontmatterSpace.value?.rest) != null || restClaim.value))
watch([restWanted, () => nav.currentSlideNo.value], ([want]) => {
  clearInterval(restTimer); restTimer = 0
  if (restSlide.value) { restSlide.value = false; rest() }
  if (!want || globalThis.__stageMaxDt) return
  const after = restOf(frontmatterSpace.value?.rest) ?? REST_AFTER_S, t0 = performance.now()
  restTimer = setInterval(() => {
    if (!restWanted.value) { clearInterval(restTimer); restTimer = 0; return }
    if (!space || !restReady({ sinceS: (performance.now() - t0) / 1000, after, flying: space.flying, rampsLeft: space.rampsLeft })) return
    clearInterval(restTimer); restTimer = 0
    restSlide.value = true
    rest()
  }, 100)
}, { flush: 'sync' })

// A new slide: the watchdog's hand-over was for the slide it came on; a recorded slide's
// plate starts from its top. With `music`, the video keeps the playing track's time
// (slaveRate: ±10 %, set where it belongs when more than a second off), in the audience's window.
let entryReal = 0, slaveRaf = 0
watch(() => nav.currentSlideNo.value, (n, was) => {
  // (rc.10) the event log's mark of the slide's opening, on the world's clock (stage/event-log.js)
  if (space && !printing.value) emitEvent('slide', { from: was ?? null })
  slowSlide.value = null
  bootSlide.value = null
  plateFrom.value = recordedNow()?.kind === 'plate' || mode.value === 'recorded' || mode.value === 'light' ? plateStart(was, n) : null
  entryReal = space?.realTime ?? 0
  keepTime()
}, { immediate: true })
// the plate of the deck's click (StagePlate marks it data-current), or the slide's clip (stage/recorded.js syncedVideo)
const videoOf = (r, no) => syncedVideo(r, no, { plates: root.value, doc: document })
function keepTime() {
  cancelAnimationFrame(slaveRaf)
  const r = recordedNow(), me = nav.currentSlideNo.value
  if (!r?.sync || printing.value || nav.isPresenter?.value) return
  let last = null, sync = null
  const tick = () => {
    if (nav.currentSlideNo.value !== me) { if (last) try { last.playbackRate = 1 } catch { /* gone */ } return }
    const v = videoOf(r, me), m = musicClock(r.sync.track)
    // a click's plate counts from its click, the slide's own plate and a clip from the slide (stage/recorded.js syncOrigin)
    sync = syncOrigin(sync, v, m, r.sync.at)
    if (v && m != null && !v.paused && sync.at != null) {
      const k = slaveRate(v.currentTime, m, sync.at)
      if (k.seek != null) { try { v.currentTime = k.seek } catch { /* not seekable yet */ } }
      v.playbackRate = k.rate
      last = v
    }
    slaveRaf = requestAnimationFrame(tick)
  }
  slaveRaf = requestAnimationFrame(tick)
}
const onVisibility = () => { rest(); updateHum() }
// light: the frame rate capped at 30 and no post-processing (the address's stage-post=off holds in every mode)
function applyMode() {
  if (!space) return
  const light = mode.value === 'light'
  space.setMaxFps?.(light ? 30 : null)
  space.setPost?.(!light && OVERRIDES.post !== false)
}
watch(mode, (m) => {
  applyMode(); rest()
  if (m === 'recorded') floorForRecorded()
  else if (m === 'live') toLive()
  if (m !== 'live') checkTier = null
})
// Recorded mode: the slides that have a plate stand on it, the others run the world at its floor (the last tier: the
// cheapest world, which the plate-less slides of a recorded talk must not strain). Once, on entering it, the world is built
// again at the last tier by the heat step's road (covered by its plate, or the living still, for the moment of it).
function floorForRecorded() {
  if (tier == null || tier >= MAX_TIER) return
  const was = tier
  if (retier(MAX_TIER)) { tierFromMode = true; liveTier = was }
}
// Back to live: the check's tier when the check chose live, else the tier the world had before the mode floored it
// (liveTier: the probed tier for a deck that booted in recorded; a rehearsal's recorded does not leave the talk at the
// floor); a tier the machine lowered stays, before R as after it.
let checkTier = null
function toLive() {
  const t = checkTier
  checkTier = null
  if (t != null) { tierFromMode = false; retier(t); return }
  if (tierFromMode && liveTier != null) { tierFromMode = false; retier(liveTier) }
}
// the check (StageCheck.vue) chose a mode: live with its tier builds the world at that tier (now, or once the
// mode store says live); the audience's window only, where the world is
const onCheckChoice = (e) => {
  const d = e?.detail || {}
  if (printing.value || nav.isPresenter?.value) return
  if (d.mode === 'live') checkLift = false   // the lifted world is what live keeps
  if (d.mode !== 'live' || !Number.isFinite(d.tier)) { checkTier = null; return }
  if (mode.value === 'live') { tierFromMode = false; retier(d.tier) } else checkTier = d.tier
}
// The check closed (a choice, Esc, a slide key): a world it lifted to the probed tier in recorded goes back to the floor
const onCheckClosed = () => {
  if (!checkLift) return
  checkLift = false
  if (mode.value === 'recorded') floorForRecorded()
}
// The world built again at `target` by the 'mode' road (the heat step's: covered by the slide's plate, or the
// living still, for the moment of it; the slide given back to the world). While that road is already under way,
// its target is changed instead. → whether a rebuild is on its way.
function retier(target) {
  if (!Number.isFinite(target) || printing.value || nav.isPresenter?.value) return false
  target = Math.max(0, Math.min(MAX_TIER, Math.round(target)))
  if (status.status === 'restoring' && status.reason === 'mode') {
    modeTarget = target
    status.detail = `rebuilding at tier ${target}`
    return true
  }
  if (!space || status.status !== 'running' || target === tier) return false
  modeTarget = target
  Object.assign(status, { status: 'restoring', reason: 'mode', detail: `rebuilding at tier ${target}` })
  clearTimeout(restoreTimer)
  if (PLATES) { slowSlide.value = nav.currentSlideNo.value; plateFrom.value = Math.max(0, (space?.realTime ?? 0) - entryReal) }
  renderDebug()
  if (!PLATES) { slowRebuild(); return true }
  slowWaiting = true
  restoreTimer = setTimeout(slowRebuild, 3000)
  return true
}

// slidev-addon-videos announces its transitions on window. A clip arriving
// as particles draws the world's dust toward the screen with it, one leaving
// shoves it back out; and while a clip covers the slide the world rests —
// the renderer stops, so the machine's GPU is the decoder's alone.
let coverTimer = 0
let debugTimer = 0
const onVideoTransition = (e) => {
  const d = e.detail || {}
  if (!space || d.mode === 'cut') return
  if (d.phase === 'enter') {
    space.stir('gather', { seconds: (d.duration || 1400) / 1000 })
    if (d.mode === 'dust' && audible() && VOICES.clip !== false) playRise((d.duration || 1400) / 1000)
  } else if (d.phase === 'leave') {
    space.stir('burst', { strength: 0.8 })
    // the clip's colours stay in the dust it broke into, for a few seconds
    if (d.mode === 'dust' && Array.isArray(d.color)) space.tint(d.color, { seconds: 5, strength: CFG.tint ?? 0.8 })
  }
}
const onVideoCover = (e) => {
  const d = e.detail || {}
  clearTimeout(coverTimer)
  if (d.covered && d.fit !== 'contain') {
    // after the hand-over: the picture is fully up before the world stops under it
    coverTimer = setTimeout(() => { covered.value = true; rest(); updateHum() }, 600)
  } else {
    covered.value = false
    rest()
    updateHum()
  }
}

// ---- the check (Shift+C, `?check`; StageCheck.vue, stage/check-run.js) --------------------------------
// `stage.check: { slide, lang }`: the slide whose scene the 5 s render measures (default: the slide whose station
// declares the most grains, check-run.js heaviestSlide; where none declares any, the slide on screen), and the
// overlay's language (`en`, `lt`; else `stage.lang`). The audience's window measures; these are its hands on the world.
const CHECK = CFG.check && typeof CFG.check === 'object' ? CFG.check : {}
const CHECK_LANG = (CHECK.lang || CFG.lang) === 'lt' ? 'lt' : 'en'
const CHECK_AUTO = typeof location !== 'undefined' && checkInAddress(location)
const checkOn = ref(false)       // mounted (not on print pages)
function checkSlide() {
  const total = nav.total.value || 0
  const n = Number(CHECK.slide)
  if (Number.isInteger(n) && n >= 1 && (!total || n <= total)) return n
  return heaviestSlide(spaceDef, (nav.slides.value || []).map((r) => r?.meta?.slide?.frontmatter?.space ?? null)) || nav.currentSlideNo.value
}
// a slide's pose: its own `space`, else the one before it carries on
function poseOfSlide(n) {
  const list = nav.slides.value || []
  for (let i = Math.min(n, list.length) - 1; i >= 0; i--) { const sp = list[i]?.meta?.slide?.frontmatter?.space; if (sp) return sp }
  return null
}
const nextFrame = () => Promise.race([new Promise((r) => requestAnimationFrame(r)), new Promise((r) => setTimeout(() => r(null), 1000))])
let platesKnown = null, checkRuns = 0
const checkRunner = {
  // WebGL2 and its targets as this machine has them (?stage-force rehearses their absence), and the tier: the world's
  // now (what the render measures: a tier the machine lowered is not recommended back), else the deck's pin or the
  // device's (pickTier). frames() says the tier it measured at.
  gl() {
    const g = probeGL(document)
    if (OVERRIDES.force === 'no-webgl2') Object.assign(g, { webgl2: false, reason: 'no-webgl2' })
    else if (OVERRIDES.force === 'no-float-target') Object.assign(g, { float: false, halfFloat: false, reason: 'no-float-target' })
    g.tier = space && status.status === 'running' ? tier : (pinnedTier() ?? pickTier(g, deviceInfo()))
    return g
  },
  // Fly to the heavy scene's pose under the overlay (the deck's slide does not change), let the flight land
  // (4.5 s at most), record 5 s of frame times, fly back. → { frames, tier, guardStepped }; no frames when no world
  // runs here. A world the mode alone lowered (a deck that booted in recorded) is first built again at the probed
  // tier, under the overlay and the slide's plate: the check measures what L would give (put back on close
  // unless live is chosen). guardStepped: the frame guard lowered the resolution during the render.
  async frames(ctl = {}) {
    const none = () => ({ frames: [], tier, guardStepped: false })
    if (!space || status.status !== 'running' || printing.value || nav.isPresenter?.value || document.hidden) return none()
    if (tierFromMode && liveTier != null && liveTier < tier) {
      const old = space
      checkLift = true
      tierFromMode = false
      if (retier(liveTier)) {
        const t0 = performance.now()
        while (!ctl.aborted && !(space && space !== old && status.status === 'running') && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 100))
      }
      if (!space || status.status !== 'running' || ctl.aborted) return none()
    }
    const sp0 = space, slide = checkSlide(), me = ++checkRuns   // a run started again supersedes this one
    const guard0 = canvas.value?.__space?.guardDowns ?? 0
    checking.value = true
    sp0.setMaxFps?.(null)
    sp0.setPost?.(OVERRIDES.post !== false)
    sp0.setPaused(false)
    try {
      const pose = slide !== nav.currentSlideNo.value ? poseOfSlide(slide) : null
      if (pose) { sp0.setStop(null); sp0.setPose(pose, { key: `check:${slide}` }) }
      const alive = () => !ctl.aborted && space === sp0 && me === checkRuns
      const t0 = performance.now()
      while (alive() && !sp0.arrived && performance.now() - t0 < 4500) await nextFrame()
      const times = []
      let last = performance.now()
      const end = last + 5000
      while (alive() && performance.now() < end) {
        const t = await nextFrame()
        const now = t ?? performance.now()
        times.push(now - last)
        last = now
      }
      return { frames: times, tier, guardStepped: (canvas.value?.__space?.guardDowns ?? 0) > guard0 }   // a step down, whatever came after it
    } finally {
      if (me === checkRuns) {
        checking.value = false
        if (space === sp0) { applyMode(); apply(false); rest() }
      }
    }
  },
  // the world rests while the screen's refresh is read (true), then as it would (false)
  hold(on) { if (!space) return; if (on) space.setPaused(true); else rest() },
  hasPlates() {
    if (!PLATES) return Promise.resolve(false)
    platesKnown ??= probePlates({ dir: PLATES, total: nav.total.value || 0, base: base(), remote: PLATE_REMOTE }).then((v) => { if (!v) platesKnown = null; return v })
    return platesKnown
  },
  // when no clip URL can be timed (a release refuses CORS): the deck's own files as the page loaded them, the largest
  // that do not compress first
  siteUrls() {
    const here = location.origin
    return (performance.getEntriesByType?.('resource') || [])
      .filter((e) => e.name.startsWith(here) && !['video', 'audio'].includes(e.initiatorType) && !/\.(mp4|webm|ogg|m4a|mp3)(\?|#|$)/i.test(e.name) && !/\/(index\.html)?(\?|#|$)/.test(e.name.slice(here.length)))
      // files that do not compress (images, fonts) of some size first: what they weigh is what crosses the wire
      .map((e) => ({ e, size: e.encodedBodySize || e.transferSize || 0, solid: /\.(png|jpe?g|webp|avif|gif|woff2?|ttf|otf|bin|ktx2|glb)(\?|#|$)/i.test(e.name) }))
      .sort((a, b) => ((b.solid && b.size >= 100000) - (a.solid && a.size >= 100000)) || b.size - a.size)
      .map(({ e }) => e)
      .map((e) => e.name.split('#')[0])
      .slice(0, 3)
  },
  // what to time: the next clip a player on the page has (its URL as its chain picked it), then the next slides' plates
  // in the player's order (stage/fallback.js plateUrls: local first in dev or a keep-videos build, the release first on a deploy)
  clipUrls() {
    const now = nav.currentSlideNo.value || 1, total = nav.total.value || 0
    const clips = [...document.querySelectorAll('[class*="slidev-page-"] video')]
      .map((v) => ({ no: Number((/slidev-page-(\d+)/.exec(v.closest('[class*="slidev-page-"]')?.className || '') || [])[1]) || 0, url: v.currentSrc || v.src || v.querySelector('source')?.src || '' }))
      .filter((c) => c.url && !/^(blob|data):/.test(c.url) && !c.url.includes('-plate.'))
      .sort((a, b) => ((a.no > now ? 0 : 1) - (b.no > now ? 0 : 1)) || a.no - b.no)
      .map((c) => c.url)
    const plates = []
    for (let k = 1; k <= Math.min(total, 3); k++) plates.push(...plateUrls(PLATES, ((now - 1 + k) % total) + 1, { base: base(), remote: PLATE_REMOTE, localFirst: PLATE_LOCAL_FIRST }))
    return [...new Set([...clips, ...plates])]
  },
}

let still = false
// The probe the headless tools read (slidev-stage-shots, the smoke test): one
// documented object on window. canvas.__space, root.__space and root.__hum
// stay as aliases for the probes written against them.
//
//   __stage.state()          → { slide, total, clicks, clicksTotal, at, station, atStation, stop,
//                                flying, arrived, paused, assembled, static, layer, plate, changedAt,
//                                elapsed, frames, dpr, guard, dust }
//   __stage.settle({ min, max }) → Promise<{ settled, engineSec, ms }>: resolves once the camera
//                                has landed, nothing assembles and `min` engine-seconds have passed
//                                since the last pose or step change (`max` wall-seconds at most)
//   __stage.holdQuality()    the frame-rate guard keeps the full pixel ratio and dust (it steps back to full
//                            if it had stepped down, and neither it nor the watchdog steps again)
//   __stage.frameDelay(ms)   every frame busy-waits ms from now (0: none), as ?stage-frame-delay does from boot:
//                            for rehearsing the guard's steps down and back up
//   __stage.maxFps(n)        a frame cap from now (null: none), as light mode's; the guard's slow line follows it
//   __stage.fps(seconds)     → Promise<{ fps, engineSecPerSec }>, measured on the live page
//   __stage.space / .probe / .hum   the engine's API, its render handles, the hum probe
//   __stage.events()         → the event log (rc.10, stage/event-log.js): [{ name, world, slide, click, detail }],
//                              oldest first, cleared when the world is built again; `slide` marks each slide's opening
function probeState() {
  const p = space ? canvas.value?.__space : null   // a handle whose engine failed to start reads nothing
  const g = p?.field?.geometry
  return {
    slide: nav.currentSlideNo.value,
    total: nav.total.value,
    clicks: clicks.value,
    clicksTotal: nav.clicksTotal.value,
    at: space?.currentTarget ?? null,
    station: space?.activeStation ?? null,
    atStation: space?.atStation ?? null,
    stop: stopId.value,
    flying: !!space?.flying,
    arrived: !!space?.arrived,
    paused: !!space?.paused,
    assembled: document.documentElement.dataset.spaceAssembled === '1' && !space?.busy,   // every form done, none still moving
    static: staticBg.value || modeStatic.value,
    mode: mode.value,
    layer: layer.value,                 // what stands under the slide (stage/fallback.js)
    plate: plateState.value,            // the plate's state (StagePlate.vue)
    rest: restSlide.value,              // the slide is its own picture and the world rests under it (stage/rest.js)
    changedAt,
    elapsed: p?.elapsed ?? 0,
    realTime: space?.realTime ?? 0,     // seconds at rate 1 (what settle counts)
    rate: space?.rate ?? 1,
    cameraRate: space?.cameraRate ?? 1,
    clockLeft: space?.clockLeft ?? 0,   // real seconds until the rates and a timed path hold
    frames: p?.frames ?? 0,
    dpr: p?.dpr ?? null,
    guard: p?.guardStage ?? null,
    dust: g ? Math.min(g.drawRange.count, g.attributes.position.count) : 0,
    steps: allSteps(),                  // the step bus now (stage/steps.js)
    world: slideWorld(frontmatter.value),   // the slide's world hash, for the plate index (stage/fallback.js)
  }
}
function settle({ min = 6, max = 30 } = {}) {
  return new Promise((done) => {
    const t0 = performance.now(), e0 = space?.realTime ?? 0
    const check = () => {
      const s = probeState()
      // counted in seconds at rate 1, so a slowed world settles in the same time; a
      // world and camera stood still (rate 0) are as settled as they will get
      const frozen = s.rate === 0 && s.cameraRate === 0 && s.clockLeft <= 0
      const still = !space || s.paused || frozen || (!s.flying && s.assembled && s.clockLeft <= 0 && s.realTime - changedAt >= min)
      const ms = performance.now() - t0
      // on a loaded machine the world runs slow (a frame is at most 1/12 s of it): the
      // wall cap stretches, up to fourfold, to what the measured pace needs, so a slow
      // run is not counted a failure
      const pace = ms > 2000 ? (s.realTime - e0) / (ms / 1000) : 1
      const need = pace > 0 ? ((min + s.clockLeft) / pace) * 1.25 : 0
      const cap = Math.min(max * 4, Math.max(max, need))
      if (still || ms > cap * 1000) done({ settled: still, engineSec: +(s.realTime - e0).toFixed(3), ms: Math.round(ms), ...(cap > max ? { stretched: +cap.toFixed(1) } : {}) })
      else requestAnimationFrame(check)
    }
    check()
  })
}
function fps(seconds = 2) {
  return new Promise((done) => {
    const p = canvas.value?.__space
    if (!p) { done({ fps: 0, engineSecPerSec: 0 }); return }
    const f0 = p.frames, e0 = p.elapsed, t0 = performance.now()
    setTimeout(() => {
      const s = (performance.now() - t0) / 1000
      done({ fps: +((p.frames - f0) / s).toFixed(2), engineSecPerSec: +((p.elapsed - e0) / s).toFixed(3) })
    }, seconds * 1000)
  })
}
const stageProbe = {
  version: 1,
  state: probeState,
  settle,
  fps,
  holdQuality: () => canvas.value?.__space?.holdQuality(),
  frameDelay: (ms) => { const p = canvas.value?.__space; if (p) p.frameDelay = ms; return p ? p.frameDelay : null },
  // a frame cap (fps, or null for none) from now, as light mode's: under it the guard's slow line is 0.8 × the cap, so
  // a software renderer's slow but steady frames count as good (the smoke's step up on CI's llvmpipe)
  maxFps: (n) => { space?.setMaxFps?.(Number.isFinite(n) && n > 0 ? n : null); return space?.maxFps ?? null },
  get space() { return space },
  get probe() { return canvas.value?.__space ?? null },
  hum: humProbe,
  get tier() { return tier },   // the quality tier now (the venue scenarios read it)
  get probedTier() { return probedTier },   // the tier the deck started at, before a mode lowered it
  get liveTier() { return liveTier },       // the tier L builds again after the mode floored the world
  // (rc.10) the event log, oldest first: [{ name, world, slide, click, detail }] (stage/event-log.js)
  events: () => stageEvents(),
}

onMounted(() => {
  const html = document.documentElement
  window.__stage = stageProbe
  offStageAudio = setStageAudio(audioNow)
  setEventWhere(() => ({ slide: nav.currentSlideNo.value, click: clicks.value }))
  html.dataset.stage = '1'
  // Print mounts one stage per page; the page-wide marks stay while any is up
  html.dataset.stageMounts = String((Number(html.dataset.stageMounts) || 0) + 1)
  if (LOOK) html.dataset.stageLook = LOOK    // the CSS kit keys on html[data-stage-look]
  if (CFG.kit === 'opt-in') html.dataset.stageKit = 'opt-in'   // the CSS kit's look only on slides with class stage-kit
  for (const [k, v] of Object.entries(paletteVars(palette))) html.style.setProperty(k, v)
  // a print page (its container, html.print, ?print, or the print route): no world, its still
  printing.value = inPrint(root.value) || printRoute()
  still = props.staticGround || printing.value
  layerBase.value = still ? 'still' : 'world'
  watch(layer, (l) => { html.dataset.stageLayer = l }, { immediate: true })
  // the music's press (stage/soundtrack.js installMusicPress), from the stage's boot in the audience's window: a press
  // before any <StageSoundtrack> has mounted (the full-screen press, then a talk driven from the presenter's window)
  // unlocks the music all the same. The presenter's window and print unlock nothing. Not tied to `sound: false`, which
  // silences the stage's own voices: the music never followed it
  if (!printing.value) installMusicPress({ nav, live: () => !printing.value && !nav.isPrintMode?.value && !nav.isPresenter?.value })
  if (still) { staticBg.value = true; assembled(true); return }
  checkOn.value = true
  window.addEventListener('slidev-stage:check-choice', onCheckChoice)
  window.addEventListener('slidev-stage:check-closed', onCheckClosed)
  window.addEventListener('slidev-stage:plate-wanted', onPlateWanted)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('keydown', onKey)
  window.addEventListener('keydown', onGesture, { once: true })
  window.addEventListener('pointerdown', onGesture, { once: true })
  if (withVideos) {
    window.addEventListener('slidev-videos:transition', onVideoTransition)
    window.addEventListener('slidev-videos:cover', onVideoCover)
  }
  if (root.value) root.value.__hum = humProbe   // for the headless probes
  if (debug) { renderDebug(); debugTimer = setInterval(renderDebug, 1000) }
  if (!printing.value) stallTimer = setInterval(stallTick, STALL.everyMs)
  boot()
})
onUnmounted(() => {
  offStageAudio?.()
  offClickPoses()
  offMode()
  offRest()
  clearInterval(restTimer)
  if (still) return   // the printed pages share <html>: what one set, the others still need
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('keydown', onGesture)
  window.removeEventListener('pointerdown', onGesture)
  window.removeEventListener('slidev-videos:transition', onVideoTransition)
  window.removeEventListener('slidev-videos:cover', onVideoCover)
  window.removeEventListener('slidev-stage:check-choice', onCheckChoice)
  window.removeEventListener('slidev-stage:check-closed', onCheckClosed)
  window.removeEventListener('slidev-stage:plate-wanted', onPlateWanted)
  clearTimeout(coverTimer)
  clearTimeout(pictureTimer)
  for (const t of dipTimers) clearTimeout(t)
  discardSteps()
  clearInterval(debugTimer)
  clearInterval(stallTimer)
  clearTimeout(restoreTimer)
  cancelAnimationFrame(slaveRaf)
  canvas.value?.removeEventListener('webglcontextlost', onContextLost)
  const html = document.documentElement
  const left = Math.max(0, (Number(html.dataset.stageMounts) || 1) - 1)
  if (left) html.dataset.stageMounts = String(left)
  else {
    // the last stage gone: the page-wide marks go with it (with one per print
    // page, the first unmount took html[data-stage], and with it the CSS kit
    // and every deck style scoped to it, from every page)
    stopHum()
    assembled(true)
    delete html.dataset.stageMounts
    delete html.dataset.stage
    delete html.dataset.stageLook
    delete html.dataset.stageKit
    delete html.dataset.spaceStop
    delete html.dataset.stageLayer
  }
  if (window.__stage === stageProbe) delete window.__stage
  stopHum()
  assembled(true)
  delete document.documentElement.dataset.stage
  delete document.documentElement.dataset.spaceStop
  // the fallback's marks are this stage's alone (StagePlate takes its own with it)
  delete document.documentElement.dataset.stageDip
  delete html.dataset.stageFallback
  delete html.dataset.stagePlateNext
  space?.dispose()
  space = null
})
</script>

<template>
  <div ref="root" class="stage" :class="{ 'static-bg': staticBg || (modeStatic && !checking), ready }" :data-clicks="clicks" :data-clicks-total="clicksTotal">
    <canvas ref="canvas" :key="canvasKey" class="field" aria-hidden="true"></canvas>
    <img v-if="stillShown && !livingOn" class="still" :src="stillSrc" alt="" aria-hidden="true" decoding="async" @error="onStillError" />
    <!-- where the world cannot run: the still breathing, and over it the slide's recorded plate (stage/fallback.js); the scrim and the text over both, as over the world -->
    <StageLiving v-if="livingOn" :src="stillShown ? stillSrc : ''" :seed="nav.currentSlideNo.value" :covered="livingRest" :motion="MOTION" @error="onStillError" />
    <StagePlate v-if="!printing && (layerBase === 'plate' || layer === 'plate')" :from="worldBase ? plateFrom : null" :slide="nav.currentSlideNo.value" :total="nav.total.value" :dir="PLATES" :base="base()" :remote="PLATE_REMOTE" :local-first="PLATE_LOCAL_FIRST" :covered="covered" @state="onPlateState" @exhausted="onPlateExhausted" />
    <div class="scrim" aria-hidden="true" :style="{ opacity: dim }"></div>
    <!-- not in print: an SVG noise filter prints as a page-sized raster on every page -->
    <div v-if="!printing" class="grain" :class="{ 'picture-on': pictureGrain === 'on', 'picture-off': pictureGrain === 'off' }" aria-hidden="true"></div>
    <Transition name="hud">
      <div v-if="shown && arrived" class="hud" :key="shown.id">
        <slot name="hud" :record="shown" :figure="stopFigure" :rows="rows">
          <StagePanel :kicker="(CFG.hud && CFG.hud.kicker) || 'record'" class="hud-card">
            <div class="hud-name" v-html="shown.label_html || shown.label || shown.name || shown.id"></div>
            <dl class="hud-rows">
              <template v-for="[k, v] in rows" :key="k"><dt>{{ k }}</dt><dd>{{ v }}</dd></template>
            </dl>
          </StagePanel>
          <StagePanel v-if="stopFigure" class="hud-figure" :kicker="stopFigure.caption" plain>
            <img class="space-figure" :src="asset(stopFigure.src)" :alt="stopFigure.alt || stopFigure.caption" />
            <p v-if="stopFigure.see" class="hud-see">{{ stopFigure.see }}</p>
          </StagePanel>
        </slot>
      </div>
    </Transition>
    <!-- on body: the slide is scaled down on a phone, the panel should not be -->
    <Teleport to="body"><pre v-if="debug" class="stage-debug">{{ debugText }}</pre></Teleport>
    <!-- the check (Shift+C, ?check): on body, in every window; the audience's measures -->
    <StageCheck v-if="checkOn" :lang="CHECK_LANG" :labels="(CFG.sound && typeof CFG.sound === 'object' && CFG.sound.labels) || {}" :presenter="!!nav.isPresenter?.value" :auto="CHECK_AUTO" :runner="checkRunner" />
  </div>
</template>

<style scoped>
.stage {
  --bg: var(--stage-bg, #050507); --fg: var(--stage-fg, #f2f5f9); --dim: var(--stage-dim, #8b97a6); --accent: var(--stage-accent, #7dd3fc);
  position: absolute; inset: 0; overflow: hidden;
  font-family: 'Space Grotesk', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  color: var(--fg);
  background:
    radial-gradient(1100px 700px at 78% -8%, rgba(var(--stage-accent-rgb, 125, 211, 252), 0.07), transparent 62%),
    radial-gradient(900px 600px at -12% 108%, rgba(var(--stage-accent-rgb, 125, 211, 252), 0.05), transparent 60%),
    var(--bg);
}
.field { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity 1.2s ease; }
.ready .field { opacity: 1; }
.static-bg .field { display: none; }
/* the slide's still, where the world cannot run (print, the fallback); under the scrim like the world */
.still { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
/* Scrim between the world and the slide: keeps body copy legible over a busy
   pose. Opacity comes from `dim` (frontmatter `space.dim`, else the layout). */
.scrim {
  position: absolute; inset: 0; pointer-events: none;
  transition: opacity 0.6s ease;
  background: linear-gradient(180deg, rgba(var(--stage-bg-rgb, 5, 5, 7), 0.96) 0%, rgba(var(--stage-bg-rgb, 5, 5, 7), 0.88) 62%, rgba(var(--stage-bg-rgb, 5, 5, 7), 0.45) 100%);
  filter: brightness(var(--stage-ambient, 1));   /* space.ambient 0: its tint goes to black with the ground */
}
.grain {
  position: absolute; inset: 0; pointer-events: none; opacity: calc(0.05 * var(--stage-ambient, 1));
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}
/* a picture layer shows (stage/layers.js): the paper grain rests over it, and comes back when none shows */
.grain.picture-on, .grain.picture-off { transition: opacity 0.4s linear; }
.grain.picture-on { opacity: 0; }
/* the paper texture is fine detail an encoder smears; a broadcast frame goes without it */
html[data-stage-look="broadcast"] .grain { display: none; }
/* stop HUD: record left, figure right; sizes in px against the 980-wide canvas,
   scaled and floored like the CSS kit's (--stage-type-scale, --stage-type-min) */
.hud { position: absolute; inset: 0; display: grid; grid-template-columns: 340px 1fr; gap: 24px; padding: 60px max(44px, var(--stage-safe-x, 0px)) 48px; align-items: start; pointer-events: none; }
.hud-card { align-self: end; }
.hud-name { font-size: max(var(--stage-type-min, 0px), 36px * var(--stage-type-scale, 1)); font-weight: 700; letter-spacing: -0.01em; line-height: 1.05; margin: 2px 0 12px; }
.hud-rows { display: grid; grid-template-columns: auto 1fr; gap: 6px 16px; margin: 0; font-size: max(var(--stage-type-min, 0px), 15px * var(--stage-type-scale, 1)); line-height: 1.4; }
.hud-rows dt { color: var(--dim); text-transform: uppercase; letter-spacing: 0.12em; font-size: max(var(--stage-type-min, 0px), 12px * var(--stage-type-scale, 1)); padding-top: 3px; }
.hud-rows dd { margin: 0; color: var(--fg); }
.hud-figure { justify-self: end; align-self: start; max-width: 560px; background: rgba(var(--stage-bg-rgb, 5, 5, 7), 0.78); }
/* Figure height budget: the grid row is 551 − 60 − 48 = 443 px; kicker (20)
   + image + `see` (two lines, 50) + panel padding (38) must fit, or the row
   grows past the frame and clips both the `see` line and the record's last row. */
.space-figure { display: block; max-width: 100%; max-height: 320px; border-radius: 6px; background: #fff; opacity: 0.94; }
.hud-see { margin: 10px 0 0; font-size: max(var(--stage-type-min, 0px), 14px * var(--stage-type-scale, 1)); line-height: 1.4; color: var(--fg); max-width: 100%; }
/* ?stage-debug: what the stage could and could not do, readable on a phone */
.stage-debug {
  position: fixed; left: 8px; right: 8px; top: 8px; z-index: 1000; margin: 0; padding: 8px 10px;
  max-height: 60vh; overflow: auto; white-space: pre-wrap; word-break: break-word;
  font: 11px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; color: #e8f0f8;
  background: rgba(0, 0, 0, 0.78); border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 6px;
  pointer-events: auto; user-select: text; -webkit-user-select: text;
}
.hud-enter-active, .hud-leave-active { transition: opacity 0.6s ease, transform 0.6s cubic-bezier(0.16, 1, 0.3, 1); }
.hud-enter-from, .hud-leave-to { opacity: 0; transform: translateY(8px); }
</style>
