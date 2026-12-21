# pentaquark-interiors

## 2.0.1 (21 Dec 2026)

- Every `pow()` in its shaders takes `max(…, 0.0)` of its base (the wave, the bunch's tail, the gamma step's colour): pow of a negative base is undefined in GLSL, and a deck's negative gain could give NaN on some drivers. The same pixels for every base at or over 0.

## 2.0.0 (15 Dec 2026)

The three pictures told apart at a glance (LPPM's results slide; the owner on Tokyo's: "molecule rotating around eachother indicate some interaction in the middle, the other ones the shell is too static"). Tokyo's forms redrawn in the vocabulary of the cover's pentaquark (`pentaquark` 1.0.0): a quark is a ball of grains with a hot core, a gluon a curl with light running along it, the sea's pairs on the gluons, a skin. What differs is where the quarks are, what binds what, and how large the thing is.

- **molecule**: two bodies well apart, each in its own skin and bound inside by its own gluons (c u d: three; c̄ u: one). They circle their common middle once in 15.7 s, the baryon on the smaller circle, in a plane tipped toward the viewer, so neither passes behind the other from the slide's pose. Each skin is drawn out a little toward the other. Bunches of grains leave one skin and enter the other, over on one side and back on the other, one every second; a thin stream along both ways. No gluon joins the two bodies. The distance between them breathes by 7 %.
- **compact**: the five close together in one tight skin (radius 1.28; 1.0.0: 2.15), a gluon between every neighbouring two (nine), the sea thick among them. The five turn as one body about a wandering axis; the skin gives where a quark presses it.
- **hadroquarkonium**: the c c̄ pair circling close with one gluon between them, in a small skin of its own (1.04); round it a cloud of 11 000 grains out to 2.55, turning slowly, the inner grains faster; the three light quarks far out (2.0) on tilted loops, each lighting the cloud about it. No gluon joins the core and the cloud.
- The charm quarks are 1.4 times the light ones and hotter at the core (`heavy`). Tints as 1.0.0: u light blue, d cyan, c rose, c̄ violet.
- Grains have an edge (`crisp`, as the cover's; `crisp: false` for 1.0.0's soft discs); a core's grains keep a soft rim.
- Skins: two travelling ripples as 1.0.0, a little faster; a skin gives where one of its own quarks comes near it.
- Fewer grains than 1.0.0 fill a quark (650 a light one, 1138 a charm one; 1500 each before): 1.0.0's balls burnt out to white at the slide's distance and lost their tint.
- A weaker tier draws a share of the grains (1, 0.75, 0.5, 0.36), each a little larger and brighter. 1.0.0 drew all of them on every tier.
- The forms are drawn hidden for their first four frames, so the program compiles and the buffers upload at boot, not on the slide. The step's 1.5 s fade is eased, and `busy` is true while it runs.
- `createInterior(o, { thin })` as before (`points`, `uniforms`, `quarks`, `centres`, `radius`, `move`), plus `radii` and `grains`. `spread` (Tokyo's slide 7) keeps 1.0.0's places, motion and one quark size, in the new drawing.

**A deck moving from 1.0.0** (why this is 2.0.0): the molecule is up to 7 wide and the cloud 5.1, so the three stand further apart and the names move: the objects, the labels and the pose are `object`, `companions` and the preset `three` in `visual.json`. An object's `quark` (a light quark's radius: molecule 0.3, compact 0.29, hadroquarkonium 0.28, spread 0.46) and `heavy` (1.4; spread 1) now default per kind, and compact draws 1.6 times a gluon's `sea`; `grains` (650, a light quark's; a charm quark has 1.75 times as many) and `shell` (3400, a skin's) are the same for every kind. A deck that set them keeps its values.

Two changes for code that calls `createInterior` (Tokyo's slide 7): `uniforms.uRq` is an array of five floats, each quark's radius (1.0.0: one float); and with `display: true` and no `crisp`, grains now have an edge by default (edge 0.32; 1.0.0 had them soft unless `crisp`, with edge 0.34).

Presets: `molecule`, `compact`, `hadroquarkonium` (each close), `three` (all in one frame, a 75 s drift). `three` stands last: the preview deck's first slide takes the theme's cover layout, which darkens the left of the frame (the molecule's name came out at 0.6 of the others' brightness there).

Measured on d3d12 (RTX 5080) at 1920×1080 with LPPM's stage options: 60 fps on the probe at tier 0 and tier 2, every preset; the frame takes 2.4 ms uncapped with the forms shown or hidden (1.0.0 not measured); worst frame arriving from a slide where they are hidden 10.7 ms. Two shot runs give the same bytes.

Grains, all three shown: 49 480 at tier 0 (37 114, 24 745, 17 827 at tiers 1 to 3); 1.0.0: 43 720 on every tier.

## 1.0.0 (13 Dec 2026)

- Into the library: Tokyo's forms and grain drawing (the canonical lineage, the owner, 14 Dec), byte for byte, on the kit's step bus as MasterTalk's and LPPM's copies run them. Procedural; no data.
