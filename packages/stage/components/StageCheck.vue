<script setup>
// The check: Shift+C (or `?check` in the address, then Enter) on any slide, in either window. Nothing
// opens by itself: a visitor to the public link never meets it. Stage.vue mounts it and lends it the
// world (`runner`); the words and the scoring are stage/check-run.js's.
//
// Which window does what: the audience's window (the projected one) measures — the GPU, a 5 s render of
// the heaviest scene, the tone through its output, a clip download, its screen. A Shift+C in the
// presenter's window asks it to (`{ type: 'run', id }` on BroadcastChannel `slidev-stage:check`); every
// step is sent to all windows (`{ type: 'state' }`, and `{ type: 'result', id, result }` at the end), so
// both show the overlay. Y / N (the tone), Enter / 1 / 2 / 3 (the mode) and Esc work in either window and
// act once: the press is sent as `{ type: 'key', id, action }`, the first of a kind counts. The chosen
// mode goes to the mode store (stage/modes.js) with why 'check' from the window the key was pressed in;
// `slidev-stage:check-choice` { mode, tier } on window, in every window, tells the stage the tier.
// Any other key (a slide key) closes it and goes on to the deck.
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { warmAudio, effectsContext } from '../stage/sound.js'
import { modeStore } from '../stage/modes.js'
import { scoreCheck, checkStrings, checkKey, fill, recommendText, median, CHECK_CHANNEL } from '../stage/check-run.js'

const props = defineProps({
  lang: { type: String, default: 'en' },
  labels: { type: Object, default: () => ({}) },
  presenter: { type: Boolean, default: false },
  auto: { type: Boolean, default: false },          // `?check` in the address: open, waiting for Enter
  // the stage's side: gl() → probeGL's answer with `tier`; frames(ctl) → { frames: frame times (ms) of the 5 s
  // render, tier: the tier they were measured at, guardStepped }; hasPlates() → Promise<boolean>;
  // clipUrls() → URLs to time, in order; siteUrls() → the deck's own files to time when no clip URL allows it
  runner: { type: Object, required: true },
})

const S = computed(() => checkStrings(props.lang, props.labels))
const KEYS = ['gpu', 'speed', 'sound', 'clips', 'screen']
const LABEL = { gpu: 'lineGpu', speed: 'lineSpeed', sound: 'lineSound', clips: 'lineClips', screen: 'lineScreen' }
const phase = ref('closed')     // closed | ready | waiting | none | measuring | tone | result
const lines = ref([])           // [{ key, status: pending | running | ok | weak | failed, text }]
const ask = ref('')             // the tone's line while it asks
const result = ref(null)        // scoreCheck's, with `plates`
let id = ''
let acted = new Set()           // `${id}:${group}`: the first press of a kind counts, in any window
let run = null                  // the measuring window's run: { id, aborted, answer }
let waitTimer = 0
let channel = null
const post = (m) => { try { channel?.postMessage(m) } catch { /* closed */ } }
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const pending = () => KEYS.map((key) => ({ key, status: 'pending', text: '' }))
const view = () => ({ phase: phase.value, lines: lines.value, ask: ask.value, result: result.value })
const share = () => post({ type: 'state', id, view: JSON.parse(JSON.stringify(view())) })
const setLine = (key, line) => { lines.value = lines.value.map((l) => (l.key === key ? { key, ...line } : l)) }

