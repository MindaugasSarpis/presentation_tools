// The talk stage's target for a scene spec (design §5): a compiled scene.json → a stage builder.
//
//   specUnit(scene, { looks }?) → { install(registerBuilder), VERSION, layout(object), build(object, ctx) }
//
// One builder under scene.type, fields ['pos', 'name']. At build it works the scene out for the object (scene.js:
// the object's fields over the spec's params, made sane), draws every part's grains thinned for ctx.budget, and
// makes one Points per look in use with a vertex shader written for the motions and the show the scene uses. Each
// frame: the step machine (steps.js) fades the parts, plays a timeline (api.busy while it runs) and swings the
// form; it warms hidden for its first three frames; it sends pins for the anchors (lib/pins.js) as `<name>`, with
// the labels' `levels` (labels.js) when a label rises with a part that comes up by its order. A part whose grains
// rise in a timeline's order (form tower-field, motion rise: motions/rise.js) gets its normals and the rise
// uniforms; one such part a look.
// A scene with a `sequence` (sequence.js: a form that forms, lights in order and turns, on a sphere frame) is built
// by stage-forming.js instead. A unit's builder.js is then:
// A unit's builder.js is then:
//   import scene from './scene.json'
//   import { specUnit } from '../lib/engine/stage.js'
//   export const { install, VERSION, layout } = specUnit(scene)
import { Group, Points, BufferGeometry, BufferAttribute, Vector2, Vector3, Vector4 } from 'three'
import { stepper } from 'slidev-addon-stage'
import { pinEvents } from '../pins.js'
import { sane } from '../defaults.js'
import { resolve, grainsOf, TIER_BUDGETS } from './scene.js'
import { machine } from './steps.js'
import { concat, MOTION } from './grainset.js'
import { LOOKS } from './looks.js'
import { buildForming } from './stage-forming.js'
import * as rise from './motions/rise.js'
import { labelsOf, hasLabels } from './labels.js'

const HIDE = 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return;'

