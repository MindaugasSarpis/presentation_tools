# spark

## 1.0.0 (31 Dec 2026)

MasterTalk's `spark` (its setup/route.js @ d98d0a0), as a unit of the library: one thing as one dot, a white point with a soft glow.

- Step k on the object's name is `steps[k]`: `null` hides the dot, `{ at }` stands it there, gliding from where it stood over `glide` s; a step with a `from` always plays its move from there.
- The places are the deck's own: visual.json's `steps` are the preview's example, not defaults. With no `steps`, the dot stands at the object's origin from step 1.
- The 90 grains from the object's `seed`. The pin `at` follows the dot, for `<VisualPin>`.
- `api.busy` is true through the dot's glide (as the talk's) and also through its fade in and out (0.8 s).
- A step the stage scheduled starts the glide at the time it was due. A negative `size` is 0.
- The shaders are the talk's, but for a `max()` round the fragment's `pow()` base (the library's shader lint).
