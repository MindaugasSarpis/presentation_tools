// hex-board's two drawn things: a hexagonal photo tile with thickness, and a plain photograph. Both are drawn in
// the picture layer (layer.js): the colours written here are display values, as a page's <img> has them.
//
// The tile is HexTile's (outreach_talks talks/2026_12_02_LDFK/setup/HexTile.vue, LPPM's copy), measure for
// measure, on a tile one unit wide (0.866 high):
//   the photo   in a box inset by the rim (3/130), laid as `object-fit: cover` with the person's own
//               `object-position` and a `scale(zoom)` about that point; where the photo does not reach, the
//               face's gradient shows, as in the page
//   the gloss   a dark foot under the name (transparent at half height to rgba(3, 12, 30, 0.82) at the
//               foot) over a light from the upper left (white 0.3 fading out by 30 %, black 0.34 coming in
//               from 68 %, along 140°)
//   the name    0.12 of the width, its foot 19 % up the tile, white with a soft dark shadow
//   left        `grayscale(1) brightness(0.6)` on the photo, a grey rim, the name #e8eef6
//   the lead    a lighter rim
//   open        an outlined dark plate with a plus, no thickness to speak of
// What is new is that it is a solid: the rim is a chamfer and the sides are sides, lit by one light from the
// upper left as the tile turns (a diffuse term and a narrow highlight). The face is not lit: at rest, seen
// square on, a face on the tile has the photograph's own colours.
import { BufferGeometry, BufferAttribute, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three'
import { PICTURE_BLEND } from './layer.js'
import { HEX } from './layout.js'
import { objectPosition } from './fields.js'

export const RIM = 3 / 130
export const BOX = [1 - 2 * RIM, HEX - 2 * RIM]   // the photo's box, in tile widths

// a hexagonal prism one unit wide, its face at z = +thick / 2: the face (the photo's hexagon), the chamfer
// (the rim), six sides, the back
export function tileGeometry({ thick = 0.18, chamfer = 0.022 } = {}) {
  const sx = BOX[0], sy = BOX[1] / HEX
  const outer = (k) => [0.5 * Math.cos(k * Math.PI / 3), 0.5 * Math.sin(k * Math.PI / 3)]
  const inner = (k) => { const [x, y] = outer(k); return [x * sx, y * sy] }
  const zf = thick / 2, zc = zf - chamfer, zb = -thick / 2
  const pos = [], nor = [], part = [], along = []
  const tri = (a, b, c, n, p, v) => {
    const N = n || (() => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; const x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...x); return x.map((q) => q / l) })()
    for (const [q, vv] of [[a, v[0]], [b, v[1]], [c, v[2]]]) { pos.push(...q); nor.push(...N); part.push(p); along.push(vv) }
  }
  for (let k = 0; k < 6; k++) {
    const i0 = inner(k), i1 = inner(k + 1), o0 = outer(k), o1 = outer(k + 1)
    tri([0, 0, zf], [...i0, zf], [...i1, zf], [0, 0, 1], 0, [0, 0, 0])
    tri([...i0, zf], [...o0, zc], [...o1, zc], null, 1, [0, 1, 1]); tri([...i0, zf], [...o1, zc], [...i1, zf], null, 1, [0, 1, 0])
    const a = (k + 0.5) * Math.PI / 3, n = [Math.cos(a), Math.sin(a), 0]
    tri([...o0, zc], [...o0, zb], [...o1, zb], n, 2, [0, 1, 1]); tri([...o0, zc], [...o1, zb], [...o1, zc], n, 2, [0, 1, 0])
    tri([0, 0, zb], [...o1, zb], [...o0, zb], [0, 0, -1], 3, [0, 0, 0])
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('aPart', new BufferAttribute(new Float32Array(part), 1))
  g.setAttribute('aAlong', new BufferAttribute(new Float32Array(along), 1))
  g.computeBoundingSphere()
  return g
}

