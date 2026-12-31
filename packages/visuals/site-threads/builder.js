// site-threads: a store of data and the sites it goes out to. A ball of grains gathers (the store); then every site
// lights as a small cloud at the end of a bowed thread from the store, grains running out along the threads; then one
// thread, to the site a deck marks, turns to the `hot` colour, its site with it.
//
// Lifted 2026-12-31 from outreach_talks talks/2026_00_00_MasterTalk/setup/route.js @ d98d0a0 (`grid`: the data centre
// and the computing grid, 42 sites, one thread lit to Vilnius). The shader is the talk's. Changed: the type's name
// (the stage has a `grid` of its own), the marked site's place and its name are the deck's (`mark`, the talk's
// `vilnius`), the sites may be given as places (400 at most), `api.busy`, every random number from the object's
// `seed`, the grain counts held to the stage's budget (none said: 300 000), anchors by the object's name, pins.
//
//   { type: site-threads, name, pos, store?: 2.6 (the ball's radius), storeGrains?: 7000,
//     sites?: 42 | [[x, y, z], …] (a count: spread round the store on a flattened sphere; or their places),
//     radius?: 24 and flat?: 0.32 (the spread's size, and its height as a share of it),
//     mark?: { at: [x, y, z], name?: 'mark' } (the one site whose thread lights at step 3; none: step 3 is step 2),
//     thread?: 160 and cloud?: 120 (grains a thread and a site), color?, hot?, size?: 1, seed?: 42 }
// Steps on the object's `name`: 0 hidden; 1 the store gathers; 2 the sites and their threads light, a site after
// another over 1.5 s; 3 the marked thread and its site turn hot.
// Anchors: `<name>-store`, and `<name>-<mark.name>` (a pose's `at`); pins `store`, `<mark.name>` and `site-<k>` for
// <VisualPin of="<name>" anchor="…">.
import { Group, Color, Vector3 } from 'three'
import { stepper } from 'slidev-addon-stage'
import meta from './visual.json'
import { material, PLACE } from '../lib/grains.js'
import { withDefaults, sane } from '../lib/defaults.js'
import { pinEvents } from '../lib/pins.js'
import { seeded, at3, points, geometry, budgetOf } from '../lib/form.js'

export const VERSION = meta.version
// the marked site is a deck's own (visual.json's is the preview's example)
const { type: _type, mark: _mark, ...DEFAULTS } = meta.object

const VERT = PLACE + /* glsl */ `
attribute float aSeed, aKind, aSite, aU;
attribute vec3 aEnd, aBow;
uniform float uStoreT, uSitesT, uMarkT, uHideT, uSize;
uniform vec3 uColor, uHot;
void main() {
  float fade = uHideT > 1e8 ? 1.0 : 1.0 - smoothstep(0.0, 1.2, uTime - uHideT);
  vec3 p = position, col = uColor; float a = 0.0, size = uSize;
  bool mark = aSite < 0.5;
  if (aKind < 0.5) {            // the store: grains gathering from far out into a ball
    float g = ease((uTime - uStoreT - aSeed * 1.2) / 2.4);
    p = mix(position * 6.0, position, g);
    a = 0.55 * g * (0.5 + 0.5 * hash(aSeed * 7.0));
    col = mix(uColor, uHot, 0.35);
  } else if (aKind < 1.5) {     // a site: a small cloud at the thread's end
    float on = smoothstep(0.0, 1.0, uTime - uSitesT - aU * 1.5);
    p = aEnd + position;
    a = 0.6 * on;
    if (mark) { float w = smoothstep(0.0, 1.0, uTime - uMarkT - 2.2); col = mix(uColor, uHot, w); a *= 1.0 + 0.8 * w; size *= 1.0 + 0.6 * w; }
  } else {                      // a thread: grains running out from the store to its site, bowed
    float grow = smoothstep(0.0, 1.5, uTime - uSitesT);
    float u = fract(aU + uTime * 0.12);
    vec3 q = mix(mix(vec3(0.0), aBow, u), mix(aBow, aEnd, u), u);
    p = q + position * 0.6;
    a = 0.3 * grow * step(u, grow) * (0.5 + 0.5 * hash(aSeed * 3.0));
    if (mark) { float w = smoothstep(0.0, 1.0, uTime - uMarkT); col = mix(uColor, uHot, w); a *= 1.0 + 1.5 * w; }
  }
  place(p, size, a * fade, col, aSeed);
}`

