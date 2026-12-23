# __ID__: facts, sources and choices

What every step says, where each claim comes from, and what the model computes or chooses. Replace the template's
pendulum with the unit's own subject; keep the sections.

## Sources

- **OS15.4**: OpenStax University Physics Volume 1, 15.4 Pendulums,
  https://openstax.org/books/university-physics-volume-1/pages/15-4-pendulums

## By step

### swing
- A simple pendulum is a point mass on a string of negligible mass; for small angles the restoring force is
  proportional to the displacement (OS15.4, "Simple Pendulum").

### period
- T = 2π √(L/g) for small angles, independent of the mass (OS15.4, equation 15.17).
- Computed: L = 1 m, g = 9.81 m/s² gives T = 2.006 s, said as 2.01 s (world.mjs `PENDULUM`, the test computes it again).

## What the model does not claim

- The bob's size and the stand are drawn, not measured.

## The model's own choices

- The length (1 m), g (9.81 m/s²), the swing's amplitude (8°), the colours and the camera.
