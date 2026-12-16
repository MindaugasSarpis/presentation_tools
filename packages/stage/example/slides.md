---
theme: default
colorSchema: dark
routerMode: hash
transition: fade
aspectRatio: 16/9
# The package directory is the addon (Slidev resolves a relative addon against
# the parent of the deck's directory).
addons:
  - ./
stage:
  space: data/space.json
  records: data/records.json
  palette: blue
  sound: true
title: slidev-addon-stage example
layout: cover
space:
  at: wide
---

# slidev-addon-stage

# One world, every slide

## A camera that flies from slide to slide · press c to build what stands here again

<div class="mt-md">The example deck</div>

---
layout: section
space: { at: [11.5, -2.6, 0], dist: 17, yaw: -20, pitch: 40, dim: 0.08 }
---

# A form of grains

It gathers as the camera arrives

<!-- `galaxy`: no surfaces, no labels. It is born scattered and condenses on
     arrival; the pose stands within `reach` of the station, so it counts as
     being at it. -->

---
space:
  at: marks
  stops: [first, second]
  dim: 0.3
clicks: 2
steps: { demo: 1 }   # the step bus from here on, however the slide is reached (the smoke opens every slide cold)
---

# A stop flies to a mark

<div class="card" style="position: absolute; left: 44px; bottom: 70px">

## Two clicks

`stops: [first, second]` — each click flies to a mark and shows its record.

</div>

---
layout: section
space: { at: far }
---

# A section

A named pose

<!-- `far` is a pose named in space.json's `poses`; the ring streams, and its
     two bunches meet twice a lap -->

---
space: { at: ring, dist: 22, yaw: 10, pitch: 30, dim: 0.7 }
steps: { demo: 2 }
---

# Content keeps its contrast

<div class="row">
<div class="card col-45">

## The scrim

`dim` sets how far the world steps back behind a slide: 0.15 on display layouts, 0.6 on content slides.

</div>
<div class="card col-45">

## The halo

Cards have no drawn edge. A fine dust stands along their outline.

</div>
</div>

<div class="src">slidev-addon-stage · packages/stage/example</div>

---
layout: fact
space: { at: tally, dim: 0.1 }
---

# <StageCount for="grains" :to="400" />

grains, counted as they land

<!-- `tally` is the example deck's own builder (setup/main.ts registers
     setup/tally.js). Its `api.value()` says how many grains have landed, and
     `StageCount for="grains"` shows that while the slide is up, so the count
     moves with the form. -->

---
layout: statement
space: { at: [-26.5, -3.4, 0], dist: 15.5, yaw: 15, pitch: 2, sway: 9 }
---

# Back where it began

<div class="mt-md">the hero builds itself again on arrival</div>

---
layout: statement
space: { at: tally, dim: 0.4, rest: true }
---

# The page is the picture

<div class="mt-md">the world rests under this slide (<code>space.rest</code>)</div>

<!-- `space: { rest: true }`: 0.6 s after the slide opens, the world stands where
     the slide settles and stops drawing; the next slide wakes it at once.
     A component that is its own page picture says the same with <StageRest />. -->

---
layout: statement
space:
  dip: true
  path:
    - [0.8, { at: ring, dist: 22, yaw: 10, pitch: 30 }]
    - [8, { at: ring, dist: 19, yaw: 18, pitch: 26 }]
steps: { dipDemo: 1 }
---

# Through black

<div class="mt-md stage-after-dip">to the ring</div>

<!-- `space.dip`: the page goes black over 0.5 s while the camera holds where
     the slide before left it, cuts under the black (the path's first key is at
     0.8 s), and opens over 1.6 s. The slide's steps (`dipDemo`) land when the
     page is black; the words in .stage-after-dip come as it opens. -->

---
layout: statement
space:
  at: ring
  dist: 26
  yaw: -30
  pitch: 20
  dip: { down: 0.5, hold: 4, up: 1 }
---

# A long black

<div class="mt-md stage-after-dip">and back</div>

<!-- A dip held 4 s: slidev-stage-shots waits for the black to open before it
     shoots (the smoke shoots this slide). -->
