<script setup>
import { ref, computed, reactive, watch, watchEffect, nextTick, onMounted, onUnmounted } from 'vue'
import { useNav } from '@slidev/client'
import { plateUrls, plateEntry, plateStep, plateHeld, clipCovers, plateSlots, plateFor, plateKey, plateWindow, clickEntry, loadPlateIndex, plateIndexNow, fromEntry, indexSlots, indexStale, slideWorld, pagesMoved, plateWatchStep, noRemoteAfter } from '../stage/fallback.js'

// The recorded plate (stage/fallback.js): where the world cannot run and the
// deck has its plates (slidev-stage-record --plate: NN-plate.mp4 beside the
// clips, the slide's arrival from the slide before it and a hold), the
// slide's plate plays muted under its text and holds its last frame.
// Stage.vue mounts it over the living still and under the scrim while the
// stage's layer is `plate`.
//
//   slide      the current slide's number
//   total      how many the deck has (no plate is asked for past the end)
//   dir, base, remote, localFirst
//              the chain (plateUrls): the deck's own copy under its base and
//              the release's, and which comes first
//   covered    a clip covers the slide: the plate pauses under it (Stage.vue
//              tracks slidev-videos:cover)
//   from       over a running world (a recorded slide, the watchdog's hand-over):
//              the current slide's plate plays from this second (0: its top), not
//              held at its end as a mount mid-deck would be
//
// The plate index (public/plates.json, stage/fallback.js readPlateIndex), asked
// for under `base` the first time the component mounts, says which slides have a
// plate and which of their clicks have one of their own (NN-cK-plate.mp4: the
// recorder films a click's plate only where the world changes on it). With it,
// a slide it does not list is never asked for (a clip slide, a slide never
// recorded): it is given up at once (`exhausted`) and its layer goes to the
// living still. The current slide's plate is the one for its click (plateFor:
// the highest click at or below the deck's with a plate, else the slide's own).
// Without an index (none, or unreadable) the rule of before it: one plate per
// slide, asked for once the slide's page says it has no covering clip.
//
// One <video> per plate in a window, keyed by its slide and click (plateKey) so
// a step keeps the elements it has: the slide before's last plate (a back-step
// lands on its last click and holds its settled world at once), this slide's
// plates (its click plates load under its own), and the next slide's own, which
// loads under this slide, at its start, so the advance is one cut. Without an
// index the window is a slide each side, their own plates. Only the current
// plate is seen, over the ones laid before it; this slide's plates of clicks
// still to come are hidden. A plate with no frame yet is transparent, so the
// frame before stays until the plate's first — which the recorder began on
// exactly that frame — and at the deck's start the living still shows through;
// no poster, for the same reason. A URL that errors is let go for the next in
// the chain; a plate whose chain is exhausted is given up for the session (a
// slide's own plate given up is said, `exhausted`, and the living still stands
// alone there; a click's leaves the plate below it). Without an index, a slide
// a clip covers (clipCovers, stage/fallback.js: a <VideoPlayer> that fills it,
// or `covered` on this one) has no plate, the clip is its picture: it is given
// up the same way without a request, and a slide in the window is asked for
// only once its page says it has no such clip (or once it has gone LATE_MS
// without its page, which a layout without .slidev-layout never draws: from
// then on for good).
//
// How a plate enters is plateEntry's (stage/fallback.js): only a forward step
// from the slide before replays the arrival the recorder filmed; a back-step,
// a jump or a mount mid-deck seeks the plate to its end and holds the settled
// world (`held`). Within a slide, clickEntry's: a forward click onto a click
// with a plate plays it from its start (it begins where the plate before it
// ended); a click back, or a jump over clicks, holds the plate standing then
// at its last frame. A plate to hold that has no metadata yet waits, paused,
// and is seeked as soon as it has.
//
// On <html>, for the player's advance-on-end (video-dust/advance.js) and the
// tools: data-stage-plate = loading | playing | paused | held | none (the
// current plate's; data-stage-plate-slide says which slide that is and
// data-stage-plate-click which of its clicks' plates, 0 its own),
// data-stage-plate-next = n+1 once the next slide's plate can play (removed
// while it cannot, and when there is none). The current plate's <video> has
// data-current (Stage.vue keeps a music-synced plate slide's on the music). Paused while covered and while
// the tab is hidden; `state` tells Stage.vue the same.

