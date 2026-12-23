#!/usr/bin/env python3
"""The letters how-the-web-works draws into its textures, baked once from a font file into lib/font-atlas.png
(8-bit grey: how much of each pixel a glyph covers) and lib/font-atlas.json (where each glyph is, and its place in
the layout's cell). The build (world.mjs, lib/font.mjs) reads those two files only: it needs no font file, no
Python, and gives the same bytes on every machine.

  Font     Noto Sans Mono, variable (wght 400 to 700), "Version 2.014" (name table), nameID 3 "2.014;GOOG;NotoSansMono-Regular"
  File     NotoSansMono[wght].ttf, 569204 bytes, as packaged in google-noto-sans-mono-vf-fonts 20240401
  sha256   3c874b97ce11dc54de004c81df02c8f0974033ed1b113377130cbdd71d478f11
  Notice   Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic)
  Licence  SIL Open Font License, Version 1.1 (lib/OFL.txt). No Reserved Font Name is declared.
  Weights  regular: wght 600; bold: wght 700 (headings). The textures are seen small (a phone shows a character
           about 7 pixels wide), where the lighter weights thin out.
  Arrows   → and ← are not the font's (thin and low, lost at these sizes) but drawn here: a shaft as thick as the
           weight's hyphen and a pointed head, as wide as a capital, at the middle height of the figures.

The layout's cell (lib/font.mjs: ADV 6, LINE 11) is a tenth of the font's em, so a character's advance, 600 of 1000
units, is the 6 cells the dot-matrix font had; the baseline is 7 cells under a line's top (the capitals are 7.14
high), and a glyph stands half a cell to the left of its pen place, in the middle of the 5 cells the old glyphs
filled.

Run (the micromamba env's Python: Pillow with FreeType), from anywhere:
  python3 -I bake/font-atlas.py [/path/to/NotoSansMono[wght].ttf]
It refuses a font file with another sha256.
"""
import hashlib
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont, features
import PIL

FONT = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/google-noto-vf/NotoSansMono[wght].ttf'
SHA256 = '3c874b97ce11dc54de004c81df02c8f0974033ed1b113377130cbdd71d478f11'
HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.path.join(HERE, '..', 'lib')

S = 16                    # atlas pixels a cell
EM = 10                   # cells an em
BASELINE = 7              # cells from a line's top to its baseline
SHIFT = 0.5               # cells a glyph stands left of its pen place
WEIGHTS = [('regular', 600), ('bold', 700)]
# printable ASCII, and the signs the model writes or may come to write
CHARS = [chr(c) for c in range(0x20, 0x7F)] + list('µ×·°±→←…–—‘’“”')
ATLAS_W = 1024
GAP = 1

data = open(FONT, 'rb').read()
if hashlib.sha256(data).hexdigest() != SHA256:
    sys.exit(f'{FONT}: sha256 {hashlib.sha256(data).hexdigest()}, not the font this atlas is baked from ({SHA256})')

em_px = S * EM
pad = 4 * S               # room round the pen place for what overhangs the cell
canvas = (6 * S + 2 * pad, 16 * S + 2 * pad)
pen = (pad, pad + 10 * S)  # the pen place and the baseline on the canvas


ARROWS = '→←'             # drawn, not the font's (after '-' in CHARS: their shaft is as thick as the hyphen)
SS = 8                    # the arrows are drawn this many times larger, then averaged down


def arrow(ch, t):
    """An arrow in the cell: ink from 0.2 to 4.8 cells (a capital's width), its middle 3.4 cells over the baseline,
    a shaft t cells thick, a pointed head 4 cells high with arms a little thinner than the shaft."""
    u = S * SS
    x0, x1 = pen[0] * SS + (SHIFT + 0.2) * u, pen[0] * SS + (SHIFT + 4.8) * u
    yc, h, wx = pen[1] * SS - 3.4 * u, 2.0 * u, 0.85 * t * u * 2 ** 0.5   # wx: an arm's width along the shaft
    big = Image.new('L', (canvas[0] * SS, canvas[1] * SS), 0)
    d = ImageDraw.Draw(big)
    d.rectangle([x0, yc - t * u / 2, x1 - wx / 2, yc + t * u / 2], fill=255)
    for side in (-1, 1):
        d.polygon([(x1, yc), (x1 - h, yc + side * h), (x1 - h - wx, yc + side * h), (x1 - wx, yc)], fill=255)
    if ch == '←':
        big = big.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        # mirrored about the canvas's middle: move it back so the ink is again from 0.2 to 4.8 cells of the cell
        shift = round((2 * pen[0] + (2 * SHIFT + 5.0) * S - canvas[0]) * SS)
        big = big.transform(big.size, Image.Transform.AFFINE, (1, 0, -shift, 0, 1, 0))
    return big.resize(canvas, Image.Resampling.BOX)


