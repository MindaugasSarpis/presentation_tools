# takeover

A clip's last frame becomes grains in the world. The slide after a clip opens on the
clip's last frame, so nothing changes when the clip goes; under it the frame is already
grains, each on its own pixel's line of sight from the camera as it stands on this
slide, at a depth that varies smoothly across the picture. Seen from there the grains
are the picture. The still fades into them, and when the slide's `space: path` moves the
camera, the picture has depth.

From there the grains are the still itself (1.0.0-rc.3): the frame is sampled one grain
a pixel of a grid of about `n` cells, each grain its pixel's colour, three spacings wide,
and drawn in the stage's overlay, after bloom, tone mapping and the vignette, where each
pixel is the mean of the grains over it. On MasterTalk's cosmic web (1920×1080, 500 000
grains, bloom 0.42, vignette 0.7) the grains against the still give SSIM 0.97 and the
same mean light; `scripts/takeover-fidelity.mjs` is the gate. Once the camera leaves
the pose, the grains part and each adds its own light, the border feathers and the
deck's twinkle comes in; back at the pose it is the picture again.

## Three looks

`look` chooses between them (`'world'` since 1.0.0-rc.5, `'seamless'` since rc.6). Side by side on
MasterTalk's cosmic web, turned 0°, 20° and 38° (the rc.4 comparison, 4 Dec 2026):

| `look` | what it is | the switch from the still | turned |
|---|---|---|---|
| `'overlay'` (default) | the grains are the still (above): one a pixel, drawn after the post chain | invisible switch | softer when turned: an even haze of the picture's light (`turned: 'sheet'`), or its brighter structure on dark (`'cloud'`) |
| `'world'` | rc.2's: grains where the frame is bright, drawn in the world under its bloom, tone mapping and vignette, each adding its light | visible switch: the still dissolves while the grains light | a bright cloud, saturated and blooming, in depth |
| `'seamless'` | invisible at the pose, the bright cloud as the camera moves: `'overlay'`'s grains and `'world'`'s, both placed from the same frame and camera | invisible switch (it is `'overlay'` at the pose) | as `'world'`, once the camera has left the pose |

MasterTalk's Act 1 uses `'seamless'`: the owner wants the switch from the zoom's last frame
not to show, and likes `'world'`'s bright cloud (A on the comparison) once the camera moves.
The slide has a `path` that holds the pose while the still dissolves and then moves:

```md
<StageTakeover src="figures/web_last.jpg" look="seamless" :n="300000" :size="2.84" :gain="0.5" />
```

(300 000 grains so the slide stays near its grain budget with the talk's own 280 000 round it;
`size` 2.84 is rc.2's 2.2 / √0.6, the engine's rule for a share of the grains. At these numbers
the hand-over at the pose measures SSIM 0.964 and Δ mean luma 0.03 on the fixture; the gate
below runs at 500 000.)

How `'seamless'` works. At the pose and while the still dissolves it is `'overlay'` exactly:
only the overlay grains are drawn, and they are the still. When the slide has a `path`, the
`'world'` grains are placed with them from the same frame and camera; none of them is drawn yet
(each is clipped until its turn, so the set costs no fill at the pose, and it is in the scene
from the start, so the frame a sudden move takes the camera far out already has them).
As the camera leaves the pose (`uDepart` goes from 0 at the pose to 1 at 3° or 1.6 units), the
two are cross-faded over `c`, a smoothstep of `uDepart`. The world grains come in one by one in
a random order, each fading in over a fifth of the cross-fade, so none pops in; a grain that
has not started is not drawn. The overlay grains' light is whatever share of the world's light
is not in yet, so the two always add up to one look's worth of light, also with the post
chain off (the light mode draws the overlay straight onto the screen; its light is divided by
the share of its grains still drawn). Up to here it goes both ways: back towards the pose the
world grains go out again and the overlay comes back. Once `c` is 1, or earlier when the
overlay set has thinned to nothing (when it has fewer grains than the world set, the world
grains coming in leave it no share before `c` is 1), the overlay grains are dropped (the overlay
pass rests), and from then the slide is `'world'`, even back at the pose, until the grains
are placed again (the next arrival, or a rebuilt world). Without a `path` the camera never
leaves the pose, so only the overlay grains are made.

The grain budget: the two sets together never draw more grains than the larger set alone.
As the world grains come in, the overlay set thins (a random share of its grains is no longer
drawn; its picture is the weighted mean of the grains over each pixel, so it keeps the
picture as it thins, and its light is going anyway). The slide's cost is therefore `n` (by
the tier's share), the same as either look alone, and that is what `slidev-stage-check`
counts against the slide's budget (600 000 at tier 0, with the dust and the slide's other
objects). `size`, `gain` and the sampler's numbers are the world part's, in rc.2's units; the
overlay part keeps its own (size 3, gain 1: the still). `turned`, `layout` and `jitter` are
the overlay part's.