const props = defineProps({
  slide: { type: Number, default: 1 },
  total: { type: Number, default: 0 },
  dir: { type: String, default: 'videos' },
  base: { type: String, default: '/' },
  // one base, or the bases in order (fallback.js plateRemotes: the CDN, then the release)
  remote: { type: [String, Array], default: '' },
  localFirst: { type: Boolean, default: false },
  // (Cloudflare) the CDN base (fallback.js plateCdn): a plate from it that hangs moves on to the next URL
  cdn: { type: String, default: '' },
  covered: { type: Boolean, default: false },
  from: { type: Number, default: null },
})
const emit = defineEmits(['state', 'exhausted'])

const KEEP_BEHIND = 1          // the slide before stays loaded: a back-step holds its settled world at once
const PRELOAD_AHEAD = 1        // the next loads under this slide, at its start
const tries = reactive({})     // plate key → how far along its chain it is
const dead = reactive({})      // plate key → true once no URL of its chain answered, a clip covers its slide, or the index lists it not
const els = new Map()          // plate key → its <video>
const hold = new Set()         // plates to hold their settled world (plateEntry, clickEntry), for the whole visit
const sought = new Set()       // … and whose seek to the end this visit has been made
let startAt = null             // [key, second]: the current plate to play from there (`from`), once it has metadata
let said = ''
let entered = false            // the mount's entry is made once the index is known

// the plate index: undefined while it is asked for, null where the deck has none (the old rule)
const index = ref(plateIndexNow(props.base))
if (index.value === undefined) loadPlateIndex(props.base).then((ix) => { index.value = ix })
const nav = useNav()
const click = computed(() => Number(nav.clicks?.value) || 0)
const isDead = (no, k) => !!dead[plateKey(no, k)]
// the deck's slide no's world now (stage/fallback.js slideWorld), against the one the index's plates were taken of
const deckWorld = (n) => slideWorld(nav.slides?.value?.[n - 1]?.meta?.slide?.frontmatter)
// the current plate's click (0: the slide's own; null: none, or the index not in yet), and its key
const currentK = computed(() => (index.value === undefined ? null : index.value ? plateFor(index.value, props.slide, click.value, isDead) : 0))
const currentKey = computed(() => (currentK.value == null ? null : plateKey(props.slide, currentK.value)))

const urlsOf = (s) => plateUrls(props.dir, s.no, { base: props.base, remote: props.remote, localFirst: props.localFirst, click: s.k })
const srcOf = (s) => urlsOf(s)[tries[s.key] || 0] || ''
// whether a slide is a clip's, read off its page (true, false, or null before it is in); `pages` moves when
// the document changes while a slide in the window is still unknown, so the reads come again (no index only)
const pages = ref(0)
// LATE_MS after a step, a slide in the window whose page has not drawn (a layout without .slidev-layout: Slidev's
// `layout: none`, a custom one) is asked for all the same, and stays so: the steps after keep its <video> (no index only)
const past = reactive({})
const LATE_MS = 1500
const seenPages = {}             // slide → what clipOf last read of its page (pagesMoved)
const clipOf = (n) => { pages.value; const v = clipCovers(n); seenPages[n] = v; return v }
const windowOf = () => {
  const out = []
  const last = props.total > 0 ? props.total : Infinity
  for (let n = props.slide - KEEP_BEHIND; n <= props.slide + PRELOAD_AHEAD; n++) if (n >= 1 && n <= last) out.push(n)
  return out
}
// the plates with a <video>, in the order they are laid: the index's window (plateWindow), else this slide and a
// slide each side, in the deck, not given up, known to have no covering clip
const slots = computed(() => {
  const ix = index.value
  if (ix === undefined) return []
  if (ix) return indexSlots(plateWindow(ix, props.slide, { total: props.total, dead: isDead }).filter((s) => urlsOf(s).length), { clipOf, past })
  return plateSlots(windowOf(), { dead, urls: (n) => urlsOf({ no: n, k: 0 }), clipOf, past }).map((n) => ({ key: plateKey(n), no: n, k: 0 }))
})
// a slide with no plate, given up and never asked for: with an index, one it does not list; without, one a clip
// covers. (A player's fit is what its cover signal, slidev-videos:cover, carries; `covered` itself comes 600 ms
// after the clip is up, and outlives the slide by a step, so it is not what marks a slide.)
watchEffect(() => {
  const ix = index.value
  if (ix === undefined) return
  for (const n of windowOf()) {
    if (dead[n]) continue
    if (ix ? plateFor(ix, n, 0) == null || clipOf(n) === true || indexStale(ix, n, deckWorld) : clipOf(n) === true) { dead[n] = true; emit('exhausted', n) }
  }
})
let pagesRaf = 0, lateTimer = 0
const pageObserver = typeof MutationObserver === 'function' ? new MutationObserver(() => {
  if (pagesRaf || !pagesMoved(windowOf(), { dead, seen: seenPages, now: clipCovers })) return
  pagesRaf = requestAnimationFrame(() => { pagesRaf = 0; pages.value++ })
}) : null
const startLate = () => { clearTimeout(lateTimer); lateTimer = setTimeout(() => { for (const n of windowOf()) if (clipCovers(n) === null) past[n] = true }, LATE_MS) }
const bind = (key, el) => { if (el) els.set(key, el); else els.delete(key) }

