// pentaquark-interiors: three pictures of a pentaquark's inside (molecule, compact, hadroquarkonium), told apart at a
// glance. 2.0.0 (15 Dec 2026, LPPM's results slide): Tokyo's forms (1.0.0: talks/2026_11_18_Tokyo/setup/interiors.js
// @ 238c22d through MasterTalk's and LPPM's copies) redrawn in the vocabulary of the cover's pentaquark
// (../pentaquark/builder.js @ 1.0.0, Tokyo's too: a quark as a ball of grains with a hot core, gluons as curls with
// light running along them, the sea's pairs, a skin), carried here so the unit stands alone. Procedural: no data;
// Math.random (the shots tool seeds it).
//
//   { type: pentaquark-interior, kind: molecule | compact | hadroquarkonium | spread, pos, name?,
//     quark?: (a light quark's radius; molecule 0.3, compact 0.29, hadroquarkonium 0.28, spread 0.46),
//     heavy?: 1.4 (the charm quarks' radius, times quark; spread 1), grains?: 650 (a light quark's; a charm quark
//     has 1.75 times as many), shell?: 3400 (a skin's), exchange?: 1040 (molecule), curl?: 520 (a gluon's),
//     sea?: 130 (a gluon's), cloud?: 11000 (hadroquarkonium), size?: 1.15, alpha?: 0.62, crisp?: true }
//
// What tells them apart is where the quarks are, what binds what, and how large the thing is:
//   molecule         two bodies well apart, each in a skin of its own and bound inside by its own gluons: a charmed
//                    baryon (c u d) and an anti-charmed meson (c̄ u). They circle their common middle (the baryon,
//                    heavier, on the smaller circle), each skin drawn out a little toward the other, and between them
//                    bunches of grains go over on one side and back on the other: what they exchange. No gluon joins
//                    the two. Loose: the distance between them breathes.
//   compact          the five quarks close together in one tight skin, a gluon between every neighbouring two, the
//                    sea thick among them; the whole turns as one body and the skin gives where a quark presses it.
//   hadroquarkonium  the c c̄ pair circling close, one gluon between them, in a small bright skin of its own: the
//                    core. Round it a wide faint cloud, turning slowly, in which the three light quarks move far
//                    out, each lighting the cloud about it. No gluon joins the core and the cloud.
//   spread           (Tokyo's slide 7, its own scene) the five always apart in one skin, a letter standing on each:
//                    as 1.0.0, in the new drawing; all five the same size, no gluons.
// u light blue, d cyan, c rose, c̄ violet; the charm quarks larger and hotter than the light ones. A step by `name`
// (0 hidden, ≥ 1 shown, a 1.5 s fade either way; none: always shown). On a weaker tier fewer grains, each a little
// larger and brighter. The form is drawn hidden for its first frames, so its program and buffers are ready before
// its slide.
import meta from './visual.json'
import { Group, Vector3, Vector4, Color, BufferGeometry, BufferAttribute, Points } from 'three'
import { material, PLACE, state, listen } from '../lib/grains.js'

