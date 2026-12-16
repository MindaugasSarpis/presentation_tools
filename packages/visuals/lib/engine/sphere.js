// A sphere frame's geometry (pure JS): places given as [lon, lat] in degrees on a sphere that the stage turns about
// its own axis (lib/engine/motions/turn.js). The frame's axes are the stage's: y up, z towards the viewer at lon 0,
// x east at lon 90 — the numbers globe 2.0.0's builder drew with, in the same order of operations, so a migrated
// unit's grains are its builder's bit for bit.
//
//   dir(lon, lat) → [x, y, z]   the unit vector: (cos lat · sin lon, sin lat, cos lat · cos lon)
//   dot3(a, b), cross(a, b)
//   angle(a, b)                  the angle between two unit vectors, radians (acos clamped)
export const D2R = Math.PI / 180
export const dir = (lon, lat) => { const a = lon * D2R, b = lat * D2R; return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)] }
export const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot3(a, b))))
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
