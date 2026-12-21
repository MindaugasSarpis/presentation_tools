// pentaquark: the cover's pentaquark in grains. LHCb's 2015 pentaquark, u u d c c̄, in the colour-charge picture:
// three light quarks (u red, u green, d blue: a colourless triangle) and the charm pair (c red, c̄ anti-red, cyan:
// a colourless pair), a little larger; seven gluons, curls of grains from ball to ball with light running along
// them (the triangle, the pair, and three across); the sea: quark–antiquark pairs that pop out of the gluons and
// vanish; and a skin of grains round it all, the bound particle. The whole turns and tumbles slowly, and the
// quarks move inside it.
//
// Lineage: Užsikrauk karjerai's setup/pentaquark.js (25 Oct 2026) → Tokyo's `pentaquark-cc` (10 Nov; the canonical
// form, the owner, 14 Dec) → MasterTalk's and LPPM's copies on the kit's step bus → this unit's 1.0.0, byte for byte
// (13 Dec). The quarks' places, their motion, the gluons' curl and the sea are 1.0.0's. Procedural: no data;
// Math.random (the shots tool seeds it).
//
// 1.1.0 (15 Dec 2026, for LPPM's cover; the owner: "Cover slide much more spectacular", "can we also make it better
// resolved? the blurry points I don't like"):
//   - it gathers out of a cloud: the cloud stands first, wide, turning slowly; it falls inward on spirals and five
//     knots of it condense far apart, each lighting in its colour in turn; gluons condense between the lit quarks
//     and draw the five together, the curls tightening; the rim of the cloud closes into the skin last, and one
//     pulse runs over it. One movement, every grain on one path from the cloud to its place (layout.js: GATHER);
//   - a quark is a body: most of its grains lie on its surface, evenly (a sunflower lattice that turns with the
//     quark), each lit by where it faces against one key light, with a rim and a highlight, and dimmed on the far
//     side; and a ball in front darkens what stands behind it. Its core flashes as it lights; a thin halo remains;
//   - a gluon's curl has depth (the near side of each turn brighter and larger); the skin is a membrane, brightest
//     where it is seen edge-on, with ripples running over it;
//   - fewer grains on a lower tier (ctx.tier), each a little larger and brighter.
//
//   { type: pentaquark-colour, name, pos, spread?: 2.9, radius?: 1.05 (a light quark's), heavy?: 1.25 (the charm
//     quarks' radius, times radius), grains?: 8000 per quark, gluon?: 2800 per gluon, loops?: 4, sea?: 12000,
//     bag?: 26000, size?: 0.8, alpha?: 0.7, gluonSize?: 0.55, gluonAlpha?: 0.9, spin?: 0.16 (rad/s), tumble?: 0.35,
//     orbit?: 1 (how much the quarks move inside; 0 still), crisp?: true (a grain with an edge), colors?: [five],
//     cloud?: 12 (the cloud's radius, units; 0: no cloud, it fades up in place), dur?: 7.6 (the gathering, s),
//     delay?: 0 (s before it begins), bob?: 0.18 (units the whole form drifts by, slowly, for as long as it is up),
//     key?: [x, y, z] (where the key light is, the camera's frame) }
// Steps (by `name`): 0 nothing (it fades out over 0.6 s); 1 or more, it gathers. Built with its step already on
// (a deck opened on its slide) it starts at once: the first frame shows the cloud. On arrival from another station
// it gathers again unless it began to under 5 s ago; `api.busy` is true while it gathers.
import meta from './visual.json'
import { withDefaults } from '../lib/defaults.js'
import { Group, Color, Vector3 } from 'three'
import { stepOf, hasStep, onStep, GRAIN_GLSL, grainMaterial, grainPoints, grainGeometry } from 'slidev-addon-stage'
import { PAIRS, GATHER, BOUND, shape, quarksAt, tumbleAt, gatherAt, gatheredQuarks, fields } from './layout.js'