// ---- the measurements (the audience's window) ---------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function outputLabel(ac) {
  try {
    const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput')
    const sink = typeof ac?.sinkId === 'string' ? ac.sinkId : ''
    const d = all.find((x) => x.deviceId === (sink || 'default')) || all[0]
    return String(d?.label || '').replace(/^Default - /, '')
  } catch { return '' }
}
// 1 s of 440 Hz at −18 dBFS on the effects' context, straight to its output (not the deck's sound level)
function playTone() {
  warmAudio()
  const ac = effectsContext()
  if (!ac) return null
  try {
    const t = ac.currentTime + 0.05, peak = 10 ** (-18 / 20)
    const osc = ac.createOscillator(), g = ac.createGain()
    osc.frequency.value = 440
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + 0.02)
    g.gain.setValueAtTime(peak, t + 0.98)
    g.gain.linearRampToValueAtTime(0, t + 1)
    osc.connect(g).connect(ac.destination)
    osc.start(t)
    osc.stop(t + 1.05)
    osc.onended = () => { try { osc.disconnect(); g.disconnect() } catch { /* gone */ } }
    return ac
  } catch { return null }
}
// (rc.10) The music's own path: 0.8 s of 660 Hz at −18 dBFS from an <audio> element, as the soundtrack plays (LPPM, 21 Dec
// 2026: the clips sounded and the music did not, and the check's tone, on the effects' context, could not tell).
// → 'played' | 'refused' (the browser wants a press in this window) | 'failed'
function toneWav(hz = 660, s = 0.8, rate = 22050) {
  const n = Math.round(s * rate), peak = 10 ** (-18 / 20) * 32767, b = new DataView(new ArrayBuffer(44 + n * 2))
  const str = (o, t) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)) }
  str(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true)
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); str(36, 'data'); b.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) { const env = Math.min(1, i / (0.02 * rate), (n - i) / (0.02 * rate)); b.setInt16(44 + i * 2, Math.round(peak * env * Math.sin(2 * Math.PI * hz * i / rate)), true) }
  let bin = ''; const u = new Uint8Array(b.buffer); for (let i = 0; i < u.length; i++) bin += String.fromCharCode(u[i])
  return `data:audio/wav;base64,${btoa(bin)}`
}
async function playMusicTone() {
  try {
    const e = new Audio(toneWav())
    e.className = 'stage-check-tone'
    // a play that never settles (rc.10 review): given up after 2 s, the check goes on
    const late = Symbol('late')
    const r = await Promise.race([e.play(), sleep(2000).then(() => late)])
    if (r === late) { try { e.pause() } catch { /* gone */ } return 'failed' }
    return 'played'
  } catch (err) { return err?.name === 'NotAllowedError' ? 'refused' : 'failed' }
}
// A 2 MB range request of the next clip (or plate), timed; on file:// the files are local. GitHub's release
// assets (the 302 and release-assets.githubusercontent.com) send no CORS header: a <video> plays them, a fetch
// cannot read them. Then the deck's own server is timed instead (a same-origin file, the cache bypassed), and only
// when that fails too, or the machine is offline, can the clips not be reached.
async function timedRead(url, r, { bust = false } = {}) {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 10000)
  try {
    let u = url
    if (bust) { const x = new URL(url, location.href); x.searchParams.set('stage-check', String(Date.now())); u = x.href }
    const t0 = performance.now()
    const res = await fetch(u, { headers: { Range: 'bytes=0-2097151' }, cache: 'no-store', signal: ctl.signal })
    if (!res.ok || /text\/html/i.test(res.headers.get('content-type') || '') || !res.body) return null
    const reader = res.body.getReader()
    let bytes = 0
    for (;;) {
      if (r.aborted) { try { reader.cancel() } catch { /* done */ } return null }
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      // a clip is cut at 2 MB; the deck's own file is read to its end (its Range asks for 2 MB at most), so the
      // browser's record of it, with the bytes that came over the wire, is complete; a server that ignores the
      // Range is cut at 8 MB (decoded), and the record, if any, then counts what came over the wire
      if (bytes >= (bust ? 8388608 : 2097152)) { try { reader.cancel() } catch { /* done */ } break }
    }
    const s = (performance.now() - t0) / 1000
    // fetch bodies are decoded: a gzip or brotli file is 3-4x smaller on the wire than read. The resource
    // entry's encoded size is what crossed the network (same-origin: always given)
    if (bust) {
      const e = (performance.getEntriesByName?.(u) || []).slice(-1)[0]
      const wire = Number(e?.encodedBodySize) || Number(e?.transferSize) || 0
      if (wire > 0) bytes = Math.min(bytes, wire)
    }
    return bytes >= 16384 && s > 0 ? bytes / s : null
  } catch { return null } finally { clearTimeout(timer) }   // blocked, offline, a CORS refusal
}
async function clipSpeed(r) {
  if (location.protocol === 'file:') return { bytesPerS: null, local: true }
  if (navigator.onLine === false) return { bytesPerS: null, local: false, offline: true }
  const list = (f) => { try { return f() || [] } catch { return [] } }
  for (const url of list(() => props.runner.clipUrls()).slice(0, 6)) {
    if (r.aborted) break
    const bps = await timedRead(url, r)
    if (bps) return { bytesPerS: bps, local: false, via: 'clip' }
  }
  for (const url of list(() => props.runner.siteUrls?.()).slice(0, 3)) {
    if (r.aborted) break
    const bps = await timedRead(url, r, { bust: true })
    if (bps) return { bytesPerS: bps, local: false, via: 'site' }
  }
  return { bytesPerS: null, local: false }
}
// the screen in device pixels, its refresh from the median of ten frame intervals
async function screenInfo() {
  const dpr = window.devicePixelRatio || 1
  const raf = () => Promise.race([new Promise((r) => requestAnimationFrame(r)), sleep(500).then(() => null)])
  const t = []
  for (let i = 0; i < 11; i++) t.push(await raf())
  const gaps = t.slice(1).map((x, i) => (x != null && t[i] != null ? x - t[i] : NaN)).filter((g) => g > 0)
  const gap = gaps.length >= 5 ? median(gaps) : null
  const hz = gap ? Math.round(1000 / gap) : null
  return { width: Math.round((screen?.width || innerWidth) * dpr), height: Math.round((screen?.height || innerHeight) * dpr), hz }
}