// the current plate, as the four states read it
function stateOf() {
  if (index.value === undefined) return 'loading'
  const key = currentKey.value
  if (key == null || dead[key] || !slots.value.some((s) => s.key === key)) return 'none'
  const el = els.get(key)
  if (!el) return 'loading'
  if (plateHeld({ ended: el.ended, hold: hold.has(key), sought: sought.has(key), seeking: el.seeking, currentTime: el.currentTime, duration: el.duration })) return 'held'
  if (el.paused) return (props.covered || document.hidden) && el.readyState >= 2 ? 'paused' : 'loading'
  return el.readyState >= 3 ? 'playing' : 'loading'
}

function publish() {
  const html = document.documentElement
  const s = stateOf()
  html.dataset.stagePlate = s
  html.dataset.stagePlateSlide = String(props.slide)   // whose state it is: read right after a slide change, the slide before's
  html.dataset.stagePlateClick = String(currentK.value ?? 0)
  const next = props.slide + 1
  const el = els.get(plateKey(next))
  if (el && !dead[next] && el.readyState >= 3) html.dataset.stagePlateNext = String(next)
  else delete html.dataset.stagePlateNext
  if (s !== said) { said = s; emit('state', s) }
}

// a plate to its end, the settled world, once it has its metadata → whether it could be
function seekEnd(key) {
  const el = els.get(key)
  if (!el || !(el.readyState > 0) || !Number.isFinite(el.duration)) return false
  try { el.currentTime = el.duration } catch { return false }
  return true
}

// The current plate plays unless a clip covers it, the tab is hidden, it has ended
// (play() on an ended element would start it over) or it is to hold: that one
// is seeked to its end once it has its metadata, and rests for the visit, the
// seek in flight or landed (plateStep, stage/fallback.js); the others rest
// where they stand.
function sync() {
  const hidden = document.hidden
  if (startAt) {
    const [key, at] = startAt, el = els.get(key)
    if (el && el.readyState > 0 && Number.isFinite(el.duration)) { try { el.currentTime = Math.min(at, Math.max(0, el.duration - 0.05)) } catch { /* not seekable yet */ } startAt = null }
  }
  for (const [key, el] of els) {
    const step = plateStep({ current: key === currentKey.value, hold: hold.has(key), sought: sought.has(key), covered: props.covered, hidden, ended: el.ended })
    if (step.seek && seekEnd(key)) sought.add(key)
    if (step.run === 'pause') { if (!el.paused) el.pause() }
    else if (el.paused) el.play().catch(() => {})
  }
  publish()
}

// (Cloudflare review 2) the watchdog: a plate from the CDN that hangs (no error, no metadata, nothing
// received for HANG_MS) is passed on as an error would be (fallback.js plateHung)
const heard = new Map()        // plate key → { url, el, at } (fallback.js plateWatchStep)
const touch = (s) => { const h = heard.get(s.key); if (h) h.at = Date.now() }
let watchTimer = 0
function watchdog() {
  const now = Date.now()
  const live = []
  for (const s of slots.value) {
    const el = els.get(s.key), url = srcOf(s)
    if (!el || !url) continue
    live.push({ key: s.key, url, el, last: noRemoteAfter(urlsOf(s), tries[s.key] || 0), readyState: el.readyState, networkState: el.networkState })
  }
  const hung = plateWatchStep(heard, live, { now, watch: props.cdn, hidden: document.hidden })
  for (const key of hung) { const s = slots.value.find((x) => x.key === key); if (s) onError(s) }
}

// a URL that errors: the next in the chain (the src changes, the element loads it); none left: given up
// (a slide's own plate said, `exhausted`; a click's leaves the plate below it standing)
function onError(s) {
  const i = (tries[s.key] || 0) + 1
  if (i < urlsOf(s).length) { tries[s.key] = i; return }
  dead[s.key] = true
  if (!s.k) emit('exhausted', s.no)
  publish()
}

