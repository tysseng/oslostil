#!/usr/bin/env python3
"""Contact sheet for flames.py: every sprite's 8 frames ×4 on a light background next to a girl, plus a
night demo of the flames on Tokyoslo props (with the light layer). Writes previews/flames-contact.png."""
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

root = Path(__file__).resolve().parents[2]
S = 4
sp = root / 'assets' / 'sprites'
fl, gl = Image.open(sp / 'flames.png'), Image.open(sp / 'flames-light.png')
meta = json.load(open(sp / 'flames.json')); CW, CH = meta['cell']
girl = Image.open(sp / 'victoria.png').crop((0, 0, 24, 32))
props, pm = Image.open(sp / 'props.png'), json.load(open(sp / 'props.json'))
pm = pm.get('sprites', pm)
names = list(meta['sprites'])
pad = 8
W = (24 + 8 + 8 * CW) * S + pad * 2
demo_h = 104 * S
img = Image.new('RGBA', (W, len(names) * CH * S + demo_h + pad * 3), (0xee, 0xea, 0xe2, 255))
d = ImageDraw.Draw(img)
up = lambda im: im.resize((im.width * S, im.height * S), Image.NEAREST)
for i, n in enumerate(names):
    m = meta['sprites'][n]; y = pad + i * CH * S
    img.alpha_composite(up(girl), (pad, y + (CH - 32) * S))
    for f in range(m['frames']):
        img.alpha_composite(up(fl.crop((f * CW, m['row'] * CH, (f + 1) * CW, (m['row'] + 1) * CH))), (pad + (32 + f * CW) * S, y))
    d.text((pad + 2, y + 4), f"{n} {m['w']}x{m['h']}", fill=(40, 40, 50, 255))
    d.line([(pad, y + CH * S - 1), (W - pad, y + CH * S - 1)], fill=(200, 194, 184, 255))

# night demo, 1:1 then ×4
DW, DH = (W - 2 * pad) // S, 104
scene = Image.new('RGBA', (DW, DH), (0x1a, 0x18, 0x30, 255))
ImageDraw.Draw(scene).rectangle([0, DH - 8, DW, DH], fill=(0x2a, 0x26, 0x3a, 255))
G = DH - 8
glow = Image.new('RGBA', scene.size, (0, 0, 0, 255))
def prop(name, cx):
    m = pm[name]; cell = props.crop((0, m['row'] * 64, 112, m['row'] * 64 + 64))
    scene.alpha_composite(cell, (cx - 56, G - 64)); return m
def fire(name, cx, base, f=0):
    m = meta['sprites'][name]; box = (f * CW, m['row'] * CH, (f + 1) * CW, (m['row'] + 1) * CH)
    pos = (cx - CW // 2, base - CH + 1)
    scene.alpha_composite(fl.crop(box), pos)
    if m['light']:
        P = meta['light_pad']; LW, LH = CW + 2 * P, CH + 2 * P
        glow.alpha_composite(gl.crop((f * LW, m['row'] * LH, (f + 1) * LW, (m['row'] + 1) * LH)), (pos[0] - P, pos[1] - P))
x = 40
m = prop('yatai', x); fire('bank_small', x, G - m['top'], 1); fire('embers', x, G - m['top'] - 10, 2)
x = 140
m = prop('konbini', x); fire('bank', x - 22, G - m['top'], 3); fire('column', x + 40, G - m['top'], 5)
fire('wind_r', x + 10, G - 30, 2); fire('plume', x - 20, G - m['top'] - 18, 4)
x = 240
m = prop('shop_wood', x); fire('blaze', x, G - m['top'], 4); fire('wind_l', x - 30, G - 26, 6)
x = 320
m = prop('bench_asian', x); fire('flicker', x, G - m['top'], 0); fire('lick', x + 14, G - m['top'] - 30, 3)
x = 365
m = prop('vending', x); fire('lick', x - 8, G - m['top'], 2); fire('column', x + 6, G - m['top'], 1)
scene.alpha_composite(girl, (190, G - 32))
lit = ImageChops.screen(scene.convert('RGB'), glow.convert('RGB'))
# screen with the glow's own alpha: blend by the light layer's alpha
a = glow.getchannel('A')
glow_rgb = Image.new('RGB', scene.size, (0, 0, 0)); glow_rgb.paste(glow.convert('RGB'), mask=a)
lit = ImageChops.screen(scene.convert('RGB'), glow_rgb).convert('RGBA')
img.alpha_composite(up(lit), (pad, len(names) * CH * S + pad * 2))
out = root / 'previews' / 'flames-contact.png'
img.convert('RGB').save(out); print(out, img.size)