// A photo as sharp as a page shows it, and steady as it turns. Shown at more than about 0.6 of its size (under
// 0.7 texels a pixel) it is read with one bilinear tap; smaller, with four taps a pixel on a rotated grid, each a
// level sharper than the pixel's own, so it keeps its detail and does not shimmer while the tile flies. Both
// are a little softer than the picture averaged over each pixel (a tap is a tent over its texels), and a browser's
// <img> is sharper still; `uSharp` gives that back, as an unsharp mask against the next coarser level, measured
// by check/fidelity.mjs so that the mean step between neighbouring pixels is the source's own. Nothing is added to
// a photo shown larger than it is.
const TAPS = /* glsl */ `
uniform float uSharp;
vec3 taps(sampler2D t, vec2 uv) {
  vec2 sz = vec2(textureSize(t, 0));
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  float lod = 0.5 * log2(max(max(dot(dx * sz, dx * sz), dot(dy * sz, dy * sz)), 1e-8));
  vec3 one = textureLod(t, uv, 0.0).rgb;
  vec3 four = 0.25 * (texture2D(t, uv + 0.125 * dx + 0.375 * dy, -1.0).rgb + texture2D(t, uv - 0.125 * dx - 0.375 * dy, -1.0).rgb
                    + texture2D(t, uv + 0.375 * dx - 0.125 * dy, -1.0).rgb + texture2D(t, uv - 0.375 * dx + 0.125 * dy, -1.0).rgb);
  vec3 c = mix(one, four, smoothstep(0.7, 1.2, lod));
  vec3 soft = textureLod(t, uv, max(lod, 0.0) + 1.0).rgb;
  // (measured: the one tap wants 0.4 of what the four want)
  return clamp(c + uSharp * mix(0.4, 1.0, smoothstep(0.7, 1.2, lod)) * smoothstep(-0.3, 0.3, lod) * (c - soft), 0.0, 1.0);
}`

const TILE_VERT = /* glsl */ `
attribute float aPart, aAlong;
uniform float uThick;
varying vec2 vP; varying vec3 vN, vW; varying float vPart, vAlong;
void main() {
  vec3 p = position; p.z *= uThick;
  vP = position.xy; vPart = aPart; vAlong = aAlong;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const TILE_FRAG = /* glsl */ `
