#!/usr/bin/env python3
"""Contact sheet for the burning trees: the cherry tree each comes from, then all 8 frames, a girl for scale,
on a light background; below, the same frames at night with the glow (screen). ×4, nearest neighbour.
Also writes OUT.gif: both trees animated at night, ×3.
Usage: python3 tools/sprites/burning_trees_contact.py OUT.png
"""
import sys
from pathlib import Path
from PIL import Image, ImageChops
sys.path.insert(0, str(Path(__file__).resolve().parent))
import trees as T            # noqa: E402
import burning_trees as B    # noqa: E402

S = 4
CW, CH = T.CELL_W, T.CELL_H
root = Path(__file__).resolve().parents[2] / 'assets' / 'sprites'
girl = Image.open(root / 'friend.png').crop((0, 0, 24, 32))
NIGHT = (20, 22, 40)
rows = [(T.tree(base).image(), B.frames(name)) for name, base in (('sakura_burning', 'sakura'), ('sakura2_burning', 'sakura2'))]
P = B.LP                                     # night rows keep the whole padded glow
SX = CW + 2 * P
W = (1 + B.FRAMES) * SX + 30
RH = CH + 2 * P
H = len(rows) * (CH + 4) + len(rows) * RH
sheet = Image.new('RGBA', (W, H), (232, 230, 222, 255))
sheet.alpha_composite(Image.new('RGBA', (W, len(rows) * RH), NIGHT + (255,)), (0, len(rows) * (CH + 4)))
for r, (ref, fr) in enumerate(rows):
    y, y2 = r * (CH + 4), len(rows) * (CH + 4) + r * RH
    sheet.alpha_composite(ref, (0, y))
    sheet.alpha_composite(girl, (CW // 2 + 18, y + CH - 34))
    for f, (im, gl) in enumerate(fr):
        x = (f + 1) * SX + 30
        sheet.alpha_composite(im, (x + P, y))
        tile = Image.new('RGB', gl.size, NIGHT)
        tile.paste(im, (P, P), im)
        g = Image.new('RGB', gl.size, (0, 0, 0))
        g.paste(gl.convert('RGB'), (0, 0), gl)
        sheet.paste(ImageChops.screen(tile, g), (x, y2))
    sheet.alpha_composite(girl, (SX + 30 + P + CW // 2 + 20, y + CH - 34))
    sheet.alpha_composite(girl, (SX + 30 + P + CW // 2 + 20, y2 + P + CH - 34))
sheet.resize((W * S, H * S), Image.NEAREST).save(sys.argv[1])

gifs = []
for f in range(B.FRAMES):
    c = Image.new('RGB', (2 * SX, RH), NIGHT)
    for k, (_, fr) in enumerate(rows):
        im, gl = fr[f]
        tile = Image.new('RGB', (CW + 2 * B.LP, CH + 2 * B.LP), NIGHT)
        tile.paste(im, (B.LP, B.LP), im)
        g = Image.new('RGB', tile.size, (0, 0, 0)); g.paste(gl.convert('RGB'), (0, 0), gl)
        tile = ImageChops.screen(tile, g)
        c.paste(tile, (k * SX, 0))
    gm = Image.new('RGBA', c.size, (0, 0, 0, 0)); gm.alpha_composite(girl, (P + CW + 2, P + CH - 34))
    c.paste(gm, (0, 0), gm)
    gifs.append(c.resize((c.width * 3, c.height * 3), Image.NEAREST))
gifs[0].save(sys.argv[1].rsplit('.', 1)[0] + '.gif', save_all=True, append_images=gifs[1:], duration=1000 // B.FPS, loop=0)
