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
  path: [[0, { at: [0, 0, 0], dist: 30, yaw: 0, pitch: 0 }], [3, { at: [0, 0, 0], dist: 30, yaw: 0, pitch: 0 }], [12, { at: [0, 0, -20], dist: 40, yaw: 35, pitch: 12 }]]
---

<StageTakeover src="figures/clip_last.jpg" :n="140000" />
```

The path's first two keys hold the camera while the still dissolves (`hold` + `ms`,
about 3 s); then it turns through the grains. Without a `path` the camera stays at the
slide's pose. The deck goes on only when the presenter presses.

`src` may name the clip itself (`videos/clip.mp4`): it is held at its last frame. A clip
from another origin without CORS, or any clip in the venue zip (opened over `file://`),
cannot be read back by the canvas, and the still then stays without grains. Use the
still: the zip carries it in `venue-assets.js`, where the canvas can read it.

| prop | default | |
|---|---|---|
| `src` | | the still (or the clip) |
| `n` | 140000 | grains at tier 0; 70 %, 40 %, 25 % of it at tiers 1–3, on a coarser grid |
| `size` | 3 | a grain's width on screen from the pose, in the grains' spacing (under 2.5 the grains leave gaps; above, the picture blurs) |
| `gain` | 1 | the grains' light: 1 is the still's |
| `layout` | `'even'` | `'even'`: one grain a pixel (the still); `'density'`: grains where the frame is bright, as `<StageDepthGrains>` (the hand-over shows: counting noise) |
| `jitter` | 0.6 | `'even'`: a grain's offset from its cell's centre, a share of the cell |
| `gamma`, `floor` | 1.7, 0 | `'density'`: grains ~ (luminance − floor)^gamma; `floor` drops grains under that luminance in both layouts |
| `sat`, `norm` | 1, 0 | a grain's saturation over its pixel's; how far it carries its pixel's full hue (1, 0: the pixel's colour) |
| `near`, `far`, `relief` | 14, 46, 0.85 | the depth the picture spans, in camera units |
| `hold`, `ms` | 450, 2400 | ms of still before it lets go, the dissolve |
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
the grains again, revealed, and a still that has gone does not come back.
`fallback.json` is the plate's recipe: the slide's own pose and path, 8 s held, 50 fps,
silent. Record it like any slide's plate:

```
pnpm talk record <talk> --plates
```

The recorder's text-free pass hides the still, so the plate begins on the world with no
grains and films them coming in.

## The builder

The grains are drawn by the stage's renderer, in its overlay (`stage/overlay.js`: a pass
after the post chain, run only while something in it shows); the element makes no WebGL
context of its own. Importing the element (the component does) registers the builder
`takeover`, which `<StageTakeover>` builds:

```js
buildTakeover({ sample, size, gain, near, far, relief }) → { group, grains, layer, place(camera, rect, view), reveal(k), fade(k), stop(), dispose() }
```

`layer: 'overlay'` puts the group in the stage's overlay; a builder without it (a talk's
own from rc.2) goes in the scene, under the post chain, as before.

`grains` is its cost for the grain budget; `stop()` clears what it shows (hidden,
unrevealed); `dispose()` frees its geometry and material. A talk that needs a variant
registers its own `takeover` in `setup/main.ts` (`registerBuilder('takeover', fn, { fields: ['sample'] })`)
before the slide loads, and the component builds that one.

## Test

`packages/stage/test/takeover.test.mjs` and `takeover-fidelity.test.mjs`; the venue
suite's `takeover-grains-and-plate` scenario runs slide 9 of `example/venue.md` live and
under `?stage-force=no-webgl2`, and `takeover-rebuild-keeps-still-gone` rebuilds the world
once the still has gone. The fidelity gate (`pnpm stage:build:fidelity`, then
`pnpm stage:fidelity`) takes slide 2 of `example/fidelity.md`, MasterTalk's cosmic web,
as the still alone and as the grains alone, and wants SSIM ≥ 0.95 on luma and the mean
luma within 3.