const COL = { u: '#7fa6ff', d: '#6fe6f0', c: '#ff8f9a', cbar: '#c9a0ff' }
const HEAVY = { c: 1, cbar: 1 }
const VERT = /* glsl */ `
attribute vec3 aOff;
attribute float aSeed, aKind, aA, aB, aT;   // kind 0 a quark's grain (of quark aA); 1 a gluon's (aA → aB at aT); 2 a sea grain (on the gluon aA → aB; aT ±1, which of the pair); 3 a skin's (of skin aA); 4 an exchanged grain (aB ±1 over or back, aT 1 in a bunch); 5 a cloud grain
attribute vec2 aP;                          // its weight (a share of the form's alpha) and, on a gluon, its loops
uniform vec3 uN[5];
uniform vec3 uCol[5];
uniform float uRq[5], uHv[5], uSk[5];       // each quark's radius, whether it is a charm quark, the skin it is in
uniform vec4 uSh[2];                        // a skin: its middle and its radius
uniform vec4 uPull[2];                      // a skin drawn out toward a direction (xyz) by a share of its radius (w)
uniform vec3 uEx0, uEx1, uExUp;             // the exchange's two ends, and the side its paths bow to
uniform float uSize, uAlpha, uFade, uCurl;
varying float vSoft;
${PLACE}
vec3 perp(vec3 d) { vec3 n = cross(d, vec3(0.0, 1.0, 0.0)); if (dot(n, n) < 1e-4) n = cross(d, vec3(1.0, 0.0, 0.0)); return normalize(n); }
// a point on the gluon from quark ia to ib at t (0…1), its curl turning with time (the cover's)
vec3 gluon(int ia, int ib, float t, float loops) {
  vec3 a = uN[ia], b = uN[ib], d = normalize(b - a), n = perp(d), m = cross(d, n);
  float ra = uRq[ia], rb = uRq[ib];
  float len = max(length(b - a) - 0.8 * (ra + rb), 0.08);
  vec3 a0 = a + d * 0.8 * ra;
  float w = sin(uTime * 1.1 + float(ia) * 1.9 + float(ib));
  float r = uCurl * min(ra, rb) * (1.0 + 0.12 * w);
  float th = 6.2832 * loops * t - uTime * 1.7;
  float along = t * len - r * 0.85 * sin(th) * smoothstep(0.0, 0.2, t) * (1.0 - smoothstep(0.8, 1.0, t));
  return a0 + d * along + n * r * cos(th) + m * r * sin(th);
}
void main() {
  int ia = int(aA + 0.5), ib = int(aB + 0.5);
  vec3 p, color; float alpha, size;
  vSoft = 0.0;
  if (aKind < 0.5) {
    // a quark: a ball that breathes, its grains turning slowly inside it; a hot core, hotter in a charm quark
    float R = uRq[ia], hv = uHv[ia];
    float breath = 1.0 + 0.05 * sin(uTime * 1.3 + aA * 2.1);
    p = uN[ia] + turnY(aOff, uTime * (0.15 + 0.25 * hash(aSeed * 5.0))) * R * breath;
    float rr = length(aOff);
    float core = 1.0 - smoothstep(0.0, 0.38, rr);
    color = mix(uCol[ia], vec3(1.0), (0.5 + 0.2 * hv) * core + 0.1 * hash(aSeed * 7.0));
    alpha = uAlpha * (rr > 1.0 ? 0.3 : 1.0) * (0.72 + (0.22 + 0.3 * hv) * core);
    size = uSize * (0.75 + 0.5 * hash(aSeed * 23.0)) * (1.0 + 0.5 * core);
    vSoft = 0.6 * core;
  } else if (aKind < 1.5) {
    // a gluon: a curl of grains from ball to ball, a wave of light along it
    p = gluon(ia, ib, aT, aP.y) + aOff * 0.012;
    float wave = 0.55 + 0.45 * pow(max(0.5 + 0.5 * sin(6.2832 * aT * 1.5 - uTime * 2.4 + aA * 1.3), 0.0), 3.0);
    color = mix(mix(uCol[ia], uCol[ib], aT), vec3(1.0), 0.5);
    alpha = uAlpha * aP.x * wave * smoothstep(0.0, 0.08, aT) * (1.0 - smoothstep(0.92, 1.0, aT));
    size = uSize * 0.62 * (0.8 + 0.4 * hash(aSeed * 13.0));
  } else if (aKind < 2.5) {
    // the sea: a quark–antiquark pair born on a gluon, flying apart a little, gone (a new place every cycle)
    float P = 1.8 + 1.4 * hash(aSeed * 3.1);
    float ph = uTime / P + hash(aSeed * 7.7);
    float cyc = floor(ph), life = fract(ph);
    float t = 0.15 + 0.7 * hash(aSeed * 1.3 + cyc * 0.37);
    vec3 at = gluon(ia, ib, t, aP.y);
    vec3 dir = normalize(vec3(hash(aSeed + cyc * 2.1) - 0.5, hash(aSeed * 2.0 + cyc * 3.3) - 0.5, hash(aSeed * 3.0 + cyc * 1.1) - 0.5));
    p = at + dir * aT * 0.3 * life;
    color = aT > 0.0 ? vec3(1.0, 0.9, 0.95) : vec3(0.75, 0.9, 1.0);
    alpha = uAlpha * aP.x * sin(3.14159 * life);
    size = uSize * 0.7;
  } else if (aKind < 3.5) {
    // a skin: its grains drift round it, its radius ripples under them (two travelling waves), it gives where a quark
    // of its own presses it from inside, and it is drawn out toward uPull
    vec4 sh = ia == 0 ? uSh[0] : uSh[1];
    vec4 pull = ia == 0 ? uPull[0] : uPull[1];
    vec3 d = turnY(normalize(aOff), uTime * 0.3 * (hash(aSeed * 3.0) - 0.5) * 2.0);
    float rip = 0.06 * sin(uTime * 1.7 + d.x * 4.0 + d.y * 2.5 + aA * 1.7) + 0.045 * sin(uTime * 1.1 - d.z * 5.0 + d.y * 3.0);
    float push = 0.0;
    for (int i = 0; i < 5; i++) {
      if (abs(uSk[i] - aA) < 0.5) {
        vec3 q = uN[i] - sh.xyz; float dq = length(q);
        float w = smoothstep(0.35, 1.0, dot(d, q / max(dq, 1e-3)));
        push = max(push, w * (dq + uRq[i] * 1.35 - sh.w));
      }
    }
    float out_ = pull.w * pow(max(dot(d, pull.xyz), 0.0), 3.0);
    p = sh.xyz + d * (sh.w * (1.0 + rip + out_) + max(push, 0.0));
    float lift = smoothstep(0.0, 0.1, rip) + 3.0 * max(push, 0.0) / max(sh.w, 0.1) + 2.0 * out_;
    color = mix(vec3(0.45, 0.68, 1.0), vec3(0.82, 0.93, 1.0), clamp(lift, 0.0, 1.0));
    alpha = uAlpha * aP.x * (0.4 + 0.6 * clamp(lift, 0.0, 1.5));
    size = uSize * 0.72;
  } else if (aKind < 4.5) {
    // what the two bodies exchange: bunches of grains that leave one skin, cross on a bowed path and enter the other,
    // over on one side and back on the other; and a thin stream along both ways
    float bunch = aT;
    float ph = mix(hash(aSeed * 7.0), (floor(hash(aSeed * 11.0) * 3.0) + (aB > 0.0 ? 0.0 : 0.5)) / 3.0 - 0.07 * pow(max(hash(aSeed * 5.3), 0.0), 2.0), bunch);   // a bunch has a head and a short tail
    float tt = fract(ph + uTime * 0.17);
    float along = aB > 0.0 ? tt : 1.0 - tt;
    vec3 a = uEx0, b = uEx1;
    float L = length(b - a);
    float bow = sin(3.14159 * along);
    vec3 mid = mix(a, b, along) + uExUp * aB * bow * 0.2 * L;
    p = mid + aOff * mix(0.3 * (0.35 + 0.65 * bow), 0.11 + 0.05 * bow, bunch);
    float ends = smoothstep(0.0, 0.12, along) * (1.0 - smoothstep(0.88, 1.0, along));
    color = mix(vec3(0.62, 0.82, 1.0), vec3(1.0), 0.75 * bunch * (1.0 - length(aOff)));
    alpha = uAlpha * aP.x * ends * mix(0.4, 0.9, bunch);
    size = uSize * mix(0.6, 0.95, bunch);
    vSoft = 0.5 * bunch * (1.0 - length(aOff));
  } else {
    // the cloud: grains through a wide ball, thicker toward its middle, turning slowly (the inner ones faster),
    // breathing; a light quark lights the cloud about it
    vec4 sh = uSh[0];
    float rr = length(aOff);
    vec3 q = turnY(aOff, uTime * (0.05 + 0.1 * hash(aSeed * 3.0)) / max(rr, 0.35));
    q.y += 0.03 * sin(uTime * 0.6 + aSeed * 40.0);
    p = sh.xyz + q * sh.w * (1.0 + 0.04 * sin(uTime * 0.5 + aSeed * 30.0));
    float lit = 0.0;
    for (int i = 0; i < 5; i++) if (uSk[i] < 0.5) { vec3 e = p - uN[i]; lit += exp(-dot(e, e) / (0.09 * sh.w * sh.w)); }
    lit = clamp(lit, 0.0, 1.0);
    color = mix(vec3(0.4, 0.6, 1.0), vec3(0.78, 0.92, 1.0), lit);
    alpha = uAlpha * aP.x * (0.55 + 1.3 * lit) * (1.0 - smoothstep(0.85, 1.0, rr));
    size = uSize * (0.6 + 0.3 * hash(aSeed * 17.0));
  }
  alpha *= uFade;
  if (alpha <= 0.002) { hide(); return; }
  place(p, size, alpha, color, aSeed);
}`
// a grain with an edge (Tokyo's `crisp`); vSoft lets a core's grain keep a soft rim, so a core glows
const FRAG = (edge, lin) => /* glsl */ `
varying vec3 vColor; varying float vAlpha; varying float vSoft;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(mix(${edge}, 0.04, vSoft), 0.5, d)) * vAlpha;
  gl_FragColor = ${lin ? 'vec4(pow(max(vColor * a, 0.0), vec3(2.2)), 1.0)' : 'vec4(vColor * a, a)'};
}`
const inBall = () => { for (;;) { const v = [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1]; if (v[0] * v[0] + v[1] * v[1] + v[2] * v[2] <= 1) return v } }
const onSphere = () => { const z = 2 * Math.random() - 1, ph = Math.random() * Math.PI * 2, q = Math.sqrt(1 - z * z); return [q * Math.cos(ph), z, q * Math.sin(ph)] }

