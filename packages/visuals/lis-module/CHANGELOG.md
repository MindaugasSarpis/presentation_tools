# lis-module

## 1.2.0 (14 Dec 2026)

The owner gave the module's STEP file on 14 Dec, the day 1.1.0 was tagged.

- **Grains from the CAD itself.** 1.1.0 refined the published 1.0.0 grains; 1.2.0 samples the surfaces. FreeCAD 1.1.3 tessellates each of the assembly's 7 236 parts to within 0.4 mm (about 6.2 million triangles; `bake/lis_module.py`), and `bake/sample.py` puts the grains on them: three times too many candidates thrown on the faces, the nearest of neighbours dropped until each part group's count is left, so the spread is even and every grain lies on a triangle; and grains along each part's feature edges (faces turning more than 32°), which are the outlines a drawing would have. Each grain carries its face's own normal. 296 000 grains, the same file format as 1.1.0 (`lis-module-1.2.0.bin`, `.shape.bin`); `visuals check lis-module` gives the same bytes twice. The STEP file is private: it is in no repository and on no release; only the grains are published.
- What it changes on screen: the mats' real outlines (their tapered ends), the cold box, the pipes and the injection block with its fibre loops read as drawn parts; the sheets are even, without 1.1.0's mottling. The counts per part group are 1.1.0's, so the parts' weights hold.
- Look: `edge` 0.45 (0.9: real edges are lines of grains, brighter by themselves), `gloss` 0.16 (0.28), the cold box 0.28 (0.36), cooling 0.55 (1), the block 0.26 (0.3). The builder, the pulse, the presets and the camera's move are 1.1.0's.
- Budget as 1.1.0: 296 000 grains at tier 0, every second at tier 1, every fifth at tier 2. The probe on d3d12 (RTX 5080): 60 fps at tier 0 and tier 2.
- `bake/refine.py` is gone with its purpose (it is at visuals-v0.3.0). 1.1.0's files stay on the release for a deck pinned to them.

## 1.1.0 (14 Dec 2026)

The owner on LPPM's slide 13 (13 Dec): "could be more resolved and dynamic, some panning, orbitting".

- **Finer grains, from the published ones.** The STEP file was not on the machine, so `bake/refine.py` works on 1.0.0's 152 665 grains (pinned as the input): a plane through each grain's neighbours gives its normal and marks a sheet's rim; the millimetre lattice 1.0.0 stored is jittered within that plane; each grain gets children on its own plane (a mat: 3.1 each, within 5 mm); a sheet's grains are then spread evenly within their plane (2.5 mm at most). 296 000 grains, in tenths of a millimetre, with `lis-module-1.1.0.shape.bin` (normal and rim). Nothing is placed where 1.0.0 had no surface: the bake drops any grain further than 6 mm from a 1.0.0 grain of its own part (1 175 of them; 1.0.0's own grains lie up to 9 mm apart). `visuals check lis-module`: the same bytes twice. The CAD route (`bake/lis_module.py`, FreeCAD) stays for when the STEP arrives.
- **Its own shader** (1.0.0 drew with the stage's lhcb `detector`): each grain of a sheet lit by its normal, a sheet seen edge-on stepping back (no white bars), rims brighter, a glint from a lamp beside the camera that moves over the mats as the camera does, the far end fading, and a crisp small grain (0.34 against 1.2). White and light blue per part: mats 1 and 3, mats 2 and 4, panels, cold box, electronics, cooling, the injection block and its fibre each their own weight. The front now runs from the read-out end down the mats.
- **The pulse.** A packet has a sharp head and a short tail, and the mats' grains beside the fibre light as it passes (`spill`): the fibre lets its light into the mats there. At rest the block and the fibre are a faint white line, as before. Its speed, width and period are unchanged.
- **A camera that moves.** Preset `orbit` is the slow move for a few minutes of talking: in from the approach, closer on the block, up toward the read-out end, low along the mats, back to rest at 136 s, the fibre and its packets in the frame throughout (a key may now carry its own `at`: a pan). New presets `block`, `along`, `box`. `end` and `end-approach` now look at the fibre's axis, so the fibre stands up the middle of the frame. After the path the form's own `turn` (±4° about the fibre, once in 52 s) keeps the picture moving: a stage `path` holds still at its last key.
- **Pins.** `anchors` (block, fibre, top): poses can name them (`at: lis-block`), and `<VisualPin of="lis" anchor="block">` keeps a word beside the part while the camera moves.
- Budget: 296 000 grains at tier 0 (under the stage's 300 000 for one form; 1.0.0: 152 665), every second at tier 1, every fifth at tier 2, each then larger and a little brighter so the light stays the same. The probe on d3d12 (RTX 5080): 60 fps at tier 0 and at tier 2, before and after (it is capped by the display). What a weak GPU pays for is the area drawn: about 3 million pixels of grains a frame at 1600×900 (296 000 grains about 3.6 px wide), where 1.0.0 drew about 19 million (152 665 grains about 12.5 px wide).
- A deck that holds 1.0.0's data (`src: visual-data/lis-module-1.0.0.bin`, `unit: 1`, `shape: null`) is drawn by the new shader without faces. For 1.0.0's exact look, stay on visuals-v0.2.0.

## 1.0.0 (13 Dec 2026)

- Into the library from LDFK and LPPM. The data is LDFK's `lis-module.bin` of 1 Dec 2026 as published (152 665 grains; sha256 08446ca6…). `lis-module` is the stage's lhcb `detector` with LPPM's parameters as defaults. `lis-pulse` is LPPM's `setup/lispulse.js` (7 Dec), unchanged.
- Not re-baked: the bake needs the owner's STEP file, which is not on this machine. A FreeCAD 1.1.3 bake will be 1.1.0.