// The vertex shader of one look's Points: { orbit: slots in use, centred: an orbit off the origin, perPart, rise: the
// rise part's groups (0: none), mixed: the look also draws grains that do not rise }.
export function vertexShader(look, { orbit = 0, centred = false, perPart = 0, rise: groups = 0, mixed = false } = {}) {
  const head = ['attribute vec3 aCol;', 'attribute float aSeed, aSize, aAlpha;']
  if (orbit) head.push('attribute float aMotion, aSlot;', 'attribute vec4 aM;', `uniform vec4 uOrbA[${orbit}], uOrbB[${orbit}];   // radius, y, speed, -; centre x, z, flicker base, gain`)
  if (groups) head.push(...(orbit ? [] : [...(mixed ? ['attribute float aMotion;'] : []), 'attribute vec4 aM;']), ...rise.head(groups))
  if (perPart) head.push('attribute float aPart;', `uniform float uLevel[${perPart}];`)
  else head.push('uniform float uShow;')
  const body = []
  if (perPart) body.push('  float sh = uLevel[int(aPart + 0.5)];', `  if (sh <= 0.002) { ${HIDE} }`)
  else body.push(`  if (uShow <= 0.002) { ${HIDE} }`)
  const rest = []   // the grains that do not rise: still, or going round an orbit
  if (!orbit) rest.push('  p = position; a = aAlpha;')
  else {
    rest.push('  if (aMotion < 0.5) { p = position; a = aAlpha; }', '  else {',
      '    int k = int(aSlot + 0.5); vec4 o = uOrbA[k], q = uOrbB[k];',
      '    float ang = aM.x + aM.w * o.z * uTime, r = o.x + aM.y;',
      centred ? '    p = vec3(q.x + r * cos(ang), o.y + aM.z, q.y - r * sin(ang));' : '    p = vec3(r * cos(ang), o.y + aM.z, -r * sin(ang));',
      '    a = aAlpha * (q.z + q.w * fract(sin(aSeed * 91.7) * 43758.5));', '  }')
  }
  if (!groups) body.push('  vec3 p; float a;', ...rest)
  else if (!mixed && !orbit) body.push('  vec3 p = position; float a = aAlpha, size = aSize;', ...rise.body.map((l) => '  ' + l))
  else body.push('  vec3 p; float a; float size = aSize;', '  if (aMotion > 1.5) {', '  p = position; a = aAlpha;', ...rise.body.map((l) => '  ' + l), '  } else {', ...rest, '  }')
  body.push(`  place(p, ${groups ? 'size' : 'aSize'}, a * ${perPart ? 'sh' : 'uShow'}, aCol, aSeed);`)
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
    const points = [], t0s = []
    let total = 0
    for (const lookName of [...new Set(parts.map((p) => p.look))]) {
      const look = looks[lookName]
      if (!look) throw new Error(`${scene.id}: no look '${lookName}'`)
      const mine = parts.map((p, i) => ({ ...p, index: i })).filter((p) => p.look === lookName)
      const set = concat(mine.map((p) => p.set)), n = set.count
      const orbit = mine.some((p) => p.set.orbit) ? orbits.length : 0
      const risers = mine.filter((p) => p.set.rise)
      if (risers.length > 1) throw new Error(`${scene.id}: look '${lookName}' draws ${risers.map((p) => p.id).join(' and ')}, each rising in its order: one such part a look`)
      const riser = risers[0] || null, mixed = !!riser && mine.length > 1
      const uniforms = { uTime: time, uPixelRatio: pixelRatio }
      if (riser) { Object.assign(uniforms, rise.uniforms(R.parts[riser.index].reveal, riser.set.rise, { Vector2, Vector3 })); t0s.push(uniforms.uT0) }
      if (m.perPart) uniforms.uLevel = levels; else uniforms.uShow = show
      if (orbit) {
        uniforms.uOrbA = { value: orbits.map((p) => { const b = p.set.orbit; return new Vector4(b.radius, b.y, b.speed, 0) }) }
        uniforms.uOrbB = { value: orbits.map((p) => { const b = p.set.orbit; return new Vector4(b.centre[0], b.centre[1], b.flicker[0], b.flicker[1]) }) }
      }
      const mat = look.material(vertexShader(look, { orbit, centred, perPart: m.perPart ? parts.length : 0, rise: riser ? riser.set.rise.groups : 0, mixed }), uniforms, R.looks?.[lookName] || {})
      const geo = new BufferGeometry()
      geo.setAttribute('position', new BufferAttribute(set.position, 3))
      geo.setAttribute('aCol', new BufferAttribute(set.color, 3))
      geo.setAttribute('aSeed', new BufferAttribute(set.seed, 1)); geo.setAttribute('aSize', new BufferAttribute(set.size, 1)); geo.setAttribute('aAlpha', new BufferAttribute(set.alpha, 1))
      if (riser) {
        geo.setAttribute('aN', new BufferAttribute(set.normal, 3))
        if (!orbit) { geo.setAttribute('aM', new BufferAttribute(set.m, 4)); if (mixed) geo.setAttribute('aMotion', new BufferAttribute(Float32Array.from(set.motion), 1)) }
      }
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
    // the labels' levels (labels.js), as each rises with its part; scaled by the part's own level as it goes
    const words = hasLabels(scene) ? labelsOf(R) : null
    const rising = words?.rising.length ? R.parts.findIndex((p) => p.id === words.rising[0]) : -1
    let fr = null
    const extra = rising < 0 ? null : () => ({ levels: words.levels(fr?.t0 == null ? Infinity : now - fr.t0, fr ? fr.raw[m.perPart ? rising : 0] : 1) })
    if (points.length) pinEvents(points[0], g, name, pins, shown, extra)

    const s = stepper(name)
    let warm = 3, now = 0   // warm: drawn hidden for its first frames, so its buffers and program are ready before its slide
    return {
      group: g, labels: [], frameScale: pixelRatio,
      anchors: new Map(pins.map(([id, p]) => [`${name}-${id}`, p.clone()])),
      api: { busy: () => m.busy(now) },
      update(t) {
        now = t
        time.value = t
        const f = fr = m.tick(t, s)
        show.value = f.show
        for (const u of t0s) u.value = f.t0 ?? -1e5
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
