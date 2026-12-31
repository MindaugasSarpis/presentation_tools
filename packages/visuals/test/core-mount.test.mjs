// <VisualCore> (components/VisualCore.vue): the scene cores' lifecycle on a slide (lib/core/mount.js) with fake
// create<Name>Scene modules and fake checks, the registry of lazy loaders and the wrappers' extras
// (lib/core/registry.js), and the component's source. No browser, no GPU.
import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT, loadVisuals } from '../lib/manifest.mjs'
import { mountCore, browserChecks, assetPath, coreSound, coreOptions, LIVE_CONTEXTS } from '../lib/core/mount.js'

const url = (p) => pathToFileURL(join(ROOT, p)).href
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } })
const { coreOf, CORE_IDS, LOADERS, ENTRIES } = await import('../lib/core/registry.js')

const flush = () => new Promise((r) => setImmediate(r))
const OK = { reducedMotion: () => false, webgl2: () => true }

// a fake core: create<Name>Scene as the cores have it (starts paused), each call logged
function fakeCore({ throws = false, loseOnCreate = false } = {}) {
  const made = []
  const create = (canvas, container, opts) => {
    if (throws) throw new Error('no WebGL2')
    if (loseOnCreate) opts.onLost()
    const s = {
      opts, paused: true, restarts: 0, disposed: 0, log: [],
      setPaused(p) { this.paused = p; this.log.push(p ? 'pause' : 'play') },
      restart() { this.restarts++; this.log.push('restart') },
      dispose() { this.disposed++ },
    }
    made.push(s)
    return s
  }
  return { made, create }
}
function mount(core, over = {}) {
  const falls = []
  let loads = 0
  const m = mountCore({ id: 'fake', load: async () => { loads++; return { create: core.create, defaults: { sound: true, a: 1 } } }, canvas: {}, container: {}, checks: OK, onFallback: (r, e) => falls.push(r), ...over })
  return { m, falls, loads: () => loads }
}

test('mountCore: made once on the first entry, started paused then playing, restarted on every entry, paused on leave and on a hidden tab, disposed once', async () => {
  const core = fakeCore(), { m, falls, loads } = mount(core, { options: { a: 2, onLost: 'not mine' } })
  assert.equal(core.made.length, 0, 'nothing before the slide is entered')
  m.enter(); await flush()
  assert.equal(core.made.length, 1)
  const s = core.made[0]
  assert.deepEqual(s.log, ['restart', 'play'], 'made paused, then restarted and unpaused')
  assert.equal(s.opts.a, 2, 'the deck\'s options over the defaults'); assert.equal(s.opts.sound, true)
  assert.equal(typeof s.opts.onLost, 'function', 'onLost stays the mount\'s')
  m.hidden(true); assert.equal(s.paused, true, 'a hidden tab pauses it')
  m.hidden(false); assert.equal(s.paused, false)
  m.leave(); assert.equal(s.paused, true, 'left: paused')
  m.hidden(false); assert.equal(s.paused, true, 'a visible tab does not unpause a slide that is not active')
  m.enter(); m.enter(); await flush()
  assert.equal(core.made.length, 1, 'made once'); assert.equal(loads(), 1, 'loaded once')
  assert.equal(s.restarts, 3, 'restarted on every entry')
  m.hidden(true); m.leave(); m.enter()
  assert.equal(s.paused, true, 'entered while the tab is hidden: it stays paused')
  m.dispose(); m.dispose()
  assert.equal(s.disposed, 1, 'disposed once'); assert.equal(m.scene, null)
  m.enter(); await flush(); assert.equal(core.made.length, 1, 'nothing after dispose')
  assert.deepEqual(falls, [])
})

