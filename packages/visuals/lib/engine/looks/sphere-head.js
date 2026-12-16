// What the crisp and glow looks share: a grain as a small disc with a one-pixel edge, placed to the sub-pixel, on a
// sphere frame that the stage turns (uRot) — globe 2.0.0's HEAD, word for word, so a migrated grain is drawn with the
// same arithmetic. And the program's frame: per-part channel arrays the sequence fills (sequence.js), a main that
// sends each grain to its part's function, and GLSL literals written from the spec's numbers.
//
//   HEAD                      uniforms uTime, uView, uR, uFar, uZ0, uTwinkle, uMaxPS, uRot; varyings vColor, vAlpha, vD,
//                             vPS; ease, hide, disc, reach, pxPer, drawn, lineGain, areaGain
//   glslFloat(x) → '2.0'      a float literal (the shortest decimal that is x)
//   channels(n)               uniform float uLevel[n], uClock[n], uDim[n], uLitOn[n]
//   dispatch(fns)             void main() calling part_<k>() for the grain's aPart
export const HEAD = /* glsl */ `
uniform float uTime, uView, uR, uFar, uZ0, uTwinkle, uMaxPS;
uniform mat3 uRot;
varying vec3 vColor; varying float vAlpha, vD, vPS;
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vColor = vec3(0.0); vAlpha = 0.0; vD = 0.0; vPS = 1.0; }
// a grain d pixels across on a frame 900 px high: a disc with a one-pixel edge. Under a pixel it is drawn a
// pixel wide and dimmed by the share of the pixel it covers, so a small screen is not brighter.
void disc(float d, float alpha) {
  d *= uView;
  float cov = min(1.0, d * d);
  d = max(d, 1.0);
  vD = d; vPS = min(d + 2.0, uMaxPS); gl_PointSize = vPS; vAlpha = alpha * cov;
}
// how a grain's size follows the camera: as a thing in the world would between 0.7 and 1.6 of its size at the
// close view (uZ0 from the camera), held there beyond, so the far view keeps thin lines and a pass close by no blobs
float reach(float z) { return clamp(uZ0 / max(z, 0.05), 0.7, 1.6); }
// a world unit in pixels at depth z, and a grain's drawn width in pixels
float pxPer(float z) { return 450.0 * uView * projectionMatrix[1][1] / max(z, 0.05); }
float drawn(float d) { return max(d * uView, 1.0); }
// grains sp pixels apart, each d across: where they overlap each gives up its share (in light, hence the
// root), so a line is as bright from far as from near and a dense one does not burn to white; a field gives
// up a little less than its share, so the land still reads from far
float lineGain(float sp, float d) { return pow(min(1.0, sp / d), 0.4545); }
float areaGain(float sp, float d) { return pow(min(1.0, sp * sp / (0.8 * d * d)), 0.3); }
`

export function glslFloat(x) {
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new Error(`a look's number ${JSON.stringify(x)} is not finite`)
  return Number.isInteger(x) ? `${x}.0` : String(x)
}

export const channels = (n) => `uniform float uLevel[${n}], uClock[${n}], uDim[${n}], uLitOn[${n}];`

export function dispatch(n) {
  if (n === 1) return 'void main() { part_0(); }'
  const lines = ['void main() {', '  int k = int(aPart + 0.5);']
  for (let k = 0; k < n; k++) lines.push(`  ${k ? 'else ' : ''}${k < n - 1 ? `if (k == ${k}) ` : ''}part_${k}();`)
  lines.push('}')
  return lines.join('\n')
}