crops = []                # (weight, char, image or None, ox, oy)
for name, wght in WEIGHTS:
    font = ImageFont.truetype(FONT, em_px, layout_engine=ImageFont.Layout.BASIC)
    font.set_variation_by_axes([wght])
    for ch in CHARS:
        im = Image.new('L', canvas, 0)
        ImageDraw.Draw(im).text(pen, ch, font=font, fill=255, anchor='ls')
        if ch == '-':
            hyphen = im.getbbox()
        if ch in ARROWS:
            im = arrow(ch, (hyphen[3] - hyphen[1]) / S)
        box = im.getbbox()
        if box is None:
            crops.append((name, ch, None, 0, 0))
            continue
        if box[0] == 0 or box[1] == 0 or box[2] == canvas[0] or box[3] == canvas[1]:
            sys.exit(f'{ch!r} ({name}) runs off the canvas')
        # the crop's top left corner, in atlas pixels from the cell's top left corner
        ox = box[0] - pen[0] - round(SHIFT * S)
        oy = box[1] - (pen[1] - BASELINE * S)
        crops.append((name, ch, im.crop(box), ox, oy))

# shelves, in the order made (so the same input gives the same atlas)
x = y = GAP
shelf = 0
places = []
for name, ch, im, ox, oy in crops:
    if im is None:
        places.append(None)
        continue
    w, h = im.size
    if x + w + GAP > ATLAS_W:
        x = GAP
        y += shelf + GAP
        shelf = 0
    places.append((x, y))
    x += w + GAP
    shelf = max(shelf, h)
atlas = Image.new('L', (ATLAS_W, y + shelf + GAP), 0)
glyphs = {name: {} for name, _ in WEIGHTS}
for (name, ch, im, ox, oy), at in zip(crops, places):
    if im is None:
        glyphs[name][ch] = [0, 0, 0, 0, 0, 0]
        continue
    atlas.paste(im, at)
    glyphs[name][ch] = [at[0], at[1], im.size[0], im.size[1], ox, oy]

png = os.path.join(LIB, 'font-atlas.png')
atlas.save(png, optimize=True)
meta = {
    'font': 'Noto Sans Mono', 'version': '2.014', 'file': 'NotoSansMono[wght].ttf', 'sha256': SHA256,
    'copyright': 'Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic)',
    'licence': 'SIL Open Font License, Version 1.1 (OFL.txt)',
    'bakedWith': f'bake/font-atlas.py, Pillow {PIL.__version__}, FreeType {features.version("freetype2")}',
    'atlas': {'file': 'font-atlas.png', 'width': atlas.size[0], 'height': atlas.size[1], 'sha256': hashlib.sha256(open(png, 'rb').read()).hexdigest()},
    'pixelsPerCell': S, 'cellsPerEm': EM, 'baselineCells': BASELINE, 'shiftCells': SHIFT,
    'weights': {name: wght for name, wght in WEIGHTS},
    'drawn': ARROWS,
    # a glyph: [x, y, width, height in the atlas, then the crop's corner from the cell's top left corner, in atlas pixels]
    'glyphs': glyphs,
}
with open(os.path.join(LIB, 'font-atlas.json'), 'w', encoding='utf-8') as f:
    f.write('{\n')
    keys = list(meta)
    for k in keys[:-1]:
        f.write(f'  {json.dumps(k)}: {json.dumps(meta[k], ensure_ascii=False)},\n')
    f.write('  "glyphs": {\n')
    for wi, (name, _) in enumerate(WEIGHTS):
        f.write(f'    {json.dumps(name)}: {{\n')
        rows = [f'      {json.dumps(ch, ensure_ascii=False)}: {json.dumps(v)}' for ch, v in glyphs[name].items()]
        f.write(',\n'.join(rows))
        f.write('\n    }' + (',' if wi < len(WEIGHTS) - 1 else '') + '\n')
    f.write('  }\n}\n')
print(f'{png}: {atlas.size[0]}x{atlas.size[1]}, {os.path.getsize(png)} B, {len(CHARS)} characters x {len(WEIGHTS)} weights')