// The object's fields made whole, and where every site stands (tests read it too). The marked site, when there is
// one, is site 0 (the shader's). budget: the grains the stage allows a form at this tier; over it, the store's, the
// clouds' and the threads' grains are thinned by one share (none said: 300 000); every site keeps a grain of each,
// and where the budget is under that the store goes first, then the last sites.
export const MAX_SITES = 400   // the most sites drawn, the marked one among them
export function plan(o = {}, budget) {
  const name = o.name || 'site-threads'
  budget = budgetOf(budget)
  o = withDefaults(DEFAULTS, o)
  const R = sane(o.radius, 24), flat = sane(o.flat, 0.32), seed = sane(o.seed, 42)
  const mark = o.mark && Array.isArray(o.mark.at) ? { at: at3(o.mark.at), name: /^[A-Za-z][\w-]*$/.test(o.mark.name || '') ? o.mark.name : 'mark' } : null
  // the mark's name is an anchor and a pin beside the unit's own
  if (mark && (mark.name === 'store' || /^site-\d+$/.test(mark.name))) throw new Error(`site-threads "${name}": mark.name "${mark.name}" is one of the unit's own pins (store, site-<k>): give the marked site another name`)
  const { random } = seeded(seed)
  let ends = []
  if (Array.isArray(o.sites)) for (const p of o.sites.slice(0, MAX_SITES - (mark ? 1 : 0))) ends.push(at3(p))
  else {
    // a Fibonacci spiral on a sphere, flattened, each site at its own distance (0.7 to 1.15 of the radius)
    const N = Math.min(MAX_SITES, Math.max(1, Math.round(sane(o.sites, 42))))
    for (let i = mark ? 1 : 0; i < N; i++) {
      const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), th = i * 2.39996, k = R * (0.7 + 0.45 * random())
      ends.push([Math.cos(th) * r * k, y * k * flat, Math.sin(th) * r * k])
    }
  }
  if (mark) ends.unshift(mark.at)
  let store = Math.max(0, Math.round(sane(o.storeGrains, 7000))), cloud = Math.max(1, Math.round(sane(o.cloud, 120))), thread = Math.max(1, Math.round(sane(o.thread, 160)))
  const want = store + ends.length * (cloud + thread)
  if (want > budget) {
    const k = budget / want; store = Math.floor(store * k); cloud = Math.max(1, Math.floor(cloud * k)); thread = Math.max(1, Math.floor(thread * k))
    if (ends.length * (cloud + thread) > budget) ends = ends.slice(0, Math.max(1, Math.floor(budget / (cloud + thread))))   // a grain of each a site is too many: the last sites go
    store = Math.min(store, Math.max(0, budget - ends.length * (cloud + thread)))
  }
  return {
    ends, mark, R, seed, storeR: sane(o.store, 2.6), store, cloud, thread,
    color: o.color || '#9cc4ff', hot: o.hot || '#ffffff', size: Math.max(0, sane(o.size, 1)), total: store + ends.length * (cloud + thread),
  }
}