const VERT = /* glsl */ `
attribute vec3 aOff, aScat;
attribute vec4 aI;   // seed · kind (0 a quark's grain, 1 a gluon's, 2 the sea's, 3 the skin's) · quark a · quark b
attribute vec2 aJ;   // a quark's grain: 1 on its surface lattice, 0 inside · a gluon's: where along it (0…1), which gluon · the sea's: which of the pair (±1), which gluon
uniform vec3 uN[5];
uniform vec3 uCol[5];
uniform vec3 uAx[5];
uniform float uRq[5];
uniform float uQ[5];
uniform float uFl[5];
uniform float uSolid[5];
uniform float uG[7];
uniform float uFade, uCloud, uCloudR, uTaut, uSea, uSkinP, uBind, uSize, uAlpha, uGSize, uGAlpha, uLoops, uSkin, uGrow, uGain;
uniform vec3 uMid, uKey, uPole;
${GRAIN_GLSL}
const vec3 CLOUD = vec3(0.55, 0.7, 1.0);
// normalize(v), or fb where v has no length (normalize of a zero vector is undefined)
vec3 unitOr(vec3 v, vec3 fb) { float l2 = dot(v, v); return l2 > 1e-20 ? normalize(v) : fb; }
vec3 perp(vec3 d) { vec3 n = cross(d, vec3(0.0, 1.0, 0.0)); if (dot(n, n) < 1e-4) n = cross(d, vec3(1.0, 0.0, 0.0)); return normalize(n); }
vec3 turnAbout(vec3 v, vec3 ax, float a) { float c = cos(a), s = sin(a); return v * c + cross(ax, v) * s + ax * dot(ax, v) * (1.0 - c); }
// a grain's place in the cloud: it turns slowly about the vertical through the middle, the inside faster, billows
// a little, and winds further round as it falls in (wind)
vec3 cloud(vec3 s, float seed, float wind) {
  float r = length(s);
  vec3 q = turnY(s, uTime * 0.07 * (1.5 - r) + wind);
  q.y *= 0.78;
  q += 0.035 * vec3(sin(uTime * 0.41 + seed * 31.0), cos(uTime * 0.33 + seed * 17.0), sin(uTime * 0.27 + seed * 53.0));
  return uMid + q * uCloudR;
}
// a point on the gluon from quark ia to ib at t (0…1), its curl turning with time; slack until uTaut: a wider
// curl and a slow sag between its ends. off: the point's offset from the gluon's axis
vec3 gluon(int ia, int ib, float t, out vec3 off) {
  vec3 a = uN[ia], b = uN[ib], d = unitOr(b - a, vec3(1.0, 0.0, 0.0)), n = perp(d), m = cross(d, n);
  float ra = uRq[ia], rb = uRq[ib];
  float len = max(length(b - a) - 0.85 * (ra + rb), 0.05);
  vec3 a0 = a + d * 0.85 * ra;
  float slack = 1.0 - uTaut;
  float w = sin(uTime * 1.1 + float(ia) * 1.9 + float(ib));
  float r = 0.22 * min(ra, rb) * (1.0 + 0.12 * w) * (1.0 + 1.5 * slack);
  float th = 6.2832 * uLoops * t - uTime * 1.7;
  float along = t * len - r * 0.85 * sin(th);
  off = n * r * cos(th) + m * r * sin(th);
  vec3 sag = (n * sin(uTime * 0.8 + float(ib) * 2.3) + m * cos(uTime * 0.63 + float(ia) * 1.7)) * 0.16 * len * slack * sin(3.14159 * t);
  return a0 + d * along + off + sag;
}
// how far a point is hidden behind a quark's ball (0 clear … 1 behind its middle), seen from the camera; own: the
// ball the point belongs to (-1: none). Grains add their light and nothing covers anything, so without this the
// balls would be glass: a ball in front must darken what stands behind it to be a body
float behind(vec3 p, int own) {
  vec3 pv = (modelViewMatrix * vec4(p, 1.0)).xyz;
  float away = max(length(pv), 1e-6);
  vec3 dir = pv / away;
  float occ = 0.0;
  for (int j = 0; j < 5; j++) {
    if (j == own || uSolid[j] <= 0.0) continue;
    vec3 cv = (modelViewMatrix * vec4(uN[j], 1.0)).xyz;
    float t = dot(cv, dir);
    float R = max(uRq[j], 1e-4);
    float d2 = dot(cv, cv) - t * t;
    occ = max(occ, uSolid[j] * (1.0 - smoothstep(0.72 * R * R, R * R, d2)) * smoothstep(0.0, 0.5 * R, away - t));
  }
  return occ;
}
void main() {
  float seed = aI.x, kind = aI.y;
  int ia = int(aI.z + 0.5), ib = int(aI.w + 0.5);
  float rc = length(aScat);
  // in the cloud a few grains are bright and large, most faint and fine
  // (and those the camera passes close by step back, so the way in through the cloud is not a snowfall)
  float spark = pow(max(hash(seed * 61.0), 0.0), 4.0);
  float cloudA = uCloud * (0.62 + 1.2 * spark), cloudS = uSize * (0.72 + 0.55 * spark);
  vec3 p, color; float alpha, size;
  float settled = 1.0;   // how far the grain is from the cloud's look (0) to its place's (1)
  if (kind < 0.5) {
    // a quark's grain: out of the cloud (the inside of the cloud first) to its place on the ball
    float R = uRq[ia];
    float e = ease(uQ[ia] * 1.5 - 0.5 * (0.8 * rc + 0.2 * hash(seed * 9.0)));
    float fl = uFl[ia];
    float rr = length(aOff);
    // the surface lattice turns with the quark as one body; the grains inside drift, each at its own rate
    vec3 o = aJ.x > 0.5 ? turnAbout(aOff, uAx[ia], uTime * (0.22 + 0.05 * float(ia))) : turnY(aOff, uTime * (0.15 + 0.25 * hash(seed * 5.0)));
    float breath = 1.0 + 0.035 * sin(uTime * 1.3 + float(ia) * 2.1) + 0.07 * fl;
    vec3 home = uN[ia] + o * R * breath;
    p = mix(cloud(aScat, seed, 2.4 * e * (0.5 + hash(seed * 3.0))), home, e);
    // lit by where it faces: one key light, a rim, a highlight; the far side dim, so the ball is a body
    vec3 nv = unitOr(normalMatrix * o, vec3(0.0, 0.0, 1.0));
    vec3 vd = unitOr(-(modelViewMatrix * vec4(p, 1.0)).xyz, vec3(0.0, 0.0, 1.0));
    float facing = dot(nv, vd);
    float lam = max(dot(nv, uKey), 0.0);
    float rim = pow(max(0.0, 1.0 - abs(facing)), 2.5);
    float front = smoothstep(-0.2, 0.25, facing);
    float spec = pow(max(dot(reflect(-uKey, nv), vd), 0.0), 11.0) * front;
    vec3 col = uCol[ia];
    float light; vec3 lit;
    if (aJ.x > 0.5) {
      light = mix(0.07 + 0.16 * rim, 0.2 + 0.95 * lam + 0.4 * rim, front) * (1.0 + 0.9 * spec);
      lit = mix(col, vec3(1.0), 0.1 * lam + 0.5 * spec + 0.12 * rim);
      size = uSize * (0.78 + 0.3 * lam);
    } else if (rr < 0.3) {
      // the core: a flash as the quark lights, faint after
      light = 0.1 + 2.0 * fl;
      lit = mix(col, vec3(1.0), 0.55);
      size = uSize * 0.8;
    } else if (rr < 1.0) {
      // the glow inside the ball, lit a little from the key's side
      light = 0.13 + 0.2 * lam;
      lit = mix(col, vec3(1.0), 0.08 + 0.1 * hash(seed * 7.0));
      size = uSize * (0.7 + 0.5 * hash(seed * 23.0));
    } else {
      // a thin halo just outside
      light = 0.16;
      lit = col;
      size = uSize * 0.8;
    }
    light *= 1.0 + 0.7 * fl;
    float there = smoothstep(0.35, 0.95, e);
    settled = there;
    color = mix(CLOUD, lit, there);
    alpha = mix(cloudA, uAlpha * light, there) * (1.0 - 0.9 * behind(p, ia));
    size = mix(cloudS, size, there);
  } else if (kind < 1.5) {
    // a gluon's grain: out of the cloud onto the curl, from the quark that lit first to the other
    int gi = int(aJ.y + 0.5);
    float e = ease(uG[gi] * 1.6 - 0.6 * aJ.x);
    vec3 off;
    vec3 gp = gluon(ia, ib, aJ.x, off) + aOff * 0.022;
    p = mix(cloud(aScat, seed, 2.0 * e), gp, e);
    // the near side of each turn brighter and larger: the curl has depth
    float toward = unitOr(normalMatrix * off, vec3(0.0)).z;
    float wave = 0.5 + 0.5 * pow(max(0.0, 0.5 + 0.5 * sin(6.2832 * aJ.x * 1.5 - uTime * 2.4 + float(ia) * 1.3)), 3.0);
    vec3 lit = mix(mix(uCol[ia], uCol[ib], aJ.x), vec3(1.0), 0.3 + 0.15 * toward);
    float there = smoothstep(0.3, 0.95, e);
    settled = there;
    color = mix(CLOUD, lit, there);
    alpha = mix(cloudA, uGAlpha * (0.62 + 0.38 * toward) * wave * smoothstep(0.0, 0.05, aJ.x) * (1.0 - smoothstep(0.95, 1.0, aJ.x)), there) * (1.0 - 0.88 * behind(p, -1));
    size = mix(cloudS, uGSize * (0.85 + 0.3 * hash(seed * 13.0)) * (1.0 + 0.22 * toward), there);
  } else if (kind < 2.5) {
    // the sea: a quark–antiquark pair born on a gluon, flying apart a little, gone (each grain is one of
    // the two; a new place on its gluon every cycle)
    if (uSea <= 0.0) { hide(); return; }
    float P = 1.8 + 1.4 * hash(seed * 3.1);
    float ph = uTime / P + hash(seed * 7.7);
    float cyc = floor(ph), life = fract(ph);
    float t = 0.15 + 0.7 * hash(seed * 1.3 + cyc * 0.37);
    vec3 off;
    vec3 at = gluon(ia, ib, t, off);
    vec3 dir = unitOr(vec3(hash(seed + cyc * 2.1) - 0.5, hash(seed * 2.0 + cyc * 3.3) - 0.5, hash(seed * 3.0 + cyc * 1.1) - 0.5), vec3(0.0, 1.0, 0.0));
    p = at + dir * aJ.x * 0.55 * life;
    color = aJ.x > 0.0 ? vec3(1.0, 0.94, 0.86) : vec3(0.75, 0.9, 1.0);
    alpha = 0.55 * uGAlpha * sin(3.14159 * life) * uSea * (1.0 - 0.88 * behind(p, -1));
    size = uGSize * 0.9;
  } else {
    // the skin: the rim of the cloud, closing from one pole round to the other; then a membrane, brightest
    // where it is seen edge-on, ripples running over it, its grains drifting round
    vec3 d = turnY(aOff, uTime * 0.05 + seed * 0.2);
    float lat = 0.5 + 0.5 * dot(d, uPole);
    float e = ease(uSkinP * 1.55 - 0.55 * lat);
    float rip = 0.028 * sin(uTime * 1.4 + d.x * 4.0 + d.y * 2.5) + 0.02 * sin(uTime * 0.85 - d.z * 5.0 + d.y * 3.0);
    // the pulse of the bound particle: a ring of light from the pole the skin closed at, once over it
    float z = (lat - (1.0 - uBind)) / 0.16;
    float ring = uBind * exp(-z * z);
    vec3 home = uMid + d * uSkin * (1.0 + rip + 0.03 * uBind);
    p = mix(cloud(aScat, seed, 1.6 * e), home, e);
    vec3 nv = normalize(normalMatrix * d);
    vec3 vd = unitOr(-(modelViewMatrix * vec4(p, 1.0)).xyz, vec3(0.0, 0.0, 1.0));
    float rim = pow(max(0.0, 1.0 - abs(dot(nv, vd))), 2.0);
    float crest = smoothstep(0.0, 0.04, rip);
    float there = smoothstep(0.4, 0.97, e);
    settled = there;
    color = mix(CLOUD, mix(vec3(0.62, 0.76, 1.0), vec3(0.9, 0.96, 1.0), 0.6 * crest + ring), there);
    alpha = mix(cloudA, (0.04 + 0.22 * rim) * (0.75 + 0.5 * crest) * (1.0 + 2.2 * ring), there) * (1.0 - 0.8 * behind(p, -1));
    size = mix(cloudS, uSize * 0.74, there);
  }
  alpha *= uFade * uGain * mix(smoothstep(2.5, 9.0, length((modelViewMatrix * vec4(p, 1.0)).xyz)), 1.0, settled);
  if (alpha <= 0.002) { hide(); return; }
  place(p, size * uGrow, alpha, color, seed);
}`
// a grain with an edge (`crisp`), or the soft disc (1.0.0's two looks)
const frag = (crisp) => /* glsl */ `
varying vec3 vColor; varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(${crisp ? '0.34' : '0.04'}, 0.5, d)) * vAlpha;
  gl_FragColor = vec4(pow(max(vColor * a, 0.0), vec3(2.2)), 1.0);
}`

