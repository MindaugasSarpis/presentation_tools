# slidev-addon-stage

One persistent 3D world under a whole Slidev deck. Built scenes (*stations*)
stand in a field of drifting dust; each slide says where the camera should
be, and the camera flies there. A talk becomes one continuous flight instead
of a stack of pages.

It is the engine of the Startertalk deck ("Pentaquarks at LHCb"), taken out of
the talk so the next talks can use it: the world, the cinematic render chain,
the dust, the station builders, the halo borders, the hum, the hero slide and
the tools to check and photograph a deck. What was specific to that talk —
quarks, clusters, particle names — is a plugin.

## Install

    pnpm add -D "github:MindaugasSarpis/slidev-videos#v1.0.0-rc.11&path:/packages/stage"

## Use

Headmatter, and nothing else: the addon mounts the world under the slides and
the halo layer over them by itself.

    ---
    addons:
      - slidev-addon-stage
    stage:
      space: data/space.json      # the stations, under the deck's public/
      palette: blue               # classic | blue | ember | { base, accent, dust, … }
    space:
      at: wide
    ---

The slide itself may be empty: the world is the picture, and the speaker
says the rest (the talks put pictures and numbers on screen, no titles or
captions; the CSS kit's cover and section type is for the decks that do).

Then each slide steers the camera from its frontmatter:

    ---
    space: { at: decay, dist: 13, yaw: -30, pitch: 8, dim: 0.2 }
    ---

| key | meaning |
| --- | --- |
| `at` | a station id, an anchor id (an object with an `id`), a named pose, or `[x, y, z]` |
| `dist` `yaw` `pitch` | where the camera stands relative to `at` (degrees); default: the station's `look` |
| `sway` | idle yaw swing in degrees (default 2.5) |
| `dim` | how far the world steps back behind the slide, 0–1. Default 0.15 on cover / section / statement / fact / quote layouts, 0.6 on content slides |
| `stops` | `[id, …]` with `clicks: n`: click *k* flies to `stops[k-1]`, lights it and shows its record |
| `asof` | tell a stop's record as of this year (`status_year`, `note_year`) |
| `rate` | how fast the world runs on this slide: a number (`0.08`), eased to over `rateEase` seconds (default 1), or keyframes `[[0, 1], [1.5, 0.05], [5, 3]]` in seconds from the slide's opening, eased between, the last holding. 0 stands it still, at most 8. A slide without one eases back to 1 |
| `cameraRate` | the camera's own rate, the same way (default: the world's). `cameraRate: 1` keeps the camera moving while the world freezes |
| `path` | a timed camera move: `[[0, { at, dist, yaw, pitch }], [2.4, { … }], …]`, seconds on the camera clock from the slide's opening, through every key on a smooth curve, holding at the last. Before a first key later than 0 the camera flies there from where it was. With `path`, `at` and the rest are the last key's. Two keys in a row that are equal are a hold: the camera stands still between them and leaves from rest (rc.9; before, one hold key made it swing back first, and decks wrote three) |
| `ambient` | how much of the ambient world shows, 0–1, eased like `rate` (a number or keyframes): the ground and its glows, the nebula, the dust field and the halo together. 0 is black, for a deck's own forms alone; a slide without one eases back to 1. By hand: `space.setAmbient(0, { over })` |
| `hum` | `false`: no hum on this slide |
| `steady` | `true`: no grain twinkles on this slide, eased in over 0.6 s (every grain material shares one twinkle uniform; see *Steps*). By hand: `space.setSteady(true, { over })` |
| `clock` | `music`: the world keeps the playing `<StageSoundtrack>`'s pace instead of the wall's, so a long frame cannot leave it behind the music (its step is the music's, up to half a second a frame). By hand: `space.setClockSource(() => seconds \| null)` |
| `rest` | `true`: the page is the picture on this slide (looping videos in tiles, a full-frame photograph over a black world), and the world rests under it: 0.6 s after the slide opens (or a number of seconds: `rest: 1.5`), once the camera has landed and the slide's rate and ambient ramps have run out (2 s past that at most), it stops drawing where it is, and the next slide wakes it at once. The GPU is the page's, and the frame-rate guard is not fed frames the world did not cost (LPPM's four looping tiles held 30 fps and the guard halved the resolution for the rest of the deck). A component that is its own picture says the same with `<StageRest />`. Not under the recorder; `__stage.state().rest` says it (rc.9) |
| `dip` | `true`, or `{ down, hold, up }` in seconds (default 0.5, 1.1, 1.6): the slide is reached through black, for a change of place where no clip covers the cut. The stage draws the black over the slides; the camera holds where the slide before left it until the page is black (one wall-clock timer marks the black, lands the steps and cuts, so a slow machine cannot see the cut), then cuts to this slide's pose, or to its `path` at the path's time since the slide opened (a first key from `down` on is reached under the black; no key is copied, nothing flies); the slide's steps (its `steps:` and its `<StageSteps>`) land when the page is black, so a form set to 0 goes out unseen (left before its black, the slide drops them; a click while the camera holds is cut to, not flown to); `html[data-stage-dip]` is `down`, `hold`, then `open`, and words in a `.stage-after-dip` element come in as the black opens. Only the audience's window dips; a plate and a still (the world alone) never carry the black, and in the fallback the live black plays once over them. Replaces the decks' `<BlackDip>` and its three hold keys (rc.9) |
| `recorded` | the slide is its recording over a running world: `plate` (its `NN-plate.mp4`, from its top; the world rests under it), `clip` (its own clip is the picture), or `{ kind, music, at }`: the video also keeps the time of the playing track whose path holds `music`, its 0 s at the track's `at` s (±10 %, set where it belongs when a second off). Reached by a forward step it plays from its top; by a back-step or a jump it holds its settled end, as the fallback's plates do. A slide whose plate does not answer, or with `plates: false`, runs live; the recorder films it live. See [When the world cannot run](#when-the-world-cannot-run) |

A slide without `space` keeps the previous pose. Flights take 1.4–4.5 s by
distance and ease in and out.

**Time.** The world runs on one clock (every form, the dust, each builder's
`t`); the camera on a second (flights, the idle sway, `path`), which follows
the world's unless a slide sets `cameraRate`. A slow-down, a freeze and a
burst are `rate` keyframes; a bullet-time shot is `rate` near 0 with
`cameraRate: 1` and a `path` round the moment. By hand:
`space.setRate(0.1, { over: 1.2, camera: 1 })`, `space.rate`,
`space.cameraRate`; the `rate` event (`onEvent`) as a ramp is set. The
headless tools settle in seconds at rate 1, wait for the last rate key and
the path's end, and take a world and camera stood still as settled; a form
assembling at a slowed rate takes as long as it looks.

A slide's `places: { <group>: true | false }` (beside `space`, not in it)
shows or hides a group of StagePhoto places from that slide on, with a 1 s
fade; see the root README's *Place groups*. The engine side is
`space.setPlaceGroups({ group: bool }, { immediate })`.

A slide's `steps: { det: 1 }` (beside `space`, like `places`) sets the step
bus from that slide on, **however the slide is reached**: worked out from the
slide list on every slide change, 0 before the first slide that names a key,
so a slide opened directly, after a jump or on a back-step has the state it
has when reached in order (MasterTalk's crossing slide was black opened
directly: its collision ran only from the slide before). A slide's own
`<StageSteps>` lands after it. State a later slide relies on belongs here,
not only in a `<StageSteps>` on the slide before.

### `stage:` options

| key | default | |
| --- | --- | --- |
| `space` | `data/space.json` | the stations |
| `records` | — | `{ records: [{ id, label, rows?, … }], figures: { id: { src, caption, see } } }` |
| `palette` | `classic` | a name, or an object over a `base` |
| `look` | — | a named look over the palette: `broadcast` (see [Broadcast and recording](#broadcast-and-recording)) |
| `plugins` | `[]` | shipped plugins to load: `hadron`, `lhcb` |
| `hero` | `space.hero`, else `hero` | the station the deck opens and closes on; what builds itself there does so on arrival |
| `sound` | `true` | `false` is silent; `{ hum, flight, clip, level }` picks the voices: a low hum while the camera is at `humAt`, a soft whoosh for each flight of any length, a rising tone as a clip condenses. All start after the first key or click, none in the presenter window |
| `humAt` | `[hero]` | the stations within reach of which the hum plays; `all` (or `'*'`) hums on every pose, out in the open dust too |
| `stills` | `stills` | the folder under `public/` holding a still per slide (`01.jpg` …) for print, PDF export and the fallback; `false`: none |
| `tier` | from the device | the quality tier, 0 (full) … 3 (floor); a phone starts at 2, an Apple GPU at 1, a lost context or the watchdog steps down one |
| `motion` | `respect` | under `prefers-reduced-motion`: `respect` shows the still alone; `floor` runs the world all the same, at its floor. A deck a presenter shows from a venue's PC sets `floor`: that machine's accessibility setting is the venue's, not the audience's choice. See [When the world cannot run](#when-the-world-cannot-run) |
| `plates` | `videos` | the folder under `public/` holding the recorder's `NN-plate.mp4`, played in the world's place where it cannot run; `false`: none, the still breathes instead |
| `platesRelease` | the videos addon's release | where the plates are pulled from when the deck does not carry them: a URL, or `owner/repo@tag` (a GitHub release); `false`: the deck's own copy only |
| `videos` | `true` | follow `slidev-addon-videos`: a clip arriving as dust draws the world's dust with it, one leaving shoves it out and leaves its colours in it for a few seconds (`tint: 0.8`, 0 for none), and the renderer rests under a clip that covers the slide |
| `halo` | `true` | the dust borders; `haloOn: '.card, .halo'` picks what gets one |
| `kit` | `all` | `opt-in`: the CSS kit's look of a slide's content only on slides with `class: stage-kit` (a deck whose theme styles most of its slides); see the CSS kit in [Make it yours](#make-it-yours) |
| `dim` | `0.6` | the content-slide scrim; `layoutDim: { cover: 0.15, … }` per layout |
| `hud` | — | `{ kicker, fields: [...] }` for the default stop panel |
| `options` | — | engine numbers: `nebula` (far clouds in the palette's colours, 0–1), `streak` (grains drawn out along their path while the camera flies, 0–2, default 1), `reach` (a pose within this of a station is *at* it, default 12), `bloom`, `vignette`, `grain`, `aberration`, `exposure`, `density`, `dustSize`, `dustGain`, `gather`, `fov`, `flight: [min, max]`, `maxBufferWidth`, `twinkle` (how far every grain swells as it shines, 0–1; a slide's `steady` stills it), `guard` (`false`: no frame-rate guard; `'hold'` only in the address, `?stage-guard=hold`: a deck's is read as `true`), `watchdog` (`false`: no hand-over to the plate and a lower tier when the machine stays slow), `lift` (the ground's lightness raised this far toward white, its hue kept, 0–1) |
| `auto` | `true` | `false`: the deck mounts `<Stage>` itself from its `global-bottom.vue`, to fill the `#hud` slot |
| `lang` | — | how `<StageCount>` writes numbers: `lt` or `en` (else the deck's `htmlAttrs.lang`) |
| `check` | — | the check (Shift+C): `{ slide, lang }`, the slide whose scene its 5 s render measures (default: the slide whose station declares the most grains, else the one on screen) and its language (`en`, `lt`; else `lang`). See [The check](#the-check-shiftc) |

### Palettes and looks

| | ground | accent | text accent | dust | nebula |
| --- | --- | --- | --- | --- | --- |
| `classic` | near-black | cyan `#7dd3fc` | the accent | dim cyan → white | off (Startertalk's look, unchanged) |
| `blue` | blue-black | `#5b93ff` | the accent | ultramarine → pale blue | 0.8 |
| `ember` | brown-black | `#ffb168` | light blue `#9fd8ff` | amber → cream | 0.7 |

A palette is fifteen colours (`stage/palette.js`). `text` is the accent text
is set in (kickers, the cover's and a section's label, panel kickers; CSS
`--stage-text-accent`): no shipped palette sets text in gold or amber. A
palette that changes its `accent` and not its `text` takes the new accent for
its text too. A *look* is the engine
options that come with its name. The nebula is painted on a sphere round the
camera, so it turns as the camera turns and stands still as it travels.
`options` in the headmatter win over the look: `options: { nebula: 0 }`.
A look can also be named on its own, over any palette (`look: broadcast`),
and `definePalette(name, colours, look)` brings one with a deck's palette.

Display type rises in as its slide arrives (section, statement, fact,
`.world-caption`, `.quote-hero`, a content slide's title and cards); none of
it under `prefers-reduced-motion`.

## The space file

    {
      "hero": "hero",
      "poses": { "far": { "station": "grid", "dist": 22, "yaw": -35, "pitch": 14 } },
      "stations": [
        {
          "id": "hero",
          "pos": [-26, 0, 0],
          "look": { "target": [-7.8, 0.4, 0], "dist": 15, "yaw": -22, "pitch": 7, "sway": 9 },
          "gather": 3.6,
          "pulse": 6,
          "objects": [ { "type": "constellation", "pos": [0, 0, 0], "radius": 3.1, "nodes": [ … ] } ]
        }
      ]
    }

`gather` is the dust's pull toward the station while the camera is there
(default 0.25: a uniform ground); `pulse` shoves it outward every so many
seconds. The field wraps in a ±30 box round the camera, so stations can stand
anywhere. An object appears to the right of the frame centre when its x is
larger than the pose target's x.

### Object types

Draw with grains. The forms made of points of light (`constellation`,
`galaxy`, `collider`) are of a piece with the dust round them; solid shapes
with labels (`orbs`, `ring`, `bar`) read as a diagram standing in the scene,
and are for when a diagram is what is wanted.

Whatever builds itself (`constellation`, `galaxy`, `collider`) is born
scattered and gathers when the camera arrives *at* its station: a pose whose
target is within `reach` of the station. A pose out in the open dust leaves it
be, and a second pose at the same station finds it whole. `c` builds again
what stands where the camera is.

| type | fields | |
| --- | --- | --- |
| `galaxy` | `pos radius` `arms winding grains tilt yaw roll spin core arm rim knots assemble` | a spiral of grains: a warm bulge, arms wound as log spirals, a faint disc between, turning as a pattern |
| `collider` | `pos radius` `lap tracks grains life tilt yaw roll beam bunch spray assemble` | a ring of grains streaming both ways; two bunches meet twice a lap, and a spray of bending tracks leaves each meeting |
| `constellation` | `pos radius nodes[{pos,color?,core?}]` `nodeRadius label strings haze assemble` | grains round bright cores on tilted orbits, joined by strings of flowing grains; born scattered, builds itself on arrival (`c` replays it) |
| `orbs` | `pos items[{id?,pos,color?,size?,label?,faint?}]` | marked places; an item with an `id` is an anchor for poses and stops |
| `tracks` | `pos tracks[{points,label?,labelAt?,color?,dashed?,fade?,width?}]` `nodes pulse` | lines and lit tubes, a pulse running down the solid ones |
| `page` | `src pos width height` `yaw paper tone halo` | an image as a lit sheet; `src` is written `/figures/…` |
| `text` | `text pos height` `color weight` | lines of type (`\n` breaks), anchored top-left |
| `label` | `text pos` `height color tracking upper` | one tracked line |
| `ring` | `pos radius` `thickness tilt spin color fadeNear id` | a turning torus |
| `grid` | `pos from to step` `depth opacity color` | a floor of lines fading out |
| `bar` | `pos length label` | a scale bar |

With `plugins: [hadron]`: `pentaquark`, `cluster` (`ghost`, `orbit`, `core`),
`molecule`, `spheres`, `planes`, and particle names in every world label set
with their flavour as a subscript (Λb⁰, Σc⁺, Pc(4312)⁺).

### LHCb: `plugins: [lhcb]`

The detector logs its collision (rc.10; the event log, *Steps*), each at the
world time its shader uses, detail `{ name }`: `start` (step 0 → 1; detail `{
at, cross }`; this detector has no run-in, so its crossing is its start),
`cross` (and `crossing`) on the frame loop's first frame at or past it,
`flyout` on the first frame after it on which the world runs at more than 0.6
of its pace (lhc-opening's names, which the library's lhcb-shaded and the
finale's shot use), `bloom` (the front's first light on a grain), `cascade`
(step 1 → 2: the hits light; detail `leave`, the first one leaving, and
`every: 3.4`) and `let-go` (back to 0). Shown whole (a later step arrived at
directly), it logs nothing.

LHCb's real Run 3 geometry as grains, and what stands with it. Each form
follows its `name` on the step bus (`<StageSteps>`, below).

| type | fields | |
| --- | --- | --- |
| `detector` | `pos name` `src scale stretch sweep size alpha color hot parts out hitR hitMin hole near prewarm` | the detector as grains. Step 1 lights it behind a front running out from the collision; step 2 turns the grains the event's tracks pass through `hot` and sends them off to `out` every 3.4 s, while the rest dims; 0 hides it. A jump to a later step shows it whole at once |
| `emblem` | `pos name` `flag src mode keep tint width yaw pitch grains size alpha wave scrim blend dur of` | an image (`src`) or a flag (`flag: lt`) as grains, gathering out of the dust on step 1 and fading on 0. Drawn over the world's grains unless `blend: add`. `of: det` follows another name's steps (a person for scale) |
| `floor` | `pos name` `of area step grains size color alpha` | a cavern floor as a faint grid of grains, shown with `of` (default `det`) |
| `supports` | `name parts` `of floor frame grains size color alpha` | the cradles the sub-detectors stand on, `parts: [[x0, x1, zHalf, yBottom], …]` |

- **`src: lhcb`** (93 000 grains) or **`lhcb-dense`** (446 400) are data,
  not part of the package. A build fetches them from this repository's
  `geometry-lhcb` release, checks them against the sha256 pinned in
  `stage/data.mjs`, and caches them in `$SLIDEV_STAGE_CACHE`, else
  `~/.cache/slidev-addon-stage`. A build writes them to `stage-data/` with
  `lhcb-grains.NOTICE.txt`, so the Pages site and the venue zip carry them;
  dev serves them from the cache. Once the cache is warm, builds work offline.
- **A failed fetch fails the build.** A file that can't be fetched or doesn't
  match the pin stops the build with a message naming the file and the cache
  directory. A deck that names neither file never fetches anything. A deck's
  own file works too (`src: data/my-grains.bin`): little-endian Int16
  `[x, y, z, part]` per grain, in mm, in LHCb's frame (z along the beam,
  y up), baked by `tools/lhcb/bake_grains.py`.
- **The licence is GPL-3.0.** The geometry is LHCb's DD4hep description
  (© CERN for the benefit of the LHCb Collaboration), converted to glTF by
  HSF Phoenix (Apache-2.0). A deck that shows it credits both.
- **The frame is lhc-collision's:** `W(x, y, z) = [z·S, y·S·T, x·S·T]` for
  LHCb metres, with `scale` S = 0.5 units a metre and `stretch` T = 2.4 across
  the beam.
- **`parts`** colours the detector by sub-detector, in the file's order:
  `velo pipe rich1 ut magnet scifi rich2 ecal hcal muon`. `parts: lhcb` uses
  white and light blue only: the trackers (velo, ut, scifi) brightest, the
  pipe and the magnet deepest, and neighbours along the beam set apart. An
  object overrides single parts, `parts: { pipe: { alpha: 0 }, velo: {
  alpha: 0.25 } }`, over the one `color`, or over the kit's colours with
  `preset: lhcb`. Without `parts`, one `color` (v0.8's behaviour). Hits are
  `hot` whatever their part.
- **The hits** come from the event's tracks. Call `setLhcbTracks([[[x, y, z],
  …], …])` (LHCb metres, from `slidev-addon-stage/plugins/lhcb`) in
  setup/main.ts, for instance from lhc-opening's `trajectories(event)`.
- **`hole: [x, y, z, r]`** dims the grains on screen round a point, so a mark
  in front of them keeps its colours. `<StageDepthGrains :hole>` drives it.
- **`near: { size, from, to }`** sets the largest grain (px at 900 high,
  48) and the camera distance over which grains fade in (1.5 → 5 units).
  Innoday's close, whose camera pulls back past the detector, used 10 /
  2.5 → 7.
- **`prewarm`** names an event (default `slidev-stage:prewarm`) that draws
  the form hidden for a few frames, so its buffers upload and its programs
  compile before it's needed.

## Make it yours

From the deck's `setup/main.ts`:

    import { registerBuilder, definePalette, helpers } from 'slidev-addon-stage'
    import { Group, Mesh, BoxGeometry } from 'three'

    export default () => {
      definePalette('venue', { accent: '#ff5c8a', dust: '#b03060', dustBright: '#ffe3ec' })

      registerBuilder('beacon', (o, ctx) => {
        const group = new Group()
        const m = new Mesh(new BoxGeometry(1, 1, 1), helpers.marble(o.color || ctx.palette.accent))
        group.add(m)
        group.position.copy(helpers.v3(o.pos))
        return { group, update: (t) => { m.rotation.y = t * 0.4 } }
      }, { fields: ['pos'] })
    }

A plain function: Slidev calls it with `{ app, router }`. Do not import
`defineAppSetup` from `@slidev/types`: it is the identity, and under pnpm
`@slidev/types` is not a package the deck can resolve, so the build fails.
`three` is a dependency of the deck as well (`pnpm add three`). Then
`palette: venue` in the headmatter, and `{ "type": "beacon", "pos": [4, 0, 0] }`
in a station.

What the deck registers reaches the world in `slidev dev` too: the addon
ships its own `vite.config.js` (Slidev merges one from every addon), which
keeps the package and three.js out of Vite's pre-bundle, and its registries
are one per page however many copies of the package load. When the deck has
a `three` of its own (its builders import it), that config resolves three
from the deck for the engine as well (`resolve.dedupe`), so an addon
installed elsewhere, or a checkout linked in, does not bring a second copy
('Multiple instances of Three.js being imported'). A deck needs no
`vite.config.ts` for this.

A plugin is a module exporting `name` and `install({ registerBuilder,
setLabelSegmenter, setLabelFont, definePalette, helpers })`.

The palette reaches CSS as `--stage-bg`, `--stage-fg`, `--stage-dim`,
`--stage-accent` (and `-rgb` triplets) on `<html>`. The base CSS kit
(`styles/index.css`: transparent layouts, translucent cards, the cover in the
hero's type, `.src`, `.quote-hero`, `.world-caption`, `.plate`, `.row` +
`.col-40…60`) is keyed on `html[data-stage]`; override any of it from the
deck's own `styles/index.css`.

The kit has two kinds of rule. The stage's own reach every slide: the
slides and pages transparent over the world (a theme's cover backdrop
hidden), the slide fading out on a stop, reduced motion and print. The
kit's look of a slide's content (the face, the text colour, `h1` sizes,
`.card`, `.caption`, `.kicker`, `.quote-line`, `.quote-hero`, `.plate`,
`.world-caption`, `.row`, `.col-*`, `.two-col`, `.three-col`, `.src`, and
the cover, section, fact and statement type) also reaches every slide,
another theme's included. A slide keeps its theme's look with
`class: stage-plain` in its frontmatter (Slidev puts it on the layout's
element): none of those rules and no halo apply to it, and it still stands
transparent over the world. A deck whose theme styles most of its slides
sets `stage: { kit: opt-in }` instead: the content rules and the halo then
apply only to slides with `class: stage-kit`. A deck with neither looks as
before; the scope is a `:where()` at the end of each content rule, which
weighs nothing, so a deck's own overrides win as they did. On Slidev's
`two-cols` and `two-cols-header` layouts `class:` goes on the columns and
only `layoutClass:` on the layout's root, so those slides write
`layoutClass: stage-plain` (or `layoutClass: stage-kit`); `slidev-stage-check`
warns (`kit-class`) on such a slide with the class in `class:` alone. The
fallback's plates (StagePlate) keep their translucent ground under either
setting: they carry the declarations the kit's `.plate` gave them.

### A slide's own components

Two things a talk's components ran into (Tokyo, 12 Nov):

- **A WebGL scene of a slide's own** (a three.js renderer in a component, apart
  from the world) keeps its renderer for as long as the component lives:
  pause its loop when the slide is left, start it again on entry, and
  dispose on unmount. Never call `renderer.forceContextLoss()` on leaving the
  slide. A canvas has one WebGL context for its life; once it is lost, every
  later start draws into the lost context, and the slide stays black after a
  step back to it (Tokyo's quark recipes and Dalitz plot, "not refreshable").
  `forceContextLoss()` belongs only where the canvas goes too: on unmount, or
  when a fresh canvas replaces it, as the stage's own rebuild does.
- **A component's name and the icon resolver.** Slidev resolves a tag whose
  name starts with an icon set's name as an icon, at build time, before the
  deck's `app.component` is consulted: `<FlagsBehind>` was read as the icon
  set `flag` and never reached the talk's component. Give the component a
  name no icon set's name starts (`BehindFlags`).

### Custom builders

A builder is `(object, ctx) => parts`, called once per object of its type
when the world is built. `object` is the entry from space.json, `ctx` is
`{ palette, records, anisotropy, asset(src), helpers, tier, budget, rate(),
cameraRate(), on('rate', fn), audio(), layer(name) }`:

| ctx | |
| --- | --- |
| `tier` · `budget` | the quality tier (0 full … 3) and the grains a builder may draw there: 300k, 160k, 60k, 30k. A lost context rebuilds a tier lower, with the lower budget |
| `rate()` · `cameraRate()` | the rates now. `t` follows the world's already; these are for what runs on real time (sound, streaks drawn from the rate) |
| `on('rate', fn)` | `fn({ rate, cameraRate, keys, cameraKeys })` as a ramp is set (a slide opening, `setRate`); returns `off()` |
| `layer(name, { samples })` | a picture layer: see *Picture layers* below (rc.9) |
| `audio()` | `{ context, out }`: the stage's AudioContext and its output (at `stage.sound.level`: the voices' level; the music is not on it, it plays on its own element and follows the master `+` / `-`), once a gesture has unlocked audio; `null` before, in the presenter window, and with `sound: false`. Connect a deck's own voices to `out`. Code with no builder's ctx reads the same with `stageAudio()` (exported; each `<Stage>` sets the rule as it mounts, and one unmounting clears it only if it is still its own) |

| part | |
| --- | --- |
| `group` | a three.js Object3D; the builder places it at `object.pos` (relative to its station). Required |
| `update(t, camPos)` | every frame, with the world clock and the camera's position |
| `api` | `{ arm(), assemble(now, onDone), value?(), busy? }`: for something that builds itself on arrival; `busy` (a value or a function) is true while a form moves on its own clock without `assemble()` |
| `dispose()` | when the world is torn down, before the engine disposes every geometry and material under `group`: for what else the builder holds (listeners, timers, its own textures) |
| `labels` | sprites that fade with the scrim |
| `anchors` | `Map<id, Vector3>` relative to the object: places a pose or a stop can name |
| `pixelRatio` | a `{ value }` uniform the engine keeps at the drawing buffer's pixel ratio (for `gl_PointSize`) |

`registerBuilder(type, builder, { fields })`: `fields` are the keys an object
of the type must carry, for `slidev-stage-check`.

**The clock.** `t` is the world's own time in seconds. It advances at most
1/12 s a frame, so flights and assemblies keep their pace on a slow GPU and
in a headless browser, and it stands still while a clip covers the slide.
Animate from `t`, not from `performance.now()` or a `setTimeout`, and what a builder does
stays in step with the camera, and with the rate. The same goes for a
slide's own timer (a component that shows a form a few seconds in): the
headless tools wait on the world, not the wall clock, so a `setTimeout`
races them, and a fast machine shoots the slide before it happens. Step it
from the world's time (`window.__stage.state().elapsed`, or a builder that
listens for the step) instead.

The world's time is a sum over frames: each frame adds its real time (at most
1/12 s, or the recorder's 1/fps) times the rate *at that frame*, a right-hand
sum, not the integral of the rate keys. Where the rate changes fast, the two
part: at rate 1/12 over 16 ms frames the sum lags the exact integral by about
0.09 s of output (the LPPM finale's shot study). A shot that maps world time to
output time through a slide's `rate` keys should step them the same way, or
read the world's time back (the event log, the recorder's `--events`), rather
than integrate the keys. Not changed in rc.10.

**Building on arrival.** When the camera sets out from elsewhere for a pose
*at* a station, the engine calls `arm()` on every api there that has
`assemble`: scatter, hide, start from nothing. When it lands it calls
`assemble(now, onDone)` with the world clock (and so for the station the
deck opens on); call `onDone` once, when the form stands. The station
counts as assembled when the last of its forms has called it: the cover's
title and the headless tools' settle wait for that, and for any `api.busy`. `c` calls
`assemble` again. Give the object a `name` and an `api.value()` returning
the number the form shows now, and `<StageCount for="<name>">` counts with
it (see `example/setup/tally.js`).

**A form that moves on its own clock must say so: `api.busy`.** Nothing
else tells the engine a fill, a drawn route or a gather is still under way.
A builder that calls `onDone` at once and plays on after it, or plays its
steps from a listener of its own, is taken as standing the moment it
starts: `slidev-stage-shots`, `--stills` and the cover's title go ahead
mid-fill. Give its api `busy: () => now < endsAt` (a value or a function,
true while it moves). `slidev-stage-check` warns (`unsaid-clock`) about a
deck builder that looks like this and never mentions `busy`; one whose
steps land at once can say `busy: false`.

**Picture layers.** The world goes through bloom, ACES tone mapping, the
vignette and film grain; a photograph or a face drawn there comes out with
other colours, a haze over bright skin and darker toward the corners.
`ctx.layer(name)` gives a builder a picture layer the engine owns: a scene
drawn with the world's camera into a multisampled target of its own (with
its own depth, for pictures that pass one another) and laid over the
finished frame, after the finish and the overlay, as a page lays an `<img>`
over a canvas: `out = world × (1 − a) + picture`, the picture's colour
premultiplied by its coverage (give its materials `PICTURE_BLEND`, exported
by the package). One layer per name; any number of builders share it.

    update(t) {
      layer ??= ctx.layer('picture')        // in the first update (or at build: it attaches once the composer exists)
      if (!added) { layer.scene.add(mesh); layer.upload(texture); layer.warm(); added = true }
      mesh.visible = showing
      layer.frame()                         // this frame, draw it
    },
    dispose() { layer?.release() },

| handle | |
| --- | --- |
| `scene`, `camera` | what to draw (`object.visible` says whether it shows); the world's camera |
| `frame()` | in `update()`, each frame the layer should draw. It draws once a frame, whoever asked; a frame where no user asks, or nothing in it is visible, draws nothing and costs nothing |
| `upload(texture)`, `warm()` | upload a texture now, ahead of the frame that first shows it; draw everything once, hidden or not, so programs compile and buffers upload |
| `away`, `on('away', fn)` | true while the world is not what shows (it rests: a covering clip, a rest slide, a hidden tab; a plate, a still or the fallback stands in); `fn(away)` on each change, returns `off()` |
| `samples`, `target` | the multisampling (4, 4, 2, 2 by tier, at most the GPU's; `{ samples }` sets it) and the render target |
| `release()` | in the builder's `dispose()`, once per `ctx.layer()` call; the last one removes the layer |

With post-processing off (`?stage-post=off`, light mode) the layer is laid
over the screen after the scene and the overlay. While a picture shows over
a world that shows, the stage's paper grain (a DOM layer over the whole
canvas: a level of noise on a face) fades out over 0.4 s, and comes back
when none does (the engine's `picture` event). A component takes one from
the engine, `space.layer(name)`. The library's hex-board did all this
against `canvas.__space`; it moves to the hook.

**Readiness.** What a headless tool or a deck's own script can wait on:

| | set |
| --- | --- |
| `html[data-space-assembled]` | while no assembly runs (and always without WebGL): the cover's title waits for it |
| `.stage[data-space-at]` | the pose the slide asked for (`11.5,-2.6,0` for a point) |
| `.stage[data-space-station]`, `[data-space-at-station]` | the nearest station; the station the pose stands *at* (empty out in the open dust) |
| `.stage[data-space-paused]` | `1` while the renderer rests (a clip covers the slide, a rest slide, the tab is hidden) |
| `.stage[data-stage-guard]` | the frame-rate guard's step, `0` (full) … `2`, once it has stepped (either way) |
| `html[data-stage-dip]` | a slide's dip: `down`, `hold`, `open`; absent on a slide without one |
| `.stage[data-flights]`, `[data-assemblies]` | counters, one up per flight and per assembly started |
| `html[data-space-stop]` | while a stop's record is shown |
| `html[data-stage-layer]` | what stands under the slide, from the first mount on: `world`, `world-floor`, `plate`, `living` or `still` (see [When the world cannot run](#when-the-world-cannot-run)) |
| `html[data-stage-fallback]` | why the world does not run (`no-webgl2` …, as on the stage root); absent while it runs |
| `html[data-stage-plate]`, `[data-stage-plate-next]` | this slide's plate: `loading`, `playing`, `paused`, `held` or `none`; the next slide's number once its plate can play, absent until then |
| `html[data-stage-plate-slide]`, `[data-stage-plate-click]` | whose state `data-stage-plate` is: the slide, and which of its clicks' plates stands (0 its own; see *Plates per click*) |


### Steps

A form that changes as the talk goes (hidden, lit, its readout) takes its step
from the step bus, which `<StageSteps>` sets from the slides. A deck's own
builder imports it from the package:

```js
import { stepper, setStep, stepOf, onStep, setStepLater } from 'slidev-addon-stage'

const s = stepper(o.name)              // { step, prev, fresh, off }
// in update(t): if (s.fresh) { s.fresh = false; apply(s.step, s.prev) }
// in dispose: s.off()
```

- **`setStep(name, k)` and `setSteps({ … })`** set steps; `stepOf(name)`
  reads one; `onStep(name, fn)` returns an unsubscribe.
- **`setStepLater(name, k, s)`** sets `k` after `s` seconds of world time,
  not at the next slide. A frozen world holds it and a faster rate brings it
  sooner. It returns a cancel, and `stepWaiting(name)` says whether one is
  pending.
- **Start it at world t (rc.10).** `setStepAt(name, k, t)` sets `k` at world
  time `t` (the clock `__stage.state().elapsed` and the event log read; a world
  built again starts it at 0); from a slide, `<StageSteps :at="{ 14.92: {
  collision: 1 } }" />` sets it `14.92` world seconds after the slide opened
  (dropped if the slide is left first). Either way the step lands on the first
  frame at or past its time and carries that time (`stepper(name).at`), so a
  builder starts its run at the instant itself, not on the frame after: the
  lhcb detector does (`const t0 = s.at ?? now`). No poll, no music, no
  fallback timer (the finale's collision was started by a 50 ms poll on a
  fallback timer).
- **The event log (rc.10).** `emitEvent(name, detail?, { world }?)` records `{
  name, world, slide, click, detail }` in the page's log and dispatches
  `slidev-stage:event`: `world` the world time (`world` when a builder has
  worked out the instant, else the clock now), `slide` and `click` where the
  deck was. `stageEvents()` and `window.__stage.events()` read the log, oldest
  first; it is cleared when the world is built again. The stage logs `slide`
  at each slide's opening; the lhcb detector logs its collision (below).
  `slidev-stage-record --events PATH` writes each event with its frame.
- **Seeded asynchronous builds (rc.10).** What a builder makes after its data
  comes (a fetch, an image's decode, the stage's gate) draws from a stream of
  its own: `ctx.random(key)` (a `() => [0, 1)`) or `ctx.seeded(key, fn)` (`fn`
  with `Math.random` so seeded), keyed by what the object is and seeded with
  the take's seed (`globalThis.__stageSeed`, the recorder's `--seed`), so two
  takes of one recipe draw the same grains whenever the data came.
  `seededRandom` and `withRandom` are exported; the lhcb detector and emblem
  use them.
- **A tier per object (rc.10).** An object's `tier: N` builds it at tier N or
  a fuller one, whatever the deck's (its `ctx.tier` is the lesser of the two,
  its `ctx.budget` that tier's): `tier: 0` keeps a shot's subject whole.
  Under the recorder only (shots, plates): live, the tier the machine was
  measured to hold stands, so a shot recipe's `tier: 0` copied into a deck
  does not overload a weak GPU.
- **The bus is the event `slidev-stage:steps`,** one per page. A talk's own
  older bus (`master:grains`, `innoday:grains`) is untouched until the talk
  moves its forms onto this one.

**Events end.** A builder that draws an event from world times in uniforms
(when it started, when it was let go) puts them back to `OFF` (1e9) once the
event has faded, so nothing of it carries into a later slide:
`eventLatch(u, { start: 'uShowT', hide: 'uHideT', also: ['uHitT'], fade: 1.3 })`
gives `start(t, at?)`, `stop(t)` and `tick(t)` (each frame; whether it still
draws). The lhcb detector and emblem use it. (Užsikrauk karjerai's detector
kept a collision's crossing time after its stop, and a later slide's calm
stayed off.)

**One twinkle.** Every grain material of the package shares
`twinkleUniform` (`{ value }`, 0 steady … 1): `options.twinkle` times the
slide's `steady`. A deck's own material takes it with `uTwinkle:
twinkleUniform` among its uniforms and scales its twinkle by it (`grainMaterial`
does so already). Twinkle on the world's time (`t`, or `worldTime()`), not the
wall's, so it rests with the world.

**Once per entry.** `whenEntered(useIsSlideActive(), fn)` runs `fn` when its
slide becomes the current one, and only then. Slidev's `onSlideEnter` re-runs
on any reactive value its callback reads, a click within the slide among them.

**Grain helpers.** For a builder's own points, `grainMaterial(vertexShader,
uniforms, { near })`, `grainGeometry(n, { position, aSeed: [array, 1] })` and
`grainPoints(geo, mat)` give the engine's linear-light additive grains.
`GRAIN_GLSL` gives a vertex shader `place(p, size, alpha, color, seed)`,
`hide()`, `hash()`, `ease()` and `turnY()`. Return `frameScale:
mat.uniforms.uPixelRatio`, so a grain covers the same share of the picture on
every screen.

**The gate.** `setStageGate((start) => unsubscribe)` in setup/main.ts holds
heavy work (the lhcb plugin's fetches and builds, `<StageDepthGrains>`'s load)
until the deck calls `start`, for instance once the first slide's fly-in is
over. With no gate set, the work starts at once.

## Components

- `Stage` — the world. Mounted for you; mount it yourself (`auto: false`) for the `#hud` slot: `<Stage><template #hud="{ record, figure, rows }">…</template></Stage>`. `static-ground` draws the static gradient only.
- `StageCount` — a number that counts when its slide arrives: `<StageCount name="open" :from="800" :to="4000" />`. Props: `to` (required), `from` (0), `ms` (2900) and `delay` (1000: up, it waits a second and runs on a smoothstep, the pace at which a step's grains arrive), `name`, `decimals` (0), `group`, `plain`, `lang`, `for`. Counts of one `name` continue each other across slides: entered again, a count starts from what that name last landed on, so an unchanged form shows its number at once, and going back counts down over 1.1 s with the scattering grains. Groups of three are set apart by a narrow no-break space (U+202F). `group: 'auto'` follows the language: `lt` groups from five digits up (1844, 55 000) and takes a decimal comma, `en` from four (1 844) with a decimal point; `true` groups from four digits in any language, `false` never (years), and `plain` says `false`. A count is grouped throughout its run when it starts or lands grouped, and lands written as its number alone. `lang` defaults to `stage.lang`, else the deck's `htmlAttrs.lang`, else `en`. `for="<name>"` shows the value of the object of that `name` while the slide is up (its builder's `api.value()`), so the count cannot run ahead of the form; without one it keeps its own clock. Printed, exported, in the overview and under reduced motion it shows `to`.

  It takes every prop of the `setup/Count.vue` the talks carried, with the defaults of its named-count version, so a talk moves to it by deleting `setup/Count.vue` and its two lines in `setup/main.ts` (`import Count …`, `app.component('Count', Count)`), and renaming the tags (`sed -i 's/<Count\b/<StageCount/g' deck.md`). A Lithuanian deck adds `lang: lt` to its `stage:` block. Two differences show: where a Count.vue wrote a thin space (U+2009) StageCount writes the narrower U+202F, which never breaks a number across lines; and the older Count.vue (2600 ms, a 350 ms wait, `plain`) eased out where StageCount counts up on a smoothstep, so its tags keep that wait with `:delay="350"` and their own `ms`, and the curve changes. The addon does not register a `Count` of its own: Slidev runs the theme's and the addons' `setup/main` before the deck's, so it cannot tell whether the deck brings one, and the deck's `app.component('Count', …)` would replace it with a warning, or a `components/Count.vue` in the addon would silently win over the deck's. A tag left over is the check's `unknown-component` warning.
- `StageSteps` — sets named forms' steps when its slide arrives: `<StageSteps :set="{ det: 1, ltFlag: 0 }" />`, and per click with `:clicks="{ 1: { det: 2 } }"` (from that click on). A slide entered at a later click starts there. Only the live slide steers the world: the overview grid and the presenter's previews render every click done, and would step later slides' forms early. A builder reads the steps with `stepper(name)` / `onStep(name, fn)` (see *Steps*). `:at-click="0"` (or `at-click="0"`) with `:at`: the timed steps belong to that click (MasterTalk's `<StepLater>`): scheduled only on an entry at that click, dropped by a click away from it, landed at once on coming back to it. The rule: the timed steps are scheduled on an entry at that click; a click back onto it (from a later click, also when the slide was entered at a later click by stepping back into it) lands them at once; a forward click onto it, when the slide was entered at an earlier click, does not run them.
- `StagePose` — a camera move on a click: `<StagePose :at="1" pose="hlt2" :flight="3.5" />`: from click `at` (1) on, the camera flies `flight` s (3.5) to `pose` (required: a named pose, a station, a record or `[x, y, z]`), with `dist`, `yaw`, `pitch` if given, and stays; below it the slide's own `space` holds, with its rates, ambient and steadiness. Several on one slide: the highest `at` reached wins, a click back returns to the one before, a slide entered at a later click starts at that click's pose. It adds no clicks: the slide needs `clicks:` (or a `v-click`) for the press to be a click and not the next slide. The stage applies it where it applies the slide's pose (no timer); only the slide's arrival starts its rates, ambient and steadiness over and arms its `dip`, so a click to a `StagePose` and back neither restarts them nor dips, and the way back flies to the slide's settled pose (its `path`'s last key) without running the path again; reached on arrival (`:at="0"`, or entered at a later click) the slide's dip holds and cuts as without one. On a slide with `stops`, a reached `StagePose` takes the click and no stop shows. On a slide with no `space` of its own, a click back below every `at` leaves the camera where the `StagePose` put it (the stage's rule for such a slide: the camera stays where it is); give the slide a `space` for the way back to have a pose to return to. Never moves the deck. Only the live slide registers one. From MasterTalk's `setup/ClickPose.vue`.
- `StageDepthGrains` — a clip's last frame hands over to the world: `<StageDepthGrains src="stage-data/lis_last.jpg" depth="stage-data/lis_last.depth.png" camera="stage-data/lis.json" :anchor="[x, y, z]" :cues="[…]"><h1>Ačiū</h1></StageDepthGrains>`.
  - **The still first.** The slide opens on the still, the clip's last frame. Under it the frame is already grains, each where its surface is in depth, at `anchor`. The still fades into them (`hold` 400 ms, then `fade` 1400 ms), and the slide's `path` pulls the camera back while the grains shrink.
  - **The shrink** runs on a power law, from `d0` (the camera's start distance, the path's first key) to `sEnd` units a metre at the path's farthest key. A polygon in the camera JSON's `flagUV` keeps `sKeep` (20), so the mark stays visible.
  - **`cues`** fire on the camera's distance from the anchor, or once it stands, never on a timer: `{ dist: 3.2, set: { det: 1 } }` sets steps on the bus; `{ dist: 13, emit: 'collision:start' }` sends a window event `slidev-stage:cue` with `{ name }`; `{ stopped: true, set: {…}, fadeOut: 1500 }` fires once the camera stands and fades the grains out.
  - **`reset`** runs as the hand-over starts, and when the slide is left for anywhere but the next one. **`end`** runs on the next slide, including when that slide is opened directly. **`hole: { name, r }`** dims that detector round the mark until the fade-out.
  - **The slot** (the word) shows `wordAfter` s (3.2) after the camera stops, and by `wordBy` s (34) at the latest. Without a running world, printed and in the previews, the slide is the still and the word; over a recorded plate the still fades onto it (see [When the world cannot run](#when-the-world-cannot-run)).
  - **The camera JSON, depth PNG and still** come from `tools/lis/lis_scene.py`. The light injection system's set is in `stage-data` by name (`lis_last.jpg`, `lis_last.depth.png`, `lis.json`, fetched like the geometry), its clip `lis_flag.mp4` in the shared library.
- `StageTakeover` — the element `takeover` (`elements/takeover/`, its README has a working slide): on the slide after a clip, the clip's last frame becomes grains in the world, each on its pixel's line of sight from the camera as it stands on the slide; the still fades into them, and the slide's `path`, if it has one, moves the camera through them. `<StageTakeover src="figures/clip_last.jpg" :n="140000" />` (500 000 for a detailed full frame; the slide wants `space: { dim: 0, sway: 0 }`, and `turned: 'cloud'` lets the dimmer grains go dark as the camera turns: the element's README). Use the clip's last frame as a still for the venue zip (a clip over `file://` cannot be read back). Drawn by the stage's renderer, in its overlay (after bloom, tone mapping and the vignette), one grain a pixel of the frame: from the slide's pose the grains are the still, so the hand-over does not show (`scripts/takeover-fidelity.mjs` gates it); without a world the slide's plate plays under the still. `look="world"` (1.0.0-rc.5) is rc.2's look instead: grains where the frame is bright, drawn in the world under its bloom and vignette, a bright cloud as the camera turns, with rc.2's `size` and `gain` (MasterTalk on rc.5: `look="world" :n="500000" :size="2.2" :gain="0.42"`); the switch from the still shows. `look="seamless"` (1.0.0-rc.6) is invisible at the pose and the bright cloud as the camera moves: the overlay grains at the pose, cross-faded into the world grains as the slide's `path` takes the camera away (MasterTalk: `look="seamless" :n="300000" :size="2.84" :gain="0.5"`; `size` and `gain` are the world part's). Turned, the `'world'` grains' border frays, so seen from the side it is no straight edge (rc.6).
- `StageSoundtrack` — the deck's music, one piece across the slides that carry it: `<StageSoundtrack src="audio/piece.m4a" :level="0.3" start />`. Only the audience's window plays it; going to a slide without one fades it out; `+` / `-` step every level by a tenth (0 … 2×) and `0` mutes, on every slide and in every window, with a badge (`stage.sound.labels: { level: 'Garsas {n} %', off: 'Garsas išjungtas', output: 'Garsas: {name}', outputChanged: 'Garso išvestis pakeista' }` words it); the effects (`stage.sound.level`: the collision, the hum, the whoosh, the rise, a deck's `ctx.audio()`) follow the level, never past what was written, and the mute; when the machine's audio outputs change (an HDMI plugged, a headset pulled; not a camera or an input) the music and the effects move to the new output and the badge, in every window, names it (`output`), or says that it changed where the browser shows no names before a media permission (`outputChanged`); a clip stays at what was written (above 100 % only the music is louder); `keys` is kept for 0.x decks and does nothing. `resync`, `tail`, `tailAt`: a finale's second file. `clipAt`: start when the slide's clip reaches that second; each press in the audience's window unlocks every track there is without loading it, and spare elements for the tracks made after it, so with one press there (to go full screen) a slide brought from the presenter's window plays its `clipAt`, `start`, `drop` and `onClick` music in Safari too. The stage listens for that press from its boot, so it counts though no slide with music has mounted yet; the presenter's window and print unlock nothing. A slide's `clipAt`, `onClick` and `drop` files load while it is the current slide or the next, once the clip being watched has its buffer (html[data-video-buffering] gone). `onClick: { click, file, level, xfade }`: a cross-fade on a click. `drop: { at, file, hit, duck, quiet, out?, fade?, xfade?, clock? }`: the music falls away at `duck`, `file` (cut `hit` s before its peak) comes in quiet so its peak lands at `at`, and the level opens on the peak file's own clock; `clock` counts those seconds on `clip` (the slide's clip, its rate nudged ±10 % to the music; the default on a slide with a clip, as the talks had it), `music` (the audio clock since the slide opened; the default without a clip, where the talks needed `clock: 'world'`) or `world`. Fades are one equal-power curve on the AudioContext and accents are set at the context time of a music second (`music.accent(src, at, { level, call })`), never stepped on frames: Užsikrauk karjerai's accent, timed off the world, missed whenever a frame ran long. `musicClock(src?)` reads the playing track's time as it plays out, off the audio clock: its anchor to the element is the median of the element's readings over the last 2 s, moving at most 2 % a second once the track has played 1.5 s (rc.10: up to rc.9 one reading just after `playing`, while the output starts, and the clock ran about 0.1 s ahead of the sound in Chromium); `space.clock: music` keeps the world on it. `musicVoiceAt(src, s)` is the effects context's time at which a deck's own Web Audio voice, started then, sounds on `s` seconds of the track (the context's output delay, `musicLatency()`: `baseLatency + outputLatency`, or the output timestamp in Safari, else 0). On a slide with a `drop`, `level` is the drop's: a different piece playing on arrival keeps its level until the duck (rc.10; LPPM's finale needed a second tag to hold its bed). From Innoday's and Užsikrauk karjerai's `setup/Soundtrack.vue` and `soundLevel.js`, whose props it keeps.
- `StageRest` — `<StageRest />` on a slide whose picture is the page's own: the world rests under it while its slide is the live one, as the slide key `space.rest` says (for a component that is its own picture, as the library's tiles). `:on="false"` lets go. The overview and the presenter's previews never claim it.
- `NoWorld` — `<NoWorld>…</NoWorld>`: its slot only where the world does not run (`html[data-stage-layer]` `plate`, `living` or `still`), nothing over the live world (`world`, `world-floor`) or before the stage has set a layer. No wrapper. For a slide's own picture of what the world would show (a still of a click, a DOM board). A deck's script imports it, and `useStageLayer()`, from the package (see *When the world cannot run*).
- `StageDip` — the black of a slide's `space.dip`. Mounted for you, over the slides. A deck's `<BlackDip :down :hold :up />` is `space: { dip: { down, hold, up } }` on the slide (BlackDip's own defaults were 0.7, 0.9, 1.6).
- `StagePanel` — a translucent panel with a `kicker`, haloed.
- `StageHalo` — the dust borders. Mounted for you.
- `StageHero` — a full-bleed hero slide with its own live scene, for a deck without the persistent world: `<StageHero mode="galaxy" kicker="Part I" title="Line one|line two" sound counter />`, modes `proton | galaxy | collider`.

## Tools

    slidev-stage-check [deck-dir] [--plugins hadron] [--types beacon] [--tier 0..3] [--json]
    slidev-stage-shots <dist> <out-dir> [options]   # see Headless review
    slidev-stage-record <dist> <out-dir> [--fps 50] [--slides 2-5] [--plate | --plate-only] [--plate-index public/plates.json] [--hold 8]
    slidev-stage-safe <dist> [--broadcast] [--json]

`check` validates the space file, the headmatter's `stage:` block and every
slide's `space:`; run it after editing any. It finds the types the deck
registers in its `setup/*.{js,ts}` (`registerBuilder('lineup', buildLineup,
{ fields: [...] })` gives the type and its fields), and palettes it defines
there. An addon in the headmatter's `addons:` declares the types it registers
in its own `package.json`, and the check reads them (by the addon's name
under `node_modules`, from the deck's directory up, `slidev-addon-<name>`
too, or by its path):

    "slidev-stage": { "types": [{ "type": "globe", "fields": ["pos", "arcs"] }, { "type": "hex-board", "fields": ["pos"], "enterable": true }] }

`fields` defaults to `["pos"]`; `enterable` is the builder's own mark (see
`camera-inside-form`). The deck's own `setup/` wins a type both name.
`--types` adds names it still cannot find. The StagePhoto places the deck
and the pages it pulls in stand up are pose targets too. The slides are read
as Slidev loads them: a slide with `src: ./pages/x.md` stands for the slides
of that file, read relative to the file that includes it (`/pages/x.md` from
the deck's directory, `x.md#2-4` for some of its slides), its own frontmatter
merged over theirs, and includes nest; so a generated entry that holds little
but `src:` lines (`--deck deck.01.md`) is checked whole. Each problem names its slide, as
Slidev counts them, and a code:

| code | |
| --- | --- |
| `unknown-type` `missing-field` | an object's type has no builder; an object lacks a field its type needs |
| `unknown-station` `unknown-pose` | a slide's `at` (or `space.hero`, or a named pose's station) names nothing; `unknown-pose` when the nearest name is a named pose. A close name is suggested |
| `missing-anchor` | a stop that is no anchor in the space |
| `duplicate-place` `place-is-station` `unknown-group` | a StagePhoto place-id used twice, or also a station id; a slide's `places:` names a group no place is in |
| `unknown-palette` `bad-colour` | `stage.palette`, its `base` or a key of it is no palette; a colour is not `#rgb`/`#rrggbb` |
| `unknown-option` | a `stage.options` key the engine does not read |
| `bad-pose` `bad-vector` | a slide's `dist`, `pitch`, `dim` … out of range; a position that is not `[x, y, z]` |
| `camera-inside-form` | warning: a slide's camera stands inside an object's `radius` (every grain is drawn across the screen). Not for a form a camera is meant to stand in: a `ring`, a type registered `registerBuilder(type, fn, { fields, enterable: true })` (a floor, enveloping strands), or an object with `"enterable": true` |
| `unknown-key` | warning: a key of `stage:` or of a slide's `space:` that nothing reads |
| `bad-value` | warning: a slide's `space.dip` or `space.rest` the stage cannot read and drops (`dip: 2`, `rest: yes`, a `dip` key other than `down`, `hold`, `up` or below 0), and a deck's `stage.options.guard: hold` or `watchdog: false` (the watchdog off for the whole talk) |
| `unknown-component` | warning: a `<Count>` tag, and no `Count` the deck registers itself (in `setup/` or `components/`): the addon's counter is `<StageCount>` |
| `absolute-look-target` | warning: a station whose `look.target` reads as a place, not as the offset from `pos` it is (the engine adds the two). The target is read both ways, each by the station nearest to it: where `pos + target` is more than 30 from `pos`, it warns when the target alone lands within 30 of a station (its own or another), or when `pos + target` lands more than 30 from every station while the target alone lands nearer to one. LPPM's `lhcb` station, `pos [400, 0, 0]` and `target [400, 0, 0]`: a slide's `at: lhcb` looks at x = 800, at the `results` station; its `rings`, `target [1010.56, -10.024, 44.912]`, is 47 from its pos as a place and 812 from every station as an offset. An offset that looks across at another station is not warned of, nor any station within 30 of the origin, where the two readings are one. The message gives both readings and the offset that would mean the place |
| `step-left-on` | warning: a form a step put on (`steps:`, `<StageSteps>`, a talk's `<Grains>`) on an earlier slide that no later slide set again, whose station is not the station nearest to where the slide's camera looks at its end (its path's last key, else its last stop, else its pose; a slide without `space:` keeps the slide before's), or stands more than 30 from it, nearer to the camera than its far plane (400), and in view: less than half the view's diagonal off its axis (about 43.6° at the engine's fov 50 and 16:9; `stage.options.fov` and the deck's `aspectRatio` change it) plus 5° and the form's `radius` as seen from the camera. It is then drawn in that slide's world (LPPM's team station stands 20 from the globe: its board stood beside the globe). Named once per form and the slide that set it, with the later slides it stays on through; set it to 0 where it should go |
| `addon-types` | warning: an addon's `slidev-stage` declaration the check cannot read (a type without a name, fields that are not a list) |
| `shadowed-component` | warning: a component the deck has of its own whose name one of its addons (`addons:`) also ships in its `components/`. Slidev resolves a tag at build time over the `components/` folders of its builtins, the theme, the addons and the deck, and compiles it to an import of the file it finds: a name the deck registers in `setup/` (`app.component('ClipLoop', …)`) is the addon's on every slide, and a deck's own `components/ClipLoop.vue` and the addon's are two files of one name, of which the first found is used (which one depends on where the files lie). A deck keeps its own by renaming it, file and tags (`TalkClipLoop`); deleting it takes the addon's |
| `kit-class` | warning: a slide on Slidev's `two-cols` or `two-cols-header` layout with `class: stage-plain` or `class: stage-kit` and not the same in `layoutClass:`: those layouts put `class:` on their columns, so the layout's root (its face and colour, and the header of `two-cols-header`) is not in the slide's scope |
| `unused-type` | warning: a type the deck's own `setup/` registers that no station's object uses and no slide or page names as a type (`type: <t>`, `type="<t>"`): a builder installed on every load for nothing. An addon's types are not counted |
| `grain-budget` | warning: a slide lights more grains than its tier carries (600k at tier 0, 320k, 120k, 60k; `--tier`, else `stage.tier`, else 0): the dust (at the deck's `density`), every object no step drives, and the stepped ones (`steps:`, `<StageSteps :set>`, a talk's `<Grains :set>`) whose step is above 0, the heaviest named. A floor: a deck's own type counts only when its object says `grains`, and the `grains:` line after every check names the types it could not count |

