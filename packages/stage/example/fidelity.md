---
theme: default
colorSchema: dark
routerMode: hash
transition: fade
aspectRatio: 16/9
# The takeover's fidelity deck: scripts/takeover-fidelity.mjs drives it. Slide 2 is
# MasterTalk's Act 1 slide 10 (3 Dec 2026) as the talk has it: its world (black, far from
# every station, its post: bloom 0.42, vignette 0.7), its pose, and its frame, the cosmic
# web (test/fixtures/takeover_web.jpg, which the script puts in figures/), at 500 000 grains.
# `hold` is long, so the still alone can be taken over the grains already placed.
# Slide 3 is the same frame and pose with look 'seamless' (rc.6) and MasterTalk's numbers for its world part
# (rc.2's size 2.2, gain 0.42): its path holds the pose 30 s and then turns 38° over 6 s (the script drives the
# turn itself, frame by frame, before then). Slide 4 is look 'world' (rc.5, look A), the reference the turned
# 'seamless' frames are held to.
addons:
  - ./
stage:
  space: data/space.json
  palette: { base: blue, bg: '#000206' }
  sound: false
  options: { reach: 30, nebula: 0.12, exposure: 1.1, vignette: 0.7, grain: 0.012, aberration: 0, bloom: 0.42 }
title: slidev-addon-stage takeover fidelity
layout: default
space: { path: [[0, { at: [-600, 120, -30], dist: 30, yaw: 0, pitch: 0 }]], sway: 0, dim: 0, ambient: 0, hum: false }
---

---
layout: default
space:
  sway: 0
  dim: 0
  ambient: 0
  hum: false
  steady: true
  path: [[0, { at: [-600, 120, -30], dist: 30, yaw: 0, pitch: 0 }]]
---

<StageTakeover src="figures/takeover_web.jpg" :n="500000" :hold="6000" :ms="1500" alt="The cosmic web" />

---
layout: default
space:
  sway: 0
  dim: 0
  ambient: 0
  hum: false
  steady: true
  path: [[0, { at: [-600, 120, -30], dist: 30, yaw: 0, pitch: 0 }], [30, { at: [-600, 120, -30], dist: 30, yaw: 0, pitch: 0 }], [36, { at: [-600, 120, -30], dist: 30, yaw: 38, pitch: 0 }]]
---

<StageTakeover src="figures/takeover_web.jpg" look="seamless" :n="500000" :size="2.2" :gain="0.42" :hold="6000" :ms="1500" alt="The cosmic web" />

---
layout: default
space:
  sway: 0
  dim: 0
  ambient: 0
  hum: false
  steady: true
  path: [[0, { at: [-600, 120, -30], dist: 30, yaw: 0, pitch: 0 }]]
---

<StageTakeover src="figures/takeover_web.jpg" look="world" :n="500000" :size="2.2" :gain="0.42" :hold="1500" :ms="1500" alt="The cosmic web" />
