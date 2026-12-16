# Who does what on the visuals

16 Dec 2026. The owner, 15 Dec: "Any chance we could reduce load on [the design model] in the
future (make this more like an engine which even a simple model can script or something?) I just
don't want tokens to go to waste and things to be reproducible and build on top of the ones
before." The engine they work in: `docs/superpowers/specs/2026-12-16-visual-engine-spec-design.md`.

This file names **roles**. Which model fills each role, at which effort, is the owner's routing
(8 Dec), kept with the sessions' own instructions and not in this public repository.

## The rule

Before building a new unit, shot or sound: `visuals catalogue search …` (packages/visuals/README.md, "Catalogue").

A scene is a spec (`<unit>/scene.yaml`). Composing a scene means editing the spec. Code is
written only for something no primitive, look, motion or recipe can do yet.

| work | role, effort | review |
|---|---|---|
| A new primitive (form), look (shader), motion; a new bake from raw geometry | design, high | xhigh |
| Moving a hand-written builder's drawing into a primitive (no new look) | engine, high | xhigh |
| Compiler, stage and Scienced targets, the gate, engine fixes | engine, high | xhigh before a tag |
| Composing a scene: parts, presets, steps, labels, budgets, a recipe's use | compose, medium | the gate (`visuals gate ID`); the owner looks at the goldens |
| A shot: an angle, a timing, a level of detail, a sound cue (`shots/<id>/shot.yaml`) | compose, medium | `visuals compile --check`, `visuals render <id>`'s report; the owner looks at the clip |
| A new recipe (a spec fragment with parameters) | compose, medium | the gate on every unit that uses it |
| Judging the goldens' look against the owner's steer | review, medium | the owner decides |
| Plumbing: data uploads, pins, zips, release notes, changelogs | plumbing, low | none beyond the tests |

## Shots: an edit and a render, no design session

A recorded clip is a shot (`packages/visuals/shots/<id>/shot.yaml`, design §13). Changing its camera angle, its
timing (an event, the warp's slow motion, where a sound lands) or its level of detail is an edit of the spec by the
compose role and one `node bin/visuals.mjs render <id>`, which records it on the current pin and writes the clip, its
sound, the event times and a report. No design session, and no old deck rebuilt at its old pin. The design role is
called only when the shot needs something the library has not got (its `missing:` says what): a unit, a form, a look.
The engine code under `lib/shot/` and `components/ShotCues.vue` keeps the xhigh review.

## When a spec needs no xhigh review

`visuals gate ID` passes with `needsReview: false`:

- the spec validates and compiles to the committed `scene.json`, `scene.lock.json` and
  `visual.json`, byte for byte, twice the same;
- grains and draw calls are within the budget and the engine's tier budgets;
- the probe holds the frame-time budget on the GPU and on the weak proxy, and the hang rule (no
  frame over 100 ms on arrival) ran and held on the GPU. It judges `probe.frames.arrivalWorstMs`
  from `slidev-stage-shots --probe` (slidev-addon-stage rc.9 on); without it (`frames.n` 0, or an
  older stage) the rule is not run and the unit goes to review. On llvmpipe the arrival's worst
  frame is reported, not gated. On the GPU the display caps the mean at 60 fps: it resolves
  nothing under 16.7 ms;
- the goldens match, and none was retaken since the last reviewed commit (retaken goldens go to
  review: the owner looks at them, then `--reviewed`);
- no `budget.*` number rose or was set since the last reviewed commit (`--calibrate` sets
  `budget.frameMs.proxy`), and `lint.allow` did not grow;
- the style lint has no error, no rule it could not run, and no warning without a stated
  `lint.allow`;
- no code changed since the last reviewed commit: the unit's `builder.js` is the three-line
  `specUnit` form, and nothing changed in the engine's `.js` and `.mjs` files under `lib/engine/`
  (its `checks/` aside), in `lib/grains.js`, `lib/pins.js`, `lib/defaults.js`, `lib/view.js` or in
  `components/VisualLabels.vue`;
- the gate's own checks (`lib/engine/checks/`) did not change since the last reviewed commit.

The review is recorded with `visuals gate ID --reviewed --by <role> --why <text>`.

Anything else goes to an xhigh review.

## When to call the design role

- The gate or the composer says a form, look or motion is missing (for example a textured
  sprite, a volume shader, a new kind of surface).
- The owner asks for a look the existing looks cannot give.
- A bake from new raw geometry (a CAD file, a detector description).

The design role delivers the primitive with its tests and one spec that uses it; the composing
work after that goes back to the compose role.

## A brief for a composing session

1. Read the unit's `scene.yaml`, its CHANGELOG and this file.
2. Edit `scene.yaml` only. `node bin/visuals.mjs compile ID`.
3. `node bin/visuals.mjs gate ID` (it takes the render lock itself).
4. If a golden moved on purpose: bump the version (minor), `visuals golden ID`, say in the
   CHANGELOG what moved and why, and send the shots' paths to Home for the owner. The gate lists
   the retaken goldens as a review reason until the owner has seen them and the gate runs with
   `--reviewed --by owner --why <what they said>`.
5. Commit; report the gate's table to Home.
