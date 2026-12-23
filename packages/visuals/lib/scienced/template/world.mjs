// The escape of __ID__'s scene spec (scene.yaml, part `world`, form gltf-builder): everything the explainer draws,
// on the shared helpers (slidev-addon-visuals/lib/scienced/kit.mjs). The template's pieces, each under its own node:
//
//   pendulum  a stand, a string and a bob swinging ±8° (clip pendulum_swing, one period, repeating)
//   scale     a bar one string length long, beside the stand
//
// The numbers drawn and said are PENDULUM's (the test computes the period again). What is this model's own
// (facts.md, "The model's own choices"): the sizes of the stand and the bob, the colours, the amplitude.
// Light: everything unlit (KHR_materials_unlit); nothing casts a shadow.
//
//   build(g, ctx) → { clips, anchors, stats }
import { Geo, quat, linRgb } from 'slidev-addon-visuals/lib/scienced/shapes.mjs';
import { scene, statsOf, rad, BOTH } from 'slidev-addon-visuals/lib/scienced/kit.mjs';

/** The pendulum the text speaks of: length (m), g (m/s²), the swing's half-angle (degrees). */
export const PENDULUM = Object.freeze({ length: 1, g: 9.81, amplitude: 8 });
export const period = ({ length, g } = PENDULUM) => 2 * Math.PI * Math.sqrt(length / g);

export async function build(g) {
  const { anchors, clips, unlit, put, empty, track } = scene(g);
  const solid = unlit('solid', [1, 1, 1, 1], BOTH);
  const C = { steel: linRgb(0.60, 0.65, 0.72), bob: linRgb(1.0, 0.56, 0.16), string: linRgb(0.85, 0.87, 0.9), grey: linRgb(0.55, 0.58, 0.63) };
  const rgba = (c) => [c[0], c[1], c[2], 1];
  const L = PENDULUM.length, top = L + 0.12;

  // the stand: a post and an arm, the pivot at the arm's end
  g.node({ name: 'pendulum' });
  const stand = new Geo().box([-0.2, top / 2, 0], [0.03, top, 0.03], rgba(C.steel)).box([0, top, 0], [0.43, 0.025, 0.025], rgba(C.steel));
  put('stand', 'pendulum', stand, { material: solid });
  // the swinging part: its origin is the pivot, the string hangs down -y
  g.node({ name: 'swing', parent: 'pendulum', t: [0.2, top, 0] });
  put('string', 'swing', new Geo().box([0, -L / 2, 0], [0.006, L, 0.006], rgba(C.string)), { material: solid });
  put('bob', 'swing', new Geo().sphere([0, -L, 0], 0.05, 24, 16, rgba(C.bob)), { material: solid });
  empty('label_bob', 'swing', [0.07, -L, 0]);
  empty('label_string', 'swing', [0.02, -L / 2, 0]);

  // the scale: one string length, upright, left of the post
  g.node({ name: 'scale', parent: 'pendulum' });
  put('scale_bar', 'scale', new Geo().box([-0.32, top - L / 2, 0], [0.012, L, 0.012], rgba(C.grey)).box([-0.32, top, 0], [0.06, 0.008, 0.008], rgba(C.grey)).box([-0.32, top - L, 0], [0.06, 0.008, 0.008], rgba(C.grey)), { material: solid });
  empty('label_scale', 'scale', [-0.3, top - L / 2, 0]);

  // one period of the swing, from the far left, as rotation keys about z
  const T = period(), n = 24;
  track('pendulum_swing', 'swing', 'rotation', Array.from({ length: n + 1 }, (_, k) => [T * k / n, ...quat.axis([0, 0, 1], rad(-PENDULUM.amplitude * Math.cos(2 * Math.PI * k / n)))]));

  return { clips, anchors, stats: (o) => statsOf(o, { mid: { pendulum: { ...PENDULUM, period: Math.round(T * 1000) / 1000 } } }) };
}