async function measure(runId) {
  if (run && !run.aborted) run.aborted = true
  const r = run = { id: runId, aborted: false, answer: null }
  id = runId
  acted = new Set()
  result.value = null
  ask.value = ''
  lines.value = pending()
  phase.value = 'measuring'
  const known = { lang: props.lang, labels: props.labels }
  const scored = (key) => scoreCheck(known).lines.find((l) => l.key === key)
  const live = () => !r.aborted && run === r
  // the GPU
  let gl = {}
  try { gl = props.runner.gl() || {} } catch { gl = {} }
  known.gl = gl
  setLine('gpu', scored('gpu'))
  setLine('speed', { status: 'running', text: S.value.speedRunning })
  share()
  // the heaviest scene, 5 s (none without a world: no WebGL2 or no float targets)
  // (the stage may first build the world again at the tier L would give: it measures that; the tier measured
  // is the one the recommendation starts from)
  let frames = []
  const usable = gl.webgl2 && !(gl.float === false && gl.halfFloat === false)
  if (usable) {
    try {
      const got = await props.runner.frames(r)
      frames = Array.isArray(got) ? got : got?.frames || []
      if (Number.isFinite(got?.tier)) known.gl = { ...gl, tier: got.tier }
      known.guardStepped = !!got?.guardStepped
    } catch { frames = [] }
  }
  if (!live()) return
  known.frames = frames
  setLine('speed', scored('speed'))
  // the tone, through the output this window plays to. A context the browser keeps suspended (no key or click in
  // this window yet, or one made again after an output change) plays nothing: then Y/N would only blame the output
  const musicTone = await playMusicTone()
  if (musicTone !== 'refused') await sleep(1000)   // the effects' tone after the music's
  if (!live()) return
  const ac = playTone()
  if (ac && ac.state !== 'running') await Promise.race([Promise.resolve().then(() => ac.resume()).catch(() => {}), sleep(300)])
  if (!live()) return
  const output = await outputLabel(ac)
  known.output = output
  if (musicTone === 'refused') known.tone = 'music-refused'
  else if (!ac) known.tone = 'skipped'
  else if (ac.state !== 'running') known.tone = 'blocked'
  else {
    ask.value = fill(S.value.toneAsk, { output: output || S.value.systemDefault })
    setLine('sound', { status: 'running', text: '' })
    phase.value = 'tone'
    share()
    const t0 = Date.now()
    while (live() && !r.answer && Date.now() - t0 < 30000) await sleep(50)
    if (!live()) return
    known.tone = r.answer || 'skipped'
    ask.value = ''
  }
  setLine('sound', scored('sound'))
  phase.value = 'measuring'
  // the clips
  setLine('clips', { status: 'running', text: S.value.clipsRunning })
  share()
  known.clips = await clipSpeed(r)
  if (!live()) return
  setLine('clips', scored('clips'))
  // the screen, and whether the deck has its recordings; the world rests meanwhile, or a slow world's frame
  // time would read as the screen's refresh (llvmpipe read 12 Hz)
  try { props.runner.hold?.(true) } catch { /* no world */ }
  try { known.screen = await screenInfo() } finally { try { props.runner.hold?.(false) } catch { /* no world */ } }
  let plates = false
  try { plates = !!(await props.runner.hasPlates()) } catch { plates = false }
  if (!live()) return
  known.hasPlates = plates
  const res = { ...scoreCheck(known), plates }
  result.value = res
  lines.value = res.lines.map((l) => ({ ...l }))
  phase.value = 'result'
  run = null
  share()
  post({ type: 'result', id, result: JSON.parse(JSON.stringify(res)) })
}

