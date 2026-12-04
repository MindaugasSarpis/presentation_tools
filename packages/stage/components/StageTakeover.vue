<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useIsSlideActive, useSlideContext, useNav, configs } from '@slidev/client'
import { sampleFrame, buildTakeover, loadFrame, isClip, takeoverPlan, lookOf, TAKEOVER, TURNED, slideWarnings } from '../elements/takeover/index.js'
import { readPath } from '../stage/clock.js'
import { holdBusy } from '../stage/busy.js'
import { scrimDim } from '../stage/scrim.js'
import { builderOf } from '../stage/builders.js'
import { publicUrl } from '../stage/asset-url.js'
import { whenGateOpen } from '../stage/gate.js'
import { whenEntered } from '../stage/slide-hooks.js'
import { handOverWithout } from '../stage/fallback.js'
import { stageHandles, fellBack, waitForStage, wantPlate, whenWorldShows, canvasShown } from '../stage/hand-over.js'

// <StageTakeover src="figures/opener_last.jpg" :n="140000" />, on the slide after a clip.
// The element `takeover` (elements/takeover/: what it does, its builder, its plate); this is
// its slide surface. The slide opens on the clip's last frame (`src`: a still, or the clip
// itself held at its end), so nothing changes when the clip goes. Under it the frame is
// already grains in the world, each on its pixel's line of sight from the camera as it
// stands on this slide, and from there they are the picture (rc.3: one grain a pixel,
// drawn after the post chain, in the stage's overlay); after `hold` the still fades onto
// them over `ms`, and then the slide's own `space: path`, if it has one, moves the camera
// through them. Leaving the slide, the grains go over `out`. The deck goes on only when
// the presenter presses. The grains are drawn by the stage's renderer (the builder
// registered as `takeover`: a talk's own, registered first, wins); nothing loads before
// the stage gate opens.
// Where the world cannot run (no WebGL2, a lost context, a stall or a slow machine's last
// tier) the slide's recorded plate plays under the still, which fades onto it as live and
// is gone once the plate holds (handOverWithout, stage/fallback.js, as <StageDepthGrains>);
// with no plate, or reduced motion, the still stays. Recorded mode takes the live path: the
// world runs at the floor tier and the grains are placed in it, under the slide's plate,
// which the stage plays over the world; the still fades onto the plate as it would onto
// the grains. A world rebuilt on this slide (a watchdog's tier step) gets the grains again; a
// still that had gone stays gone. A world that boots late (8 s) is waited for, the plate
// playing meanwhile. In both, when the world takes the slide back (from the plate, or the
// living still) before its grains stand, the still is back at once, with no transition, and
// goes at once two frames after they are revealed: from the pose they are the still, so
// nothing changes on screen, and the slide is never the world without its picture (rc.4).
// Printed, in the overview and the presenter's previews it is the still.
// `look` (rc.5): 'overlay' (the default) is the above; 'world' is rc.2's, the look MasterTalk chose: the frame
// sampled where it is bright and drawn in the world, under its bloom and vignette, a bright cloud as the camera
// turns. Those grains are not the still: after `hold` they light as the still dissolves (the switch shows), and
// `size`, `gain` and the sampler's numbers are rc.2's (elements/takeover TAKEOVER_WORLD). The hand-back, the late
// boot, the plate and the rebuild above hold for both; on a slow machine's hand-back the 'world' cover fades over
// 500 ms (its grains are not the still, so a cut would show), the others' goes at once.
// 'seamless' (rc.6): 'overlay' at the pose and while the still dissolves; when the slide has a `path`, the 'world'
// grains are placed with it from the same frame and camera, and as the camera leaves the pose the overlay grains
// cross-fade into them (elements/takeover buildSeamless). `size`, `gain` and the sampler's numbers are then the
// world part's (rc.2's units); the overlay part keeps its own (the still). Without a path it is 'overlay'.
// A `look` none of these warns with what the looks are, and the slide takes 'overlay' (slidev-stage-check refuses it).
const props = defineProps({
  src: { type: String, required: true },
  look: { type: String, default: TAKEOVER.look },
  n: { type: Number, default: TAKEOVER.grains },     // grains at tier 0; fewer on a lower tier
  // unset: the look's. 'overlay': a grain's width on screen in the grains' spacing (3), its light (1: the still's);
  // 'world' (rc.2's) and 'seamless' (its world part): a grain's size at the reference depth in world units (0.5), the light the grains add (1.3)
  size: { type: Number },
  gain: { type: Number },
  // 'overlay', off the pose: 'sheet' every grain as at the pose; 'cloud' the dimmer ones go and the world's vignette comes on, with the turn
  turned: { type: String, default: TAKEOVER.turned, validator: (v) => TURNED.includes(v) },
  // the sampler (stage/depth-grains.js samplePixels): 'even' one grain a pixel (the still, exactly),
  // 'density' grains where the frame is bright (probability ~ (l - floor)^gamma); sat and norm a grain's colour.
  // 'world' samples 'density' always; unset, gamma, floor, sat and norm are the look's
  layout: { type: String, default: TAKEOVER.layout },
  jitter: { type: Number, default: TAKEOVER.jitter },  // 'even': a grain's offset from its cell's centre, a share of the cell
  gamma: { type: Number },
  floor: { type: Number },    // no grain under this luminance
  sat: { type: Number },
  norm: { type: Number },
  near: { type: Number, default: TAKEOVER.near },    // the grains' depth, camera units
  far: { type: Number, default: TAKEOVER.far },
  relief: { type: Number, default: 0.85 },           // how much of near … far the picture's depth spans
  hold: { type: Number, default: 450 },              // ms of still before it lets go
  ms: { type: Number, default: 2400 },               // the dissolve
  out: { type: Number, default: 800 },               // ms the grains take to go when the slide is left
  alt: { type: String, default: '' },
})
const { $renderContext, $page, $frontmatter } = useSlideContext()
const nav = useNav()
const base = import.meta.env.BASE_URL
// a root-absolute public path (`/figures/x.jpg`) under the deck's base too (GitHub Pages, the venue zip: rc.7)
const url = (p) => publicUrl(p, base)
const live = computed(() => $renderContext?.value === 'slide')
const page = () => $page?.value ?? $page
const clip = isClip(props.src)
const root = ref(null)
const still = ref(true)
const fading = ref(false)
const instant = ref(false)   // the still as the hand-back's cover: back at once, gone at once (no dissolve)
const coverOut = ref(false)  // 'world': the cover goes over COVER_OUT_MS instead (its grains are not the still)
const COVER_OUT_MS = 500