// the molecule's orbit, and the c c̄ pair's in the hadroquarkonium: a plane through x, tipped toward a viewer in front
// and above (its normal UP), so the two are seen to go round each other and never one behind the other from the
// slide's pose
const TIP = 0.45
const UP = [0, Math.cos(TIP), Math.sin(TIP)]
// the compact state's five places: two poles and a triangle between them (c at a pole, c̄ in the triangle)
const FIVE = [[0, 0.74, 0], [0, -0.74, 0], [0.72, 0, 0], [-0.36, 0, 0.62], [-0.36, 0, -0.62]]

// each kind: its quarks, the skin each is in, its gluons [a, b, loops, weight], its skins' weights, its defaults,
// and how it all moves at world time t (→ the uniforms)
const KINDS = {
  molecule: {
    quarks: ['c', 'u', 'd', 'cbar', 'u'], skin: [0, 0, 0, 1, 1], shell: [1, 0.75],
    gluons: [[0, 1, 2.5, 1], [1, 2, 2.5, 1], [2, 0, 2.5, 1], [3, 4, 2.5, 1]], exchange: true,
    quark: 0.3, heavy: 1.4,
    move(t, N, S, E, P) {
      const a = t * 0.4, ca = Math.cos(a), sa = Math.sin(a)
      const d = [ca, -sa * Math.sin(TIP), sa * Math.cos(TIP)]          // from the baryon to the meson
      const sep = 4.4 * (1 + 0.07 * Math.sin(t * 0.23))                // loose: the distance breathes
      const A = d.map((x) => -x * sep * 0.4), B = d.map((x) => x * sep * 0.6)
      // the baryon: c near its middle, u and d on a wider loop round it
      for (let i = 0; i < 3; i++) {
        const b = t * 0.9 + i * 2.094, r = i === 0 ? 0.3 : 0.6
        N[i].set(A[0] + r * Math.cos(b), A[1] + r * 0.8 * Math.sin(b), A[2] + r * 0.7 * Math.sin(b * 0.7 + i))
      }
      // the meson: c̄ and u circling each other, the light one further out
      const b = -t * 1.3
      N[3].set(B[0] + 0.2 * Math.cos(b), B[1] + 0.12 * Math.sin(b), B[2] + 0.2 * Math.sin(b))
      N[4].set(B[0] - 0.46 * Math.cos(b), B[1] - 0.26 * Math.sin(b), B[2] - 0.46 * Math.sin(b))
      S[0].set(A[0], A[1], A[2], 1.15); S[1].set(B[0], B[1], B[2], 0.9)
      P[0].set(d[0], d[1], d[2], 0.1); P[1].set(-d[0], -d[1], -d[2], 0.12)
      E[0].set(A[0] + d[0] * 1.25, A[1] + d[1] * 1.25, A[2] + d[2] * 1.25); E[1].set(B[0] - d[0] * 1.0, B[1] - d[1] * 1.0, B[2] - d[2] * 1.0)
      E[2].set(UP[0], UP[1], UP[2])
    },
  },
  compact: {
    quarks: ['c', 'u', 'd', 'u', 'cbar'], skin: [0, 0, 0, 0, 0], shell: [1],
    gluons: [[0, 2, 2, 0.62], [0, 3, 2, 0.62], [0, 4, 2, 0.62], [1, 2, 2, 0.62], [1, 3, 2, 0.62], [1, 4, 2, 0.62], [2, 3, 2, 0.62], [3, 4, 2, 0.62], [4, 2, 2, 0.62]],
    quark: 0.29, heavy: 1.4, sea: 1.6,
    move(t, N, S, E, P) {
      // one body: the five turn together about an axis that wanders, each on a small loop of its own; it breathes
      const yaw = t * 0.45, tip = 0.5 * Math.sin(t * 0.21), roll = 0.4 * Math.sin(t * 0.17 + 1)
      const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tip), st = Math.sin(tip), cr = Math.cos(roll), sr = Math.sin(roll)
      const k = 1 + 0.05 * Math.sin(t * 1.1)
      FIVE.forEach((b, i) => {
        const x = b[0] * cr - b[1] * sr, y = b[0] * sr + b[1] * cr, z = b[2]
        const y2 = y * ct - z * st, z2 = y * st + z * ct
        const x3 = x * cy + z2 * sy, z3 = -x * sy + z2 * cy
        N[i].set(k * x3 + 0.1 * Math.sin(t * 0.9 + i * 2.1), k * y2 + 0.09 * Math.cos(t * 0.75 + i), k * z3 + 0.09 * Math.sin(t * 0.6 + i * 1.7))
      })
      S[0].set(0, 0, 0, 1.28); S[1].set(0, 0, 0, 0)
      P[0].set(0, 1, 0, 0); P[1].set(0, 1, 0, 0)
    },
  },
  // slide 7's pentaquark, full screen: the five always apart (a letter stands on each), turning together as one
  // body, each on a small loop of its own (1.0.0's places and motion)
  spread: {
    quarks: ['u', 'u', 'd', 'c', 'cbar'], skin: [0, 0, 0, 0, 0], shell: [1], gluons: [],
    quark: 0.46, heavy: 1,
    move(t, N, S, E, P) {
      const B = [[-1.05, 0.85, 0.35], [-1.2, -0.8, -0.3], [0.05, -0.1, -0.9], [1.1, 0.8, 0.2], [1.0, -0.9, 0.45]]
      const a = t * 0.22, ca = Math.cos(a), sa = Math.sin(a), tip = 0.25 * Math.sin(t * 0.13)
      B.forEach((b, i) => {
        const x = ca * b[0] + sa * b[2], z = -sa * b[0] + ca * b[2], y = b[1] * Math.cos(tip) - z * Math.sin(tip)
        N[i].set(x + 0.16 * Math.sin(t * 0.9 + i * 2.1), y + 0.14 * Math.cos(t * 0.75 + i), z * Math.cos(tip) + b[1] * Math.sin(tip) + 0.14 * Math.sin(t * 0.6 + i * 1.7))
      })
      S[0].set(0, 0, 0, 2.45); S[1].set(0, 0, 0, 0)
      P[0].set(0, 1, 0, 0); P[1].set(0, 1, 0, 0)
    },
  },
  hadroquarkonium: {
    quarks: ['c', 'cbar', 'u', 'u', 'd'], skin: [1, 1, 0, 0, 0], shell: [0.5, 0.62],   // skin 0 the cloud's faint edge, skin 1 the core's
    gluons: [[0, 1, 2, 1]], cloud: true,
    quark: 0.28, heavy: 1.4,
    move(t, N, S, E, P) {
      const a = t * 1.5
      const x = 0.52 * Math.cos(a), y = -0.52 * Math.sin(a) * Math.sin(TIP), z = 0.52 * Math.sin(a) * Math.cos(TIP)
      N[0].set(x, y, z); N[1].set(-x, -y, -z)
      // the light quarks far out, each on a wide tilted loop of its own
      for (let i = 0; i < 3; i++) {
        const b = t * (0.3 + 0.045 * i) + i * 2.094, tilt = 0.25 + 0.55 * i, r = 2.0 + 0.14 * Math.sin(t * 0.31 + i * 2)
        N[2 + i].set(r * Math.cos(b), r * Math.sin(b) * Math.sin(tilt), r * Math.sin(b) * Math.cos(tilt))
      }
      S[0].set(0, 0, 0, 2.55); S[1].set(0, 0, 0, 1.04)
      P[0].set(0, 1, 0, 0); P[1].set(0, 1, 0, 0)
    },
  },
}