// ---- opening, the keys, the choice ------------------------------------------------------------
function open() {
  if (props.presenter) {
    // the projected window measures; this one shows what it sends
    id = newId()
    acted = new Set()
    result.value = null
    ask.value = ''
    lines.value = pending()
    phase.value = 'waiting'
    // asked again each second while no answer has come (a window still mounting its check misses the first), 4 s in all
    clearTimeout(waitTimer)
    const asked = id, t0 = Date.now()
    const request = () => {
      if (id !== asked || phase.value !== 'waiting') return
      if (Date.now() - t0 >= 4000) { phase.value = 'none'; return }
      post({ type: 'run', id: asked })
      waitTimer = setTimeout(request, 1000)
    }
    request()
    return
  }
  warmAudio()   // in the gesture: the context the tone plays on runs from this press on
  measure(newId())
}
// the stage hears that the check is over (it puts back a world it lifted for the render, unless live was chosen)
const closed = () => { try { window.dispatchEvent(new CustomEvent('slidev-stage:check-closed')) } catch { /* old browser */ } }
function close(send = true) {
  if (run) run.aborted = true
  run = null
  clearTimeout(waitTimer)
  if (send && id && phase.value !== 'closed') post({ type: 'key', id, action: 'close' })
  if (phase.value !== 'closed') closed()
  phase.value = 'closed'
}
const GROUP = { heard: 'tone', 'not-heard': 'tone', 'music-only': 'tone', 'effects-only': 'tone', accept: 'choice', live: 'choice', recorded: 'choice', light: 'choice', close: 'close' }
// an action, pressed here (local) or sent by another window; the first of its group counts
function act(action, local) {
  const group = GROUP[action]
  if (!group || !id) return
  const tag = `${id}:${group}`
  if (acted.has(tag)) return
  if (group === 'tone') {
    acted.add(tag)
    if (run && run.id === id) run.answer = action
    ask.value = ''
    if (local) post({ type: 'key', id, action })
    return
  }
  if (group === 'close') { acted.add(tag); close(local); return }
  const res = result.value
  if (!res) return
  const mode = action === 'accept' ? res.recommend : action
  if (mode === 'recorded' && !res.plates) return   // no recordings in this deck: 2 does nothing
  acted.add(tag)
  // a tier only when live is what the check found: another choice keeps what the stage does
  const tier = mode === 'live' && res.recommend === 'live' ? res.tier : null
  try { window.dispatchEvent(new CustomEvent('slidev-stage:check-choice', { detail: { mode, tier } })) } catch { /* old browser */ }
  if (local) {
    post({ type: 'key', id, action })
    try { modeStore().set(mode, 'check') } catch { /* no store */ }
  }
  phase.value = 'closed'
  closed()
}
function onKey(e) {
  const a = checkKey(e, phase.value)
  if (!a) return
  if (a === 'pass') { close(true); return }   // a slide key: the check goes, the deck takes the key
  e.preventDefault(); e.stopImmediatePropagation()
  if (a === 'swallow') return
  if (a === 'open' || a === 'start') { open(); return }
  act(a, true)
}
function onMessage(m) {
  const d = m?.data || {}
  if (d.type === 'run' && !props.presenter) {
    if (d.id && d.id === id) return   // asked again for a run this window has (or had): one run per id
    measure(String(d.id || newId()))
    return
  }
  if (d.type === 'state' && d.id && !(run && run.id === d.id)) {
    if (run && run.id !== d.id) return   // this window measures its own run
    if (d.id !== id) { id = d.id; acted = new Set() }
    clearTimeout(waitTimer)
    const v = d.view || {}
    lines.value = Array.isArray(v.lines) ? v.lines : pending()
    ask.value = v.ask || ''
    result.value = v.result || null
    phase.value = v.phase || 'measuring'
    return
  }
  if (d.type === 'result' && d.id === id && !run) {
    result.value = d.result
    lines.value = (d.result?.lines || []).map((l) => ({ ...l }))
    phase.value = 'result'
    return
  }
  if (d.type === 'key' && d.id === id) act(d.action, false)
}

const shown = computed(() => lines.value.map((l) => ({
  ...l,
  label: S.value[LABEL[l.key]],
  text: l.status === 'pending' ? S.value.pending : l.text,
})))
// in words: the owner does not read tiers (the number is on the element, and in ?stage-debug's panel)
const recText = computed(() => recommendText(result.value, S.value))
const keysText = computed(() => {
  const s = S.value
  return [`Enter ${s.keyAccept}`, `1 ${s.live}`, ...(result.value?.plates ? [`2 ${s.recorded}`] : []), `3 ${s.light}`, `Esc ${s.keyClose}`].join(' · ')
})

