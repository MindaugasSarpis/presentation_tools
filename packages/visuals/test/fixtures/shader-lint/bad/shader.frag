// pow(q, 2.0) in a comment is not a call
varying vec3 vColor; varying float vD;
uniform float uGain;
void main() {
  float a = pow(vD, 2.);                                // flagged: vD may be negative
  float r = pow(1.0 - max(dot(vColor, vColor), 0.0), 5.0); // flagged: max inside, not around
  float s = pow(max(vD, 0.0) - 0.5, 2.0);               // flagged: the max does not span the base
  gl_FragColor = vec4(pow(vColor * uGain, vec3(2.2)), a + r + s);   // flagged
}
