# piles

## 1.0.0 (31 Dec 2026)

OpenData's and MasterTalk's `lineup` (MasterTalk's setup/piles.js @ ac2a62b), as a unit of the library: amounts as piles of one and the same polished sphere.

- The type is `piles` (the talks' `lineup`). Steps on the object's name: 0 nothing, k the piles 0 … k − 1, a list `[i, j]` exactly those. The talks' step k showed piles 0 … k, so their step 0 showed the first pile: a deck that moves here adds 1 to its numbers (its lists stay).
- `<name>:labels` (0 or 1) shows each pile's `label` at a fixed size on screen, as in the talks. For a deck's own words there are pins: `pile-<k>`, `under-<k>`, `over-<k>`; and anchors `<name>-pile-<k>` for a pose.
- The piles are the deck's own (`balls`, `gaps`, `anchor`): visual.json's object carries three as the preview's example, and they are not defaults. A sphere with no `color` is pale steel (the talks took the stage palette's accent).
- The lattice's order within a shell, the jitter and the seeds from the object's `seed` (the talks drew them from `Math.random()`).
- Over the stage's budget for a form at a tier, the piles of more than 2 000 points take a larger `grain`, all by one factor: one drawn sphere stands for several, and the pile keeps its size. With no budget said (a builder made outside a stage) it is tier 0's 300 000.
- Every number is read through a finite check: an `n`, `grain`, gap, `anchor` or place that is not a finite number takes its default (1, 1, 2, 0, 0), and `n` is at most 10⁹.
- A pile merges only where `merge.copiesAt` holds at least one `[x, y, z]` (entries that are not three finite numbers are dropped); the talks merged for any `merge` and drew from whatever `copiesAt` held. A `merge.from` that names no pile no longer throws: the pile starts in its own colour.
- `api.busy` as the talks': a pile gathering or breaking up, a label fading, or a step of the piles or their labels scheduled and not yet due (the stage's `stepWaiting`).
- The labels keep their mipmapped filtering when the stage paints them again as the web font arrives (the talks waited for the face before making them; here they are made at once and smoothed again after the repaint).
- The labels fade by the world's clock, 8 % of the way a sixtieth of a second (the talks' step a frame): the same at 120 Hz, and still while the world is frozen.
- The layout (the lattice, the radii, the centres, which piles a step shows) is in `layout.js`, plain functions.
- The shaders are the talks', but for a `max()` round three `pow()` bases (the library's shader lint).
- Not here: the talks' ground of grains under the piles (`floor`, MasterTalk's `store-floor`), a grid of blue grains running to a horizon. The piles stand in the dark.
