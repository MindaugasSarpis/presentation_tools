# LPPM's patterns: the decisions that took rounds, as defaults for the next talk

17 Dec 2026. LPPM (outreach_talks `talks/2026_12_21_LPPM`, built 7-17 Dec) settled a number of ideas only after
several rounds or an owner's correction. This file lists each one as a pattern: what it is, the values that were
accepted, what was tried and rejected and why, where it lives now, and the one line a new talk writes to start from
it. The owner, 17 Dec: "lppm seems to be a really nice talk, with many good ideas fine-tuned. Definitely can follow,
especially the things where we needed to iterate a lot."

Sources: LPPM's `CLAUDE.md` (Status, Decisions), `deck.md`, `setup/`, `styles/index.css`, `scripts/`,
`videos/recipes/` at outreach_talks `origin/main`; `retro-lppm.md` §2-§3; `retro-data.md` §1.3-§1.4 and §2;
`finale/finale-study.md`; `harvest-lppm.md` (the ids E*, L*, W*, D* below are its rows). Quotes are the owner's
words on taste, as LPPM's notes quote them (spelling as quoted). Slide numbers are LPPM's final order.

Where a pattern lives:

- **shot recipe**: `packages/visuals/lib/engine/recipes/shot/<name>.yaml` (`for: shot`), used from a shot as
  `recipes: [{ use, with }]` or in place in `camera.keys`, `audio.cues`, `audio.ducks` (README, "Recipes"). Its
  defaults are LPPM's values; `shots/lppm-finale/shot.yaml` uses all four, and `test/lppm-patterns.test.mjs` shows it
  compiles to the same `shot.json` as its written-out form (`test/fixtures/written-out/`) but for the yaml's hash.
- **scene recipe**: `packages/visuals/lib/engine/recipes/<name>.yaml`, expanded by `visuals compile`.
- **preset**: a camera preset of a library unit (`visuals pose <unit> <preset> --origin x,y,z` prints it for a deck).
- **sound**: `packages/visuals/sounds/<id>/sound.yaml`.
- **stage key**: a slide key of `slidev-addon-stage` (`packages/stage/README.md`).
- **talk code**: a component or CSS in LPPM's `setup/` or `styles/`, not yet in the toolkit (the X items at the end).

The catalogue links the accepted and rejected takes, sounds and units to these names:
`node bin/visuals.mjs catalogue search pattern:<name>` (`catalogue/accepted.yaml`, field `pattern`).

