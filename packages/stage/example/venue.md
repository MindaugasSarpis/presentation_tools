---
theme: default
colorSchema: dark
routerMode: hash
transition: fade
aspectRatio: 16/9
# The venue deck: nine slides the venue suite (scripts/venue.mjs) drives. Slide
# numbers are fixed (the suite's scenarios name them): 1 cover, 2 world, 3 clip
# and the music's keys, 4 world with a plate, 5 music and a clip, 6 end, 7 a long clip that
# advances on its end (clip-controls-on-demand), 8 where it goes on to, 9 the takeover
# element (a frame into grains, with a plate). New slides go after 9.
# The clips, the music, the plates and slide 9's frame are made by the suite, not committed.
# `./` is the stage addon; `../..` is the videos addon (the repository root), which the
# deck needs for <VideoPlayer>: the stage example alone does not register it.
addons:
  - ./
  - ../..
stage:
  space: data/space.json
  records: data/records.json
  palette: blue
  sound: true
title: slidev-addon-stage venue deck
layout: cover
space:
  at: wide
---

# Venue

# Nine slides

## The suite drives these on the machines venues have

---
layout: section
space: { at: far }
---

# A world slide

<StageSoundtrack src="audio/venue.ogg" :level="0.5" start />

---
layout: default
space: { at: far }
---

# A clip, with the music's keys

<StageSoundtrack src="audio/venue.ogg" :level="0.5" keys start />

<VideoPlayer src="clip_venue.webm" />

---
layout: section
space: { at: marks }
---

# A world slide with a plate

---
layout: default
space: { at: far }
---

# The music and a clip

<StageSoundtrack src="audio/venue.ogg" :level="0.5" start />

<VideoPlayer src="clip_venue_b.webm" />

---
layout: statement
space: { at: wide }
---

# The end

---
layout: default
space: { at: far }
---

# A long clip, advancing on its end

<VideoPlayer src="clip_venue_long.webm" advance-on-end />

---
layout: statement
space: { at: wide }
---

# After the long clip

---
layout: default
space: { at: far }
---

<StageTakeover src="figures/venue_last.png" :n="140000" />
