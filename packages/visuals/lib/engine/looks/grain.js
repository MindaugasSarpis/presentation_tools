// The grain looks' program (grains, tower: a look whose `header` defines place(p, size, alpha, color, seed)): the
// vertex shader written round the header for the motions its parts use, a branch each, chosen by aMotion when there
// are more than one: still; orbit (motions/orbit.js); rise (motions/rise.js, one rising part a look); flow
// (motions/flow.js). A motion: { kind
// (grainset.js MOTION), attributes: { name: GLSL type }, head (uniform lines), code (sets p and a, may scale size),
// init (starts from the grain's place and alpha), sized (sets size), uniforms(), arrays(parts)?, frame(u, out)? }.
//   grainProgram(look, parts, env) → the look's program (looks.js)
//   vertexShader(header, motions, n)   n: parts with a level each (uLevel[n], by aPart); 0: one for all (uShow)
import { MOTION } from '../grainset.js'
import * as orbit from '../motions/orbit.js'
import * as rise from '../motions/rise.js'
import * as flow from '../motions/flow.js'

const HIDE = 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return;'
export const STILL = { kind: MOTION.still, code: ['p = position; a = aAlpha;'] }

export function vertexShader(header, motions, n = 0) {
  // the motions' attributes by type, in order (aMotion first when it chooses), then their uniforms, then the level's
  const types = new Map()
  const attrs = new Map(motions.length > 1 ? [['aMotion', 'float']] : [])
  for (const m of motions) for (const [k, type] of Object.entries(m.attributes || {})) attrs.set(k, type)
  for (const [k, type] of attrs) types.set(type, [...(types.get(type) || []), k])
  const head = ['attribute vec3 aCol;', 'attribute float aSeed, aSize, aAlpha;', ...[...types].map(([t, ks]) => `attribute ${t} ${ks.join(', ')};`), ...motions.flatMap((m) => m.head || [])]
  head.push(...(n ? ['attribute float aPart;', `uniform float uLevel[${n}];`] : ['uniform float uShow;']))
  const body = n ? ['  float sh = uLevel[int(aPart + 0.5)];', `  if (sh <= 0.002) { ${HIDE} }`] : [`  if (uShow <= 0.002) { ${HIDE} }`]
  const sized = motions.some((m) => m.sized)
  const lines = (m) => [...(m.init ? ['p = position; a = aAlpha;'] : []), ...m.code]
  if (motions.length === 1 && motions[0].init) body.push(`  vec3 p = position; float a = aAlpha${sized ? ', size = aSize' : ''};`, ...motions[0].code.map((l) => '  ' + l))
  else {
    body.push(`  vec3 p; float a;${sized ? ' float size = aSize;' : ''}`)
    if (motions.length === 1) body.push(...lines(motions[0]).map((l) => '  ' + l))
    else motions.forEach((m, j) => {
      const last = j === motions.length - 1, ls = lines(m)
      const open = [j ? 'else' : '', last ? '' : `if (aMotion < ${m.kind + 0.5})`].filter(Boolean).join(' ')
      if (ls.length === 1 && !last) body.push(`  ${open} { ${ls[0]} }`)
      else body.push(`  ${open} {`, ...ls.map((l) => '    ' + l), '  }')
    })
  }
  body.push(`  place(p, ${sized ? 'size' : 'aSize'}, a * ${n ? 'sh' : 'uShow'}, aCol, aSeed);`)
  return `${head.join('\n')}\n${header}\nvoid main() {\n${body.join('\n')}\n}`
}

// parts: the look's ({ id, set, reveal }); env: { shared, channels, show, perPart, params, what }
export function grainProgram(look, parts, env) {
  const orbits = parts.filter((p) => p.set.orbit), risers = parts.filter((p) => p.set.rise)
  if (risers.length > 1) throw new Error(`${env.what} draws ${risers.map((p) => p.id).join(' and ')}, each rising in its order: one such part a look`)
  const flows = parts.some((p) => p.set.flow)
  const motions = [parts.some((p) => !p.set.orbit && !p.set.rise && !p.set.flow) && STILL, orbits.length && orbit.motion(orbits), risers.length && rise.motion(risers[0]), flows && flow.motion()].filter(Boolean)
  const n = env.perPart ? parts.length : 0
  const uniforms = { uTime: env.shared.uTime, uPixelRatio: env.shared.uPixelRatio, ...(n ? { uLevel: env.channels.uLevel } : { uShow: env.show }) }
  for (const m of motions) Object.assign(uniforms, m.uniforms?.())
  const attrs = new Set(motions.length > 1 ? ['aMotion'] : [])
  for (const m of motions) for (const k of Object.keys(m.attributes || {})) attrs.add(k)
  return {
    material: look.material(vertexShader(look.header, motions, n), uniforms, env.params),
    attributes: ['aCol', 'aSeed', 'aSize', 'aAlpha', ...attrs, ...(n ? ['aPart'] : [])],
    arrays: Object.assign({}, ...motions.map((m) => m.arrays?.(parts))),
    frame: (out) => { for (const m of motions) m.frame?.(uniforms, out) },
  }
}
