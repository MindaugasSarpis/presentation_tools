# cosmos

## 1.0.0 (31 Dec 2026)

The cosmic web as grains round the view a picture was made from, lifted from MasterTalk's `cosmos` (talks/2026_00_00_MasterTalk/setup/cosmos.js @ outreach_talks e7647a8; the web is Užsikrauk karjerai's takeover.js @ 9ee4187).

- The web (`layout.js`, `cosmicWeb`): nodes one a cell of a jittered lattice over a box, bowed filaments to the nearest neighbours, knots, a faint haze, warm clumps of gas. The talk's generator and random stream: for the talk's fields and colours the 280 000 grains are the talk's bit for bit (compared at the lift; test/cosmos.test.mjs pins a 40 000-grain web).
- Colours from a picture (`src`: a clip's last frame, read with the stage's `sampleFrame`), from `palette` (hex colours), or the default cool blues and a warm orange. Without a picture the web is built at once.
- `pose` (the camera the picture was made from) is relative to the object, as a visual's presets are. MasterTalk gave world coordinates.
- Steps on its name: 0 hidden; 1 shown, coming in as the camera leaves the pose (at the pose nothing is drawn: the picture stays the picture); 2 shown whole. `leave: { dist, angle }` sets how far the camera goes before the web is whole.
- A flare from the hub through the strands and the knots: `flare(k?, name?)` (one object by name, or every cosmos), the object's `api.flare(k)`, or the bus `<name>-flare` (every change to a value above 0). Its speed, rise, fall and gain are the field `flare` (40 units a second, 0.6 s, 6 s, 0.6: the talk's numbers).
- `spacing` and `seed` are fields. A lower tier draws 0.7, 0.4, 0.25 of `n`, never over the tier's budget (the talk drew 196 000, 112 000 and 70 000 at tiers 1 to 3; here 160 000, 60 000, 30 000), each grain larger.
- Bounds the talk did not need: a `spacing` or `box` that would give over 3 000 nodes gets the next spacing up that does not (the neighbour search is nodes squared, on the page's thread). A value the `<name>-flare` bus held when the world was built sends no flare (a rebuild after a lost context would replay it). `api.busy()` is true through a flare as through a fade. The first three frames draw the web with nothing on screen, so the shader's compile and the upload do not land on the frame of a hand-over.
- The fragment shader's `pow` takes `max(…, 0.0)` of its base (the library's shader lint).
- Not lifted: Act 2's morph of the web into the talk's funnel (the grains' targets, the swirl, the disk check, the hand-over to the funnel's grains) and the talk's sound.
- Presets: `look` (the picture's camera, the web whole), `knot` (beside the hub), `through` (from the picture's view into the web and round its knot, over a minute).