const rnd = () => Math.random()
const unit = () => {
  const z = 2 * rnd() - 1, ph = rnd() * Math.PI * 2, q = Math.sqrt(1 - z * z)
  return [q * Math.cos(ph), z, q * Math.sin(ph)]
}
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l) }
// a lower tier draws this share of the grains, each larger and a little brighter (the same light in all)
const SHARE = [1, 0.75, 0.5, 0.3]

function buildPentaquark(o, ctx = {}) {
  o = fields(withDefaults(DEFAULTS, o), DEFAULTS)   // this version's look, the deck's fields over it (lib/defaults.js), each whole (layout.js)
  const sh = shape(o), { radii, mid } = sh
  const cols = o.colors
  const tier = Math.max(0, Math.min(3, Math.round(ctx.tier ?? 0)))
  const want = 5 * (o.grains ?? 8000) + PAIRS.length * (o.gluon ?? 2800) + (o.sea ?? 12000) + (o.bag ?? 26000)
  const share = Math.min(SHARE[tier], (ctx.budget || 300000) / want)
  const per = Math.round((o.grains ?? 8000) * share), gl = Math.round((o.gluon ?? 2800) * share)
  const sea = 2 * Math.round((o.sea ?? 12000) * share / 2), skin = Math.round((o.bag ?? 26000) * share)
  // the charm quarks are larger: more grains, so a surface is as fine on every ball
  const area = radii.map((r) => (r / radii[0]) ** 2), areaSum = area.reduce((a, b) => a + b, 0)
  const perQ = area.map((a) => Math.round(5 * per * a / areaSum))
  const N = perQ.reduce((a, b) => a + b, 0) + PAIRS.length * gl + sea + skin
  const aOff = new Float32Array(N * 3), aScat = new Float32Array(N * 3), aI = new Float32Array(N * 4), aJ = new Float32Array(N * 2)
  // where a grain waits in the cloud: a ball (radius 1, the shader's uCloudR), denser toward the middle; a quark's
  // grains lean toward their quark's side of it, so they fall in as a stream, not from everywhere at once
  const lobes = sh.base.map((v) => norm([v[0] - mid[0], v[1] - mid[1], v[2] - mid[2]]))
  const spot = (lean, lo, hi, pow) => {
    const u = unit(), d = lean ? norm([u[0] + 0.9 * lean[0], u[1] + 0.9 * lean[1], u[2] + 0.9 * lean[2]]) : u
    const r = lo + (hi - lo) * Math.pow(rnd(), pow)
    return [d[0] * r, d[1] * r, d[2] * r]
  }
  // half of a part's grains stand in knots (nine to a part, each its own width), the rest spread between them:
  // a cloud with thicker and thinner places, not an even haze
  const knots = (lean, lo, hi, pow, n = 9) => Array.from({ length: n }, () => ({ c: spot(lean, lo, hi, pow), w: 0.05 + 0.1 * rnd() }))
  const scat = (lean, lo, hi, pow = 0.6, ks = null) => {
    if (ks && rnd() < 0.5) {
      const k = ks[Math.floor(rnd() * ks.length)], u = unit(), r = k.w * Math.sqrt(-2 * Math.log(1 - rnd() * 0.999)) * 0.8
      const q = [k.c[0] + u[0] * r, k.c[1] + u[1] * r, k.c[2] + u[2] * r], l = Math.hypot(...q)
      return l > hi ? q.map((x) => x * hi / l) : q
    }
    return spot(lean, lo, hi, pow)
  }
  let n = 0
  const put = (off, sc, kind, a, b, j0, j1) => { aOff.set(off, n * 3); aScat.set(sc, n * 3); aI.set([rnd(), kind, a, b], n * 4); aJ.set([j0, j1], n * 2); n++ }
  const GOLD = Math.PI * (3 - Math.sqrt(5))
  for (let k = 0; k < 5; k++) {
    // six in ten on the surface, on a sunflower lattice (even, so the ball is a resolved surface, not a haze);
    // a core, the glow inside, and a thin halo just outside
    const nq = perQ[k], shell = Math.round(nq * 0.6), ph0 = rnd() * 6.2832, ks = knots(lobes[k], 0.08, 0.8, 0.6)
    for (let i = 0; i < nq; i++) {
      let off, on = 0
      if (i < shell) {
        // (each a little off its lattice place, by a fifth of the spacing: even, without the lattice's rows)
        const y = 1 - (2 * i + 1) / shell, q = Math.sqrt(1 - y * y), ph = ph0 + i * GOLD, j = 0.4 * Math.sqrt(4 / shell), w = unit()
        off = norm([q * Math.cos(ph) + j * w[0], y + j * w[1], q * Math.sin(ph) + j * w[2]]); on = 1
      } else {
        const u = unit(), w = rnd()
        const r = w < 0.2 ? 0.3 * Math.pow(rnd(), 0.7) : w < 0.86 ? 0.35 + 0.6 * Math.pow(rnd(), 0.6) : 1.04 + 0.3 * rnd()
        off = [u[0] * r, u[1] * r, u[2] * r]
      }
      put(off, scat(lobes[k], 0.08, 0.8, 0.6, ks), 0, k, k, on, 0)
    }
  }
  PAIRS.forEach(([a, b], gi) => {
    const lean = norm([lobes[a][0] + lobes[b][0], lobes[a][1] + lobes[b][1], lobes[a][2] + lobes[b][2]])
    const ks = knots(lean, 0.15, 0.85, 0.6)
    for (let i = 0; i < gl; i++) put(unit(), scat(lean, 0.15, 0.85, 0.6, ks), 1, a, b, (i + rnd()) / gl, gi)
  })
  for (let i = 0; i < sea; i++) {
    const gi = Math.floor(i / 2) % PAIRS.length, [a, b] = PAIRS[gi]
    aI.set([Math.floor(i / 2) * 0.6180339 % 1, 2, a, b], n * 4)   // the two of a pair share a seed: same place, same cycle
    aJ.set([i % 2 ? 1 : -1, gi], n * 2); n++
  }
  const rimKnots = knots(null, 0.62, 1, 1, 40)
  for (let i = 0; i < skin; i++) put(unit(), scat(null, 0.62, 1, 1, rimKnots), 3, 0, 0, 0, 0)

  const geo = grainGeometry(N, { aOff: [aOff, 3], aScat: [aScat, 3], aI: [aI, 4], aJ: [aJ, 2] })
  const uNodes = sh.base.map((p) => new Vector3(...p))
  const mat = grainMaterial(VERT, {
    uN: { value: uNodes },
    uCol: { value: cols.map((c) => new Color(c)) },
    uAx: { value: [[0.3, 1, 0.1], [-0.4, 0.9, 0.3], [0.2, 0.8, -0.5], [-0.1, 1, 0.4], [0.5, 0.7, 0.2]].map((a) => new Vector3(...norm(a))) },
    uRq: { value: radii },
    uQ: { value: [0, 0, 0, 0, 0] }, uFl: { value: [0, 0, 0, 0, 0] }, uSolid: { value: [0, 0, 0, 0, 0] }, uG: { value: PAIRS.map(() => 0) },
    uMid: { value: new Vector3(...mid) }, uSkin: { value: sh.skin },
    uKey: { value: new Vector3(...norm(o.key)) },
    uPole: { value: new Vector3(...norm([0.35, -0.9, 0.25])) },
    uFade: { value: 0 }, uCloud: { value: 0 }, uCloudR: { value: Math.max(o.cloud ?? 12, 0) },
    uTaut: { value: 1 }, uSea: { value: 0 }, uSkinP: { value: 0 }, uBind: { value: 0 }, uLoops: { value: o.loops ?? 4 },
    uSize: { value: o.size ?? 0.8 }, uAlpha: { value: o.alpha ?? 0.7 },
    uGSize: { value: o.gluonSize ?? 0.55 }, uGAlpha: { value: o.gluonAlpha ?? 0.9 },
    uGrow: { value: Math.pow(share, -0.3) }, uGain: { value: Math.pow(share, -0.35) },
  }, { fragmentShader: frag(o.crisp !== false) })
  const pts = grainPoints(geo, mat)
  const spin = new Group(); spin.add(pts)
  spin.position.set(...mid); pts.position.set(-mid[0], -mid[1], -mid[2])   // it turns about its own middle
  const g = new Group(); g.add(spin)
  const home = [o.pos?.[0] || 0, o.pos?.[1] || 0, o.pos?.[2] || 0]
  g.position.set(...home)
  const u = mat.uniforms

  const name = o.name
  const dur = Math.max(0.5, o.dur ?? GATHER.dur), delay = Math.max(0, o.delay ?? 0), cloudOn = (o.cloud ?? 12) > 0
  const CLOUD_ALPHA = 0.72, bob = o.bob ?? 0.18
  let now = 0, started = false, step = name && hasStep(name) ? stepOf(name) : 0
  let on = false, t0 = -1e9, off = -1e9, played = -1e9, dip = -1e9, dipFrom = 0, armedAt = -1, st = BOUND, frames = 0
  // the gathering begins `wait` s from now; while something of it shows (it stands, or is fading out) that dips
  // out first (0.4 s), so nothing jumps
  const gather = (wait = delay) => {
    const up = u.uFade.value > 0.01
    on = true; played = now
    if (up) { dip = now; dipFrom = u.uFade.value; t0 = now + 0.4 + wait } else { dip = -1e9; t0 = now + wait }
  }
  const go = (k) => {
    step = k
    if (!started) return   // the first update begins it (a form built with its step already on)
    if (k >= 1) { if (!on) gather() }
    else if (on) { on = false; off = now }
  }
  const unlisten = name ? onStep(name, go) : () => {}
  const busy = () => on && now < t0 + dur
  const api = {
    // arriving from another station: it gathers as the camera sets out, unless it began to under 5 s ago
    arm() { armedAt = now; if (started && step >= 1 && now - played > 5) gather() },
    assemble(t, onDone) {
      now = t
      // (a path's end calls this long after arm(): not again if it gathered since then)
      if (started && step >= 1 && now - played > 5 && !(armedAt >= 0 && played >= armedAt)) gather()
      armedAt = -1
      onDone?.()
    },
    busy,
  }
  function setState(st) {
    // a quark covers what is behind it once it is a ball (the last tenth of its condensing)
    for (let i = 0; i < 5; i++) { u.uQ.value[i] = st.q[i]; u.uFl.value[i] = st.flash[i]; u.uSolid.value[i] = Math.min(1, Math.max(0, (st.q[i] - 0.8) / 0.2)) }
    for (let i = 0; i < PAIRS.length; i++) u.uG.value[i] = st.g[i]
    u.uTaut.value = st.taut; u.uSea.value = st.sea; u.uSkinP.value = st.skin; u.uBind.value = st.bind
  }
  return {
    group: g, labels: [], api, frameScale: u.uPixelRatio,
    update(t) {
      now = t; u.uTime.value = t
      if (!started) { started = true; if (step >= 1) gather(delay) }
      // the whole form: its turn and tumble, and a slow drift for as long as it is up (the camera's path rests in the end; this does not)
      const [rx, ry, rz] = tumbleAt(t, o)
      spin.rotation.set(rx, ry, rz)
      g.position.set(home[0] + bob * Math.sin(t * 0.17), home[1] + bob * 0.8 * Math.sin(t * 0.118 + 1.1), home[2] + bob * Math.sin(t * 0.083 + 2.3))
      let fade
      if (on) {
        const s = (now - t0) / dur * GATHER.dur
        if (now < t0) fade = dip > -1e8 ? dipFrom * Math.max(0, 1 - (now - dip) / 0.4) : 0   // waiting, or dipping out of what showed (st stays)
        else if (cloudOn) { st = s >= GATHER.dur ? BOUND : gatherAt(s); fade = 1 }
        else { st = BOUND; fade = Math.min(1, (now - t0) / Math.min(dur, 2.8)) }   // no cloud: it fades up in place
      } else {
        fade = Math.max(0, 1 - (now - off) / 0.6)   // step 0: it fades as it stands, half gathered or whole
      }
      u.uFade.value = fade
      u.uCloud.value = CLOUD_ALPHA * st.cloud
      // drawn hidden for its first frames, so its program and buffers are ready before its slide; then not at all
      pts.visible = fade > 0 || ++frames < 6
      if (fade <= 0) return
      setState(st)
      const q = gatheredQuarks(quarksAt(t, sh), sh, st)
      for (let i = 0; i < 5; i++) uNodes[i].set(q[i][0], q[i][1], q[i][2])
    },
    dispose: unlisten,
  }
}

export const VERSION = meta.version
const { type: _type, ...DEFAULTS } = meta.object
export function install(registerBuilder) {
  registerBuilder('pentaquark-colour', buildPentaquark, { fields: ['pos', 'name'] })
}