onMounted(() => {
  try { channel = new BroadcastChannel(CHECK_CHANNEL); channel.onmessage = onMessage } catch { channel = null }
  window.addEventListener('keydown', onKey, true)   // capture: before the deck's own keys
  if (props.auto) phase.value = 'ready'
})
onUnmounted(() => {
  window.removeEventListener('keydown', onKey, true)
  if (run) run.aborted = true
  clearTimeout(waitTimer)
  try { channel?.close() } catch { /* closed */ }
})
</script>

<template>
  <Teleport to="body">
    <div v-if="phase !== 'closed'" class="stage-check" role="dialog" :aria-label="S.title" :data-phase="phase">
      <div class="stage-check-panel">
        <h2 class="stage-check-title">{{ S.title }}</h2>
        <p v-if="phase === 'ready'" class="stage-check-note">{{ S.ready }}</p>
        <p v-else-if="phase === 'waiting'" class="stage-check-note">{{ S.waitAudience }}</p>
        <p v-else-if="phase === 'none'" class="stage-check-note">{{ S.noAudience }}</p>
        <ul v-if="phase !== 'ready' && phase !== 'none'" class="stage-check-lines">
          <li v-for="l in shown" :key="l.key" data-check-line :data-key="l.key" :data-status="l.status">
            <span class="mark" aria-hidden="true"></span>
            <span class="label">{{ l.label }}</span>
            <span class="text">{{ l.text }}</span>
          </li>
        </ul>
        <p v-if="phase === 'tone'" class="stage-check-ask" aria-live="assertive">{{ ask }} {{ S.question }}</p>
        <template v-if="phase === 'result' && result">
          <p class="stage-check-rec" :data-recommended="result.recommend" :data-tier="result.tier">{{ recText }}</p>
          <p class="stage-check-keys">{{ keysText }}</p>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style>
/* on body, over the deck and the presenter's view; readable on a projector from the back of a room: the type
   grows with the window (at 1920 wide the lines are about 28 px) */
.stage-check {
  position: fixed; inset: 0; z-index: 2147482000; display: flex; align-items: center; justify-content: center;
  background: rgba(0, 0, 0, 0.55); pointer-events: auto;
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #f2f5f9;
}
.stage-check-panel {
  width: min(1280px, 92vw); max-height: 92vh; overflow: auto; box-sizing: border-box;
  padding: 1.6em 2em 1.4em; border-radius: 10px; font-size: clamp(18px, 1.45vw, 34px);
  background: rgba(8, 11, 16, 0.96); border: 1px solid rgba(255, 255, 255, 0.18);
}
.stage-check-title { margin: 0 0 0.6em; font-size: 1.25em; font-weight: 700; letter-spacing: 0.01em; }
.stage-check-note { margin: 0 0 0.3em; font-size: 0.92em; line-height: 1.4; color: #c9d3de; }
.stage-check-lines { list-style: none; margin: 0; padding: 0; }
.stage-check-lines li {
  display: grid; grid-template-columns: 0.7em 8em 1fr; gap: 0.6em; align-items: baseline;
  padding: 0.42em 0; border-top: 1px solid rgba(255, 255, 255, 0.1); line-height: 1.3;
}
.stage-check-lines .mark { width: 0.66em; height: 0.66em; border-radius: 50%; align-self: start; margin-top: 0.33em; background: #6b7682; box-sizing: border-box; }
.stage-check-lines .label { font-weight: 700; }
.stage-check-lines .text { color: #dfe6ee; overflow-wrap: anywhere; }
.stage-check-lines [data-status='ok'] .mark { background: #4ade80; }
.stage-check-lines [data-status='weak'] .mark { background: #fbbf24; }
.stage-check-lines [data-status='failed'] .mark { background: #f87171; border-radius: 2px; }
.stage-check-lines [data-status='running'] .mark { background: transparent; border: 0.13em solid #7dd3fc; }
.stage-check-ask { margin: 0.7em 0 0; padding: 0.5em 0.66em; border-radius: 6px; font-size: 1.08em; font-weight: 700; background: rgba(125, 211, 252, 0.14); }
.stage-check-rec { margin: 0.75em 0 0.25em; font-size: 1.25em; font-weight: 700; color: #7dd3fc; }
.stage-check-keys { margin: 0; font-size: 0.82em; color: #c9d3de; }
</style>
