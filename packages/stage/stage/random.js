// Seeded randomness for what a builder makes after its data comes (rc.10). The recorder and slidev-stage-shots seed
// Math.random before the deck runs, so what is drawn in a fixed order is the same in every take; but a build that waits
// for a fetch, an image's decode or the stage's gate draws from that one stream whenever its data happens to come, and
// two takes of one recipe then differ (the LPPM finale study: SSIM 0.75 at 3 s, from a takeover's grains drawn in an
// asynchronous build). Each such build draws from a stream of its own, seeded by its key (the object's type, name and
// place) and the take's seed (globalThis.__stageSeed: the recorder's --seed; 1 by default).
//
//   seededRandom(key) → () => [0, 1)   mulberry32, seeded by the key's hash and the take's seed
//   withRandom(rand, fn) → fn()        Math.random is `rand` while fn runs (synchronously), then as it was
//   objectKey(type, o) → the key of an object: its type, name and pos
// A builder has ctx.random(key) (a stream) and ctx.seeded(key, fn) (fn with Math.random seeded), for its own
// asynchronous parts.
const hash = (s) => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
export function seededRandom(key, seed = globalThis.__stageSeed ?? 1) {
  let a = (hash(String(key)) ^ Math.imul((Number(seed) >>> 0) || 1, 0x9E3779B1)) >>> 0 || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function withRandom(rand, fn) {
  const was = Math.random;
  Math.random = rand;
  try { return fn(); } finally { Math.random = was; }
}
export const objectKey = (type, o) => `${type}:${o?.name ?? ''}:${JSON.stringify(o?.pos ?? null)}`;
