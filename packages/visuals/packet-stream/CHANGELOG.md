# packet-stream

## 1.0.0 (31 Dec 2026)

MasterTalk's `stream` (its setup/route.js @ d98d0a0), as a unit of the library: data as packets of grains running along a lane through two gates.

- The type is `packet-stream` (the talk's `stream`). Steps on the object's name: 0 hidden, 1 the stream runs, 2 the first gate is on, 3 the second. A gate that is on bursts all but its `keep` share of the packets that cross it into dust.
- `buffer`: a slow disc of grains round the lane, where the packets the first gate kept wait (`slow`, `hold`); it comes up with the last gate, or at its own `from` step.
- `ours`: one packet in the `hot` colour, at a place a step (`ours: [x at step 0, at step 1, …]`), gliding between them over `glide` s. With no `ours` there is none (the talk always drew one).
- The places (`from`, `to`, `gates`, `keep`, `ours`, `buffer`) are the deck's own. visual.json's object carries the talk's as the preview's example; they are not defaults. The look's fields (`packets`, `grains`, `speed`, `lane`, `glide`, `color`, `hot`, `alpha`, `size`, `seed`) are.
- Every grain from the object's `seed` (the talk drew the gates' rings and the buffer from `Math.random()`): two builds draw the same grains.
- Over the stage's budget for a form at a tier, the packets and the buffer's grains are thinned by one share, with no floor: the total keeps to the budget (where one packet is left, its grains thin too). With no budget said (a builder made outside a stage) it is tier 0's 300 000. Whatever the budget, `packets` is at most 5 000, `grains` (a packet's) 200 and `buffer.grains` 100 000. The gates' rings (700 grains each) and our packet (60) stay whole down to a budget of a few thousand grains.
- `to` must be greater than `from`: an object with `to` at or before `from` is refused with an error that names it (the talk drew nothing sensible there). A negative `alpha` or `size` is 0.
- `api.busy` is true while the form fades in or out (as the talk's), and also through a gate's ring coming up (1 s), the buffer's rise or fall, and our packet's glide. The talk's covered the fade alone.
- A step the stage scheduled starts its gate's clock and our packet's glide at the time it was due.
- Anchors `<name>-from`, `<name>-to`, `<name>-gate-1`, `<name>-gate-2`, `<name>-buffer` for a pose; the same as pins for `<VisualPin>`, and the pin `ours`, which follows our packet.
- The shaders are the talk's.

Also unlike the talk:

- Without `from` and `to` the stream runs from −20 to 20 (the stage still asks a deck for both; the talk had no default).
- The buffer is drawn only where `buffer.at` is a number (the talk drew one for any `buffer`).
- `keep` is held to 0 … 1.
- The packets come from the object's `seed` in another order of draws than the talk's, so `seed: 5` does not give the talk's packets (which of them a gate keeps, where each runs in the lane): the same picture in kind, not grain for grain.