| pattern | what | lives in | engine work |
|---|---|---|---|
| [crossing-slowmo](#crossing-slowmo) | the world at 1/12 round the bunch crossing, the camera not slowed | shot recipe | - |
| [crossing-camera](#crossing-camera) | the camera in to ~8 units of the vertex, an arc round it, out with the debris | shot recipe | - |
| [finale-hit](#finale-hit) | riser cut 0.14 s before the event, boom on it, music ducked and brought back to its arrival | shot recipe, sounds | X6 |
| [collision-look](#collision-look) | the detector's fields and the black-ground broadcast look of the finale | shot recipe | X8 |
| [detector-last](#detector-last) | the SciFi module shown alone; the whole detector first seen in the finale | talk order, shot | - |
| [clip-handoff](#clip-handoff) | a clip's last frame handed to the live world, which comes to rest and keeps moving | scene recipe, presets | X5 |
| [cover-particle](#cover-particle) | the cover's pentaquark gathering as the camera comes in, kept clear of the title | preset | - |
| [board-in-world](#board-in-world) | the group's board and the students' photos in the world, reached by a pan and a fly-through | unit, presets | - |
| [world-at-work](#world-at-work) | AUGUSTAS as a world in grains whose click draws it back into the next picture | unit, presets | - |
| [channel-field](#channel-field) | 27 search channels as towers by status only, risen in order, few names | unit, preset | X7 |
| [institutes-and-arcs](#institutes-and-arcs) | the globe close on Europe, institutes lit outward from CERN, projects as arcs | unit, scene recipes, presets | - |
| [three-interiors](#three-interiors) | three pictures of a pentaquark's inside that differ at a glance | unit, preset | - |
| [module-orbit](#module-orbit) | the SciFi module from its CAD, a 137 s move round its end, then a slow turn | unit, preset | - |
| [black-dip](#black-dip) | a change of place through black, the camera held while the page darkens | stage key `dip` | - |
| [rest-under-page](#rest-under-page) | the world rested under a slide whose picture is the page's own | stage key `rest` | - |
| [never-still](#never-still) | no slide stands still: slow drifts of camera, forms, photos and loops | presets, units, talk code | X4, X5, X9 |
| [music-bed](#music-bed) | one quiet bed at 0.15, paused under clips, the finale's mix standing in for it | sound, talk code | X6 |
| [words-in-world](#words-in-world) | words at 18 px or more, in the deck's face, pinned to their parts, after the dip | components, talk CSS | X5, X7 |

---

## The finale (slide 14)

Six versions of the finale were made in 6 h 17 min on 16 Dec, and the hit moved four times (retro-data §2). The
accepted take is `lhcb_to_fcc6.mp4` (49.4 s) under `starfire_lhcb.m4a`; its spec is `shots/lppm-finale/shot.yaml`.

### crossing-slowmo

The world slowed to a twelfth round the bunch crossing and brought back, with the camera moving at full speed.

**Accepted** (`karjera-slomo6.patch`; output s from the crossing; rates in world s per output s):

| key | T | rate |
|---|---|---|
| the fall starts | -1.01 | 1 |
| slow, held (marked `hold`) | -0.41 | 0.083333 |
| the hold ends | +2.2 | 0.083333 |
| first step back | +4.4 | 0.35 |
| full speed | +6.347 | 1 |

On the take's clock: the fall from 17.07 s, 1/12 from 17.67 s, the crossing 18.08 s (frame 904), the hold to
20.28 s, 0.35 at 22.48 s, 1 at 24.427 s. The slow motion costs about 5.05 world s. The debris' first light comes
0.57 world s after the crossing, which the warp stretches to 4.14 output s. The keys ease by smoothstep.

**Rejected**: a speed patch on the deck that slowed the world clock while the camera's path ran on, with no plot of
the curve (it read as a stall); `lhcb_to_fcc5` (the same warp, a wide camera 28.6 units off: "read as a stall");
Tokyo's `freeze` (`[[0, 0.4], [0.25, 0.15], [0.8, 0.15], [1.6, 1]]`, 0.99 world s: too short to see the bunches
meet); a 2 s return (kept in /tmp only).

**Owner**: "there was a slomo effect both in sound and collision then clean low tone bang impressive" (of Tokyo's
finale); "I want slowmo effect and the sound on bunch crossing"; after fcc6: "timing and animation is all good".

**Lives in**: shot recipe `crossing-slowmo` (params `anchor`, `rate`, `ramp: { from, to }`, `hold`, `release`); the
shot's `warp` plots to `warp.png`, and `visuals compile` flags a stall (0.5 s under 0.1 world s an output s without
a `hold` mark).

**Use**: `recipes: [{ use: crossing-slowmo, with: { anchor: crossing } }]`, as `shots/lppm-finale/shot.yaml`. The
same recipe gives test-rings' warp with `{ anchor: swing, ramp: { from: -0.6,
to: 0 }, hold: 1.5, release: [[2.1, 1]] }`.

### crossing-camera

The camera comes in close on the interaction point under the slow motion, arcs round it, and pulls back with the
debris.

**Accepted** (fcc6's control poses; offsets from the crossing in output s; `at` off the vertex in world units):

| offset | at | dist | yaw | pitch | |
|---|---|---|---|---|---|
| -2.6 | [4.5, -0.6, 1.0] | 15.5 | -38 | 4.5 | in from the whole detector (24.4 units at 12.2 s) |
| -1.0 | [1.1, -0.2, 0.3] | 9.8 | -36 | 5 | |
| +2.2 | [0.6, 0, 0.1] | 7.2 | -21 | 5.5 | the closest, 7.1 units from the vertex |
| +4.1 | [1.4, -0.1, 0.2] | 9.0 | -15.5 | 5.5 | the debris' first light |
| +5.6 | [6.5, -0.9, 1.4] | 17.5 | -13 | 4.5 | |
| +8.4 | [12, -1.5, 2.5] | 25 | -12 | 4 | back to the detector's pose |

At the crossing the camera is 8.3 units from the vertex, the vertex at 44 % of the width and 49 % of the height.
The yaw swings 17° from -2.6 to +2.2 s: the arc. The push in peaks at 6.8 units/s at 13.5-14 s. The shot samples
the keys by PCHIP every 0.3 s (`interp: pchip`, `step: 0.3`).

**Rejected**: fcc5's wide camera (28.6 units at the crossing), "read as a stall".

**Owner**: "zooming in is really good".

**Lives in**: shot recipe `crossing-camera` (params `event`, `vertex`, `keys`).

**Use**: in `camera.keys`, in time order among the shot's own keys, `- { use: crossing-camera, with: { vertex: [1000,
-480, 0] } }` (the vertex is the cavern station's `pos`).

### finale-hit

The sound of the crossing: a riser that stops just before it, a short breath, a long low boom on the crossing's
frame; the music eased back under the riser, held low in the breath, then rising into its arrival as the debris
reaches the detector.

**Accepted** (as played from 17 Dec, 8917644; output s from the crossing):

| what | value |
|---|---|
| riser | `lhcb-riser` 1.0.0, ends at -0.14 s (cut, not faded), -13 dB |
| breath | -0.14 s to 0 |
| boom | `lhcb-boom` 1.0.0, starts on the crossing's frame, -1 dB |
| music under the riser | -4 dB, raised cosine, from -3.34 s to -0.14 s |
| music in the breath | -9 dB, held |
| music after the hit | from -6 dB, sin², back to 0 by +4.14 s |
| arrival | Starfire's 1:37.38 chord change at +4.14 s, on the debris' first light (clip 22.22 s) |
| music start | Starfire from 1:21.38 (16 s of crescendo), placed at -11.86 s |

The boom: 12 s, 48 kHz mono, a sine gliding 85 → 31 Hz (3 ms attack, body decaying over 0.8 s and 3.4 s), half of it
saturated, an octave, a 210 → 90 Hz knock that carries on laptop speakers and through Zoom, a 25 ms thud, a roll
below 140 Hz, a 7 s dark room, true peak -1 dBFS. The riser: 3.2 s, noise through a band-pass sweeping 70 → 700 Hz and
a sine rising 30 → 62 Hz, swelling slowly then steeply, true peak -3 dBFS.

Levels as played (BS.1770 momentary): the bed about -33 LUFS; the riser and the music round the crossing about
-28.5; the boom -13.6 (+14.9 LU; the aftermovie's loudest moment is -10.5); through a 150 Hz high-pass (a laptop)
-23.1; through a 32 kb/s, 16 kHz mono voice codec (a Zoom-like path) -13.8. The boom stands clear of the music for about 2 s, is level
with it at 3 s and stays 4-8 dB under it to 9 s. In the browser the boom landed 18-23 ms after the crossing frame.

**Rejected, in order**:

1. The culmination on the detector slide, with a first boom ("for audio has to be slide 14, boom is too short and
   not substantial, no suspence, and not slide 12 or 11").
2. The hit at the outlook clip's crescendo, then over the whole crescendo of the Blender clip.
3. The hit on the debris' first light, 4 s after the crossing ("Boom is nice but it was not on bunch crossing but on
   first interaction with detector").
4. A Tokyo-style gliding boom (b0bb078): replaced 30 min later by the 6.5 s boom the owner had called nice.
5. The 6.5 s boom; the music at -10 dB under the riser, silent in the breath and rising from silence ("a slightly
   longer boom sound, and don't quiet the soundtrack that much, it's a bit of a junp"; "boom can continue a bit with
   the music").

**Lives in**: shot recipe `finale-hit` (params `event`, `riser`, `boom`, `cut`, `riserGain`, `boomGain`, `tracks`,
`music`, `under`, `breath`, `back`, `arrival`); sounds `lhcb-boom`, `lhcb-riser`, `starfire` (marks `finale` 81.38,
`arrival` 97.38). A track's `offset` is `arrival - (mark - from)`: 4.14 - (97.38 - 81.38) = -11.86. The music cue's
gain keys (the build over the bed's loudness) are the mix's own: X6.

**Use**: in `audio.cues`, after the music cue (`id: music`), `- { use: finale-hit }`, with `audio.inputs` `riser`
and `boom`; or `recipes: [{ use: finale-hit, with: { tracks: [<music cue>] } }]`. Without music: `with: { event:
swing, music: [] }`.

### collision-look

LHCb drawn for a collision in a recorded shot, and the stage's look round it.

**Accepted**: `lhcb-shaded` fields `alpha: 0.8, size: 0.85, hot: '#e4eeff', scale: 1.2, stretch: 1.0, pulse:
inside, light: 4.0, edgeGain: 0.9, cascade: { after: 4, rate: 0.34, speed: 12 }` and `hole: [9.54, -2.4, 0.96, 0]`
(the opening where the module stood); `companions: false`. The look: palette `base: blue`, `bg: '#000206'` (a true
black), the broadcast look, `reach: 22, nebula: 0.12, aberration: 0, vignette: 0.45, bloom: 0.42`. The bunches in
the take were brighter than the scene's default (`bunchGain: 2.2, bunchSize: 1.5`: white needles), in a talk
component the library has not got (X8).

The deck around it used the same black ground with `reach: 30, nebula: 0.12, exposure: 1.1, vignette: 0.7, grain:
0.012, aberration: 0, bloom: 0.42, maxBufferWidth: 1920, density: 0.5` and the stage's own sounds off (`hum`,
`flight`, `clip`: false).

**Rejected**: the cavern's floor, roof, shaft and cradles (the owner's steer: a schematic of the principle, no
scenery round it).

**Lives in**: shot recipe `collision-look` (params `name`, `station`, `fields`, `palette`, `options`).

**Use**: `recipes: [{ use: collision-look, with: { station: cavern } }]`, written above `units:` so the detector
comes first.

### detector-last

The order of the end: the SciFi module alone on its slide (with "SciFi" and three numbers as the black opens), and
the whole detector seen for the first time in the finale, as its camera draws back from a module (2.2 units at 2 s
to 24 units at 10.8 s) before pushing in on the crossing.

**Rejected**: a detector slide before the finale, with the SciFi on a click (six commits, then removed); the
music's culmination on that slide.

**Owner**: "We can show scifi module directly and only at the very end the full detector. Will be bigger impact.
With this zoomout from close up".

**Lives in**: the talk's order; the finale shot's camera from `at: 0` to 10.8 s.

**Use**: a `lis-module` slide (module-orbit), then the finale shot's clip.

### clip-handoff

A clip's last frame handed to the live world, which goes on from the clip's camera, comes to rest and keeps
moving through the questions; words come with the clip's end.

**Accepted**: the slide stands at `lhc-fcc-rings`' preset `clip-end` under the clip (dist 70.114, yaw 4.557, pitch
47.576, a path of one key so the idle breathing does not move it); `<VisualAfterClip preset="after">` takes over as
the clip ends: a path fitted to the clip's own camera (its first key twice at 0 s, so the curve leaves at the clip's
speed; keys 1.2 s apart), slowing to rest over about 24 s at `look` (dist 61.317, yaw 20.478, pitch 31.384: the rings
a little right of the middle, so "Thank you" and the lines are clear of them);
then step 2 swings the rings ±7° over 96 s (`ease: 12, settle: 3`). Words over the clip's end (`<AtClipEnd>`):
three lines 4 s before it ends, the rings' names at 1.5 s, "Thank you" 2.5 s after them. The credits slide after it
shows the same rings dimmed (`dim: 0.76`), still turning. No frame over 17 ms across the hand-off (RTX 5080). Without
WebGL the clip holds its last frame.

**Rejected**: the clip's last frame standing still ("last one shouldn't be static as well"); credits on the last
slide ("No credits on last slide"); clicks on the hand-off slide (a click gives the camera the slide's `space:`
again and cuts back to the clip's last view); `start` on the credits' soundtrack (a reload there replayed the hit).

**Lives in**: scene recipe `clip-handoff` (params `bus`, `end`, `rest`, `path`, `swing`; without `path` an ease-out
over 24 s); `lhc-fcc-rings` presets
`clip-end`, `after`, `drift`; `<VisualAfterClip>`. `<AtClipEnd>` is talk code (LDFK's), harvest L8.

**Use**: in the unit's `scene.yaml`, `recipes: [{ use: clip-handoff, with: { bus: rings, end: <clip's last camera>,
rest: <rest pose> } }]`; on the slide, `<VisualAfterClip visual="lhc-fcc-rings" preset="after" :origin="[1000, 0, 0]"
:steps="{ rings: 2 }" />` before the `<VideoPlayer>`.

---

## Looks

### cover-particle

The cover's particle gathers out of a cloud as the camera comes in, then drifts for as long as the title is up,
never crossing the title or leaving the frame.

**Accepted**: `pentaquark` 1.1.0, preset `cover`: from 31 units (yaw -34, pitch 13) in through the cloud as the five
quarks condense and light in turn and the gluons draw them together; the rim closes into the skin at 7.6 s; the
approach is over by about 12 s (dist 14.31 at 10 s); then a drift of 17° round the particle to 300 s, at rest at dist
13.9, yaw 5, pitch 3. Every quark inside the frame and right of 0.44 of its width (a test). The quarks are lit bodies
of even grains. 97 600 grains at tier 0. The title plain, with the owner's name; the full title as a subtitle.

**Rejected**: MasterTalk's pentaquark in grains (8 Dec cover); Tokyo's pentaquark at dist 10.8 (a quark crossed the
title and left the frame), so the particle is now about 22 % smaller on screen.

**Owner**: "some generic title with my name, maybe a pentaquark".

**Lives in**: preset `pentaquark/cover`.

**Use**: the headmatter's `space: { path: … }` from `visuals pose pentaquark cover --origin <station pos>`, with
`{ "type": "pentaquark-colour", … }` at that station.

### board-in-world

The group as a board of photo tiles standing in the world, one click a year and one a direction; the students'
photographs behind it, reached by flying through the board.

**Accepted**: `hex-board` 1.0.1 on its own station 20 units beside the globe: the camera pans across in 2.2 s (a path
of one key: `[2.2, { at: <board>, dist: 9.6, yaw: 0, pitch: 0 }]`), the globe leaving the frame, and the first
year's tiles fly in as it arrives (`arrive: 1.1`); the globe keeps its step until the first click, so it is seen to
leave. Seven states over six clicks: a year each (2024-2027), then three directions whose people come forward
together on the left while the rest steps back to the right. `dim: 0` (the scrim would lie over the faces),
`ambient: 0.35` (faint dust round the tiles, never over them). The tiles are drawn after post-processing: a flat
colour within 2 levels of the photograph. The students: two `photo-panel`s 16 units behind the board; the camera
flies there through the parted tiles in 3.2 s (preset `photos`, dist 5.915), the words come once it is there, and the
photographs push in and drift. Back is the same flight reversed. Where the world does not run, a DOM honeycomb with
the same clicks.

**Rejected, in order**: the students before "Thank you" ("slide 14 belongs with overall group picture"); a
honeycomb with the students forward ("maybe we want something else like photos about these 13 students, not the
hexes"); a separate directions slide ("11 should be after 7"); a page crossfade from board to photos ("7 -> 8
shouldn't be a strong jump like this"); the photos as a CSS push-in ("too static", then replaced by the world's);
the board's names in a fallback face (0.8.0: the font came after the stage booted; 1.0.1 draws them again once it is
in); 9 clipped layers per DOM tile (a 233 ms frame entering the slide; 3 layers and portraits decoded ahead: 83 ms).

**Lives in**: units `hex-board` (presets `first-year`, `look`, `focus-a`..`focus-c`, `photos`, `to-photos`; field
`arrive`) and `photo-panel`.

**Use**: `{ "type": "hex-board", "name": "team", "pos": [220, 0, 0], "arrive": 1.1 }` with the people from the deck's
`setup/` (README, "A group's board"), and on the slide `space: { dim: 0, ambient: 0.35, path: [[2.2, <look>]] }`.

### world-at-work

A diagram turned into a world at work, whose click draws it back so its output runs into the next picture, with no
camera move.

**Accepted**: `augustas-flow` 1.0.0: three terraces in grains (the physics tools in front, the agent's loop a step
up, the physicists' four gates at the back), the data streaming in, calls and answers as runs of grains, a gate
releasing or routing back, the provenance log filling, a schematic spectrum. The slide enters through a black dip
(`down: 0.5, hold: 1.1`); from its first frame the camera is the channel field's own pose (preset `drift`). The click:
the form draws back behind the field's far right corner (3.2 s) and keeps working, and its output runs as one
stream along the ground into the field. Worst frame entering the slide 33 ms.

**Rejected**: the SVG schematic (its arrival cost a 267 ms frame); the schematic drawn back to the top right corner
at 30 % of its size (14 Dec) in place of the world drawing back; the part names and "observed/predicted" at the type
floor (hidden; the terraces' names larger).

**Owner**: "something cool schematic on AUGUSTAS erc diagram".

**Lives in**: unit `augustas-flow` (presets `look`, `drift`, `click`, `field`; `<AugustasLabels>`).

**Use**: the two objects at one `pos`, the slide's `space.path` from `visuals pose pentaquark-channels drift`, and
`<StageSteps :set="{ aug: 1, channels: 0 }" :clicks="{ 1: { aug: 2, channels: 1 } }" />`.

### channel-field

The possible pentaquark search channels as a field of towers whose height and colour say the channel's status and
nothing else.

**Accepted**: `pentaquark-channels` 1.0.x: 27 b-hadron decay channels in five rows by the system a state would show
in. Status: 2 observed, 3 evidence, 4 searched without a signal, 10 decays seen with no search published, 8 proposed
in print. The towers rise in that order over about 8 s; rows with tall towers stand further back so no tower covers a
name. Names only on the observed and evidence channels, as their final states, with three rows' names and the
legend, all at 18 px or more; the legend bottom right. One line, 10 s after the click (when the open tiles are lit):
"At today's pace (9 channels searched in 11 years), the 18 channels with no search take about 23 years". The camera
sweeps a few degrees to and fro and comes to rest at 230 s (preset `drift`). Without WebGL, the field at rest as a
picture under the names.

**Rejected**: all 27 names at 7-12 px (the review); sensitivities or yields per channel (no public source gives
them); the line's first numbers 8 / 17 / 24 (the table had two published decays more: 9 / 18 / 23); the proposal's
"20+" open channels (its list is not public: the field shows what is in print).

**Owner**: "show like a heatmap with possible pentaquark channels in 3d where the output is"; "Yes for slide 10".

**Lives in**: unit `pentaquark-channels` (its `scene.yaml`: form `tower-field`, the order as the step's timeline;
the scene recipe `tower-field` gives a new table the same; preset `drift`;
`<PentaquarkChannelLabels>`). LPPM hides the other 22 names with `:nth-child` CSS that follows the library's child
order: X7.

**Use**: `{ "type": "pentaquark-channels", "name": "channels", "pos": [...] }` and `<PentaquarkChannelLabels
of="channels" :shown="$clicks > 0" :pose="…" />`.

### institutes-and-arcs

The globe close on Europe with LHCb's institutes lighting outward from CERN, Vilnius last; projects as arcs of light
from Vilnius.

**Accepted**: `globe` 2.0.x: crisp 2 px grains; coasts at 1:10m over Europe and Japan; the land lit by its relief
(ETOPO5); no border but Lithuania's; no night-side lights. The institutes light from CERN outward by distance over
about 4 s, a spark from CERN to each and a ring as each lights; Vilnius last and larger, Lithuania's outline turning
white and a slow beacon starting. Preset `europe`: the Earth filling the frame, a push from dist 7.1 to 6.5 over a
minute; the globe turns 14° and then creeps at 0.03°/s, so Europe stays in frame however long the slide is up.
Preset `arcs`: close on Europe (dist 6.6, then 6.4 at 3.4 s) while a packet leaves Vilnius for Japan and one for
Brussels and two dashed arcs draw with no packet (pending proposals); from 3.4 s the camera draws back after the long
packet to Vilnius and Japan in one view at 10 s (dist 7.9, yaw 4, pitch 8). Packets leave every 7.5 s (Japan) and
3.4 s (Brussels), the far end pulsing as each lands. Names follow their arcs and come up at 5.6, 6.4 and 7.4 s.
`arcsDelay: 1.3` waits for the black dip. 154 100 grains (within tier 1's 160 000).

**Rejected**: the talk's own re-bake of the old globe (1:10m UK coasts, jitter retuned: still blurry); Lithuania as
a bright patch rather than an outline; one wide view with the Brussels arcs crowded near Vilnius (Vilnius and Japan
are 73° apart); a random lighting order; country borders (disputed lines).

**Owner**: "focus on europe - earth spanning the frame"; "sharper globe points"; "Make UK better resolved and the
earth less blurry overall".

**Lives in**: unit `globe` (`scene.yaml`, written out as the scene recipes `sequence-light` and `packets-on-arcs`
expand); presets `wide`, `europe`, `arcs`, `arcs-wide`.

**Use**: `{ "type": "globe", "name": "globe", "pos": [...] }` and the slide's path from `visuals pose globe europe`
(or `arcs`, with the arcs as the object's `arcs` field).

### three-interiors

Three pictures of what is inside a pentaquark, alive in grains, told apart at a glance.

**Accepted**: `pentaquark-interiors` 2.0.0: the molecule (two bodies apart, circling, bunches of grains crossing
between them), the compact state (five quarks in one tight skin, gluon curls), hadroquarkonium (a c c̄ core in a small
skin inside a wide faint cloud, the light quarks far out). Tokyo's tints (u light blue, d cyan, c rose, c̄ violet) and
soft cores. Preset `three`: closer than before, the three across two thirds of the frame, a slow drift for 75 s.
The names are words on the page in the deck's face, pinned to the forms.

**Rejected**: the talk's own forms (they did not differ at a glance); the names as the stage's canvas labels (drawn
at weight 600 in a fallback face before the deck's font loaded).

**Lives in**: unit `pentaquark-interiors`, preset `three`.

**Use**: `{ "type": "pentaquark-interior", … }` (its `visual.json`) and the path from `visuals pose
pentaquark-interiors three`, with an earlier key of the slide's own so the camera flies in.

### module-orbit

A detector module from its CAD, with a camera that moves slowly round it for the minutes the slide is talked over.

**Accepted**: `lis-module` 1.2.0: 296 000 grains sampled from the CAD's surfaces and edges, each lit by its face's
normal (positions published in whole millimetres, dithered as drawn). Preset `orbit`, in s from the slide's start:
1.5 approach (dist 9, yaw 120, pitch 18); 6.5 the module's end, the fibre up the middle (6.9, 140, 14); 33.5 closer on
the block and the foot of the fibre (5, 153, 9); 65.5 up toward the read-out end (5.9, 127, 17); 101.5 low and wide
along the mats (7.5, 162, 7); 137.5 back to rest (6.6, 141, 13); then the form turns ±4°. On the click a light pulse
runs along the injection fibre every 1.6 s. "LIS" stays beside the block (`<VisualPin anchor="block">`).

**Rejected**: the module standing still ("could be more resolved and dynamic, some panning, orbitting"); 1.1.0,
grains refined from published grains (replaced 2 h 39 min later by the CAD).

**Lives in**: unit `lis-module` (presets `end`, `end-approach`, `orbit`, and close views `block`, `along`, `box`),
`lis-module-pulse`.

**Use**: the slide's path: three hold keys of the previous pose (black-dip), then the keys of `visuals pose
lis-module orbit --origin <station pos>`.

---

## Motion, rests and dips

### black-dip

A change of place inside the world goes through black, with the camera held still while the page darkens and moved
unseen under the black.

**Accepted**: in LPPM, `<BlackDip />` (down 0.7 s, hold 0.9 s, up 1.6 s; slides 6, 9, 13) or `<BlackDip :down="0.5"
:hold="1.1" />` (slides 10, 11), with the previous slide's last pose written three times at the start of the path
(0.2, 0.4, 0.6 s or 0.25, 0.5, 0.75 s), a key under the black at 1.5-1.6 s, then the arrival. The slide's words come
as the black opens (LPPM: `animation: stud-in 0.8s ease 1.5s both`). A form leaving goes out under the black, not at
the page change (LPPM kept `globe: 2` on slide 10 for it). The deck's `transition: none`; a page crossfade only where
two slides stand in one place (7 → 8 → 9).

Since rc.9 the stage does all of this itself: `space.dip` holds the camera where the previous slide left it until the
page is black (no hold keys), cuts to the slide's pose or its path at the path's time, lands the slide's steps when the
page is black (so a form set to 0 goes out unseen), and brings in words in a `.stage-after-dip` element as the black
opens. Its default is LPPM's slides 10 and 11 (0.5, 1.1, 1.6).

**Rejected**: one hold key (the curve swung back about 7 % before leaving); dust and pixel transitions (the owner, 4
Dec); words shown at the page change, before the black covered them.

**Lives in**: stage key `space.dip` (`<StageDip>`, mounted by the stage; `html[data-stage-dip]`); packages/stage
README. LPPM's `BlackDip.vue`, its hold keys and `.after-dip` CSS are what it replaces.

**Use**: in the slide's frontmatter, `space: { dip: true, path: [[1.6, <arrival pose>], …] }` (or `dip: { down: 0.7,
hold: 0.9, up: 1.6 }`), and `class="stage-after-dip"` on words that wait for the black to open.

### rest-under-page

The world rests under a slide whose picture is the page's own, so the frame-rate guard is not fed by a black world
drawing under videos.

**Accepted**: LPPM's slide 3 (four looping videos over a black world) rested the world with `<RestWorld>`, which
impersonated a covering clip (`slidev-videos:cover` with `covered: true`). Since rc.9 the stage has a slide key: the
world stops drawing 0.6 s after the slide opens (once the camera has landed and the slide's ramps have run out), and
the next slide wakes it at once.

**Rejected**: the world drawing under the tiles: the guard stepped the pixel ratio 1 → 0.7 → 0.5 within about 5 s
and kept it for every later slide (the guard now also recovers, rc.9).

**Lives in**: stage key `space.rest` (and `<StageRest />` for a component that is its own picture); packages/stage
README.

**Use**: in the slide's frontmatter, `space: { rest: true }` (or `rest: 1.5`, seconds).

### never-still

No slide stands still: after an arrival every world slide keeps a slow move for as long as it may be up, and photos
and page tiles move too.

**Accepted**:

- Camera drifts (presets): the cover 300 s; the globe a 70 s push and a 0.03°/s creep; the channel field a sweep to
  230 s; the interiors 75 s; the module 137 s, then the form's ±4° turn; the rings 24 s to rest, then a ±7° swing over
  96 s; the board's own slow sway.
- Photos: push in 6 % over 30 s with an ease that comes to rest, the second photo 0.6 s later, each toward its own
  point (transform origins 30 % 65 % and 75 % 55 %); then a drift of about 1 % in scale (53 s and 59 s, alternate)
  and ±0.5 % / ±0.25 % across (71 s and 83 s). The motion starts two frames after the photo is painted. In the world
  this is `photo-panel`; the CSS `<SlowDrift>` stays for print, the overview and the fallback.
- Page tiles over a fast-cut film: one shot slowed to a 4-5 s loop by motion interpolation, read forward and back
  with the speed easing to zero at each end (no jump at the loop point), 640×360, muted, 0.14-0.40 MB; the still
  shows at once and the loop takes over once a frame of it is presented (`<LoopTile>`).

**Rejected**: stills after a moving film ("lppm slide 3 is too static after a nice dynamic movie", "same for slide
8"); a still last slide ("last one shouldn't be static as well"); a motion started in the frame the photo is first
shown (one black frame in the crossfade); real-time loops (the film cuts every 0.5-1 s).

**Lives in**: presets (above), `photo-panel`; talk code `SlowDrift.vue`, `LoopTile.vue`, `motion.js` (harvest L6,
L7). Plates of drift slides are always "cut off unsettled" (harvest E6, still open). X4, X5, X9.

**Use**: a preset with a path (`visuals pose <unit> <preset>`); `{ "type": "photo-panel", "src": …, "origin": [0.3,
0.65] }`.

---

## Sound

### music-bed

One quiet music bed for the talk, paused under clips with their own sound, and the finale's mix standing in for it
from the finale on.

**Accepted**: Scott Buckley's "Starfire" (CC BY 4.0), MasterTalk's cut `starfire_bed.m4a`, at level 0.15 from slide 3
on (about -33 LUFS momentary as played); it pauses under the aftermovie and the TV clips. Two `<StageSoundtrack>` tags
a slide (`start`, and `:clip-at="0"`). The finale's file plays at 0.85 where it sounds as the bed at 0.15 (the mix
carries K = 20 log10(0.15 / 0.85) = -15.07 dB); its music builds from 2 dB under the bed's median loudness to 9 dB
over it at the arrival, holds 2.5 s, is released over 8.5 s into the bed's ride, and about 12 s after the arrival is
the bed sample for sample (joined at Starfire's 156.84 s, a bar line). On the finale slide a second tag holds the bed
at 0.15 until the clip starts. The credits' tag has no `start`. The stage's own sounds are off.

**Rejected**: no music at all (the first answer, 7 Dec; the owner, 8 Dec: "some soundtrack (quiet) for the entire
slide deck (after the coldstarter video)"); the culmination on the detector slide; the music falling to silence
before the hit ("don't quiet the soundtrack that much, it's a bit of a junp"); one tag on the finale slide (its arrival
raised the bed toward 0.85 until the clip started).

**Lives in**: sound `starfire` (marks `finale`, `arrival`, `join`); the finale's music cue (finale-hit's `tracks`); the
deck's `<StageSoundtrack>` tags (talk code); LPPM's `scripts/starfire_lhcb.py` made the gain keys. Harvest D2. X6.

**Use**: `<StageSoundtrack src="audio/starfire_bed.m4a" :level="0.15" start />` and the same with `:clip-at="0"` on
each slide from the first that has music.

---

## Words

### words-in-world

Words on world slides: few, readable over Zoom, in the deck's face, beside the thing they name, and after the
picture has arrived.

**Accepted**: 18 px or more on the 980 px canvas (`1.15rem`, 18.4 px); a dark glow behind them (`text-shadow: 0 0
10px rgba(2, 6, 18, 0.95), 0 0 3px rgba(2, 6, 18, 1)`); a word for a part follows its anchor (`<VisualPin>`, with a
`left`/`top` for the fallback); page words, not canvas labels; after a dip, as the black opens; over a clip, with
its end (`<AtClipEnd>`: lead 4 s for lines, 1.5 s for names, "Thank you" 2.5 s later). Checked after a Zoom-like
encode (1280×720, 30 fps, 1.5 Mbps): every name read.

**Rejected**: canvas labels drawn in a fallback face (slides 7 and 11); 27 names at 7-12 px; colon glosses in lines
(the review); numbers on screen before the owner allowed them on a slide.

**Lives in**: `<VisualPin>`, `<VisualLabels>`, `<PentaquarkChannelLabels>`, `<AugustasLabels>`; talk CSS
(`.world-name`, `.world-facts`, `.after-dip`); `<AtClipEnd>` (talk code, harvest L8). X5, X7.

**Use**: `<VisualPin of="<name>" anchor="<anchor>" :dx="10" :dy="16" left="…" top="…" class="world-name">Word</VisualPin>`.

---

## Needs engine work (tracked)

Each names what would let a talk write the pattern as one line. Built: X1, the expansion of a shot's recipes
(17 Dec, `expandShotRecipes`, README "Recipes"). In the stage since rc.9, so not listed: the dip (`space.dip`,
harvest E7, W2) and the rest (`space.rest`, harvest E3).

| # | item | for | where |
|---|---|---|---|
| X4 | A path key that marks the arrival (`arrive: true`), so a drift after it does not keep the plate "unsettled". rc.9 added per-click plates and a plate index (harvest E5); settling on slow drifts is still open | never-still | stage recorder; harvest E6 |
| X5 | `<SlowDrift>`, `<LoopTile>` and `<AtClipEnd>` as library components (the player's URL chain and clip-time events, no DOM polling) | never-still, clip-handoff, words-in-world | visuals, player; harvest L6, L7, L8 |
| X6 | A deck-wide bed (`stage.soundtrack: { src, level, from, under: clips }`) and a derived sound in `visuals sound` that builds a track's arrival over the bed's loudness (build, hold, release) and states its level relation (0.85 for 0.15), so the music cue's gain keys come from params, not a talk script | music-bed, finale-hit | stage; `lib/shot/sounds.mjs`; harvest D2 |
| X7 | A field on `pentaquark-channels` naming which channels carry a label (by status), in place of `:nth-child` CSS that follows the library's child order | channel-field, words-in-world | visuals |
| X8 | Design role, not engine: the collision as a library unit (outreach_talks `components/lhc-opening`'s `lhc-collision`, with `bunchGain`, `bunchSize`), so the finale shot draws the bunches and debris | collision-look | visuals; the shot's `missing` |
| X9 | A path generator for presets, "arrive then drift" (`{ recipe: settle, from, to, over, drift: { by, over } }`), so a new unit's never-still preset comes from params; LPPM's were keyed by hand | never-still | `lib/engine/paths.js` |
