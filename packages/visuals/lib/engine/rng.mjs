// The engine's random numbers (docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md §3.2). Pure JS:
// the stage, the compiler and the checks draw the same numbers.
//
//   seeded(seed) → { random, gauss }   mulberry32 and a Box-Muller normal, exactly as lhc-fcc-rings/builder.js
//                                       1.0.0 drew them (a migrated unit gets its grains bit for bit)
//   partSeed(seed, id) → uint32        a part's own seed under `rng: part`: FNV-1a over "<seed>:<id>", so adding,
//                                       removing or reordering a part does not move another part's grains
//   streams(rng, seed) → (id) => { random, gauss }   the stream a part draws from: one shared stream (`shared`, the
//                                       parts in order) or one per part (`part`)

export function seeded(seed) {
  let a = seed >>> 0
  const random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const gauss = () => { let u = 0, v = 0; while (!u) u = random(); while (!v) v = random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }
  return { random, gauss }
}

export function partSeed(seed, id) {
  let h = 0x811c9dc5
  for (const b of new TextEncoder().encode(`${seed}:${id}`)) { h ^= b; h = Math.imul(h, 0x01000193) }
  return h >>> 0
}

export function streams(rng, seed) {
  if (rng === 'shared') { const one = seeded(seed); return () => one }
  return (id) => seeded(partSeed(seed, id))
}