test('mountCore: the fallback when create throws, on onLost (also during create), without WebGL2 or float targets, under reduced motion, and when the module does not load', async () => {
  let x = mount(fakeCore({ throws: true })); x.m.enter(); await flush()
  assert.deepEqual(x.falls, ['create']); assert.equal(x.m.failed, true); assert.equal(x.m.scene, null)
  const core = fakeCore(); x = mount(core); x.m.enter(); await flush()
  core.made[0].opts.onLost(); core.made[0].opts.onLost()
  assert.deepEqual(x.falls, ['lost'], 'once'); assert.equal(core.made[0].disposed, 1, 'the lost scene is disposed')
  x.m.enter(); await flush(); assert.equal(core.made.length, 1, 'a failed mount makes nothing again')
  const early = fakeCore({ loseOnCreate: true }); x = mount(early); x.m.enter(); await flush()
  assert.deepEqual(x.falls, ['lost']); assert.equal(early.made[0].disposed, 1); assert.equal(x.m.scene, null, 'lost while being made: not kept')
  let asked = null
  x = mount(fakeCore(), { checks: { reducedMotion: () => false, webgl2: (o) => { asked = o; return false } }, needs: { float: true } })
  x.m.enter(); await flush()
  assert.deepEqual(x.falls, ['no-webgl2']); assert.deepEqual(asked, { float: true }, 'a core that needs float targets asks for them'); assert.equal(x.loads(), 0, 'not loaded')
  x = mount(fakeCore(), { checks: { reducedMotion: () => true, webgl2: () => true } }); x.m.enter(); await flush()
  assert.deepEqual(x.falls, ['reduced-motion']); assert.equal(x.loads(), 0)
  const falls = []
  const m = mountCore({ load: () => Promise.reject(new Error('404')), checks: OK, onFallback: (r) => falls.push(r) }); m.enter(); await flush()
  assert.deepEqual(falls, ['load'])
  const bad = []
  mountCore({ load: async () => ({}), checks: OK, onFallback: (r) => bad.push(r) }).enter(); await flush()
  assert.deepEqual(bad, ['load'], 'a module without its create function')
})

test('mountCore: off the live contexts nothing is loaded or made', async () => {
  const core = fakeCore(), { m, falls, loads } = mount(core, { live: () => false })
  m.preload(); m.enter(); m.hidden(false); m.enter(); await flush()
  assert.equal(loads(), 0); assert.equal(core.made.length, 0); assert.deepEqual(falls, [], 'the component shows the picture off the live views')
  assert.deepEqual(LIVE_CONTEXTS, ['slide', 'presenter'])
})

test('mountCore: preload() loads the module as the component mounts; the scene is made on the first live entry with no wait; a failed preload is the fallback; a dispose before it lands leaves nothing', async () => {
  const core = fakeCore(), { m, falls, loads } = mount(core)
  m.preload(); m.preload(); await flush()
  assert.equal(loads(), 1, 'loaded once, before any entry'); assert.equal(m.loaded, true)
  assert.equal(core.made.length, 0, 'not made before the slide is entered')
  m.enter()
  assert.equal(core.made.length, 1, 'made on the entry itself, not after another fetch')
  assert.deepEqual(core.made[0].log, ['restart', 'play'])
  m.leave(); m.enter(); assert.equal(loads(), 1); assert.equal(core.made.length, 1); assert.equal(core.made[0].restarts, 2)
  assert.deepEqual(falls, [])
  // the line drops after the page loaded: the module came in with the preload, so the entry still runs the scene
  let online = true
  const later = fakeCore()
  const net = mountCore({ load: async () => { if (!online) throw new Error('offline'); return { create: later.create } }, checks: OK })
  net.preload(); await flush(); online = false
  net.enter(); assert.equal(later.made.length, 1); assert.equal(net.failed, false)
  // a preload that fails: the fallback at once, and no entry makes anything
  const lost = []
  const bad = mountCore({ load: () => Promise.reject(new Error('offline')), checks: OK, onFallback: (r) => lost.push(r) })
  bad.preload(); await flush()
  assert.deepEqual(lost, ['load']); assert.equal(bad.failed, true)
  bad.enter(); await flush(); assert.deepEqual(lost, ['load'])
  // disposed before the preload lands: nothing made, nothing running
  let release
  const gone = fakeCore()
  const d = mountCore({ load: () => new Promise((r) => { release = () => r({ create: gone.create }) }), checks: OK })
  d.preload(); await flush(); d.dispose(); release(); await flush(); d.enter(); await flush()
  assert.equal(gone.made.length, 0)
  // entered while the preload is still out: made when it lands, playing
  const slow = fakeCore()
  const e = mountCore({ load: () => new Promise((r) => { release = () => r({ create: slow.create }) }), checks: OK })
  e.preload(); await flush(); e.enter(); assert.equal(slow.made.length, 0); release(); await flush()
  assert.equal(slow.made.length, 1); assert.equal(slow.made[0].paused, false)
  // under reduced motion the preload still only loads; the entry gives the picture
  const rm = [], quiet = fakeCore()
  const r = mountCore({ load: async () => ({ create: quiet.create }), checks: { reducedMotion: () => true, webgl2: () => true }, onFallback: (x) => rm.push(x) })
  r.preload(); await flush(); r.enter(); assert.deepEqual(rm, ['reduced-motion']); assert.equal(quiet.made.length, 0)
})

