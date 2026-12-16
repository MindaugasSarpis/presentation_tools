// The talk stage's target for a scene spec (design §5): a compiled scene.json → a stage builder.
//
//   specUnit(scene, { looks }?) → { install(registerBuilder), VERSION, layout(object), build(object, ctx) }
//
// One builder under scene.type, fields ['pos', 'name']. At build it works the scene out for the object (scene.js:
// the object's fields over the spec's params, made sane), draws every part's grains thinned for ctx.budget, and
// makes one Points per look in use with a vertex shader written for the motions and the show the scene uses. Each
// frame: the step machine (steps.js) fades the parts, plays a timeline (api.busy while it runs) and swings the
// form; it warms hidden for its first three frames; it sends pins for the anchors (lib/pins.js) as `<name>`.
// A scene with a `sequence` (sequence.js: a form that forms, lights in order and turns, on a sphere frame) is built
// by stage-forming.js instead. A unit's builder.js is then:
//   import scene from './scene.json'
//   import { specUnit } from '../lib/engine/stage.js'
//   export const { install, VERSION, layout } = specUnit(scene)
import { Group, Points, BufferGeometry, BufferAttribute, Vector3, Vector4 } from 'three'
import { stepper } from 'slidev-addon-stage'
import { pinEvents } from '../pins.js'
import { sane } from '../defaults.js'
import { resolve, grainsOf, TIER_BUDGETS } from './scene.js'
import { machine } from './steps.js'
import { concat, MOTION } from './grainset.js'
import { LOOKS } from './looks.js'
import { buildForming } from './stage-forming.js'

const HIDE = 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return;'

// The vertex shader of one look's Points: { orbit: slots in use, centred: an orbit off the origin, perPart }.
export function vertexShader(look, { orbit = 0, centred = false, perPart = 0 } = {}) {
  const head = ['attribute vec3 aCol;', 'attribute float aSeed, aSize, aAlpha;']
  if (orbit) head.push('attribute float aMotion, aSlot;', 'attribute vec4 aM;', `uniform vec4 uOrbA[${orbit}], uOrbB[${orbit}];   // radius, y, speed, -; centre x, z, flicker base, gain`)
  if (perPart) head.push('attribute float aPart;', `uniform float uLevel[${perPart}];`)
  else head.push('uniform float uShow;')
  const body = []
  if (perPart) body.push('  float sh = uLevel[int(aPart + 0.5)];', `  if (sh <= 0.002) { ${HIDE} }`)
  else body.push(`  if (uShow <= 0.002) { ${HIDE} }`)
  body.push('  vec3 p; float a;')
  if (!orbit) body.push('  p = position; a = aAlpha;')
  else {
    body.push('  if (aMotion < 0.5) { p = position; a = aAlpha; }', '  else {',
      '    int k = int(aSlot + 0.5); vec4 o = uOrbA[k], q = uOrbB[k];',
      '    float ang = aM.x + aM.w * o.z * uTime, r = o.x + aM.y;',
      centred ? '    p = vec3(q.x + r * cos(ang), o.y + aM.z, q.y - r * sin(ang));' : '    p = vec3(r * cos(ang), o.y + aM.z, -r * sin(ang));',
      '    a = aAlpha * (q.z + q.w * fract(sin(aSeed * 91.7) * 43758.5));', '  }')
  }
  body.push(`  place(p, aSize, a * ${perPart ? 'sh' : 'uShow'}, aCol, aSeed);`)
  return `${head.join('\n')}\n${look.header}\nvoid main() {\n${body.join('\n')}\n}`
}

