// A scene core's life on a slide, without Vue: what <VisualCore> (components/VisualCore.vue) runs, and what the talks'
// wrappers (outreach_talks components/<Name>Scene.vue) each wrote out. Browser-safe; no imports, so Node tests it with
// fake cores and fake checks (test/core-mount.test.mjs).
//
//   mountCore({ id, load, canvas, container, options, needs, live, checks, onFallback })
//     → { preload(), enter(), leave(), hidden(bool), dispose(), scene, failed, loaded }
//
//   load()      → Promise<{ create, defaults }>: the core's create<Name>Scene and its default options (registry.js)
//   options     merged over the defaults; `onLost` is always the mount's own
//   needs       { float: true } when the core needs float render targets (pet-ring)
//   live()      true in the live slide and the presenter view; elsewhere (overview, print) nothing is loaded or made
//   checks      { reducedMotion(), webgl2({ float }) } (browserChecks() in a page)
//   onFallback(reason, error?)   once, when the picture has to stand in: 'reduced-motion', 'no-webgl2',
//               'load' (the module did not load), 'create' (create<Name>Scene threw), 'lost' (the core's onLost)
//
// preload() starts the module's load: the component calls it as it mounts, and Slidev mounts the slides next to the
// current one ahead, so the module is in before its slide is entered (and in while the network still is: a venue PC
// that opened the web deck and then lost the line). A load that fails is the fallback at once. The scene itself is
// made on the first enter() in a live context (it starts paused), then restart() and setPaused(hidden) on that and
// every later entry; leave() pauses it; hidden(true) pauses it while the tab is hidden; dispose() ends it. An entry
// before the module is in (no preload, or a slow line) makes the scene when it comes in, if the slide is still
// active; a dispose before then leaves nothing.
//
//   coreSound(sound, { presenter }) → the `sound` a core is loaded with: the deck's `sound`, and never in the
//               presenter's window (the stage's rule for its own sound: stageAudio, the music). Both windows make
//               the core; each core's kit/sound.js opens its own context, and the presenter's presses would sound it.
//   coreOptions(options, { presenter }) → the deck's options as the core gets them: in the presenter's window without
//               `onHit` and with `sound: false` when it names `sound`, so a deck's `{ sound: true }` or `{ onHit }` does
//               not win over coreSound in the merge ({ ...defaults, ...options })

export const LIVE_CONTEXTS = ['slide', 'presenter']
export const coreSound = (sound, { presenter = false } = {}) => !!sound && !presenter
export function coreOptions(options = {}, { presenter = false } = {}) {
  if (!presenter) return options
  const { onHit, ...rest } = options || {}
  return 'sound' in rest ? { ...rest, sound: false } : rest
}

export function mountCore({ id = 'core', load, canvas, container, options = {}, needs = {}, live = () => true, checks = browserChecks(), onFallback = () => {} } = {}) {
  let scene = null, failed = false, disposed = false, active = false, isHidden = false, loading = null, got = null, checked = false

  function fail(reason, error) {
    if (failed || disposed) return
    failed = true
    const s = scene; scene = null
    try { s?.dispose() } catch {}
    onFallback(reason, error)
  }
  function play() {
    if (!scene) return
    scene.restart()
    scene.setPaused(isHidden)
  }
  function create({ create: make, defaults = {} } = {}) {
    if (typeof make !== 'function') { fail('load', new Error(`${id}: the module gives no create function`)); return }
    let made
    try {
      made = make(canvas, container, { ...defaults, ...options, onLost: () => fail('lost') })
    } catch (e) { fail('create', e); return }
    if (failed || disposed) { try { made?.dispose() } catch {} return }   // lost while it was being made
    scene = made
  }
  function make() {
    try { create(got); play() } catch (e) { fail('create', e) }   // a restart() or setPaused() that throws on the first entry
  }
  function startLoad() {
    if (got || loading || failed || disposed) return
    loading = Promise.resolve()
      .then(load)
      .then((g) => {
        loading = null
        got = g || {}
        if (disposed || failed || !active || !checked || scene) return   // not entered (yet), left, or ended: made on an entry
        make()
      }, (e) => { loading = null; fail('load', e) })
  }

  return {
    preload() {
      if (disposed || failed || !live()) return
      startLoad()
    },
    enter() {
      if (disposed || failed) return
      active = true
      if (!live()) return
      if (scene) { play(); return }
      if (!checked) {
        if (checks.reducedMotion()) { fail('reduced-motion'); return }
        if (!checks.webgl2({ float: !!needs.float })) { fail('no-webgl2'); return }
        checked = true
      }
      if (got) make(); else startLoad()
    },
    leave() {
      active = false
      scene?.setPaused(true)
    },
    hidden(h) {
      isHidden = !!h
      scene?.setPaused(isHidden || !active)
    },
    dispose() {
      if (disposed) return
      disposed = true; active = false
      const s = scene; scene = null
      try { s?.dispose() } catch {}
    },
    get scene() { return scene },
    get failed() { return failed },
    get loading() { return loading },
    get loaded() { return !!got },
  }
}

// The page's own checks: prefers-reduced-motion, and a WebGL2 context (with float or half-float colour targets when
// the core needs them, as pet-ring does). The test context is let go at once.
export function browserChecks(win = globalThis) {
  return {
    reducedMotion: () => { try { return !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches } catch { return false } },
    webgl2: ({ float = false } = {}) => {
      try {
        const gl = win.document.createElement('canvas').getContext('webgl2')
        const ok = !!gl && (!float || gl.getExtension('EXT_color_buffer_float') !== null || gl.getExtension('EXT_color_buffer_half_float') !== null)
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
        return ok
      } catch { return false }
    },
  }
}

// A public path ("/figures/x.jpg") under the deck's base URL, as the talks' kit/asset.js does: Vite rewrites `src` in
// a slide's markup, not in a prop, and on GitHub Pages a deck lives under /<repo>/<talk>/. Anything else as it is.
export function assetPath(p, baseUrl = '/') {
  if (!p || !p.startsWith('/') || p.startsWith('//')) return p
  const base = (baseUrl || '/').replace(/\/$/, '')
  return base && p.startsWith(base + '/') ? p : base + p
}