Measured on MasterTalk's frame (`scripts/takeover-fidelity.mjs`, 1920×1080): at the pose
SSIM 0.978 and Δ mean luma 0.11 against the still (the gate wants ≥ 0.95 and ≤ 3). On a turn
of 38° over 6 s, taken at 50 fps, the cross-fade runs over the first 3° (about 1 s on that
path) and the mean luma goes from 37.0 to 41.2 with no step above 1.11 between frames (the
gate wants ≤ 6; on the way it sways by about 1 as the overlay thins and the border frays).
Half way it is 38.1, between the overlay's 36.2 and the world's 43.9 at that pose. At most 500 203 grains are drawn in any frame, against
500 202 for either set alone. Every frame past the cross-fade is the `'world'` frame of the
same pose (SSIM 1.000; the gate wants ≥ 0.97).

**The border, turned** (rc.6, both `'world'` and `'seamless'`). Seen from the side, the
picture's straight edge read as a cut against the grains round it (MasterTalk, 4 Dec). As
the camera leaves the pose (`uDepart`, as the overlay's), the border now frays: each grain's
light goes with its distance from the border, over a width that changes along it (0.15–0.45
of the picture's height) and with each grain its own threshold, so the edge thins out grain
by grain. At the pose nothing changes. On the fixture at 38°, the steepest luma step across
the long borders (8-px bands, from just outside to 64 px in) is 0.99 at the top and 0.36 at
the bottom, against 4.12 and 4.47 with the fray off; the gate wants at most half. The left
border at that turn carries the bright core and its bloom (light in the post chain, not the
grains' edge), so the fray changes little there (7.60 against 7.74); it is reported, not
gated.

With `look: 'world'`, `size`, `gain` and the sampler's numbers mean what they meant on
rc.2: `size` is a grain's size at the reference depth in world units (0.5 unset), `gain` the
light each grain adds (1.3 unset), and the frame is sampled 960 wide by brightness (`gamma`
1.7, `floor` 0.035, `sat` 1.35, `norm` 0.55). A lower tier keeps a share of `n` (70 %, 40 %,
25 %) and makes each grain 1/√share larger. `turned`, `layout` and `jitter` are the
overlay's and do nothing here; neither does the overlay's gain warning nor the slide
warnings below (the grains are not the still, so the scrim and the sway do not set them
apart from it). Under `'seamless'` the slide warnings apply (at the pose it is the still) and
the gain warning does not (rc.2's numbers go to the world part). On the comparison's frame, turned 0°, 20° and 38°, rc.5's `'world'` with those
numbers rendered the same pixels as rc.2 (SSIM 1.000 against rc.2's frames at 3840×2160); since
rc.6 it does at the pose, and turned its border frays (above).
Everything about the slow machine below holds for both looks.

From Innoday (23 Oct 2026): `setup/takeover.js` (the sampler, the placement along the
lines of sight) and `setup/WebTakeover.vue`. Innoday's cosmic-web shaping, the web it
built round the frame and the funnel morph were that talk's own and are not part of the
element. The sampler and the grains' drawing are the engine's (`stage/depth-grains.js`,
which `<StageDepthGrains>` uses for a frame with a depth map).

## Use

On the slide after the clip, one line. `src` is the clip's last frame as a still (export
it with `ffmpeg -sseof -0.1 -i clip.mp4 -frames:v 1 public/figures/clip_last.jpg`):

```md
---
layout: default
space:
  at: wide
  dim: 0
  path: [[0, { at: [0, 0, 0], dist: 30, yaw: 0, pitch: 0 }], [3, { at: [0, 0, 0], dist: 30, yaw: 0, pitch: 0 }], [12, { at: [0, 0, -20], dist: 40, yaw: 35, pitch: 12 }]]
---

<StageTakeover src="figures/clip_last.jpg" :n="500000" />
```

`n` here is 500 000: a full-frame picture as detailed as MasterTalk's cosmic web wants
about that many for the hand-over not to show (SSIM 0.978 against the still at 500 000;
0.935 at the default 140 000, with the same light). The default suits a simpler frame and
a smaller grain budget.

`dim: 0`: the stage's scrim lies between the world and the slide, so it darkens the grains
and not the still (a content slide's default is 0.6). A slide without a `path` also wants
`sway: 0`: the idle sway (2.5°) moves the camera off the pose the grains were made from, and
the picture's border feathers and its twinkle come in (`space: { at: wide, dim: 0, sway: 0 }`).
The component warns in the console about either (for `look: 'overlay'` and `'seamless'`; it reads the values
the stage uses: the slide's `dim`, else the deck's `stage.layoutDim` for its layout, else
`stage.dim`; the slide's `sway`, else its station's or named pose's).

The path's first two keys hold the camera while the still dissolves (`hold` + `ms`,
about 3 s); then it turns through the grains. Without a `path` the camera stays at the
slide's pose. The deck goes on only when the presenter presses.

`src` may be written from the root (`/figures/clip_last.jpg`, as decks write public files) or
relative (`figures/clip_last.jpg`); either is resolved against the deck's base, so the same
slide works in dev, on GitHub Pages (a sub-path) and in the venue zip (rc.7).

While its hand-over runs (from the slide's arrival until the grains stand fully lit and the
still has gone, 20 s at most) the takeover marks the page busy (`stage/busy.js`, read by the
stage's `assembled`), so `slidev-stage-shots` and `slidev-stage-record` wait for it instead of
photographing it half done (rc.7: a black slide in the shot tool).

`src` may name the clip itself (`videos/clip.mp4`): it is held at its last frame. A clip
from another origin without CORS, or any clip in the venue zip (opened over `file://`),
cannot be read back by the canvas, and the still then stays without grains. Use the
still: the zip carries it in `venue-assets.js`, where the canvas can read it.

Where a default has two numbers, they are `'overlay'`'s / `'world'`'s. Under `'seamless'`, `size`,
`gain`, `gamma`, `floor`, `sat` and `norm` are the world part's (the second number).

| prop | default | |
|---|---|---|
| `src` | | the still (or the clip) |
| `look` | `'overlay'` | `'overlay'`: the grains are the still; `'world'`: rc.2's bright cloud in the world; `'seamless'`: the first at the pose, the second as the camera moves (above). Any other value warns in the console with the looks' names and the slide takes `'overlay'`; `slidev-stage-check` reports it as `bad-prop` |
| `n` | 140000 | grains at tier 0; 70 %, 40 %, 25 % of it at tiers 1–3, on a coarser grid (500 000 for a detailed full frame, above) |
| `size` | 3 / 0.5 | `'overlay'`: a grain's width on screen from the pose, in the grains' spacing (under 2.5 the grains leave gaps; above, the picture blurs). `'world'`: a grain's size at the reference depth, world units |
| `gain` | 1 / 1.3 | `'overlay'`: the grains' light, 1 is the still's (under 0.8 with the `'even'` layout the console warns: rc.2's tuning). `'world'`: the light each grain adds |
| `turned` | `'sheet'` | `'overlay'`, the look once the camera has left the pose: `'sheet'` every grain as at the pose (rc.3); `'cloud'` the dimmer grains darken and the world's vignette comes onto them, as much as the camera has turned (`uDepart` ramps from 0° and is full at 3°): the brighter structure stands as a cloud. At the pose both are the still |
| `layout` | `'even'` | `'overlay'`: `'even'` one grain a pixel (the still); `'density'` grains where the frame is bright, as `<StageDepthGrains>` (the hand-over shows: counting noise). `'world'` is always `'density'` |
| `jitter` | 0.6 | `'even'`: a grain's offset from its cell's centre, a share of the cell |
| `gamma`, `floor` | 1.7, 0 / 1.7, 0.035 | `'density'`: grains ~ (luminance − floor)^gamma; `floor` drops grains under that luminance in both layouts |
| `sat`, `norm` | 1, 0 / 1.35, 0.55 | a grain's saturation over its pixel's; how far it carries its pixel's full hue (1, 0: the pixel's colour) |
| `near`, `far`, `relief` | 14, 46, 0.85 | the depth the picture spans, in camera units |
| `hold`, `ms` | 450, 2400 | ms of still before it lets go, the dissolve (`'world'`: the grains light over it) |
| `out` | 800 | ms the grains take to go when the slide is left |
| `alt` | '' | the still's text alternative |

## Without a world

The slide's plate (its recorded take, `NN-plate.mp4`) plays under the still, which fades
onto it after `hold` as it does live, and is gone once the plate holds its last frame.
With no plate the still stays (the stage's living still stands under it); under reduced
motion, printed, in the overview and the presenter's previews it is the still.
Recorded mode takes the live path: the world runs at the floor under the slide's plate,
and the still fades onto the plate. A world still booting 8 s after the slide opened is
waited for, and the slide's plate plays meanwhile (the still follows it); once the world
runs it takes the slide back. A world rebuilt on the slide (a watchdog's tier step) gets
the grains again, revealed, and a still that has gone does not dissolve again. In both,
when the world takes the slide back before its grains stand (loading, sampling and placing
500 000 grains takes a moment on a slow machine, and a booted world's canvas fades in over
1.2 s), the still is back at once, with no transition, and goes once the grains are
drawn and the canvas is all there: at once for `'overlay'` and `'seamless'` (from the pose the
grains are the still, so nothing changes on screen), over 500 ms for `'world'` (its grains are
not the still, so a cut would show). The slide never shows the world without its picture.
`fallback.json` is the plate's recipe: the slide's own pose and path, 8 s held, 50 fps,
silent. Record it like any slide's plate:

```
pnpm talk record <talk> --plates
```

The recorder's text-free pass hides the still. Since 1.0.0-rc.3 the grains are revealed
whole as they are placed (`b.reveal(1)`), so the plate shows the picture from its first
frame, and the camera's path through it. Plates recorded on rc.2 filmed the grains coming
in, in rc.2's look: record them again. With `look: 'world'` the plate films what live
shows: the grains lighting after `hold`, as on rc.2. With `'seamless'` it films the picture
at the pose and the cross-fade into the cloud as the path moves the camera.

## The builder

The grains are drawn by the stage's renderer, in its overlay (`stage/overlay.js`: a pass
after the post chain, run only while something in it shows); the element makes no WebGL
context of its own. Importing the element (the component does) registers the builder
`takeover`, which `<StageTakeover>` builds:

```js
buildTakeover({ sample, look, size, gain, turned, near, far, relief, world }) → { group, grains, layer, parts?, shows?(), place(camera, rect, view), reveal(k), fade(k), stop(), dispose() }
```

`layer: 'overlay'` puts the group in the stage's overlay; `look: 'world'` returns rc.2's
builder with `layer: 'scene'`, and a builder without a layer (a talk's own from rc.2) goes in
the scene too, under the post chain. `look: 'seamless'` with `world` (the world part's
`{ sample, size, gain, … }`) returns the overlay builder's object with `parts: [{ group, layer:
'scene' }]` (the world grains; the component adds each part to its layer) and `shows()` (either
set drawn); without `world` it is the overlay builder. `takeoverPlan(props, { tier, rect, path })`
is what the component samples and builds from its props: `{ look, sample, build, world }`
(`world` is `'seamless'`'s second set when the slide has a path, else null).

`grains` is its cost for the grain budget; `stop()` clears what it shows (hidden,
unrevealed); `dispose()` frees its geometry and material. A talk that needs a variant
registers its own `takeover` in `setup/main.ts` (`registerBuilder('takeover', fn, { fields: ['sample'] })`)
before the slide loads, and the component builds that one.

## Test

`packages/stage/test/takeover.test.mjs` and `takeover-fidelity.test.mjs`; the venue
suite's `takeover-grains-and-plate` scenario runs slide 9 of `example/venue.md` live and
under `?stage-force=no-webgl2`, `takeover-rebuild-keeps-still-gone` rebuilds the world
once the still has gone and `takeover-late-boot-plate` holds the world's boot back 12 s;
both check every frame of the hand-back for the picture (the still or the grains) and take
pictures of it. The `takeover-world-*` scenarios run the same three on slide 11, the
`'world'` look, and the `takeover-seamless-*` scenarios on slide 12, `'seamless'` (there the
world grains must be placed in the scene and not drawn at the pose); `takeover-rc5.test.mjs`
checks the `'world'` builder against rc.2's, `takeover-rc6.test.mjs` the cross-fade. The fidelity
gate (`pnpm stage:build:fidelity`, then `pnpm stage:fidelity`) takes slide 2 of
`example/fidelity.md`, MasterTalk's cosmic web, as the still alone and as the grains alone,
and wants SSIM ≥ 0.95 on luma and the mean luma within 3. It does the same for slide 3
(`'seamless'` with MasterTalk's numbers), then turns the camera 38° over 6 s, frame by frame at
50 fps: no step in mean luma above 6 between frames, the frame half way through the cross-fade
between the `'overlay'` and `'world'` looks at that pose, no frame drawing more grains than
the larger set alone, the overlay grains no longer drawn
after it, and the frames past it (the first, 20°, 38°) at SSIM ≥ 0.97 against slide 4 (`'world'`)
at the same pose. `--only overlay` runs the first part alone; `--out DIR` keeps the pictures
and the turn's luma curve.