function build(o = {}, ctx = {}) {
  const name = o.name || meta.name
  const P = plan({ ...o, name }, ctx.budget)
  const g = new Group(); g.position.set(...at3(o.pos))
  const N = P.ends.length, n = P.total
  const { random, gauss } = seeded(P.seed + 1)
  const pos = new Float32Array(n * 3), end = new Float32Array(n * 3), bow = new Float32Array(n * 3)
  const sd = new Float32Array(n), kind = new Float32Array(n), site = new Float32Array(n), uu = new Float32Array(n)
  let m = 0
  for (let i = 0; i < P.store; i++, m++) {
    const d = new Vector3(gauss(), gauss(), gauss()).normalize().multiplyScalar(P.storeR * Math.cbrt(random()))
    pos.set([d.x, d.y, d.z], m * 3); sd[m] = random(); kind[m] = 0; site[m] = 99
  }
  for (let s = 0; s < N; s++) {
    // the marked site is the shader's site 0; with none marked, no site is 0
    const e = P.ends[s], id = P.mark ? s : s + 1
    const b = [e[0] * 0.5 + gauss() * P.R * 0.08, e[1] * 0.5 + P.R * 0.1, e[2] * 0.5 + gauss() * P.R * 0.08]
    const order = random()
    for (let i = 0; i < P.cloud; i++, m++) {
      pos.set([gauss() * 0.35, gauss() * 0.35, gauss() * 0.35], m * 3); end.set(e, m * 3); sd[m] = random(); kind[m] = 1; site[m] = id; uu[m] = order
    }
    for (let i = 0; i < P.thread; i++, m++) {
      pos.set([gauss() * 0.08, gauss() * 0.08, gauss() * 0.08], m * 3); end.set(e, m * 3); bow.set(b, m * 3)
      sd[m] = random(); kind[m] = 2; site[m] = id; uu[m] = i / P.thread
    }
  }
  const mat = material(VERT, {
    uStoreT: { value: 1e9 }, uSitesT: { value: 1e9 }, uMarkT: { value: 1e9 }, uHideT: { value: 1e9 }, uSize: { value: P.size },
    uColor: { value: new Color(P.color) }, uHot: { value: new Color(P.hot) },
  })
  const u = mat.uniforms
  const form = points(geometry(n, { position: pos, aEnd: [end, 3], aBow: [bow, 3], aSeed: [sd, 1], aKind: [kind, 1], aSite: [site, 1], aU: [uu, 1] }), mat)
  g.add(form)
  const s = stepper(name)
  let now = 0
  const apply = () => {
    const k = s.step, jump = Math.abs(k - s.prev) > 1
    const at = Number.isFinite(s.at) ? s.at : now   // a scheduled step says when it was due
    const set = (key, on) => { u[key].value = on ? (u[key].value < 1e8 ? u[key].value : jump ? at - 100 : at) : 1e9 }
    if (k <= 0) { if (u.uHideT.value > 1e8) u.uHideT.value = at; return }
    u.uHideT.value = 1e9
    set('uStoreT', k >= 1); set('uSitesT', k >= 2); set('uMarkT', k >= 3 && !!P.mark)
  }
  const named = [['store', new Vector3(0, 0, 0)], ...(P.mark ? [[P.mark.name, new Vector3(...P.mark.at)]] : [])]
  const shown = () => u.uStoreT.value < 1e8
  pinEvents(form, g, name, [...named, ...P.ends.map((e, k) => [`site-${k}`, new Vector3(...e)])], shown)
  return {
    group: g, labels: [], frameScale: u.uPixelRatio,
    anchors: new Map(named.map(([id, p]) => [`${name}-${id}`, p.clone()])),
    // busy: the store gathering (3.6 s), the sites and threads lighting (2.5 s), the marked thread and then its site
    // turning hot (3.2 s), the form going (1.3 s)
    api: { busy: () => shown() && (now - u.uStoreT.value < 3.6 || (u.uSitesT.value < 1e8 && now - u.uSitesT.value < 2.5) || (u.uMarkT.value < 1e8 && now - u.uMarkT.value < 3.2) || (u.uHideT.value < 1e8 && now - u.uHideT.value < 1.3)) },
    update(t) {
      now = t; u.uTime.value = t
      if (s.fresh) { s.fresh = false; apply() }
      // gone: the clocks are cleared, so the next showing gathers again
      if (s.step <= 0 && u.uHideT.value < 1e8 && t - u.uHideT.value > 1.3) { u.uStoreT.value = 1e9; u.uSitesT.value = 1e9; u.uMarkT.value = 1e9; u.uHideT.value = 1e9 }
    },
    dispose() { s.off() },
  }
}

export function install(registerBuilder) {
  registerBuilder('site-threads', build, { fields: ['pos', 'name'] })
}
export { build }