let run = 0, timers = [], marks = null, holdTimer = 0, raf = 0, cover = null, warned = false, lookWarned = false
// the hand-over holds the page busy (stage/busy.js) from the arrival until its grains stand revealed and the still has
// gone, or it ends without grains: the headless tools (shots, record) wait for it instead of photographing it half done
let busy = null
const settled = () => { busy?.(); busy = null }
const later = (ms, fn) => timers.push(setTimeout(fn, ms))
// the plate's follower (without()) and its hold; the cover's watch on the layer (whenWorldShows)
const unfollow = () => { marks?.disconnect(); marks = null; clearTimeout(holdTimer); holdTimer = 0 }
const uncover = () => { cover?.(); cover = null }
const clear = () => { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf); raf = 0; unfollow(); uncover() }
const frames = (k) => new Promise((r) => { const f = () => (--k <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f) })

let loading = null
const load = () => (loading ||= new Promise((resolve) => whenGateOpen(resolve))
  .then(() => loadFrame(url(props.src)))
  .catch((e) => { console.warn('StageTakeover:', e); return null })
  .then((v) => { if (!v) loading = null; return v }))   // a failed load is tried again on the next arrival

// the look the slide asked for; a mistyped one warns (once) with what the looks are, and the slide takes the default
function lookNow() {
  try { return lookOf(props.look) } catch (e) {
    if (!lookWarned) { lookWarned = true; console.warn(`StageTakeover (slide ${page()}): ${e.message}: the slide takes '${TAKEOVER.look}'`) }
    return TAKEOVER.look
  }
}

// the grains, built once per world and tier (a rebuilt world comes back a tier lower: fewer
// grains, on a coarser grid for 'overlay', each larger, so they still make the picture)
let made = null   // { tier, scene, b }
function drop() { try { made?.b.dispose() } catch {} made = null }
function grains(s, frame, rect, look, sp) {
  const tier = s.h.tier ?? 0
  if (made && (made.tier !== tier || made.scene !== s.h.scene)) drop()
  if (!made) {
    // sampled at the picture's own shape on the page, as the still covers it: 'overlay' ('even') on a grid of
    // about n cells (one grain each), 'world' (rc.2's) where the frame is bright on a 960-wide one; 'seamless' the
    // first and, with a path, the second as well
    const plan = takeoverPlan({ ...props, look }, { tier, rect, path: readPath(sp?.path) })
    const sample = sampleFrame(frame, plan.sample)
    const build = builderOf('takeover') || buildTakeover
    const b = build({ sample, ...plan.build, world: plan.world && { ...plan.world.build, sample: sampleFrame(frame, plan.world.sample) }, name: 'takeover:' + page() }, {})
    // the overlay (drawn after the post chain) for a part that asks for it; 'world', and a talk's own from rc.2, in the scene
    for (const part of [b, ...(b.parts ?? [])]) (part.layer === 'overlay' && s.h.overlay ? s.h.overlay : s.h.scene).add(part.group)
    made = { tier, scene: s.h.scene, b }
  }
  return made.b
}

