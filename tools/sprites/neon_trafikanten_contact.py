#!/usr/bin/env python3
"""Contact sheet for the neon Trafikanten tower: ×4 nearest-neighbour, light and dark background,
next to the neon lamp post (the height reference: tower = 2 × post) and Victoria.
Usage: python3 tools/sprites/neon_trafikanten_contact.py <draft_dir> <sprites_dir> <out.png>"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops

draft, sprites, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
S, PAD = 4, 16
tower = Image.open(draft / 'neon-trafikanten.png').convert('RGBA')
tglow = Image.open(draft / 'neon-trafikanten-light.png').convert('RGBA')
tfront = Image.open(draft / 'neon-trafikanten-front.png').convert('RGBA')
post = Image.open(sprites / 'neon-lamp-post.png').convert('RGBA')
pglow = Image.open(sprites / 'neon-lamp-post-glow.png').convert('RGBA')
girl = Image.open(sprites / 'victoria.png').convert('RGBA').crop((0, 0, 24, 32))

PW, PH = 150, 150           # one panel in game px
GROUND = 140


def panel(bg, with_glow):
    im = Image.new('RGBA', (PW, PH), bg)
    items = [(post, pglow, 14), (tower, tglow, 62), (girl, None, 110)]
    for spr, gl, cx in items:
        x, y = cx - spr.width // 2, GROUND - spr.height
        if with_glow and gl is not None:
            ox = (gl.width - spr.width) // 2
            oy = gl.height - spr.height - ((gl.height - spr.height) // 2)
            im.alpha_composite(gl, (x - ox, y - oy))
        im.alpha_composite(spr, (x, y))
    if with_glow:                                   # front light, screen blend
        lay = Image.new('RGBA', im.size, (0, 0, 0, 0))
        lay.alpha_composite(tfront, (62 - tower.width // 2 - PAD, GROUND - tower.height - PAD))
        al = lay.getchannel('A')
        light = ImageChops.multiply(lay.convert('RGB'), Image.merge('RGB', (al, al, al)))
        im = ImageChops.screen(im.convert('RGB'), light).convert('RGBA')
    d = ImageDraw.Draw(im)
    d.line((0, GROUND, PW, GROUND), fill=(120, 120, 140, 255) if with_glow else (170, 170, 170, 255))
    return im


sheet = Image.new('RGBA', (PW * 2 * S + 3 * 8, PH * S + 40), (240, 240, 236, 255))
sheet.alpha_composite(panel((236, 232, 222, 255), False).resize((PW * S, PH * S), Image.NEAREST), (8, 32))
sheet.alpha_composite(panel((14, 10, 26, 255), True).resize((PW * S, PH * S), Image.NEAREST), (16 + PW * S, 32))
ImageDraw.Draw(sheet).text((8, 8), f'Neon Trafikanten tower {tower.width} x {tower.height}  |  lamp post {post.width} x {post.height}  |  Victoria 24 x 32  (x4)', fill=(20, 20, 20, 255))
sheet.convert('RGB').save(out)
print(out)