// fewer grains on a weaker tier (a share f of them), each a little larger and brighter, so the form keeps its
// light (a grain's light is its area times alpha^2.2)
const TIER = [1, 0.75, 0.5, 0.36]

// the form alone: its points, its uniforms, its quarks' places and the step that moves them (the stage's builder
// below wraps it; Tokyo's slide 7 takes it as it is, with `display`: the pentaquark its recipes end on)
export function createInterior(o, { thin = 1 } = {}) {
  const K = KINDS[o.kind] || KINDS.compact
  const f = Math.min(1, Math.max(0.1, thin))
  const count = (n) => Math.max(1, Math.round(n * f))
  const light = count(o.grains ?? 650), heavyN = count((o.grains ?? 650) * 1.75)
  const rq = o.quark ?? K.quark, hv = o.heavy ?? K.heavy
  const perQuark = K.quarks.map((q) => (HEAVY[q] && hv > 1 ? heavyN : light))
  const perSkin = K.shell.map((w) => count((o.shell ?? 3400) * (w < 1 ? 0.8 : 1)))
  const perCurl = count(o.curl ?? 520), perSea = 2 * Math.round(count((o.sea ?? 130) * (K.sea ?? 1)) / 2)
  const nEx = K.exchange ? count(o.exchange ?? 1040) : 0, nCloud = K.cloud ? count(o.cloud ?? 11000) : 0
  const N = perQuark.reduce((a, b) => a + b, 0) + perSkin.reduce((a, b) => a + b, 0) + K.gluons.length * (perCurl + perSea) + nEx + nCloud
  const aOff = new Float32Array(N * 3), aSeed = new Float32Array(N), aKind = new Float32Array(N), aA = new Float32Array(N), aB = new Float32Array(N), aT = new Float32Array(N), aP = new Float32Array(N * 2)
  let n = 0
  const put = (off, kind, a, b = 0, t = 0, w = 1, loops = 0, seed = Math.random()) => { aOff.set(off, n * 3); aSeed[n] = seed; aKind[n] = kind; aA[n] = a; aB[n] = b; aT[n] = t; aP[n * 2] = w; aP[n * 2 + 1] = loops; n++ }
  K.quarks.forEach((_, q) => {
    for (let i = 0; i < perQuark[q]; i++) {
      // a core (one in six), the ball, and one in ten a halo just outside (the cover's)
      const u = onSphere(), k = Math.random()
      const r = k < 0.16 ? 0.3 * Math.pow(Math.random(), 0.7) : k < 0.9 ? 0.35 + 0.65 * Math.pow(Math.random(), 0.6) : 1 + 0.35 * Math.random()
      put(u.map((x) => x * r), 0, q)
    }
  })
  for (const [a, b, loops, w] of K.gluons) {
    for (let i = 0; i < perCurl; i++) put(onSphere(), 1, a, b, (i + Math.random()) / perCurl, w * 1.25, loops)
    // the two of a pair share a seed: same place, same cycle
    for (let i = 0; i < perSea; i++) put([0, 0, 0], 2, a, b, i % 2 ? 1 : -1, w * 0.8, loops, (Math.floor(i / 2) * 0.6180339 + a * 0.37 + b * 0.11) % 1)
  }
  K.shell.forEach((w, s) => { for (let i = 0; i < perSkin[s]; i++) put(onSphere(), 3, s, 0, 0, w) })
  for (let i = 0; i < nEx; i++) { const v = inBall(); put(v, 4, 0, i % 2 ? 1 : -1, i < nEx * 0.52 ? 1 : 0) }
  for (let i = 0; i < nCloud; i++) {
    // from just outside the core's skin to the cloud's edge, thicker toward the middle
    const u = onSphere(), r = 0.4 + 0.6 * Math.pow(Math.random(), 1.25)
    put(u.map((x) => x * r), 5, 0, 0, 0, 0.85)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(new Float32Array(N * 3), 3))
  for (const [k, arr, sz] of [['aOff', aOff, 3], ['aSeed', aSeed, 1], ['aKind', aKind, 1], ['aA', aA, 1], ['aB', aB, 1], ['aT', aT, 1], ['aP', aP, 2]]) geo.setAttribute(k, new BufferAttribute(arr, sz))
  const uN = Array.from({ length: 5 }, () => new Vector3()), uSh = [new Vector4(), new Vector4()], uPull = [new Vector4(0, 1, 0, 0), new Vector4(0, 1, 0, 0)]
  const uEx = [new Vector3(), new Vector3(1, 0, 0), new Vector3(0, 1, 0)]
  const crisp = o.crisp ?? true
  const mat = material(VERT, {
    uN: { value: uN }, uCol: { value: K.quarks.map((q) => new Color(COL[q])) },
    uRq: { value: K.quarks.map((q) => rq * (HEAVY[q] ? hv : 1)) }, uHv: { value: K.quarks.map((q) => (HEAVY[q] && hv > 1 ? 1 : 0)) }, uSk: { value: K.skin.slice() },
    uSh: { value: uSh }, uPull: { value: uPull }, uEx0: { value: uEx[0] }, uEx1: { value: uEx[1] }, uExUp: { value: uEx[2] },
    uSize: { value: (o.size ?? 1.15) * Math.pow(f, -0.25) }, uAlpha: { value: (o.alpha ?? 0.62) * Math.pow(f, -0.227) }, uFade: { value: 1 },
    uCurl: { value: o.curlRadius ?? 0.3 },
  })
  // `display` (Tokyo's slide 7, its own scene with no stage behind it to turn linear light into the screen's): the
  // grain's colour as it is, not raised to 2.2
  mat.fragmentShader = FRAG(crisp ? '0.32' : '0.04', !o.display)
  const pts = new Points(geo, mat); pts.frustumCulled = false
  const u = mat.uniforms
  K.move(0, uN, uSh, uEx, uPull)
  return { points: pts, uniforms: u, quarks: K.quarks, centres: uN, radius: rq, radii: u.uRq.value, grains: N, move(t) { u.uTime.value = t; K.move(t, uN, uSh, uEx, uPull) } }
}