test('mountCore: a load that comes in after the slide was left, or after dispose, leaves no running scene', async () => {
  let release
  const core = fakeCore()
  const gate = () => new Promise((r) => { release = () => r({ create: core.create }) })
  let m = mountCore({ load: gate, checks: OK }); m.enter(); m.leave(); await flush(); release(); await flush()
  assert.equal(core.made.length, 0, 'left before it loaded: not made')
  m.enter(); await flush(); release(); await flush()
  assert.equal(core.made.length, 1, 'made on the next entry'); assert.equal(core.made[0].paused, false)
  const late = fakeCore()
  m = mountCore({ load: () => new Promise((r) => { release = () => r({ create: late.create }) }), checks: OK }); m.enter(); await flush(); m.dispose(); release(); await flush()
  assert.equal(late.made.length, 0, 'disposed before it loaded: never made')
  // entered, left and entered again while it loads: one load, made once, playing
  const twice = fakeCore(); let n = 0
  m = mountCore({ load: () => { n++; return new Promise((r) => { release = () => r({ create: twice.create }) }) }, checks: OK })
  m.enter(); m.leave(); m.enter(); await flush(); release(); await flush()
  assert.equal(n, 1); assert.equal(twice.made.length, 1); assert.equal(twice.made[0].paused, false)
})

test('browserChecks and assetPath: the wrappers\' WebGL2 and float-target check, reduced motion, the deck\'s base URL', () => {
  const ctx = (ext) => { let lost = 0; return { lost: () => lost, gl: { getExtension: (n) => (n === 'WEBGL_lose_context' ? { loseContext: () => { lost++ } } : ext.includes(n) ? {} : null) } } }
  const win = (gl, reduce = false) => ({ matchMedia: () => ({ matches: reduce }), document: { createElement: () => ({ getContext: () => gl }) } })
  const c = ctx([])
  assert.equal(browserChecks(win(c.gl)).webgl2(), true)
  assert.equal(browserChecks(win(c.gl)).webgl2({ float: true }), false, 'no float targets')
  assert.ok(c.lost() >= 2, 'the test context is let go')
  assert.equal(browserChecks(win(ctx(['EXT_color_buffer_half_float']).gl)).webgl2({ float: true }), true)
  assert.equal(browserChecks(win(null)).webgl2(), false, 'no WebGL2')
  assert.equal(browserChecks(win(null, true)).reducedMotion(), true)
  assert.equal(browserChecks({ document: { createElement: () => { throw new Error('x') } } }).webgl2(), false)
  assert.equal(assetPath('/figures/a.jpg', '/'), '/figures/a.jpg')
  assert.equal(assetPath('/figures/a.jpg', '/talks/x/'), '/talks/x/figures/a.jpg')
  assert.equal(assetPath('/talks/x/figures/a.jpg', '/talks/x/'), '/talks/x/figures/a.jpg', 'already under the base')
  assert.equal(assetPath('https://e.org/a.jpg', '/talks/x/'), 'https://e.org/a.jpg')
  assert.equal(assetPath('//cdn/a.jpg', '/talks/x/'), '//cdn/a.jpg')
  assert.equal(assetPath('', '/x/'), '')
})

