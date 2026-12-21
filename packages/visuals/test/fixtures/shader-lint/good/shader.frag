varying vec3 vColor; varying float vD;
uniform float uGain;
void main() {
  float a = pow(max(vD, 0.), 2.);
  float r = pow(clamp(1.0 - dot(vColor, vColor), 0.0, 1.0), 5.0);
  float s = pow(abs(vD - 0.5), 2.0) + pow(2.0, vD) + pow(.5, vD);
  gl_FragColor = vec4(pow(max(vColor * uGain, 0.0), vec3(2.2)), a + r + s);
}
