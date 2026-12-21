// a builder's shader in a string; JS's Math.pow is not GLSL's
export const n = Math.pow(-2, 2);
export const frag = /* glsl */ `
  float k = pow(${'uK'} - 0.5, 3.0);
`;