function buildInterior(o, ctx) {
  const tier = Math.min(3, Math.max(0, ctx?.tier ?? 0))
  const f = createInterior(o, { thin: TIER[tier] })
  const g = new Group(); g.add(f.points)
  g.position.set(o.pos?.[0] || 0, o.pos?.[1] || 0, o.pos?.[2] || 0)
  // a step by `name` (none: always shown, as Tokyo's); the form fades to it over 1.5 s
  let want = o.name ? (state.has(o.name) && state.get(o.name) >= 1 ? 1 : 0) : 1, show = want, last = null
  const unlisten = o.name ? listen(o.name, (k) => { want = k >= 1 ? 1 : 0 }) : () => {}
  let warm = 4   // drawn hidden for its first frames: the program compiles and the buffers upload at boot, not on its slide
  f.uniforms.uFade.value = show
  return {
    group: g, labels: [], frameScale: f.uniforms.uPixelRatio,
    api: { arm() {}, assemble(t, onDone) { onDone?.() }, busy: () => Math.abs(want - show) > 0.001 },
    update(t) {
      const dt = last == null ? 0 : Math.min(0.1, Math.max(0, t - last)); last = t
      show += Math.sign(want - show) * Math.min(Math.abs(want - show), dt / 1.5)
      if (warm > 0) warm--
      g.visible = show > 0.001 || warm > 0
      f.uniforms.uFade.value = show * show * (3 - 2 * show)
      if (g.visible) f.move(t)
    },
    dispose: unlisten,
  }
}

export const VERSION = meta.version
export function install(registerBuilder) {
  registerBuilder('pentaquark-interior', buildInterior, { fields: ['pos', 'kind'] })   // `name` (optional) steps it
}