Also `duplicate-station`, `missing-look`, `bad-src`, `missing-file`,
`unknown-record`, `unknown-plugin`, `no-stations`; `missing-page` (a
`src:` that names no file), `page-loop` (a `src:` that includes a file
already including it) and `no-slides` (no slide found at all: every one
hidden, or the includes did not load). Errors exit 1, warnings
do not. `--json` prints `{ ok, problems: [{ slide, line, file, station, code,
level, msg }], stats }`; `file` names an included page (absent for the deck's own file).

`shots` photographs a built deck slide by slide; see Headless review below.
`record` and `safe` are for a deck that goes to video or to air; see
Broadcast and recording.

## Headless review

`slidev-stage-shots` photographs a built deck, or a dev server, one settled
frame at a time, and writes a report a person or an agent can act on: where
the camera stood, content running off the slide, page errors and failed
requests, and every box of text on screen with its type size and the
brightness behind it.

    slidev build deck.md --base /
    slidev-stage-shots dist shots --sheet              # every slide, plus shots/sheet.png
    slidev-stage-shots dist shots --slides 4-6 --clicks all
    slidev-stage-shots dist shots --changed --sheet    # only what changed since the last run
    slidev-stage-shots --dev deck.md shots --slides 3  # straight from the markdown

### Why it settles instead of waiting

The world keeps its own time: a flight takes up to 4.5 s and a form gathers
for about as long after it. Headless, WebGL runs in software at 2–6 frames a
second, and the engine clamps its frame step to 1/12 s, so the same flight
takes half a minute of wall time. A fixed `--wait` either spends that time on
every slide or photographs the camera mid-flight.

So each frame is settled. Before the deck's own code runs, the tool puts
`performance.now` and every `requestAnimationFrame` timestamp on a clock it
drives. The clock stands still while the tool changes slide or click. Then the
world runs undrawn, each animation frame one full engine step, until the
camera has landed, nothing assembles (`html[data-space-assembled]`) and
`--settle` engine-seconds (default 6) have passed since the change. That
minimum is for talk forms that step on a click without telling the engine.
Then the dust simulates for `--dust` frames, one frame is drawn with the clock
held, finite CSS animations are finished (the cover title, rising cards) and
the page is photographed. The halo and the talks' counters read the same
clock, so they have finished too. `--wait` caps one frame's settle in wall
time; a frame that reaches it is reported as not settled.

The page's clock runs ahead of the wall clock while it settles, so whatever
a slide times on it — a CSS `animation-delay`, a `setTimeout`, a component
that waits for the clip to end — is already under way, or done, when the
frame is shot. A delay does not keep an element out of the picture or out of
the overflow check (Tokyo, 12 Nov: a pan's scaled `<img>`, delayed, still
ran off the slide in every frame).

The frame-rate guard is held from the first frame, so every picture has the
full pixel ratio and dust (the report records `dpr` and `dust`).
`Math.random` is seeded (`--seed`, default 1) and the clock moves in whole
steps, so two runs on one renderer settle to the same engine time. Compare
runs with a pixel threshold rather than checksums, never across renderers,
and with `--no-halo`: the halo draws from `Math.random` as cards appear.

### Renderer

Every stage tool starts its browser through one launcher,
`bin/lib/chromium.mjs`, so they all get the same browser, flags and WebGL
backend: the fastest the machine reaches, tried best first.

| backend | what draws | auto tries it when |
|---|---|---|
| `gpu-nvidia` | a native NVIDIA driver, ANGLE over EGL | `nvidia-smi` is on PATH and this is not WSL |
| `d3d12` | WSL's GPU, through Mesa's d3d12 driver; ANGLE over GL on WSLg's X server | `/dev/dxg` is there, and a Mesa prefix with the driver (below) |
| `llvmpipe` | the system's GL through ANGLE; in WSL, Mesa's llvmpipe on the CPU | there is an X display |
| `swiftshader` | Chromium's own software GL | always, last |

A backend counts only when the page's renderer string says it got there
(`D3D12 (…)` for d3d12, anything but SwiftShader for llvmpipe, no software
renderer for gpu-nvidia); otherwise the launcher tries the next one. Every
report line carries `renderer` and `backend`. Compare runs only on the same
renderer.

The browser build matters. In WSL, Chromium 147's headless shell
(playwright-chromium 1.59, which this package pins) reaches GL; the headless
shells of Chromium 151 and 153 (1.62 on) fell back to SwiftShader under every
flag tried (the full Chromium 151 was not tried with ANGLE on GL). So the
launcher tries
`$SLIDEV_STAGE_CHROMIUM` or Playwright's own browser first, then the other
headless shells in the Playwright cache, newest first;
`npx playwright@1.59.1 install chromium-headless-shell` puts a 147 there.

llvmpipe and d3d12 both draw through GLX on WSLg's X server, and fall back to
SwiftShader without it. A shell under tmux or cron, or an agent's, often has
no `DISPLAY`: the launcher then sets `DISPLAY=:0` for the browser when
`/tmp/.X11-unix/X0` exists. llvmpipe also gets `LP_NUM_THREADS=8` unless it is
set: with the default `--jobs 2` that used about a quarter less CPU than
llvmpipe's own thread count, at the same wall time.

AlmaLinux's Mesa 25.0 has no d3d12 driver, so that backend needs a Mesa built
with it in a private prefix: `<prefix>/root/usr/lib64` with
`dri/d3d12_dri.so`, and `<prefix>/egl_mesa.json`, the EGL vendor file naming
its `libEGL_mesa.so.0`. Fedora 43's Mesa 25.3.6 packages unpacked there work.
The prefix is `~/.local/share/mesa-d3d12` unless `SLIDEV_STAGE_MESA_D3D12`
says otherwise. For the browser the launcher sets `LD_LIBRARY_PATH` (the
prefix, then `/usr/lib/wsl/lib`), `LIBGL_DRIVERS_PATH`,
`GALLIUM_DRIVER=d3d12`, `__EGL_VENDOR_LIBRARY_FILENAMES` and, where
`nvidia-smi` exists, `MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA` (without it Mesa
can take an integrated GPU, about 15 times slower in a test shader). Do not set
`VK_ICD_FILENAMES` for these tools: it hides Chromium's SwiftShader, and the
last fallback with it.

On a 16-core WSL2 machine with an RTX 5080, four slides of a talk deck at
1600x900 with the default `--jobs 2` (CPU: every process of the run, browser
included):

| backend | wall | CPU |
|---|---|---|
| d3d12 | 7.3 s | 6.1 s |
| llvmpipe | 6.8 s | 26.2 s |
| swiftshader | 10.8 s | 113.0 s |

Wall time hardly moves, because a frame's settle runs the world undrawn; the
GPU saves CPU, for other sessions and for recording, where every frame is
drawn. On SwiftShader the tool prints a `WARNING` line on stderr, with why
each better backend was passed over, and every report line carries it as
`warning`.

The `gpu-nvidia` flags (`--use-angle=gl-egl`) have not been tried on a machine
with a native NVIDIA driver. If they do not reach the GPU there, auto goes on
to llvmpipe, and `SLIDEV_STAGE_CHROMIUM_ARGS` can try others: Chromium takes
the last of a repeated flag.

| variable | |
|---|---|
| `SLIDEV_STAGE_GL` | `auto` (default), a backend, or `gl` (any GL backend, never SwiftShader). A tool's `--gl` other than `auto` wins over it. A forced backend that is not reached is an error. |
| `SLIDEV_STAGE_MESA_D3D12` | the Mesa prefix for d3d12 (default `~/.local/share/mesa-d3d12`) |
| `SLIDEV_STAGE_CHROMIUM` | a browser to try first |
| `SLIDEV_STAGE_CHROMIUM_ARGS` | more browser flags, as shell words, after all the others |
| `SLIDEV_STAGE_CHROMIUM_ENV` | more variables for the browser, `KEY=VAL;KEY=VAL`, over the backend's |
| `SLIDEV_STAGE_PLAYWRIGHT` | a directory to load playwright-chromium from first; then the tool's own install, then the working directory's |

### When shots are slow

Run `--probe` first. For each slide it measures, on the live page and the
real clock, frames per second and engine-seconds per wall second, and warns
below 0.5, and times every frame on the slide's arrival (see
[Frame times](#frame-times)). Settle gets there either way, but a slow page
costs on every drawn frame. Check the `renderer` line: SwiftShader is the usual reason. `--draft`
(device pixel ratio 0.5) draws a quarter of the pixels, `--slides` keeps a run
small, and `--jobs N` photographs with N pages at once (default 2; four pages
were barely faster than two).

### Options

| option | |
|---|---|
| `--slides 1-12,15` | which slides (default: all) |
| `--clicks none\|last\|all` | which click states of a slide (default `none`); `{"9":3}` still works |
| `--settle S` | engine-seconds a frame stands still after its last change (default 6) |
| `--wait MS` | cap on one frame's settle, wall time (default 30000); the screenshot timeout is the larger of this and 60 s |
| `--dust N` | dust frames after the settle (default 12) |
| `--size WxH`, `--draft` | viewport (default 1600x900); device pixel ratio 0.5 |
| `--burst N --every S` | N frames per click state, S engine-seconds apart (`04-b1.png` …) |
| `--seed N`, `--no-halo` | for comparing runs |
| `--base PATH` | the base the deck was built for (default: read from `dist/index.html`) |
| `--changed` | photograph only frames whose slide, CSS or public files changed |
| `--sheet` | a labelled contact sheet, `<out-dir>/sheet.png`, drawn in the browser |
| `--probe` | per slide: every frame's time on arrival from the slide before (the worst of the arrival, the worst, p95; see [Frame times](#frame-times)), fps and engine-seconds per second; no pictures |
| `--no-gpu-sync` | `--probe` without waiting for the GPU after each drawn frame: frame times leave the GPU's work out (fps as before rc.9) |
| `--probe-hitch MS` | `--probe` rehearsal: the engine busy-waits MS ms (at most 1000) in the frame after each slide change (`frameDelay`), so the report must show a frame of at least MS on arrival |
| `--console` | record console warnings |
| `--jobs N` | N pages in parallel (default 2; 1 with `--probe`, which times the real clock) |
| `--gl MODE` | the WebGL backend: `auto` (default: `$SLIDEV_STAGE_GL`, else the fastest the machine reaches), `gpu-nvidia`, `d3d12`, `llvmpipe`, `swiftshader`, or `gl` (any but SwiftShader); see [Renderer](#renderer) |
| `--json FILE` | the report (default `<out-dir>/shots.ndjson`) |
| `--dev deck.md` | start `slidev` on a free port, photograph it, stop it by its process group |
| `--lock FILE`, `--no-lock` | the shared lock (default `/tmp/slidev-stage-shots.lock`) |
| `--stills` | the world alone, no slide text, as `<out-dir>/01.jpg` …: the stills print, PDF export and the static fallback show (write them to the deck's `public/stills`); one per slide, no bursts |
| `--stills-at` | `last` (default): each slide's still at its last click, as the export prints it; `first`: at click 0 |
| `--force REASON` | the deck under `?stage-force=REASON` (`no-webgl2`, `reduced-motion` …): every slide as a venue without a world would show it, each frame once its plate holds its settled world or the living still has drawn; see [When the world cannot run](#when-the-world-cannot-run). Refused with `--stills` (a still is the world) |

A deck built for GitHub Pages (`--base /repo/talk/`) is served under that
base. `--changed` keeps its hashes in `<out-dir>/.shots-cache.json`: each
frame's markup and frontmatter, the built CSS file names, the public files
and the options. Public files count by their bytes, not their times, so a
rebuild that copies them again changes nothing; a file over 8 MB (a clip)
counts by its size and its first and last 64 KB. It does not see edits to
builder code (`setup/*.js`): photograph without it after changing a form. A
production build streams its clips from the release (the player is
remote-first outside `slidev dev`); build with `VITE_VIDEOS_LOCAL_FIRST=1` to
photograph offline.

### Shared machine

Every run holds `/tmp/slidev-stage-shots.lock` (`flock`) for its whole length,
so runs from several sessions queue instead of slowing each other down. A run
started inside `flock /tmp/slidev-stage-shots.lock …` sees that the lock is
already its own and goes ahead; so does one whose environment says
`SLIDEV_STAGE_SHOTS_LOCKED=/tmp/slidev-stage-shots.lock`. Otherwise a small
`flock` helper takes the lock for the run and lets it go when the run's
process ends, however it ends.

The run stays in the process that was started, so Ctrl-C, or a `SIGTERM` or
`SIGHUP` sent to that one process, stops all of it: the report is written with
the frames so far and a `{ "fatal": "stopped by SIGTERM" }` line last, the
browser (and `slidev dev`) is closed, and the exit code is 128 + the signal's
number. A second signal does not wait for the browser to close.

### Exit codes

| | |
|---|---|
| 0 | every frame settled and clean |
| 3 | a frame runs off the slide (more than 1 px), has page errors or failed same-origin requests, failed, or did not settle. A plate's 404 is no failed request under a plate or the living still (the stage asks for plates it may not have; a clip slide has none) and is one while the world runs or the still stands alone; a missing still is one everywhere |
| 1 | the run itself failed (no browser, no deck, a crash) |
| 2 | bad arguments |
| 130, 143, 129 | stopped by SIGINT, SIGTERM or SIGHUP |

### The report

One JSON object per line, one line per frame, in slide order, written as the
run goes (a crash keeps what was photographed):

| field | |
|---|---|
| `slide`, `click`, `burst`, `frame`, `png` | which frame, and its picture (`07-c2.png`) |
| `station`, `at`, `atStation` | where the camera stood |
| `renderer`, `backend` | the WebGL renderer string, and the launcher's backend (`d3d12`, `llvmpipe` …) |
| `warning` | only on SwiftShader: the warning the run printed |
| `settled`, `settleMs`, `engineSec`, `engineTime` | did it settle, in how long, over how many engine-seconds, at what engine time |
| `shotMs` | finishing, measuring and photographing |
| `flying`, `assembled`, `dpr`, `dust`, `dustTotal` | the world's state in the picture (`dust`: grains drawn, of `dustTotal`) |
| `probe` | `stage` (window.__stage), `handles` (an older engine's canvas.__space) or `none` |
| `fallback`, `layer` | `html[data-stage-fallback]` and `[data-stage-layer]` in the picture: why the world does not run, and what stands in (`world` while it runs) |
| `overflowPx`, `overflowRightPx` | how far the slide's content runs past its bottom and right edges (negative: inside). Left out: elements full-bleed by design, a clip's `.video-player` and anything inside an element with `data-full-bleed` (a photo's pan or push that runs past the edges on purpose) |
| `textBoxes` | `[{ text, x, y, w, h, fontPx, lumMean, lumVar, white }]`: every visible box of text on the slide and in the stop HUD, in screen px; luminance (0–1) of its area in the picture, and the share of clipped white |
| `wordsOnScreen`, `minFontPx` | |
| `pageErrors`, `consoleWarnings`, `httpErrors` | since the frame before (`httpErrors`: `{ status, url, local }`) |
| `unchanged` | `--changed` kept the last picture |
| `error` | the frame failed; the run went on |

`--probe` writes `{ slide, probe: { frames }, renderer, backend, fps,
engineSecPerSec, dpr, dust, station, fallback, layer, pageErrors,
consoleWarnings, httpErrors }` per slide instead. `probe` was `true` before
rc.9; it is an object now, still truthy. A run that fails, or is stopped by a
signal, ends with a `{ "fatal": …, "renderer": …, "backend": … }` line.

#### Frame times

The display caps fps at 60, and a mean over 2 s hides a single slow frame (a
233 ms frame among 2 s at 60 fps still reads about 54 fps). The rule "no frame over
100 ms on arrival at a slide" (the venue hitch of 8 Dec 2026: 233 ms on
arrival, 267 ms on an SVG-heavy slide) needs each frame, so `--probe` records
every one.

**How a slide is probed.** The page goes to the slide before, at its last
click, and settles there (fast and undrawn, as a shot settles), as the talk
stands before the press. Then, on the real clock and drawing, it runs 10
frames of that slide, changes to the slide (Slidev's `go`, at the start of a
frame) and records the start of every animation frame until the fps window
has closed (0.8 s after the change, 2 s long), the camera has landed and at
least 30 frames have passed; `--wait` after the change at most. Slide 1 has no
slide before: the page boots on it, its arrival is its first frames drawn
(`from: null`).

**A frame** lasts from its start to the next frame's start: the slide's own
work (Vue mounting it, style, layout, SVG), the engine's frame and, with the
GPU sync (the default under `--probe`), the GPU's work for the world. After
every animation-frame callback that drew with the world's renderer, the probe
reads one pixel of its drawing buffer (`readPixels`, the read bindings put
back), which returns only once the GPU has run the frame's commands (WebGL's
`finish()` only flushes in Chromium); the library's scene cores time their
frames the same way. Without it a slow GPU frame shows up a frame or more
later, or not at all. What it leaves out: other WebGL canvases on the slide,
and the compositor's own raster of the page.

**Arrival** is the slide change through the camera's landing: the first 30
frames after the change (`ARRIVAL_FRAMES`), or every frame up to the first one
in which the camera was no longer flying (seen from two frames after the
slide showed; a dip's hold counts as flying), when that is later; a camera
that has not landed within the cap: every frame recorded.

| `probe.frames` | |
|---|---|
| `arrivalWorstMs` | the longest frame of the arrival, ms: the number the 100 ms rule judges |
| `worstMs`, `worstAt` | the longest frame recorded from the change on (the arrival, the fps window, to the landing), and how many frames after the change it began |
| `p95Ms` | the 95th percentile of those frames (nearest rank) |
| `n`, `arrivalN` | frames recorded from the change on; frames in the arrival |
| `landedFrame` | frames after the change at which the camera was seen landed; null: not within the cap |
| `from` | `{ slide, clicks }` the page changed from; null: none (slide 1) |
| `sync` | the GPU was waited for after each drawn frame (`--no-gpu-sync`: false) |
| `hitchMs` | `--probe-hitch` only: the slow frame put in on purpose |

Times are ms on the real clock, to 0.1 ms; a frame cannot be shorter than
the display's 16.7 ms. Null (with `n: 0`) when no frame was recorded. The
log line flags an arrival frame over 100 ms; the exit code does not (a probe
on llvmpipe draws most frames near 100 ms).

**The cost of the sync.** One `readPixels` of one pixel per drawn frame. It
does no work of its own beyond the round trip; it makes the CPU wait for the
GPU's frame instead of starting the next, so a GPU-bound slide can lose fps.
On the example deck (16 Dec 2026, RTX 5080 through d3d12) the wait was 3–5 ms
a frame (median), one frame of 85 ms on slide 3's arrival, and fps was 60
with and without it; on llvmpipe the wait is the drawing itself, 73–80 ms a
frame, and fps was 11.7–12.7 with it, 12.0–12.5 without. It is installed only
under `--probe`: shots, stills and `--force` runs never wait.

### The probe

The deck publishes `window.__stage` for tools like this one:
`state()` (slide, `total`, `clicks`, `clicksTotal`, `at`, `station`,
`flying` (also while a dip holds the camera), `assembled`, `changedAt` — the
engine time of the last pose or step change — `elapsed`, `dpr`, `guard`,
`dust`, `layer`, `plate` — what stands under the slide, and its plate's state —
and `rest` — the world rests under a page picture), `settle({ min, max })`,
`holdQuality()` (the guard back at full, and neither it nor the watchdog steps
again), `frameDelay(ms)` (every frame busy-waits that long from now, 0 none:
rehearsing the guard's steps down and back up on a fast machine),
`fps(seconds)`, and `space` / `probe` / `hum`, the handles
older probes read as `root.__space`, `canvas.__space` and `root.__hum`. The
tool falls back to those handles on decks built with an older engine.

`space.station(id)` (rc.10) gives a station as the deck placed it:
`{ id, pos, objects: [{ type, name, pos }] }`, copies, or `null` where the
deck has no such station. The library's `<VisualAfterClip station="rings">`
reads its visual's place from it.

## Broadcast and recording

A deck that is filmed, recorded or streamed meets three things a hall does
not: an encoder at a few Mbit/s (2–3 for a 1080p web stream), a vision mixer
that may squeeze the picture back to two thirds of the frame, and a
channel's logo, name supers and clock in the corners.

### The look

    stage:
      palette: blue
      look: broadcast

| | default | broadcast |
| --- | --- | --- |
| `grain`, `aberration` | 0.035, 0.0004 | 0, 0: film grain and colour fringes are noise an encoder spends its bits on |
| `density`, `dustSize` | 1, 1.9 | 0.6, 2.85: fewer, larger grains, which survive 720p and a phone |
| `streak`, `bloom` | 1, 0.55 | 0.4, 0.45 |
| `nebula` | the palette's | at most 0.3: faint clouds over near-black band at a low bit rate |
| `flight` | 1.4–4.5 s | 2.5–5 s |
| `twinkle` | 1 | 0.35 |
| `guard` | on | off: a slow moment never drops the resolution mid-take |
| `lift` | 0 | 0.06: the ground is lifted off near-black in its own hue, whatever the accent (blue's `#03050d` becomes `#090f1d`, a warm ground stays warm); the scrim and the cards take their dark from it too |
| halo, paper texture | on | off (`halo: true` brings the halo back) |
| CSS kit | | no line under 16 canvas px (about 31 px in a 1080p frame), the source line included; edge-placed pieces 5% in from the edges |

Measured on the example's second slide (a flight, then a galaxy forming),
recorded at 1080p50 and encoded with x264 at 3 Mbit/s: SSIM 0.962 (luma)
under the default look, 0.995 under broadcast. At constant quality (CRF 20)
the same slide needs 6.3 Mbit/s under the default look and 3.4 under
broadcast.

The lift was measured on the example's content slide (the scrim at 0.7
over the ring), recorded and then encoded with x264 at 2.5 Mbit/s: of the
16 × 16 blocks that hold a smooth gradient, 8% came out flattened into
bands on blue's own `#03050d`, 4.5% with the ground at `#090f1e` (a lift
of 0.06 gives `#090f1d`) and 2% at `#0e162a`, which looks grey.

`options` in the headmatter still win: `look: broadcast` with
`options: { nebula: 0.5 }` keeps the clouds. `html[data-stage-look]` names
the look for a deck's own CSS.

The floor is a floor. Text meant to be read on TV wants much more: at two
thirds of a 1080p frame one canvas px is about 1.3 screen px, so body text
wants 37 canvas px or more (49 is better), headlines 72–92, kickers 24 or
more, and no more than two lines of about 28 characters. Every size of the
kit follows one variable, so a deck grows it all at once:

    :root { --stage-type-scale: 1.85; }   /* the kit's 20 px card text → 37 px */

### The safe check

    slidev-stage-safe <dist> [--broadcast] [--json] [--slides 1-12] [--size 1920x1080] [--base auto]

Walks every slide and click of a built deck with WebGL off and every rise-in
finished, measures each visible line in canvas px, and reports the smallest.
By default it flags lines under 11 px and text off the slide. `--broadcast`
flags lines under 16 px, text outside the safe box (x 98–882, y 55–408 of
the 980 × 551 canvas: room for a squeeze-back and a lower third) and text in
the logo corner (top right), the name super (bottom left) or the clock
(bottom right); ask the broadcaster where theirs actually sit. Exit 0 clean,
1 problems, 2 the deck could not be checked or an option is wrong or
unknown. The stop HUD needs the world and is not measured.

### Recording: slidev-stage-record

    slidev-stage-record <dist> <out-dir> [--fps 50] [--size 1920x1080] [--slides 2-5]
                        [--plate | --plate-only] [--plate-index public/plates.json] [--fingerprint F]
                        [--hold 8] [--max 40] [--clicks all|world|none|'{"3":1}']
                        [--base auto] [--seed 1] [--flash] [--skip-clips] [--cold all|6,9-10]
                        [--events PATH] [--from-frame N] [--to-frame M]
                        [--gl auto|gpu-nvidia|d3d12|llvmpipe|swiftshader|gl]
                        [--chromium path] [--encoder auto|nvenc|x264]

One file per slide, as the audience sees it arrive: the flight in, the forms
building, the type rising, then `--hold` seconds (8 by default; a clip slide
holds for the rest of its clip). Each slide arrives from the one before it,
at its last click and settled, with its clips played to their end, as a
presenter who waits for a clip leaves it: a slide after a clip starts over
that clip's last frame, and the edit list names the clip (`from`). Frames
are stepped on a fake clock, not filmed: each moves the page exactly 1/fps,
however long the frame takes to render, with `Math.random` seeded, CSS
animations held to the same clock and clips seeked to it (the engine's
frame-time clamp is lifted to 1/fps, so a take under 12 fps moves at the live
pace, not slower); the clock waits
for a clip's data and for every seek, which come in real time. Two runs on
the same renderer give the same frames, pixel for pixel (rc.10: five takes
each of two decks on llvmpipe, four on d3d12; the stage smoke checks two).
Under the recorder the world stands at 0 until the page has loaded, then
steps once for each frame of the take's, by exactly its time, and an
animation frame's time is put on the take's frame grid; before, the world
stepped on every animation frame, whose phase against the take's frames
followed the instant the page's load ended, and two takes of one recipe
differed by a level or so in every frame (one in two on d3d12).

| file | |
| --- | --- |
| `NN.mp4` | slide NN arriving (1080p50 by default, H.264, BT.709) |
| `NN-cK.mp4` | the same slide after its K-th click (a stop), for slides with clicks; with `--clicks world` only the clicks on which the world changes |
| `NN-cK-plate.mp4` | with `--plate`: click K's plate, only where the world changes on the click (the stage's steps, pose, stop or station differ before and after it). It begins on the world as it stood at the click before, settled. A click that only brings text in has none (under `--plate-only` no take at all; the edit list names it `textOnly`), and the stage keeps the plate before it |
| `--plate-index PATH` | with `--plate`: the plate index the stage reads, written to PATH (a deck's `public/plates.json`, committed; see *The plate index*). A take of the whole deck replaces it; a take with `--slides` replaces those slides' entries and keeps the rest. A file at PATH that is not an index stops the take before it starts. `--fingerprint F` goes into each entry of the take: a string, or a JSON map of slide to string (`'{"4":"9f2c"}'`) |
| `NN-plate.mp4` | with `--plate`: the same frames as the world alone — without the slide's text, the halo, the stop HUD, the scrim, the paper grain, a dip's black or the videos addon's push overlay — for an editor's own type, and for the stage to play under the slide where the world cannot run ([When the world cannot run](#when-the-world-cannot-run)): it draws its scrim, grain and dip black over the plate as over the world, so none is in the plate. `--plate-only` writes the plates alone, half the frames shot. A clip slide has no plate: the clip is the picture itself, and the edit list says so |
| `index.json` | the edit list: each file's length, when it settled, where the camera stood, its frame hashes, the renderer, flash warnings, the clips it shows or could not record (a clip in the dist by its path there), and the clips ended before it arrived; `hold`, `plateFps` (the plates' rate, the same as `fps`; `null` without plates) and `plateOnly`, for whoever plays the plates. The takes are silent: a clip's `sound` says where it played in the take (`start` and `end` in the take's seconds, `t` the clip's own second at `start`, `muted`, the loudest `volume`, `loop`; `null` when it never played), for laying the source clip's sound back under it |

`--events PATH` (rc.10) writes the stage's event log over the takes as one
JSON array, in order: `[{ name, frame, t, world, slide, click, detail, take,
clicks }]`. `world` is the world time the event happened at (world seconds,
which a slide's `rate` bends); `frame` the take's frame (0-based) on which the
world clock first reaches it, counted from the take's first frame whether or
not `--from-frame` left it out; `t = frame / fps`, output seconds; `take` and
`clicks` the take it fell in. Events from before a take's first frame are left
out, and so is one the take ended before (`index.json` keeps it at frame
`null`). Each segment in `index.json` also has its `events`, `world0` (the
world time on its first frame), `opened` (the world time its slide opened at:
its `slide` event, 0 for a page's load) and `lead`: the world seconds the
slide had run before the take's first frame was stepped (0 for a slide opened
by the page's load: the world stands at 0 until the page has loaded), so on frame i the world has run `lead + (i + 1) / fps` since the slide
opened, at rate 1. `frameSha1` lists each
frame's picture hash (16 hex digits) for comparing takes frame by frame.

`--from-frame N --to-frame M` (rc.10) takes part of a take, by its own frames
(0-based, both taken): the clock runs from the take's start through every
frame as in a whole take, stepped and not skipped, so the world is the same
frame for frame, with no picture taken before N, and stops after M (or at the
take's own end). For re-rendering a segment; the segment says `firstFrame`,
`lastFrame` and `takeFrames`. Not with `--plate-index`.

`--seed` seeds `Math.random` before the deck runs and (rc.10) the stage's
asynchronous builds (`globalThis.__stageSeed`; *Steps*): the stage smoke takes
slide 2 of `example-lhcb/events.md` twice and finds the same pictures, frame
for frame.

`--cold` opens the slides it names (`all`, or slides and ranges) on
themselves instead: the page loads at the slide, with nothing of the slide
before it, so the take has no flight in and carries none of that slide's
running effects (a form still dissolving, grains in flight, a clip run out);
the world comes up as on a page load, out of its fade-in.
For a take that must start clean: Tokyo's finale world take came in after
its globe take and carried the globe's grains across the frame, until the
talk put an empty slide between them. The segment says `cold: true`.

`--skip-clips` does not film a clip slide (a `VideoPlayer`'s; a bare
`<video>` beside text is filmed): its segment in the edit list has no file
and names the clip (`embed: true`; the clip's `src`, `duration`, `loop`, and
`muted`, `volume` and `start`, the clip's own second where the player started
it, as it played over its first 0.7 s, sampled for up to 6 s past a dust
sheet; `null` sound when it did not play there, autoplay off), and the rest
of that slide's clicks go with it. For a
PPTX, where the clip's own file is the picture: frame by frame, a 4-minute
clip took 53 minutes at 50 fps. The next slide still arrives over the clip's
last frame, its take opening on this slide with the clip run to its end,
from another origin too. What the slide shows over or after its clip (a
`ClipEnd` line, an `exit="push"`, `AfterFlight` stats) is in neither the
stub nor a filmed take, which ends on the clip.

`slidev-videos pptx <out-dir> --deck deck.md` turns the takes into a
PowerPoint file, one autoplaying video a slide with the clips' sound and the
notes (the root README's [PPTX](../../README.md#pptx)); the stage's own sounds
(the hum, a `Soundtrack`) are not in the takes.

Build the deck for it as for shots (`--base /`, or let `--base auto` read
the base), and with `VITE_VIDEOS_LOCAL_FIRST=1` and the clips in
`public/videos/`: a clip served from the deck is stepped frame by frame; a
clip from another origin (a release URL) cannot be, so its slide is skipped
and the edit list names the clip, for the editor to cut in from the source.
`--flash` runs a rough check for bursts over a quarter of the frame more
than three times a second (the broadcast rule); run the finished programme
through a real analyser (EA's IRIS is free) as well. Exit 0 when a slide was
recorded or named for cutting in, 1 on a failure or when the deck has none
of the slides asked for, 2 on a wrong or unknown option, or on
`$SLIDEV_STAGE_GL` set to `none` or to a value it does not take (nothing is
written then).

The browser comes from `bin/lib/chromium.mjs`, the launcher shots and safe
use as well: the fastest WebGL the machine reaches, tried best first (a
native NVIDIA driver, WSL's GPU through Mesa's d3d12 driver, Mesa's
llvmpipe, then SwiftShader), each kept only when the page's renderer string
says it got there. `--gl` or `$SLIDEV_STAGE_GL` forces one (not the
launcher's `none`, no WebGL: the recorder films the world; shots' `--force`
is refused the same way, there being nothing to record without it), `--chromium` or
`$SLIDEV_STAGE_CHROMIUM` names a browser to try first, and the launcher's
header lists the other variables (the Mesa prefix for d3d12, extra browser
flags and environment). index.json records `renderer` and `backend`; on
SwiftShader the recorder prints a `WARNING`, and index.json carries it as
`warning`. In WSL the headless shell of Chromium 147 (playwright-chromium
1.59, which this package pins) reaches GL and those of 151 and 153 do not,
so the launcher also tries the other headless shells in the Playwright
cache (`npx playwright@1.59.1 install chromium-headless-shell` puts one
there).

Every frame is drawn, so the backend sets the pace. One slide at 1080p50 on
a 16-core WSL2 machine with an RTX 5080, one run each (wall from start to
exit, browser start included; CPU of every process of the run):

| slide | backend | frames | a frame | wall | CPU |
| --- | --- | --- | --- | --- | --- |
| a still frame dissolving into 140,000 grains | d3d12 | 430 | 0.11 s | 52 s | 64 s |
| the same | llvmpipe | 430 | 0.20 s | 88 s | 346 s |
| a title card, with `--plate` | d3d12 | 560, each shot twice | 0.13 s | 76 s | 94 s |
| the same | llvmpipe | 560, each shot twice | 0.24 s | 136 s | 475 s |

On llvmpipe a frame of the example deck took 0.13 s under the broadcast
look and 0.18 s under the default one (SwiftShader: about 0.55 s), and 0.4 s
with `--plate`, which shoots every frame twice (`--plate-only` shoots each
once, the plate alone). So a 15-slide deck at
10 s a slide and 50 fps (7,500 frames) takes roughly 15–25 minutes on
llvmpipe, 30–50 with plates, and about a quarter of an hour on d3d12 with or
without them, plus a few seconds a slide to start. The recorder takes
no lock of its own: where others render on the same machine, run it inside
`flock /tmp/slidev-stage-shots.lock`, the lock shots queue on. ffmpeg comes
from `$SLIDEV_VIDEOS_FFMPEG_DIR`, the active conda env, `~/micromamba/envs`
or PATH; NVENC at QP 16 when it works, else x264 at CRF 14. A plate is
encoded on its own profile, rate-capped at 4 Mbit/s (NVENC VBR at CQ 27 or
x264 at CRF 23, both under a 4M maxrate and an 8M buffer, 4:2:0, the moov
atom first), the stage streaming it from the talk's release: a 28 s plate
of the example's drifting dust came to 12.8 MiB at 3.8 Mbit/s, where the
broadcast profile gave 73.6 MiB for 20.6 s.

### By hand, with OBS

When there is a GPU and half an hour: serve the built deck from WSL
(`python3 -m http.server 8080 -d dist`), open it in Windows Chrome so WebGL
runs on the GPU, in a 1920 × 1080 window at a device pixel ratio of 1
(Windows display scaling at 100%, or Chrome started with
`--force-device-scale-factor=1`), with the display at 50 Hz so the browser's
frames match a 50 Hz broadcast chain, and the deck muted (`sound: false`).
Record with OBS at 1080p50, NVENC at CQP 16, holding each slide about 8 s,
and cut it per slide afterwards. A take that goes wrong has to be redone;
the recorder's files do not.

## When the world cannot run

Without WebGL2 or its float and half-float render targets, when a plugin or
`space.json` fails to load, when the engine throws, or when the GPU drops
the context for good (iOS does under memory pressure; the first two losses
rebuild the world a tier lower), the deck stays readable and, where it can,
in motion. What stands under the slide's text is read off one table
(`stage/fallback.js`), from the reason and two `stage:` keys, `motion` and
`plates`:

| reason | layer |
| --- | --- |
| none | `world` |
| `reduced-motion` | `still`; `world-floor` with `motion: floor` |
| `no-webgl2`, `no-float-target`, `plugin`, `data`, `init`, `context-lost`, `slow` | `plate`; `living` with `plates: false`, and on a slide no plate answers for |

| layer | what shows |
| --- | --- |
| `world` | the live world |
| `world-floor` | the world all the same, under `prefers-reduced-motion`. Its floor (no sway or streaks, every pose a cut, forms built in one frame) is engine work not in this line: the world runs as it does |
| `plate` | the slide's recorded plate, `NN-plate.mp4` (the recorder's `--plate-only`): the world arriving from the slide before, then holding; played muted under the text, holding its last frame. The living still under it until its first frame is in |
| `living` | the slide's still, breathing: a 48 s eased drift (to 1.045 and 1.2 % of the frame off centre, then as slowly back) on a CSS transform, and 600 grains of the palette's dust drawn additive on a 2D canvas at 30 fps. No shape, no colour of its own; paused while hidden or covered |
| `still` | the still alone: reduced motion, respected (a plate and a drifting still are motion too) |

Print, export, the overview and the presenter's preview are as before: no
world and no plate, the still under each page; the presenter window draws a
world of its own, silent.

**On `<html>`, for deck code and the tools.** `data-stage-layer` carries the
layer from the first mount on (`still` on a print page, and for the moment a
lost context is rebuilt). A fallback sets `data-stage-fallback` to its reason
(`reduced-motion`, `no-webgl2`, `no-float-target`, `plugin`, `data`, `init`,
`context-lost`), on the stage root as before and on `<html>`, logs one
`stage: fallback — …` line and dispatches `slidev-stage:fallback` on
`window` with `{ reason, detail, layer }`; a rebuild clears it and dispatches
`slidev-stage:rebuilt`. The plate publishes `data-stage-plate` (`loading`,
`playing`, `paused`, `held` or `none`) and `data-stage-plate-next` (the next
slide's number once its plate can play; absent until then). A component that
times its own captions to the world shows them at once without one:

    const noWorld = ref(!!document.documentElement.dataset.stageFallback)
    window.addEventListener('slidev-stage:fallback', () => { noWorld.value = true })
    window.addEventListener('slidev-stage:rebuilt', () => { noWorld.value = false })

Or read the layer itself: `useStageLayer()` returns a read-only ref of
`data-stage-layer` (`''` until the stage mounts), one `MutationObserver` for
the page whoever asks; `noWorld(layer)` is true for `plate`, `living` and
`still` (`NO_WORLD_LAYERS`; `WORLD_LAYERS` the other two). `<NoWorld>` shows
its slot on the same rule (rc.10).

    import { computed } from 'vue'
    import { useStageLayer, noWorld } from 'slidev-addon-stage'
    const layer = useStageLayer()
    const showStill = computed(() => noWorld(layer.value))

`slidev-addon-videos` reads the same marks: a clip's `advance-on-end` goes on
without a world only onto the next slide's loaded plate, which begins on the
world as it stood under the clip (the root README, *Advance on end*).

**`stage.motion`.** The library's default is `respect`: under
`prefers-reduced-motion` the still alone, as the setting asks. A deck a
presenter shows from a venue's PC sets `floor`: that machine's accessibility
setting is the venue's, not the audience's choice, and a deck that stood on
its stills for it would be the talk without its world. `?stage-motion=floor`
or `respect` overrides it on one address.

**`stage.plates`, `stage.platesRelease`.** `plates` is the folder under
`public/` the plates are served from (default `videos`, beside the clips;
`false` turns the layer off, and the still breathes instead).
`platesRelease` is where they are pulled from when the deck does not carry
them: a URL, or `owner/repo@tag` for a GitHub release; by default the videos
addon's own (`videos.repo` and `videos.release` in the headmatter, else
`VITE_VIDEO_REPO` and `VITE_VIDEO_RELEASE`, the tag `videos`); `false` keeps
to the deck's own copy. `?stage-plates=off` turns the layer off on one
address.

**Where the plates live.** With the clips, never in git: `public/videos/`
(gitignored; served in dev, carried by a portable build) and on the talk's
videos release. The stage tries each slide's plate in the chain the player
builds for a clip — the deck's own copy first in `slidev dev` or with
`VITE_VIDEOS_LOCAL_FIRST=1`, the release first on a deploy, the deck's own
only when there is no release — a URL that errors let go for the next, and a
slide whose chain is exhausted left on its living still for the session.
Three are loaded at a time: the slide before, this one, and the next,
loading unseen at its start (with the plate index, *Plates per click*: the
slide before's last plate, this slide's plates, the next's own). Only a forward step from the slide before
replays a plate's arrival, the flight the recorder filmed; a back-step or a
jump holds the slide's settled world at once, the plate's last frame (a
still of the destination beats a flight the audience saw the other way, and
after a clip slide the clip's end again), and so does the layer mounting
mid-deck. A plate has no poster: one with no frame yet is transparent, so
the plate before it holds the cut until the first frame is in, and the
recorder began it on exactly that frame. The stills stay committed: each
slide's picture for print and export, and the floor where there is no
network, breathing under the plate that never comes.

**Plates per click.** A slide whose click changes the world (a
`<StageSteps :clicks>` step, a stop, a pose) has a plate for that click,
`NN-cK-plate.mp4`, beside its own; a click that brings only text has none.
The stage plays the plate of the deck's click: the highest click at or below
it that has one, else the slide's own. A forward click onto a click with a
plate plays that plate from its start (it begins where the plate before it
ended); a click that keeps the plate standing changes nothing; a click back,
or a jump over clicks, holds the plate standing then at its last frame. A
back-step into a slide lands on its last click and holds that click's plate.
The slide's click plates load under its own as it arrives; only the current
one is seen. A click's plate that no URL answers for leaves the one below it.
Click plates need the plate index: without one the stage asks for none.

**The plate index.** `public/plates.json` (committed: a deploy strips
`public/videos/`, so it cannot live with the plates), written by
`slidev-stage-record --plate-index`:

    { "version": 1,
      "plates": [
        { "slide": 4,  "click": 0, "file": "04-plate.mp4",    "seconds": 9.6, "fingerprint": "…", "world": "3f1c09ab" },
        { "slide": 10, "click": 0, "file": "10-plate.mp4",    "seconds": 14,  "fingerprint": "…", "world": "a07e5d21" },
        { "slide": 10, "click": 1, "file": "10-c1-plate.mp4", "seconds": 6.2, "fingerprint": "…", "world": "a07e5d21" } ] }

One entry per plate, in slide then click order: `slide`; `click` (0 the
slide's own plate, K the K-th click's); `file`, its name under `stage.plates`
and on the release; `seconds`, its length; `fingerprint`, what the recorder
was handed for it (`--fingerprint`; `null` when nothing was), for the talks'
tools to tell a stale plate; `world`, the stage's own hash of the slide's
`space` and `steps` when the plate was recorded (`null` from an older
recorder). A click's entry counts only beside its slide's own. With an index
the stage asks for the plates it lists and no other: a slide it does not
list (a clip slide, a slide never recorded) has no plate, and its layer goes
to the living still at once, with no request and no wait. A listed slide is
still asked for only once its page shows no covering clip (or 1.5 s on), and
a listed slide whose `world` is not the deck's slide's now (slides inserted
since the take) is taken as not listed: a stale index fetches no plate under
a clip and no plate of another slide.
The stage reads it once a page, under the deck's base, the first time a plate
is wanted (a deck whose world runs never asks); in the venue zip it rides in
the sidecar with the rest of `public/`. While it is asked for, no plate is,
and the living still stands. A deck without one (a 404, a file
that is not an index, no answer in 15 s) keeps the rule of before: one plate
per slide, asked for once the slide's page shows it has no covering clip (or
1.5 s on, for a page that never draws a layout), and no click plates.

**The recipe.** The plates alone (half the frames shot), at 25 fps with a
20 s hold: the sway and the drift go on for 20 s, then the last frame holds,
and the living still's grains keep a trace of motion under it. The recorder
encodes a plate on its rate-capped profile (4 Mbit/s at most, see
[Recording](#recording-slidev-stage-record)): about half a megabyte a
second, 12.8 MiB for a 28 s plate.

    slidev build deck.md --out /tmp/deck --base /
    slidev-stage-record /tmp/deck plates --plate-only --fps 25 --hold 20 --plate-index public/plates.json
    cp plates/*-plate.mp4 public/videos/

Each `NN-plate.mp4` then goes to the release as a clip does: in
`videos/manifest.toml` it is a `[[videos]]` entry with `generated = true`,
which `sync`, `encode` and `fetch` leave alone and `publish`, `pull`, `venue`
and `preflight` carry (the root README, *Manifest*). The talks' CLI does all
of it: `pnpm talk record NAME --plates` records with those three flags,
copies the plates into `public/videos/`, writes the manifest block and prints
the `pnpm videos:publish --only …` line.

**A clip slide has no plate.** The clip is the picture itself, and the
recorder skips it. The stage does not ask for one either (1.0.0-rc.4): a
slide whose `<VideoPlayer>` fills it (fit `cover`, the default) is given up
for plates without a request, and a slide beside the one on screen is asked
for only once its page has drawn and shows no such clip (before rc.4 a stale
plate of a clip slide downloaded and played hidden under the clip). The next slide's plate begins on the world as it stood
under the clip, where the live world would have been (the clip and the push
overlay are not in a plate), so `advance-on-end` goes straight on to it: the
clip's 0.45 s fade lands on the plate's first frame, or, where the overlay
has WebGL2, its `dust` leave or `exit="push"` is drawn live over the plate
as it would be over the world. A clip after which no plate is loaded stops
at its end, and the presenter goes on by hand.

**The hand-over over a plate.** A `<StageDepthGrains>` slide's plate is
filmed with the still hidden, like all of the slide: it begins on the world
with no grains yet and films them coming in. Over a plate the still covers
it while the plate has no frame, fades after `hold` as it does live while the
plate plays, and is gone once the plate holds the settled world, where the
word shows. A plate that stalls once it has played keeps the fade going; a
plate that never loads shows the word after 8 s. Over the living still and
the still alone, the still stays and the word shows at once
(`handOverWithout`, `stage/fallback.js`). A stage that falls back during
the hand-over is followed at once. Two differences from live: the word comes
with the plate's end, the recorder's `--hold` (8 s) after the camera stood,
about 5 s later than live's `wordAfter`; and no cue fires without a world
(no step, no `slidev-stage:cue`), so a deck's own listener on a cue stays
silent there.

**Seeing it before the venue.** `?stage-force=<reason>` in the address
(before or after the `#`, like every switch here) boots straight into that
fallback, for any reason of the table; `context-lost` boots the world and
drops its context, so the real handler takes its final branch. `no-webgl2`
reaches the videos addon too: its dust and push overlay declines its WebGL2
under `html[data-stage-fallback="no-webgl2"]`, so a clip leaves by its fade
onto the plate, as at the venue. Beside it:
`stage-plates=off`, `stage-motion=floor|respect`, and the older
`stage-debug` (a panel with the reason, forced or found, the GPU, the render
targets, the simulation size, the frame rate and any shader errors: the way
to find out from a phone, and the first thing to open on a venue's PC),
`stage-post=off` (the scene straight to the screen, no bloom or finish),
`stage-targets=half` (half-float simulation targets), `stage-tier=0..3`,
`stage-frame-delay=MS` (every frame busy-waits that long: a slow machine on a
fast one) and `stage-guard=off|hold` (the frame-rate guard does not step; or
neither it nor the watchdog does).
Headless, `slidev-stage-shots dist out --force no-webgl2` photographs every
slide as that venue would show it, `fallback`, `layer` and `plate` on each
report line; it is refused with `--stills` (a still is the world). Each
frame is shot once what stood in has settled, on the real clock: a plate
played to its end and holding its settled world (`data-stage-plate` =
`held`), or the living still drawn (three frames), within `--wait`,
stretched to the plate's length; a plate not held by then is an unsettled
frame (exit 3), and the report line carries the wait as `forcedMs`. The
recorder refuses `--force`: there is nothing to record without the world.

**Stills for print, PDF export and the floor.** Slidev's print route mounts
the stage once per page, so the stage draws no world there (thirty WebGL
contexts would run out); it shows the slide's still instead, under the slide's
own text: `public/stills/01.jpg`, `02.jpg`, … (`stage.stills: <folder>` moves
them, `false` turns them off). On screen, where the world cannot run, the
living still breathes the same picture, and the plate plays over it. A still
is the slide at its last click, the moment the export prints
(`--stills-at first` takes click 0 instead): the printed text and the world
under it agree, and the living still shows the slide's world complete. Make
them from a real render, the world alone without the slide:

    slidev build deck.md --out /tmp/deck --base /
    slidev-stage-shots /tmp/deck public/stills --stills

A slide without a still prints on the static gradient. `slidev export --range`
on a deck with `routerMode: hash` prints only those slides (Slidev read the
range from the hash's own query and printed every slide; the addon sets it
from the address).

**Too slow.** The frame guard lowers the pixel ratio, then halves the dust,
below 40 fps: in 2 s windows of wall time, a window is slow when frames over
25 ms fill half of it. It steps back up when the frames have come back (rc.9;
before, a slow slide left the rest of the deck at half resolution): four
windows in a row with under 10 % slow (8 s) step up one, never sooner than
10 s after a step down. A step down before the step up has had its own four
good windows blames the step up and backs the next one off 30 s, then 120 s,
then holds it; a failure decays after 300 s without a blame, so a held step
is tried again every few minutes at most. Each step starts the heat meter's
baseline over (a baseline taken at half resolution read the step back up as
heat). A rest (a covering clip, a rest slide) starts its window over.
`?stage-guard=off` (no step) and `?stage-guard=hold` (neither the guard nor
the watchdog steps, as `__stage.holdQuality()`) in the address decide it for
the session; the option `guard: false` for a deck. A deck's `guard: 'hold'`
is read as `true` (it would keep the watchdog off for the whole talk; the
check warns, `bad-value`).
A machine still slow once it has taken both steps (or with no
guard: a `broadcast` look's `guard: false` keeps the pixel ratio, not the
world) is the watchdog's (`stage/watchdog.js`): frames past 83 ms filling half
of two seconds, or three past 250 ms, not in the first 4 s, and a gap of over
a second is a resume, not slowness. It judges only while the guard stands at
its second step: a step back up disarms it.
Then the slide goes to its plate from where it is, and the world is built again a
tier lower behind it, as after a lost context; the next slide is the world
again. At the floor tier the plates take over for the rest (`slow`).
`options.watchdog: false` turns it off; the recorder, `holdQuality()` and an
automated browser never trip it; `slidev-stage:slow` on window says it did.
Užsikrauk karjerai's close went white on an M2 where Innoday's recorded one
had played whole: a finale that must not fail is `space.recorded: plate`.

The quality tier (0 full … 3 floor) is picked from the device (a phone starts
at 2, an Apple GPU — an M-series Mac — at 1) and caps the simulated field, the drawing buffer and the photo places'
grains and textures; `stage.tier: <n>` pins it. A lost WebGL context rebuilds
the world one tier lower, at most twice; a loss past that, or one at the
floor tier, is `context-lost` for good, and the plate takes over.

### The check (Shift+C)

Before the talk, on the venue's machine: `Shift+C` on any slide (or `?check`
in the address, then Enter) opens the check over the deck. Plain `c` stays the
rebuild key, and nothing opens by itself: a visitor to the public link never
meets it. In about 20 s it measures, in the window on the projector (a press in
the presenter's window asks that one, over BroadcastChannel
`slidev-stage:check`, and both show the result):

| line | what | ok / weak / failed |
| --- | --- | --- |
| Graphics | WebGL2 and float targets, the GPU's name | a software renderer is weak; none fails |
| 3D speed | the median frame time over 5 s at the heaviest scene (`stage.check.slide`), flown to under the overlay and back, at the quality the world runs at (named on the line) | ≤ 20 ms ok; ≤ 40 ms, or the frame guard lowering the resolution meanwhile, weak; slower or no world failed |
| Sound | two tones through the current output, named: 0.8 s of 660 Hz from an `<audio>` element (the music's and the clips' path), then 1 s of 440 Hz on the effects' context, both at −18 dBFS; `Y` both heard, `1` only the first, `2` only the second, `N` none | none heard, or the music's not heard, fails; the effects' alone not heard is weak ("press a key in the projected window"); a music tone the browser refuses, or a context it keeps suspended (no key pressed in that window yet), is weak, with no question (rc.10) |
| Clips | a 2 MB range request of the next clip (or plate), timed; where the clip host refuses a timed read (GitHub's release assets send no CORS header), the deck's own server; `file://` is local files | under 1.5 MB/s, unreachable, or offline is weak: use the zip |
| Screen | size in device pixels and refresh (ten frame intervals) | under 1920 × 1080 is weak ("the deck is made for 1920 × 1080"), and under 50 Hz |

The recommendation comes from the world alone, in words ("Live, full quality",
"Live, lighter (step 2 of 3)", "Recorded", "Light"; the tier number is in
`?stage-debug`'s panel): ≤ 20 ms live at the tier measured, ≤ 40 ms live one
step lighter, else recorded where the deck has plates, light where it has none;
never above the tier measured, so a tier the machine lowered stays lowered.
`Enter` takes it, `1` live, `2` recorded, `3` light; each closes the check.
`Esc` (or any slide key) closes it too, but in a full-screen window `Esc` also
leaves full screen. The keys work in either window and act once. The choice goes
to the mode store (why `check`); live with a tier builds the world again at that
tier. A deck left in recorded by a rehearsal boots at the floor tier; `L`, or
the check's live, builds it again at the device's tier, and the check measures
that tier (it builds the world there under the overlay first, and back at the
floor when closed in recorded). `stage.check.lang: lt` words it in Lithuanian; the mode names
follow `stage.sound.labels`. Scoring and words: `stage/check-run.js`; the
overlay and the measurements: `components/StageCheck.vue`.

## The sound's state (rc.10)

The music plays in the audience's window only, and a browser that wants a press for sound refuses it until one comes
there (LPPM, 21 Dec 2026: the clips sounded and the music did not, and nothing said so). `stage/sound-status.js`,
installed in every window by the addon's `setup/main.ts`:

- the presenter's window shows one line, bottom left above the mode's label (`.stage-sound-status`, `data-state`):
  `Music: bed.m4a, 15 % · output HDMI`, `Music refused by the browser: click once in the audience window`, `Music:
  held with the clip`, `Music: paused`, `Music: none`, the effects' context when it is held, and `Sound: no audience
  window` when none has reported for 5 s (red for a refusal and for no audience window; a deck or a part without music
  is not red);
- the audience's window, while the music is refused, shows `Click once to enable sound` (`.stage-sound-hint`); the
  next press there plays the music and takes it away. A press in the presenter's window does not count. A refused
  track the deck lets go (a slide without music) says `paused`, the hint goes, and the next press does not start it;
- when the machine's audio outputs change, what plays moves to the new default. The music's current track only (not
  one being primed, held with its clip, or fading out) and the playing clips: an element with `setSinkId` is sent to
  the `'default'` device and back to its own sink (`resink`; a `setSinkId` to the sink it already has does nothing).
  The music's element without it (Safari) is loaded again and plays on from where it was, through the music's own
  play, so a refusal or a failed load is reported; a clip without it is left as it is. Whether Chrome on a Mac moves
  to an HDMI output plugged in mid-talk has not been heard yet: the `Shift+C` check's two tones are the test there.
- the audience's report says whether that window has had a press (`armed`, from `navigator.userActivation`). With
  none, the presenter's line reads `No press in the audience window yet: click once there` (red, `data-state="unarmed"`)
  from the cover on, before any music is asked for, and the audience's window shows `Click once to enable sound` while
  a presenter's window is open; a deck run in one window shows no hint, since its first press is the presenter's;
- once an armed audience window reports, the presenter's window plays its clips muted (the player's
  `components/video-dust/sound-owner.js`), so each clip is heard once, from the window the room sees. With no report
  (no audience window, a browser that does not say, no press there yet) the presenter's clips keep their sound.
- (rc.11) a music track that should play and whose clock stands still is loaded again at its second and played on
  (`createMusic`'s watch): 1.5 s after the player has what it needs and still does not play (readyState 3 or more, or
  its fetch idle, with a second or more buffered past that second: WebKit on Linux stood so with 14 s buffered, CI
  22 Dec 2026), else 6 s after the clock stopped with no data coming (a stalled fetch; WebKit starts a stream only once
  it has some 14 s, and a reload before then starts that wait again). Data still arriving (anywhere in the file: a
  server without byte ranges refills it from the top) is a slow line, not a stall, and a track not heard yet since it
  began waits 12 s for data; neither once 15 s is buffered past the clock (then 6 s from that look). Meanwhile the
  presenter's line reads
  `Music stopped at 0:05 (venue_cue2.ogg): loading it again` (red, `data-state="stalled"`; `…, no data: …` when
  nothing was buffered), and `Music: …` again once the clock has moved half a second from where the reload's play took
  up (a seek that could not reach the second is no stall). From a server without byte ranges (`python -m http.server`)
  Chromium may stand at the second a reload sends it to, and the line says so; GitHub Pages and a venue copy over
  `file://` serve ranges.
  - A reload that fails, or has nothing from it in 10 s (the line down; bytes arriving keep it, and each one given up
    gives the next 10 s more, up to 30 s), keeps the track `stalled` and is tried again 3 s after the failure. Three quick tries while it stands; after them one every 12 s for as long as the track is wanted, and the
    line says `…: still trying; click once in the audience window` while the audience's window shows
    `Click once to start the music again`: a press there tries at once. A reload whose play is refused says so and
    waits for that press.
  - A leave, a level change or a hold during a reload is kept (`music.live()`: playing, or being loaded again); a
    `begin` forgets the stall, and a track begun over a stalled one lets the old go. The watch stops while nothing
    should play; on a visible page a look counts at most half a second (a long task, a laptop's sleep is no stand), on a
    hidden one (timers throttled to 1 s) its gaps in full. Nothing is watched
    under the recorder or in print.
  - Venue scenarios `music-stall-reloads` (the file's response held mid-play; also in the WebKit job),
    `music-stall-ready-reloads` (the clock stands with its data there) and `music-outage-recovers` (the reloads
    refused for 25 s, presenter and audience windows; also in the WebKit job).

Neither shows under the recorder or in print (a `@media print` rule, and a redraw on each route change).
`stage.sound.labels` words them (`enable`, `restart`, `musicPlaying`, `musicRefused`, `musicHeld`, `musicPaused`,
`musicStalled`, `musicStalledWait`, `musicStalledPress`, `musicStalledWaitPress`, `musicNone`, `effectsHeld`, `outputIs`, `noAudience`, `unarmed`); without them, a Lithuanian deck gets Lithuanian words (`stage.sound.lang`,
else `stage.check.lang`, `stage.lang`, the deck's `lang`; `STATUS_LABELS_LT`).
`SLIDEV_STAGE_AUTOPLAY=gesture` launches the toolkit's Chromium under Chrome's own rule
(`--autoplay-policy=document-user-activation-required`) in place of `no-user-gesture-required`, so a tool can see a
refusal; a probe then reads the page through CDP `Runtime.evaluate` with `userGesture: false` (Playwright's
`page.evaluate` counts as a press). The venue suite's `music-refused-shown` holds the line and the hint.

## At the venue

The order: connect the HDMI cable and set the output first (screen, sound),
then open the deck in Chrome or Edge, then press `Shift+C`. From the venue zip,
unzip it first and open `index.html` (it opens over `file://`; the venue suite's
`zip-parity` scenario runs the keys, the modes and the check on the unzipped
bundle).

The keys card:

```
At the venue
Shift+C  check this machine (3D speed, a test tone, the clips) and pick a mode
R        recorded mode for the rest of the talk (L: back to live)
+ -      volume of music and clips together · 0 silence / sound back
F        fullscreen
V        clip controls (rewind); [ ] back / forward 5 s
```

`V` shows the native control bar of the current slide's clip until the next `V` or a slide change; on a clip with `controls` off it does nothing (`[` and `]` still seek).

## Develop

    pnpm install
    pnpm --filter slidev-addon-stage test            # node --test
    pnpm --filter slidev-addon-stage build:example
    pnpm --filter slidev-addon-stage build:broadcast # the example under look: broadcast, in example/dist/broadcast
    pnpm --filter slidev-addon-stage smoke           # Playwright, headless, on the built example
    pnpm stage:build:venue && pnpm stage:venue       # the venue suite (also `--only NAME`, `--browser webkit`)
    pnpm --filter slidev-addon-stage smoke:dev       # the example under `slidev dev`, and its export

The `webkit` CI job runs the venue suite's keys, modes and check scenarios in Playwright's WebKit (`--browser webkit`), for a Mac where Safari is opened by accident.