export function specUnit(scene, { looks = LOOKS } = {}) {
  const VERSION = scene.version
  const layout = (o = {}) => {
    const R = resolve(scene, o)
    return { params: R.params, vars: R.vars, anchors: Object.fromEntries(Object.entries(R.anchors).map(([k, p]) => [k, new Vector3(...p)])) }
  }

  function build(o = {}, ctx = {}) {
    if (scene.sequence) return buildForming(scene, o, ctx, looks)   // a forming sequence on a sphere (stage-forming.js)
    const R = resolve(scene, o)
    const name = o.name || scene.name
    const g = new Group(); g.name = `${scene.type}:${o.name || ''}`
    const base = sane(o.pos, [0, 0, 0])
    g.position.set(...base)
    const m = machine(R)
    const parts = grainsOf(R, { budget: ctx.budget || TIER_BUDGETS[0] })
    const time = { value: 0 }, pixelRatio = { value: 1 }
    const orbits = parts.filter((p) => p.set.orbit), slotOf = new Map(orbits.map((p, k) => [p.id, k]))
    const centred = orbits.some((p) => p.set.orbit.centre[0] !== 0 || p.set.orbit.centre[1] !== 0)
    const levels = m.perPart ? { value: new Float32Array(parts.length) } : null
    const show = { value: 0 }
    const points = []
    let total = 0
    for (const lookName of [...new Set(parts.map((p) => p.look))]) {
      const look = looks[lookName]
      if (!look) throw new Error(`${scene.id}: no look '${lookName}'`)
      const mine = parts.map((p, i) => ({ ...p, index: i })).filter((p) => p.look === lookName)
      const set = concat(mine.map((p) => p.set)), n = set.count
      const orbit = mine.some((p) => p.set.orbit) ? orbits.length : 0
      const uniforms = { uTime: time, uPixelRatio: pixelRatio }
      if (m.perPart) uniforms.uLevel = levels; else uniforms.uShow = show
      if (orbit) {
        uniforms.uOrbA = { value: orbits.map((p) => { const b = p.set.orbit; return new Vector4(b.radius, b.y, b.speed, 0) }) }
        uniforms.uOrbB = { value: orbits.map((p) => { const b = p.set.orbit; return new Vector4(b.centre[0], b.centre[1], b.flicker[0], b.flicker[1]) }) }
      }
      const mat = look.material(vertexShader(look, { orbit, centred, perPart: m.perPart ? parts.length : 0 }), uniforms)
      const geo = new BufferGeometry()
      geo.setAttribute('position', new BufferAttribute(set.position, 3))
      geo.setAttribute('aCol', new BufferAttribute(set.color, 3))
      geo.setAttribute('aSeed', new BufferAttribute(set.seed, 1)); geo.setAttribute('aSize', new BufferAttribute(set.size, 1)); geo.setAttribute('aAlpha', new BufferAttribute(set.alpha, 1))
      if (orbit) {
        geo.setAttribute('aMotion', new BufferAttribute(Float32Array.from(set.motion), 1))
        const slot = new Float32Array(n); let o2 = 0
        for (const p of mine) { if (p.set.orbit) slot.fill(slotOf.get(p.id), o2, o2 + p.set.count); o2 += p.set.count }
        geo.setAttribute('aSlot', new BufferAttribute(slot, 1)); geo.setAttribute('aM', new BufferAttribute(set.m, 4))
      }
      if (m.perPart) {
        const part = new Float32Array(n); let o2 = 0
        for (const p of mine) { part.fill(p.index, o2, o2 + p.set.count); o2 += p.set.count }
        geo.setAttribute('aPart', new BufferAttribute(part, 1))
      }
      const pts = new Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = points.length
      g.add(pts); points.push(pts); total += n
    }
    g.userData.grains = total
    const pins = Object.entries(R.anchors).map(([id, p]) => [id, new Vector3(...p)])
    const shown = () => show.value > 0.002
    if (points.length) pinEvents(points[0], g, name, pins, shown)

    const s = stepper(name)
    let warm = 3, now = 0   // warm: drawn hidden for its first frames, so its buffers and program are ready before its slide
    return {
      group: g, labels: [], frameScale: pixelRatio,
      anchors: new Map(pins.map(([id, p]) => [`${name}-${id}`, p.clone()])),
      api: { busy: () => m.busy(now) },
      update(t) {
        now = t
        time.value = t
        const f = m.tick(t, s)
        show.value = f.show
        if (levels) levels.value.set(f.levels)
        g.visible = f.show > 0.002 || warm > 0
        if (warm > 0) warm--
        const a = f.angle, c = Math.cos(a), sn = Math.sin(a)
        const pv = Array.isArray(f.pivot) ? sane(f.pivot, [0, 0, 0]) : R.anchors[f.pivot] || [0, 0, 0]
        g.rotation.y = a
        g.position.set(base[0] + pv[0] - (c * pv[0] + sn * pv[2]), base[1], base[2] + pv[2] - (-sn * pv[0] + c * pv[2]))
      },
      dispose() { s.off() },
    }
  }

  return { VERSION, layout, build, install(registerBuilder) { registerBuilder(scene.type, build, { fields: ['pos', 'name'] }) } }
}