// Where the world cannot run: the still follows the layer and the slide's plate as Stage.vue
// and StagePlate.vue mark them on <html> (loading → playing → held, or the plate given up for
// the living still), until the slide is left
function without(id) {
  const html = document.documentElement
  let played = false
  unfollow()
  instant.value = false; coverOut.value = false   // onto the plate: the still fades as live
  made?.b.stop()
  const follow = () => {
    if (id !== run) return
    played ||= html.dataset.stageLayer === 'plate' && ['playing', 'held'].includes(html.dataset.stagePlate)
    const h = handOverWithout(html.dataset.stageLayer, html.dataset.stagePlate, { played })
    if (h.still === 'gone') still.value = false
    else if (h.still === 'stay') { still.value = true; fading.value = false; clearTimeout(holdTimer); holdTimer = 0; played = false }
    else if (!holdTimer && !fading.value) { holdTimer = setTimeout(() => { if (id === run) fading.value = true }, props.hold); timers.push(holdTimer) }
  }
  marks = new MutationObserver(follow)
  marks.observe(html, { attributes: true, attributeFilter: ['data-stage-layer', 'data-stage-plate'] })
  // a task on: at slide enter <html> may still carry the slide before's plate until StagePlate publishes this one's
  later(0, follow)
}

// rebuilt: a new world on this slide (a watchdog's tier step, the check's tier); a still that has
// gone, or is going, does not dissolve again: the grains are placed again and stand revealed
async function takeOver({ rebuilt = false } = {}) {
  const id = ++run
  clear()
  settled()
  if (live.value) busy = holdBusy()
  const keep = rebuilt && (!still.value || fading.value)
  if (!keep) { still.value = true; fading.value = false; instant.value = false }
  if (!keep) coverOut.value = false
  // the world takes the slide back (from the plate over the rebuild, or over a late boot) before the
  // grains stand: the still covers it, at once, so the slide is never the world without its picture
  const coverUp = () => { if (id !== run) return; unfollow(); instant.value = true; still.value = true; fading.value = false }
  if (keep) cover = whenWorldShows(coverUp, { now: true })
  if (fellBack()) { settled(); return without(id) }
  // a world still booting after 8 s: the slide's plate meanwhile (the still follows it), and the world waited for
  let waited = false
  const s = await waitForStage(() => id === run, { onLate: () => { waited = true; wantPlate(page()); without(id); cover ||= whenWorldShows(coverUp) } })
  if (id !== run) return
  if (!live.value) return settled()
  if (!s) { if (fellBack() && !waited) without(id); settled(); return }
  if (waited) unfollow()   // the world runs: it takes the slide back from the plate (and the follower's hold goes with it)
  const frame = await load()
  if (id !== run) return
  if (!live.value || !frame) return settled()
  // the camera stands where this slide's pose puts it, under the still (a path starts at its first key)
  const sp = $frontmatter?.value?.space ?? $frontmatter?.space
  const look = lookNow()
  // ('overlay', and 'seamless' at the pose: the grains are the still, so what sets them apart from it is warned about, as the stage has it)
  if (!warned && look !== 'world') {
    warned = true
    const fm = $frontmatter?.value ?? $frontmatter
    for (const w of slideWarnings(sp, { dim: scrimDim({ space: sp, layout: fm?.layout, stage: configs?.stage }), sway: s.api.swayOf?.(sp) })) console.warn(`StageTakeover (slide ${page()}): ${w}`)
  }
  if (sp && !sp.path) s.api.setPose(sp, { immediate: true, key: nav.currentSlideNo?.value })
  await frames(2)
  if (id !== run) return
  if (!live.value || !stageHandles()) return settled()
  const rect = root.value?.getBoundingClientRect()
  if (!rect || !rect.width) return settled()
  let b
  try { b = grains(s, frame, rect, look, sp) } catch (e) {
    // a frame the canvas cannot read (a clip from another origin, or from file://): the still stays
    if (e?.name === 'SecurityError') console.warn('StageTakeover: the frame cannot be read; give the clip\'s last frame as a still', e)
    else console.warn(`StageTakeover (slide ${page()}): ${e?.message ?? e}`, e)
    settled()
    return
  }
  // from the camera as it stands (with a path: where the path has it now)
  b.place(s.camera, rect, s.canvas.getBoundingClientRect())
  // 'overlay': the grains are the picture, revealed whole under the opaque still, which then fades onto them.
  // 'world' (rc.2's): they light as the still lets go; covering a hand-back, or the still gone or going, whole.
  // 'seamless' as 'overlay' (at the pose its overlay set is the still; its world set is not drawn until the camera leaves)
  const world = look === 'world'
  const covered = instant.value && still.value, going = !still.value || fading.value
  b.reveal(world && !covered && !going ? 0 : 1)
  if (covered) {
    // the still covered the hand-back: the grains drawn (two frames) and the world's canvas faded in, it goes at once
    await frames(2)
    await canvasShown(s.canvas)
    if (id !== run) return
    uncover()
    // 'world': its grains are not the still, so the cover fades onto them (a cut would show); the others' are, it goes at once
    if (look === 'world') {
      coverOut.value = true; instant.value = false; fading.value = true
      later(COVER_OUT_MS, () => { if (id === run) { still.value = false; settled() } })
    } else { still.value = false; settled() }
    return
  }
  uncover()
  if (going) {
    // the still had gone, or was going (a world rebuilt mid-dissolve; onto the plate while the world booted): it goes on going
    if (still.value) later(props.ms, () => { if (id === run) { still.value = false; settled() } })
    else settled()
    return
  }
  later(props.hold, () => {
    if (id !== run) return
    fading.value = true
    if (world) ramp(id, b)
    later(props.ms, () => { if (id !== run) return; b.reveal(1); still.value = false; settled() })
  })
}
// 'world': each grain lights at its own moment over the dissolve (rc.2's: all lit by 1/1.3 of it)
function ramp(id, b) {
  const t0 = performance.now()
  const step = (now) => {
    if (id !== run) return
    const k = Math.min(1, (now - t0) / props.ms)
    b.reveal(Math.min(1, k * 1.3))
    if (k < 1) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
}

// left: the grains, whole, go over `out`; then cleared
function leave() {
  settled()
  if (!live.value) return
  const id = ++run
  clear()
  const b = made?.b
  if (!b || !(b.shows ? b.shows() : b.group.visible)) return
  b.reveal(1)
  const t0 = performance.now()
  const step = (now) => {
    if (id !== run) return
    const k = Math.min(1, (now - t0) / props.out)
    b.fade(1 - k)
    if (k < 1) raf = requestAnimationFrame(step)
    else b.stop()
  }
  raf = requestAnimationFrame(step)
}

const active = useIsSlideActive()
whenEntered(active, () => { if (live.value) takeOver() })
watch(active, (a, was) => { if (was && !a) leave() })

// the stage falls back after the hand-over began (a context lost for good, a stall): the plate or the still at once
const onFallback = () => {
  if (!live.value || nav.currentSlideNo?.value !== page()) return
  const id = ++run
  clear()
  settled()
  still.value = true; fading.value = false; instant.value = false
  without(id)
}
// a new world has none of the grains: on this slide, take over again (a still that has gone stays gone)
const onRebuilt = () => {
  drop()
  if (live.value && nav.currentSlideNo?.value === page()) takeOver({ rebuilt: true })
}
// on the clip's slide, the frame is fetched and decoded ahead (an image: the clip is playing)
watch(() => nav.currentSlideNo?.value, (n) => { if (live.value && !clip && n === page() - 1) load() })
onMounted(() => {
  window.addEventListener('slidev-stage:rebuilt', onRebuilt)
  window.addEventListener('slidev-stage:fallback', onFallback)
})
onUnmounted(() => {
  window.removeEventListener('slidev-stage:rebuilt', onRebuilt)
  window.removeEventListener('slidev-stage:fallback', onFallback)
  run++; clear(); drop(); settled()
})

// a clip as the still: held at its last frame
const toEnd = (e) => { const v = e.target; if (Number.isFinite(v.duration)) v.currentTime = Math.max(0, v.duration - 0.04) }
</script>

<template>
  <div ref="root" class="stage-takeover">
    <template v-if="still">
      <video v-if="clip" class="st-still" :class="{ fading }" :src="url(src)" muted playsinline preload="auto" :aria-label="alt"
        :style="{ transitionDuration: (instant ? 0 : coverOut ? COVER_OUT_MS : ms) + 'ms' }" @loadedmetadata="toEnd"></video>
      <img v-else class="st-still" :class="{ fading }" :src="url(src)" :alt="alt" decoding="sync" :style="{ transitionDuration: (instant ? 0 : coverOut ? COVER_OUT_MS : ms) + 'ms' }" />
    </template>
  </div>
</template>

<style>
.stage-takeover { position: absolute; inset: 0; pointer-events: none; }
.stage-takeover .st-still { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 1; transition-property: opacity; transition-timing-function: ease-in; }
.stage-takeover .st-still.fading { opacity: 0; }
html.print .stage-takeover .st-still { opacity: 1; }
</style>
