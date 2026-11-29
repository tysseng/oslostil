#!/usr/bin/env python3
"""Contact sheet for the Kaos (Rampage homage) art: two in-game mock-ups (smashing, Postgiro collapsing) on a red
sky, then every sheet on a light background, all ×2 nearest-neighbour, with a girl for scale.
Run the three generators first. Usage: python3 tools/kaos/contact.py out.png
"""
import json
import random
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
BG = ROOT / 'assets' / 'backgrounds'
SP = ROOT / 'assets' / 'sprites'
GROUND = 150
S = 2


def load():
    bj = json.loads((BG / 'kaos-buildings.json').read_text())
    mj = json.loads((SP / 'kaos-monsters.json').read_text())
    fj = json.loads((SP / 'kaos-fx.json').read_text())
    return bj, mj, fj


def building_img(bj, name, damage):
    """Compose a building from its stage frames, cell by cell, the way the game should."""
    m = bj[name]
    strip = Image.open(BG / m['file'])
    w, h, c = m['w'], m['h'], m['cell']
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for (gx, gy) in [(x, y) for y in range(0, (h + c - 1) // c) for x in range(0, (w + c - 1) // c)]:
        st = damage.get((gx, gy), 0)
        box = (st * w + gx * c, gy * c, st * w + min(w, gx * c + c), min(h, gy * c + c))
        out.alpha_composite(strip.crop(box), (gx * c, gy * c))
    return out


def monster(mj, name, col, flip=False):
    sheet = Image.open(SP / 'kaos-monsters.png')
    cw, ch = mj['cell']
    row = mj['monsters'][name]['row']
    im = sheet.crop((col * cw, row * ch, col * cw + cw, row * ch + ch))
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im


def sky():
    im = Image.new('RGBA', (320, 180))
    d = ImageDraw.Draw(im)
    for y in range(180):
        t = y / 180
        d.line([(0, y), (319, y)], fill=(int(0x2a + (0xa3 - 0x2a) * t), int(0x07 + (0x3a - 0x07) * t), int(6 * t), 255))
    # the Tokyoslo street the chaos scene draws behind the middle layer
    st = Image.open(BG / 'tokyoslo-v2-buildings.png').crop((260, 0, 580, 150))
    im.alpha_composite(st, (0, GROUND - 150))
    return im


def ground(im):
    d = ImageDraw.Draw(im)
    d.rectangle([0, GROUND, 319, 179], fill=(0x2a, 0x12, 0x06, 255))
    d.rectangle([0, GROUND, 319, GROUND + 1], fill=(0xff, 0xcc, 0x33, 255))


def mock(bj, mj, fj, collapse=False):
    im = sky()
    rnd = random.Random(4)

    def dmg(name, n, cluster):
        cells = [tuple(c) for c in bj[name]['cells']]
        out = {}
        cx, cy = cluster
        cells.sort(key=lambda c: (c[0] - cx) ** 2 + (c[1] - cy) ** 2 + rnd.random() * 6)
        for c in cells[:n]:
            d = (c[0] - cx) ** 2 + (c[1] - cy) ** 2
            out[c] = 3 if d < 3 else 2 if d < 8 else 1
        return out
    rad = building_img(bj, 'radhuset', dmg('radhuset', 18, (11, 3)))
    im.alpha_composite(rad, (4, GROUND - rad.height))
    pg_d = dmg('postgiro', 60 if collapse else 22, (2, 5))
    pg = building_img(bj, 'postgiro', pg_d)
    px0 = 148
    if collapse:
        sink, shake = 46, 1
        layer = Image.new('RGBA', (320, 180), (0, 0, 0, 0))
        layer.alpha_composite(pg, (px0 + shake, GROUND - pg.height + sink))
        layer = layer.crop((0, 0, 320, GROUND))
        im.alpha_composite(layer, (0, 0))
    else:
        im.alpha_composite(pg, (px0, GROUND - pg.height))
    mu = building_img(bj, 'munch', dmg('munch', 10, (6, 9)))
    im.alpha_composite(mu, (232, GROUND - mu.height))
    if collapse:
        dust = Image.open(SP / fj['dust']['file'])
        dw, dh = fj['dust']['w'], fj['dust']['h']
        fr = dust.crop((3 * dw, 0, 4 * dw, dh))
        im.alpha_composite(fr, (px0 + pg.width // 2 - dw // 2, GROUND - dh + 2))
        ape = monster(mj, 'ape', 15)
        im.alpha_composite(ape, (px0 - 30, GROUND - 48 - 56))
        rub = Image.open(BG / bj['postgiro']['rubble']['file'])
    else:
        # ape on Postgiro's left edge (facing right, so mirrored), punching in
        ape = monster(mj, 'ape', 9, flip=True)
        im.alpha_composite(ape, (px0 - 48 + 11 + 2, GROUND - 48 - 40))
        fx = Image.open(SP / 'kaos-fx.png').crop((32, 0, 48, 16))
        im.alpha_composite(fx, (px0 - 3, GROUND - 48 - 40 + 12))
    # kaiju roaring on Rådhuset's roof, wolf climbing MUNCH's right edge
    kj = monster(mj, 'kaiju', 13)
    im.alpha_composite(kj, (40, GROUND - bj['radhuset']['h'] + 38 - 48))
    wf = monster(mj, 'wolf', 8)
    im.alpha_composite(wf, (232 + 66 - 11, GROUND - 48 - 56))
    ground(im)
    girl = Image.open(SP / 'victoria.png').crop((0, 0, 24, 32))
    im.alpha_composite(girl, (40, GROUND - 32))
    return im


def main(out):
    bj, mj, fj = load()
    m1, m2 = mock(bj, mj, fj), mock(bj, mj, fj, collapse=True)
    parts = []
    for n in ('postgiro', 'radhuset', 'munch'):
        parts.append(Image.open(BG / bj[n]['file']))
    parts.append(Image.open(BG / bj['postgiro']['rubble']['file']))
    mons = Image.open(SP / 'kaos-monsters.png')
    dust = Image.open(SP / 'kaos-dust.png')
    fxs = Image.open(SP / 'kaos-fx.png')
    hp = Image.open(SP / 'kaos-hpbar.png')
    girl = Image.open(SP / 'victoria.png').crop((0, 0, 24, 32))
    pad = 6
    row1w = sum(p.width for p in parts) + pad * (len(parts) + 2) + 24
    W = max(640 + pad * 3, row1w, mons.width + 2 * pad + 30, dust.width + 2 * pad)
    H = 180 + pad * 2 + max(p.height for p in parts) + pad + mons.height + pad + dust.height + pad + fxs.height + pad
    sheet = Image.new('RGBA', (W, H), (236, 232, 224, 255))
    sheet.alpha_composite(m1, (pad, pad))
    sheet.alpha_composite(m2, (pad * 2 + 320, pad))
    y = 180 + pad * 2
    x = pad
    rh = max(p.height for p in parts)
    for p in parts + [girl]:
        sheet.alpha_composite(p, (x, y + rh - p.height))
        x += p.width + pad
    y += rh + pad
    sheet.alpha_composite(mons, (pad, y))
    sheet.alpha_composite(girl, (pad + mons.width + 4, y + mons.height - 32))
    y += mons.height + pad
    sheet.alpha_composite(dust, (pad, y))
    y += dust.height + pad
    sheet.alpha_composite(fxs, (pad, y))
    sheet.alpha_composite(hp, (pad + fxs.width + 8, y))
    sheet.resize((W * S, H * S), Image.NEAREST).save(out)


if __name__ == '__main__':
    main(sys.argv[1])
