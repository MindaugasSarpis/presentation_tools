# accel-chain

## 1.0.0 (31 Dec 2026)

The LHC's injector chain for protons, a scene spec (`scene.yaml`): the ion source, Linac4, the Booster, the PS, the SPS and the LHC, one machine a step, the beam's bunches in the newest.

- Steps on the object's name (`chain`): 0 hidden, 1 the source, 2 Linac4, 3 the Booster, 4 the PS, 5 the SPS, 6 the LHC (a beam each way), 7 the whole chain with a beam in every machine.
- The bunches run along the linac (the engine's `flow` motion, new with this unit) and round each ring (`orbit`). The beam goes round the Booster anticlockwise seen from above, the PS clockwise, the SPS anticlockwise; a transfer line is the tangent it leaves one ring on and meets the next on, between rings of opposite senses the short one that crosses between them, so a beam comes in on a ring's west side and leaves on its east. The SPS feeds the LHC by two lines, one a beam (as TI 2 and TI 8).
- A schematic: the rings' sizes, places and senses are not the real machines'. The true sizes are in the input (`input/chain.json`, `stages[].size`).
- Labels: each machine's short name, CERN's figure for the beam leaving it and its speed as a share of the speed of light, from the input; each comes up with its machine. The PS's and the SPS's figures are momenta and are written so: 26 GeV/c, 450 GeV/c. The figures are CERN's (the pages in the input's `sources`); the speeds are worked out from them (`input/chain.mjs`): the source's, Linac4's and the Booster's figures are kinetic energies, the PS's 26 GeV and the SPS's 450 GeV momenta, the LHC's 6.8 TeV the beam's energy. Only the PS's shows the difference in the digits written: 99.935 % (as a kinetic energy it would read 99.939 %).
- Anchors for a deck's own words: `source`, `linac4`, `psb`, `ps`, `sps`, `lhc`. Presets: one a step (`source`, `linac4`, `psb`, `ps`, `sps`, `lhc`) and `whole`.
- The object's fields: `scale` (1), `color` (the traces), `beam` (the bunches), `pace` (1: the bunches' speed).
