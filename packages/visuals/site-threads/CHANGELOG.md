# site-threads

## 1.0.0 (31 Dec 2026)

MasterTalk's `grid` (its setup/route.js @ d98d0a0), as a unit of the library: a store of data, the sites it goes out to on bowed threads, and one thread lit to a marked site.

- The type is `site-threads` (the talk's `grid`: the stage has a `grid` type of its own). Steps on the object's name: 0 hidden, 1 the store gathers, 2 the sites and their threads light, 3 the marked thread and its site turn to the `hot` colour.
- `mark: { at: [x, y, z], name }` is the marked site (the talk's `vilnius`): its place and its name are the deck's. With no `mark`, step 3 shows what step 2 does. visual.json's object carries one as the preview's example; it is not a default.
- `sites` is a count (spread round the store on a flattened sphere of `radius`, `flat`) or a list of places.
- Every grain and every site's place from the object's `seed` (the talk drew the grains from `Math.random()`).
- Over the stage's budget for a form at a tier, the store's, the clouds' and the threads' grains are thinned by one share (`storeGrains`, `cloud`, `thread`), and the total keeps to the budget: every site keeps a grain of each, and under that the store goes first, then the last sites. With no budget said it is tier 0's 300 000. At most 400 sites are drawn, the marked one among them (a count or a list).
- `api.busy` is new (the talk's `grid` had none): true while the store gathers (3.6 s), the sites and threads light (2.5 s), the marked thread and then its site turn hot (3.2 s), and the form goes (1.3 s).
- A `mark.name` that is one of the unit's own pins (`store`, `site-<k>`) is refused with an error that names the object. A name that is not a plain word is `mark`. A negative `size` is 0; a place that is not a finite number is 0.
- A step the stage scheduled starts its clock at the time it was due.
- Anchors `<name>-store` and `<name>-<mark.name>` for a pose (the talk's were `store` and `vilnius`, without the object's name); pins `store`, `<mark.name>` and `site-<k>` for `<VisualPin>`.
- Hidden and shown again, the store gathers again (the talk's stayed hidden until its slide was left and entered).
