# The font of the textures

The words on the screens, pages, cards and plates of how-the-web-works are set in **Noto Sans Mono**.

| | |
|---|---|
| Font | Noto Sans Mono, variable (`wght` 400 to 700), "Version 2.014" (name table; nameID 3 `2.014;GOOG;NotoSansMono-Regular`) |
| File | `NotoSansMono[wght].ttf`, 569 204 bytes, from the package `google-noto-sans-mono-vf-fonts` 20240401 (`/usr/share/fonts/google-noto-vf/`) |
| sha256 of the file | `3c874b97ce11dc54de004c81df02c8f0974033ed1b113377130cbdd71d478f11` |
| Copyright | Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic) |
| Licence | SIL Open Font License, Version 1.1: `OFL.txt` (the project's own copy, from the repository above). The font declares no Reserved Font Name. "Noto is a trademark of Google LLC." (name table) |
| Weights used | regular: `wght` 600; bold: `wght` 700 (headings) |

The font file is not in this repository and the build does not read one. `bake/font-atlas.py` drew the glyphs
once (Pillow 12.2.0, FreeType 2.14.3) into two files the build reads:

- `font-atlas.png`: 1024 × 2234 pixels, 8-bit grey, how much of each pixel a glyph covers; 109 characters
  (printable ASCII and `µ × · ° ± → ← … – — ‘ ’ “ ”`) in two weights, at 16 pixels a layout cell (an em of 160);
- `font-atlas.json`: where each glyph is in the atlas and in its cell, the font's name, version and sha256, and the
  atlas's sha256 (`font.mjs` refuses an atlas that is not the one the JSON describes).

The two arrows, `→` and `←`, are not the font's: its arrows are thin and low, and were lost at the size a phone
shows these textures. The bake script draws them (a shaft as thick as the weight's hyphen, a pointed head).

The regular weight is 600 because the textures are seen small: where a step frames a card, a phone 390 points wide
shows a character about 7 pixels wide, and the lighter weights thin out there.

The atlas is glyph data derived from the font, so it is under the same licence: `OFL.txt` stays beside it.

To bake again (another character, another weight): edit `CHARS` or `WEIGHTS` in `bake/font-atlas.py`, then

    python3 -I bake/font-atlas.py

with a Python that has Pillow built with FreeType. The script refuses a font file with another sha256. A new atlas
changes the textures, so the unit's pinned bytes change with it.
