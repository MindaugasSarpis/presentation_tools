# hex-board

## 1.0.1 (16 Dec 2026)

- The names are drawn again once the deck's web font is in, also when the family's name has not changed: 1.0.0 drew them at build, found the same family at `document.fonts.ready` and left the first atlas, which was in the fallback typeface when the font had not been loaded yet (seen in LPPM, whose font arrives after the stage boots). The goldens do not move: the preview deck's font is in at build.

## 1.0.0 (15 Dec 2026)

- New, for LPPM's slides 7 and 8, after its CSS `<HexTeam>`: `hex-board`, a group's honeycomb of photo tiles as solids in the world, and `photo-panel`, a photograph standing in it.
- States on the step bus (0 hidden, k the deck's state k − 1): a year (who has come flies in from behind the board, turning; who has left turns grey in place), a year with a focus (its people come forward as one compact group, each turning out and back on its way; the rest of the board steps back to the side, dimmer, its names kept lighter), and the board parted (the tiles draw apart into three rings so the next slide's camera flies on through them to the photographs; left by a back-step, they close only once the camera is back out). Entered at any step, forward or back, the tiles go from where they stand.
- Faithful pictures: both are drawn in a picture layer of the unit's own (`layer.js`), a multisampled target with its own depth laid over the stage's finished frame, so no bloom, tone mapping, vignette or film grain touches a face; the stage's paper grain rests while one shows. The tile is `<HexTile>`'s measure for measure: the rim, the gloss, the name, a greyed alumnus, `object-position` and `zoom`.
- Measured (`check/fidelity.mjs`, d3d12, LPPM's stage options, square on): a flat colour of the test chart is the source's, 0 levels off on average and at the worst, on a tile and on a photograph; the mean step between neighbouring pixels (sharpness) is 0.97 to 1.06 of the source averaged over each pixel for the photographs and 0.99 to 1.01 for a portrait on a tile (0.88 to 1.08 of what the page's own `<img>` shows at the same size: a browser's resampling is crisper than the average); line pairs the screen can hold keep their contrast (1.03 to 1.07).
- The library holds no face: a sample board of nineteen initials and test pictures made in the unit (`pictures.js`, pinned by sha256 in the tests). Goldens: the sample board's seven presets on d3d12; two runs give the same pixels.
- Budget: 24 draw calls, no grains; 60 fps on d3d12 at tier 0 and tier 2; no frame over 16.8 ms on arrival, on a click or in the flight (RTX 5080). The numbers and what was not measured: `visual.json` `budget`.