test('the registry: every core in CORES has a loader whose path exists, its entry is CORES\' and its module\'s, and an unknown id names the cores', async () => {
  const index = readFileSync(join(ROOT, 'index.js'), 'utf8')
  const cores = loadVisuals(ROOT, { kind: 'core' })
  const fromIndex = Object.fromEntries([...index.matchAll(/'?([a-z-]+)'?: \{ version: '[^']+', entry: '([^']+)', module: /g)].map((m) => [m[1], m[2]]))
  assert.deepEqual(CORE_IDS, Object.keys(fromIndex), 'the ids of CORES, in its order')
  assert.deepEqual(CORE_IDS, cores.map((v) => v.id))
  const src = readFileSync(join(ROOT, 'lib/core/registry.js'), 'utf8')
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  for (const v of cores) {
    assert.equal(ENTRIES[v.id], fromIndex[v.id], `${v.id}: CORES' entry`)
    assert.equal(ENTRIES[v.id], v.entry, `${v.id}: visual.json's entry`)
    assert.equal(typeof LOADERS[v.id], 'function', v.id)
    // one static import per core, so Vite splits each into its own chunk
    const m = src.match(new RegExp(`'?${v.id}'?: \\(\\) => import\\('\\.\\./\\.\\./([^']+)'\\)`))
    assert.ok(m, `${v.id}: a static import() in registry.js`)
    assert.ok(existsSync(join(ROOT, m[1])), `${v.id}: ${m[1]} exists`)
    assert.equal(`./${m[1]}`, pkg.exports[`./${v.id}`], `${v.id}: the module the package exports`)
    const c = coreOf(v.id)
    assert.equal(c.entry, v.entry)
    const { create } = await c.load()
    assert.equal(typeof create, 'function'); assert.equal(create.name, v.entry)
  }
  assert.throws(() => coreOf('pet'), (e) => e.message === `<VisualCore>: no scene core 'pet' (the cores: ${CORE_IDS.join(', ')})`)
  assert.doesNotMatch(src, /from '\.\.\/\.\.\/index\.js'|^import .*\.\.\/\.\.\/(?!kit)/m, 'no static import of a core or of index.js')
})

test('the registry: the wrappers\' extras (pet-ring\'s tick and float targets, timepix\'s veil, the cores that take sound)', async () => {
  const takes = ['timepix', 'touch', 'trigger', 'web']
  for (const id of CORE_IDS) {
    const c = coreOf(id)
    assert.equal(c.float, id === 'pet-ring', `${id}: float`)
    assert.equal(c.veil, id === 'timepix', `${id}: veil`)
    assert.equal(c.sound, takes.includes(id) || id === 'pet-ring', `${id}: sound`)
    const on = (await c.load({ sound: true })).defaults, off = (await c.load({ sound: false })).defaults
    if (takes.includes(id)) { assert.deepEqual(on, { sound: true }); assert.deepEqual(off, { sound: false }) }
    else if (id === 'pet-ring') { assert.equal(typeof on.onHit, 'function'); assert.deepEqual(off, {}) }
    else { assert.deepEqual(on, {}); assert.deepEqual(off, {}) }
    // each core's header names the options given to it
    const head = readFileSync(join(ROOT, id, `${id}.js`), 'utf8')
    for (const k of Object.keys(on)) assert.match(head, new RegExp(`\\{[^}]*\\b${k}\\b[^}]*\\} = \\{\\}\\)`), `${id} takes ${k}`)
  }
})

test('VisualCore.vue: its props, the live contexts as AtClipEnd has them, the mount, the data-scene root, and it compiles', async () => {
  const src = readFileSync(join(ROOT, 'components/VisualCore.vue'), 'utf8')
  assert.match(src, /id: \{ type: String, required: true \}/)
  assert.match(src, /fallback: \{ type: String, default: '' \}/)
  assert.match(src, /options: \{ type: Object, default: \(\) => \(\{\}\) \}/)
  assert.match(src, /sound: \{ type: Boolean, default: true \}/)
  assert.match(src, /dim: \{ type: Number, default: 0\.55 \}/)
  assert.match(src, /LIVE_CONTEXTS\.includes\(\$renderContext\?\.value\) && !isPrintMode\?\.value/)
  assert.match(src, /const showFallback = computed\(\(\) => failed\.value \|\| !live\.value\)/)
  assert.match(src, /mountCore\(\{/)
  assert.match(src, /\n  m\.preload\(\)/, 'the module loads as the component mounts')
  assert.ok(src.indexOf('m.preload()') < src.indexOf('watch([active, live]'), 'before the first entry')
  assert.match(src, /load: \(\) => core\.load\(\{ sound: coreSound\(props\.sound, \{ presenter: isPresenter\?\.value \}\) \}\)/, 'silent in the presenter\'s window')
  assert.match(src, /const \{ isPrintMode, isPresenter \} = useNav\(\)/)
  assert.match(src, /options: coreOptions\(\{ \.\.\.\(core\.veil \? \{ veil: veil\.value \} : \{\}\), \.\.\.props\.options \}, \{ presenter: isPresenter\?\.value \}\)/)
  assert.match(src, /needs: \{ float: core\.float \}/)
  assert.match(src, /watch\(\[active, live\], \(\[on, isLive\]\) => \(on && isLive \? m\.enter\(\) : m\.leave\(\)\), \{ immediate: true \}\)/)
  assert.match(src, /addEventListener\('visibilitychange', onVisibility\)/)
  assert.match(src, /removeEventListener\('visibilitychange', onVisibility\)/)
  assert.match(src, /m\?\.dispose\(\)/)
  assert.match(src, /assetPath\(props\.fallback, import\.meta\.env\.BASE_URL\)/)
  assert.match(src, /<div ref="root" class="vc-root" data-full-bleed :data-scene="id">/)
  assert.match(src, /<canvas v-show="!showFallback"/)
  assert.match(src, /<img v-if="showFallback && fallback" class="vc-fallback" :src="src" :style="\{ opacity: dim \}"/)
  assert.match(src, /defineExpose\(\{ restart, get scene\(\)/)
  assert.ok(!/import\(['"]\.\.\/[a-z-]+\/[a-z-]+\.js['"]\)/.test(src), 'the loaders are the registry\'s')
  const { parse, compileScript, compileTemplate } = await import('vue/compiler-sfc')
  const { descriptor, errors } = parse(src, { filename: 'VisualCore.vue' })
  assert.deepEqual(errors, [])
  const script = compileScript(descriptor, { id: 'vc', inlineTemplate: true })
  assert.match(script.content, /props: \{/)
  assert.deepEqual(compileTemplate({ source: descriptor.template.content, filename: 'VisualCore.vue', id: 'vc' }).errors, [])
})

test('VisualCore in the presenter\'s window: every core that sounds is loaded silent there, as the stage\'s own sound', async () => {
  assert.equal(coreSound(true), true, 'the audience\'s window: the deck\'s sound')
  assert.equal(coreSound(true, { presenter: false }), true)
  assert.equal(coreSound(false, { presenter: false }), false, 'sound: false is silent everywhere')
  assert.equal(coreSound(true, { presenter: true }), false, 'the presenter\'s window: silent')
  assert.equal(coreSound(false, { presenter: true }), false)
  // what the component then loads: the cores that take `sound` get false, pet-ring no tick (onHit)
  for (const id of CORE_IDS) {
    const c = coreOf(id)
    if (!c.sound) continue
    const presenter = (await c.load({ sound: coreSound(true, { presenter: true }) })).defaults
    const audience = (await c.load({ sound: coreSound(true, { presenter: false }) })).defaults
    if (id === 'pet-ring') { assert.deepEqual(presenter, {}, 'pet-ring: no onHit'); assert.equal(typeof audience.onHit, 'function') }
    else { assert.deepEqual(presenter, { sound: false }, id); assert.deepEqual(audience, { sound: true }, id) }
  }
})

test('VisualCore in the presenter\'s window: a deck\'s own `sound: true` or `onHit` in options does not win over the silence', async () => {
  const hit = () => {}
  assert.deepEqual(coreOptions({ sound: true, a: 1 }, { presenter: false }), { sound: true, a: 1 }, 'the audience\'s window: as given')
  assert.deepEqual(coreOptions({ sound: true, a: 1 }, { presenter: true }), { sound: false, a: 1 })
  assert.deepEqual(coreOptions({ onHit: hit, veil: 'v' }, { presenter: true }), { veil: 'v' }, 'no onHit, and no sound key added')
  assert.deepEqual(coreOptions(undefined, { presenter: true }), {})
  // through the mount's merge ({ ...defaults, ...options }): the core is made silent
  for (const [defaults, options] of [[{ sound: false }, { sound: true }], [{}, { onHit: hit }]]) {
    const core = fakeCore()
    const m = mountCore({ id: 'fake', load: async () => ({ create: core.create, defaults }), canvas: {}, container: {}, checks: OK, options: coreOptions(options, { presenter: true }) })
    m.preload(); await flush(); m.enter(); await flush()
    const opts = core.made[0].opts
    assert.notEqual(opts.sound, true); assert.equal(opts.onHit, undefined)
    m.dispose()
  }
})