uniform sampler2D uPhoto, uNames;
uniform vec2 uBox, uImg, uOff, uOrigin;
uniform float uZoom, uAlpha, uDim, uGrey, uLead, uOpen, uHasName;
uniform vec4 uName;
uniform vec3 uLight;
varying vec2 vP; varying vec3 vN, vW; varying float vPart, vAlong;
${TAPS}
const float HEX = 0.8660254;
vec3 hexc(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
// the face's gradient (150°, over the tile's box): the rim, and what shows where the photo does not reach
vec3 rim(vec2 p) {
  float t = clamp((p.x * 0.5 - p.y * HEX) / 1.25 + 0.5, 0.0, 1.0);
  vec3 a = t < 0.30 ? mix(hexc(230., 244., 255.), hexc(124., 196., 245.), t / 0.30)
         : t < 0.62 ? mix(hexc(124., 196., 245.), hexc(43., 108., 176.), (t - 0.30) / 0.32)
                    : mix(hexc(43., 108., 176.), hexc(13., 43., 85.), (t - 0.62) / 0.38);
  vec3 lead = t < 0.40 ? mix(vec3(1.0), hexc(201., 232., 255.), t / 0.40) : mix(hexc(201., 232., 255.), hexc(124., 196., 245.), (t - 0.40) / 0.60);
  vec3 grey = mix(hexc(91., 107., 128.), hexc(35., 50., 70.), t);
  return mix(mix(a, lead, uLead), grey, uGrey);
}
// how far inside the tile's own hexagon, in tile widths
float inHex(vec2 p) { vec2 q = abs(p); return HEX * 0.5 - max(q.y, q.x * HEX + q.y * 0.5); }
void main() {
  vec3 n = normalize(vN), V = normalize(cameraPosition - vW);
  float nl = max(dot(n, uLight), 0.0);
  float sp = pow(max(dot(reflect(-uLight, n), V), 0.0), 28.0);
  // every derivative and every lookup whose level comes from them, before the branches on vPart: a branch on a
  // varying leaves them undefined in the 2×2 quads that straddle it (the face's edge, the rim's, the sides').
  // vP runs on across the face's edge into the rim, so the face's derivatives there are its own
  float d = inHex(vP), wd = max(fwidth(d), 1e-5);   // (fwidth is 0 where d does not change: on the sides)
  vec2 q = abs(vP);
  float bar = min(max(q.x - 0.092, q.y - 0.0125), max(q.y - 0.092, q.x - 0.0125));
  float wb = max(fwidth(bar), 1e-5);
  vec2 b = vec2(vP.x + 0.5 * uBox.x, 0.5 * uBox.y - vP.y);
  vec2 b0 = uOrigin + (b - uOrigin) / uZoom;
  vec2 uv = (b0 - uOff) / uImg;
  vec3 img = taps(uPhoto, uv);
  vec2 fw = fwidth(b0) * 0.5 + 1e-6;
  // the name: its line 0.12 high, the line's foot 19 % up the tile; the cell is a tile wide and two lines high
  vec2 nuv = vec2(vP.x + 0.5, (-0.5 * HEX + 0.19 * HEX + 0.06 + 0.12 - vP.y) / 0.24);
  vec4 nm = texture2D(uNames, uName.xy + clamp(nuv, 0.0, 1.0) * uName.zw, -0.5);
  vec3 col;
  if (uOpen > 0.5) {
    // an open place: a 2/130 outline, a dark plate, a plus
    vec3 plate = hexc(9., 24., 48.), line = hexc(69., 116., 139.);
    col = mix(line, plate, smoothstep(2.0 / 130.0 - wd, 2.0 / 130.0 + wd, d));
    col = mix(col, hexc(186., 230., 253.), 0.9 * (1.0 - smoothstep(-wb, wb, bar)));
    if (vPart > 2.5) col = plate;
  } else if (vPart < 0.5) {
    // the face: the photo in its box, as the page lays it
    float g = dot(img, vec3(0.2126, 0.7152, 0.0722));
    img = mix(img, vec3(g) * 0.6, uGrey);
    vec2 e = min(b0, uBox - b0);
    float inside = smoothstep(-fw.x, fw.x, e.x) * smoothstep(-fw.y, fw.y, e.y);
    col = mix(rim(vP), img, inside);
    // the gloss: a light from the upper left, then the dark foot
    float t2 = dot(b - 0.5 * uBox, vec2(0.6428, 0.7660)) / (uBox.x * 0.6428 + uBox.y * 0.7660) + 0.5;
    float aw = 0.3 * (1.0 - clamp(t2 / 0.30, 0.0, 1.0)), ak = 0.34 * clamp((t2 - 0.68) / 0.32, 0.0, 1.0);
    col = col * (1.0 - aw) + aw;
    col *= 1.0 - ak;
    float af = 0.82 * clamp((b.y / uBox.y - 0.5) / 0.5, 0.0, 1.0);
    col = mix(col, hexc(3., 12., 30.), af);
    if (uHasName > 0.5 && nuv.x > 0.0 && nuv.x < 1.0 && nuv.y > 0.0 && nuv.y < 1.0) {
      nm.rgb *= mix(vec3(1.0), hexc(232., 238., 246.), uGrey);
      col = col * (1.0 - nm.a) + nm.rgb / max(sqrt(max(uDim, 0.0)), 1e-3);   // a tile that has stepped back keeps more of its name's light than of its photo's
    }
  } else if (vPart < 1.5) {
    // the rim, a chamfer: the face's gradient under the light
    col = rim(vP) * (0.70 + 0.42 * nl) + 0.55 * sp;
  } else if (vPart < 2.5) {
    vec3 side = vAlong < 0.55 ? mix(hexc(27., 79., 134.), hexc(10., 34., 68.), vAlong / 0.55) : mix(hexc(10., 34., 68.), hexc(6., 20., 43.), (vAlong - 0.55) / 0.45);
    side = mix(side, hexc(10., 20., 36.), uGrey);
    col = side * (0.55 + 1.1 * nl) + 0.22 * sp;
  } else {
    // the back: a dark plate with a fine line round it
    vec3 plate = mix(hexc(10., 34., 68.), hexc(6., 20., 43.), clamp(0.5 - vP.y, 0.0, 1.0));
    col = mix(hexc(43., 108., 176.), plate, smoothstep(0.02 - wd, 0.02 + wd, d)) * (0.6 + 0.8 * nl) + 0.12 * sp;
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0) * uDim * uAlpha, uAlpha);
}`

// object-fit: cover with an object-position and a scale about it, as uniforms: the image w × h in a box. `pos` as
// CSS reads it (fields.js); none: HexTile's own '50% 22%'
export function framing(iw, ih, box, pos, zoom = 1) {
  const [bw, bh] = box
  const s = Math.max(bw / iw, bh / ih), w = iw * s, h = ih * s
  const [px, py] = objectPosition(pos, [0.5, 0.22])
  const z = typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0 ? zoom : 1
  return { img: [w, h], off: [(bw - w) * px, (bh - h) * py], origin: [px * bw, py * bh], zoom: z }
}

export function tileMaterial({ names, light }) {
  return new ShaderMaterial({
    vertexShader: TILE_VERT, fragmentShader: TILE_FRAG, ...PICTURE_BLEND,
    uniforms: {
      uPhoto: { value: null }, uNames: { value: names },
      uBox: { value: new Vector2(...BOX) }, uImg: { value: new Vector2(...BOX) }, uOff: { value: new Vector2(0, 0) }, uOrigin: { value: new Vector2(BOX[0] / 2, BOX[1] / 2) }, uZoom: { value: 1 },
      uName: { value: new Vector4(0, 0, 1, 1) }, uHasName: { value: 0 },
      uAlpha: { value: 0 }, uDim: { value: 1 }, uGrey: { value: 0 }, uLead: { value: 0 }, uOpen: { value: 0 }, uThick: { value: 1 }, uSharp: { value: 0 },
      uLight: { value: light },
    },
  })
}

// ---- a plain photograph -------------------------------------------------------------------------
// A rectangle with the photo laid in it as `object-fit: cover`, its corners rounded a little, and inside the
// frame a slow push toward a point and a drift (LPPM's <SlowDrift>): uKen = (scale, origin x, origin y, -),
// uDrift = (scale, shift x, shift y, -), in shares of the frame.
const PANEL_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const PANEL_FRAG = /* glsl */ `
uniform sampler2D uPhoto;
uniform vec2 uSize, uFit, uFitOff;   // the panel in units; the image's size and corner in the frame (cover), in shares of it
uniform vec4 uKen, uDrift;
uniform float uAlpha, uRadius;
varying vec2 vUv;
${TAPS}
void main() {
  vec2 f = vec2(vUv.x, 1.0 - vUv.y);                         // the frame, y down
  f = 0.5 + (f - 0.5 - uDrift.yz) / max(uDrift.x, 1e-3);    // the drift, about the frame's middle
  f = uKen.yz + (f - uKen.yz) / max(uKen.x, 1e-3);          // the push, about its own point
  vec3 col = taps(uPhoto, (f - uFitOff) / uFit);
  // the rounded corners
  // (the whole signed distance, inside too: with radius 0 the outer part alone is 0 everywhere, and the edge's
  // smoothstep had equal edges)
  vec2 q = abs(vUv - 0.5) * uSize - 0.5 * uSize + uRadius;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius, w = max(fwidth(d), 1e-5);
  float a = uAlpha * (1.0 - smoothstep(-w, w, d));
  gl_FragColor = vec4(col * a, a);
}`

export function panelMaterial() {
  return new ShaderMaterial({
    vertexShader: PANEL_VERT, fragmentShader: PANEL_FRAG, ...PICTURE_BLEND,
    uniforms: {
      uPhoto: { value: null }, uSize: { value: new Vector2(4, 3) }, uFit: { value: new Vector2(1, 1) }, uFitOff: { value: new Vector2(0, 0) },
      uKen: { value: new Vector4(1, 0.5, 0.5, 0) }, uDrift: { value: new Vector4(1, 0, 0, 0) }, uAlpha: { value: 0 }, uRadius: { value: 0.04 }, uSharp: { value: 0 },
    },
  })
}

export const LIGHT = new Vector3(-0.42, 0.62, 0.66).normalize()