// the current plate entered (`replay` from its start, `hold` its settled world): the next slide's
// element, hidden, goes back to its start, so a forward step never shows a stale frame
function enter(key, how) {
  if (key != null) {
    if (how === 'hold') hold.add(key); else hold.delete(key)
    sought.delete(key)
  }
  nextTick(() => {
    const el = key != null && els.get(key)
    if (el && el.readyState > 0 && !hold.has(key)) { try { el.currentTime = 0 } catch { /* not seekable yet */ } }
    const ahead = els.get(plateKey(props.slide + 1))
    if (ahead && ahead.readyState > 0 && ahead.currentTime > 0) { try { ahead.currentTime = 0 } catch { /* not seekable yet */ } }
    sync()
  })
}

// a new slide (plateEntry): a forward step from the slide before replays its
// plate from its arrival (the one before it under it until the first frame is
// in); a back-step or a jump holds its settled world (a back-step lands on the
// slide's last click: that click's plate, held).
watch(() => props.slide, (n, was) => {
  startLate()
  pages.value++
  publish()    // the next's mark moves at once: a back-step's next is loaded already, the old next is next no more
  if (!entered) return
  enter(currentKey.value, plateEntry(was, n) === 'replay' && !currentK.value ? 'replay' : 'hold')
})
// a click within the slide that changes its plate (clickEntry)
watch([() => props.slide, click, currentK], ([n, c, k], [was, wasC, wasK]) => {
  if (!entered || n !== was || k == null) return    // a slide step is the watch above's
  const how = clickEntry(wasC, c, wasK, k)
  if (how !== 'stay') enter(currentKey.value, how)
})
watch(() => props.covered, () => sync())
watch(() => props.from, (at) => { if (at != null && currentKey.value != null) { enterFrom(currentKey.value, at); nextTick(sync) } })

// an entry decision (like plateEntry's), not a hold let go once its seek is issued
const playFrom = (key, at) => { hold.delete(key); sought.delete(key); startAt = [key, Math.max(0, at)] }
// over a running world: the slide's own plate from `from`, a click's plate held at its settled world (fromEntry, review S1)
const enterFrom = (key, at) => { const e = fromEntry(currentK.value, at); if (e.hold) { hold.add(key); sought.delete(key); startAt = null } else playFrom(key, e.from) }
// the mount's entry, once the index is known: over a running world from `from`; at the deck's opening an
// arrival; mounted mid-deck (a reload, a late fallback) or on a click's plate, the settled world
function mountEntry() {
  entered = true
  const key = currentKey.value
  if (key != null) {
    if (props.from != null) enterFrom(key, props.from)
    else if (plateEntry(null, props.slide) === 'hold' || currentK.value) hold.add(key)
  }
  nextTick(sync)
}
onMounted(() => {
  if (props.cdn) watchTimer = setInterval(watchdog, 1000)
  startLate()
  pageObserver?.observe(document.body, { childList: true, subtree: true })
  document.addEventListener('visibilitychange', sync)
  if (index.value !== undefined) mountEntry()
  else { const off = watch(index, (ix) => { if (ix !== undefined) { off(); mountEntry() } }) }
})
onUnmounted(() => {
  pageObserver?.disconnect(); cancelAnimationFrame(pagesRaf); clearTimeout(lateTimer); clearInterval(watchTimer)
  document.removeEventListener('visibilitychange', sync)
  for (const el of els.values()) { try { el.pause() } catch { /* gone */ } }
  const html = document.documentElement
  delete html.dataset.stagePlate
  delete html.dataset.stagePlateSlide
  delete html.dataset.stagePlateClick
  delete html.dataset.stagePlateNext
})
</script>

<template>
  <div class="plate" aria-hidden="true">
    <video v-for="s in slots" :key="s.key" :ref="(el) => bind(s.key, el)" :data-slide="s.no" :data-click="s.k" :data-current="s.key === currentKey ? '' : null"
      :class="{ next: s.no === slide + 1, ahead: s.no === slide && currentK != null && s.k > currentK, away: from != null && s.key !== currentKey }"
      :src="srcOf(s)" muted playsinline preload="auto" disablepictureinpicture
      @error="onError(s)" @progress="touch(s)" @loadstart="touch(s)" @loadedmetadata="sync" @canplay="sync" @playing="sync" @pause="sync" @waiting="sync" @seeked="sync" @emptied="sync" @ended="sync"></video>
  </div>
</template>

<style scoped>
.plate { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
/* each plate fills the frame as the still does; in the deck's order, so this slide's is over the one before */
.plate video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
/* the next loads unseen, and so do this slide's plates of clicks still to come */
.plate video.next, .plate video.ahead { visibility: hidden; }
/* over a running world (`from`) the world is the frame before: only the current plate shows */
.plate video.away { visibility: hidden; }
</style>
