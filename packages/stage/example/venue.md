---
theme: default
colorSchema: dark
routerMode: hash
transition: fade
aspectRatio: 16/9
# The venue deck: sixteen slides the venue suite (scripts/venue.mjs) drives. Slide
# numbers are fixed (the suite's scenarios name them): 1 cover, 2 world, 3 clip
# and the music's keys, 4 world with a plate, 5 music and a clip, 6 end, 7 a long clip that
# advances on its end (clip-controls-on-demand), 8 where it goes on to, 9 the takeover
# element (a frame into grains, with a plate), 10 a slide with `layout: none` (its page
# never draws a .slidev-layout) and a plate, 11 the takeover's 'world' look, with a plate,
# 12 its 'seamless' look (a path that holds the pose a minute), with a plate, 13 a recorded clip slide whose music
# starts on the clip's 0 s (<StageSoundtrack :clip-at="0">, music-clip-at-on-arrival), 14 a second clipAt track, long,
# and no clip (music-cues-unlocked-on-first-press, music-loads-ahead-lazily), 15 music with a drop, a click's file and a
# player that goes on its click, the only one near it (clip-flag-cleared-on-unmount, music-after-one-early-press), 16 a
# world slide whose first click changes the world (a step) and whose second brings only text (no-webgl2-click-plate,
# record-click-plates). New slides go after 16.
# The clips, the music, the plates and slides 9 and 11's frame are made by the suite, not committed.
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

<!-- a public file written from the root, as decks write them: over file:// (the venue zip) it must load from the folder (zip-parity) -->
<img class="venue-root-path" src="/figures/venue_mark.png" alt="" style="width: 12rem" />
<!-- the same file from the slide's stylesheet: Vite writes it url(../figures/…) in assets/*.css, which the venue zip inlines (zip-parity) -->
<div class="venue-css-path"></div>

<style>
.venue-css-path { width: 12rem; height: 6.75rem; background: url(/figures/venue_mark.png) center / contain no-repeat; }
</style>

---
layout: default
space: { at: far, dim: 0, sway: 0 }
---

<StageTakeover src="figures/venue_last.png" :n="140000" />

---
layout: none
space: { at: far }
---

<div class="venue-none">A slide with no layout</div>

---
layout: default
space: { at: far, dim: 0, sway: 0 }
---

<StageTakeover src="figures/venue_last.png" look="world" :n="140000" />

---
layout: default
space: { at: far, dim: 0, path: [[0, { at: far }], [60, { at: far }], [66, { at: far, yaw: 25 }]] }
---

<StageTakeover src="/figures/venue_last.png" look="seamless" :n="140000" :size="2.2" :gain="0.42" />

---
layout: default
space: { at: far, recorded: { kind: clip, music: venue_cue } }
---

# The music on the clip's second

<StageSoundtrack src="audio/venue_cue.ogg" :level="0.5" :clip-at="0" />

<VideoPlayer src="clip_venue_b.webm" />

---
layout: default
space: { at: far }
---

# The second cue

<StageSoundtrack src="audio/venue_cue2.ogg" :level="0.5" :clip-at="0" />

---
layout: default
space: { at: wide }
---

# A player that goes on a click

<StageSoundtrack src="audio/venue.ogg" :level="0.5" :on-click="{ click: 1, file: 'audio/venue_click.ogg' }" :drop="{ at: 3, file: 'audio/venue_drop.ogg', hit: 1, duck: 1, quiet: 0.4, clock: 'music' }" />

<VideoPlayer v-if="$clicks < 1" src="clip_venue_slow.webm" />

<div v-click>The player is gone</div>

---
layout: default
clicks: 2
space: { at: wide }
---

# A click that changes the world

<StageSteps :clicks="{ 1: { venueMark: 1 } }" />

<div v-click="2" class="venue-text-click">A click that brings only text</div>
