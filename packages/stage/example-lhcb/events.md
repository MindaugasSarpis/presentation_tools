---
theme: default
colorSchema: dark
routerMode: hash
transition: fade
aspectRatio: 16/9
# The event log's deck (rc.10): the stage smoke records slide 2 with slidev-stage-record --events and checks that the
# detector's crossing, set for a world time by <StageSteps :at>, lands on the frame it was due on, that two takes with
# one seed are the same picture (the flag's and the detector's grains are drawn after their data comes), and that a
# partial take (--from, --to) begins on the whole take's frame. Built with the stage example (pnpm stage:build).
addons:
  - ./
stage:
  space: data/space.json
  palette: blue
  plugins: [lhcb]
title: slidev-addon-stage events example
layout: default
space: { at: lhcb }
---

<StageSteps :set="{ det: 0, ltFlag: 0 }" />

---
space: { at: lhcb }
---

<StageSteps :set="{ det: 0, ltFlag: 1 }" :at="{ 1.5: { det: 1 } }" />
