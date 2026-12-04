// The takeover's looks, plain (no three.js): the element and the deck check (bin/check.mjs) read them.
//   'overlay'  (rc.3/rc.4) the grains are the still, drawn after the post chain
//   'world'    (rc.5) rc.2's bright cloud, drawn in the world under bloom, tone mapping and vignette
//   'seamless' (rc.6) the 'overlay' grains at the pose, cross-faded into the 'world' grains as the camera leaves it
export const LOOKS = ['overlay', 'world', 'seamless'];
const list = (a) => a.map((t) => `'${t}'`).join(', ').replace(/, ([^,]*)$/, ' or $1');
// the look a prop names, or a TypeError that says what the looks are
export function lookOf(look, fallback = 'overlay') {
  const l = look ?? fallback;
  if (!LOOKS.includes(l)) throw new TypeError(`takeover: look is ${list(LOOKS)}, not '${l}'`);
  return l;
}
