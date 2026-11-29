#!/usr/bin/env python3
"""Kaos level (Rampage homage) effects.

  assets/sprites/kaos-dust.png      collapse dust cloud: 10 frames of 144 × 64, bottom-centred, semi-transparent
                                    edges (smoke is the one place the brief allows alpha). Drawn IN FRONT of the
                                    falling building, base on the building's base line, centred on it.
  assets/sprites/kaos-fx.png        16 × 16 cells, 4 frames per row: impact burst, bronze chunk, brick chunk,
                                    aluminium panel, glass shards (tumbling debris thrown out of a hit cell)
  assets/sprites/kaos-hpbar.png     building damage meter frame (42 × 7) + fill colours in the JSON
  assets/sprites/kaos-fx.json
Usage: python3 tools/kaos/fx.py [--sheet out.png]
"""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from px import Canvas, INK, hexc, mix, dark, light, rng  # noqa: E402
from PIL import Image  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'sprites'
DW, DH, DN = 144, 64, 10
DUST = [hexc('#c8906c'), hexc('#9a6452'), hexc('#6a4040'), hexc('#42262c')]   # dust lit by the burning orange sky


def dust_frames():
    r = rng(21)
    puffs = []                    # x offset from centre, size, rise speed, delay
    for i in range(26):
        x = r.uniform(-1, 1)
        puffs.append(dict(x=x * (36 + 30 * abs(x)), s=r.uniform(11, 18) * (1.25 - .45 * abs(x)),
                          v=r.uniform(.7, 1.3) * (1.25 - .7 * abs(x)), d=r.uniform(0, 1.2), side=x))
    for i in range(9):                # ground-hugging puffs, there from frame 0, so the base is covered at once
        x = -1 + 2 * i / 8
        puffs.append(dict(x=x * 50, s=r.uniform(10, 13), v=r.uniform(.1, .3), d=0, side=x, ground=True))
    frames = []
    for f in range(DN):
        t = f / (DN - 1)
        c = Canvas(DW, DH)
        fade = 1.0 if t < .75 else max(0.0, 1 - (t - .75) / .35)
        lst = []
        for p in puffs:
            age = max(0.0, f - p['d']) / (DN - 1)
            if f < p['d']:
                continue
            grow = min(1.0, .5 + age * 2.0)
            rad = p['s'] * grow
            cx = DW / 2 + p['x'] * (.55 + .7 * min(1, age * 1.8))
            if p.get('ground'):
                grow, rad, cx = 1.0, p['s'], DW / 2 + p['x']
            cy = DH - 1 - rad * .6 - p['v'] * age * 34
            cx = max(rad + 2, min(DW - 3 - rad, cx))      # keep every puff inside the frame (no clipped sides/top)
            cy = max(rad + 2, cy)
            lst.append((cy, cx, rad))
        for cy, cx, rad in sorted(lst):
            for y in range(int(cy - rad) - 1, int(cy + rad) + 2):
                for x in range(int(cx - rad) - 1, int(cx + rad) + 2):
                    dx, dy = (x + .5 - cx) / rad, (y + .5 - cy) / rad
                    d = dx * dx + dy * dy
                    if d > 1 or not c.ok(x, y):
                        continue
                    I = -.55 * dx - .7 * dy + .4 * math.sqrt(1 - d)
                    col = DUST[0] if I > .55 else DUST[1] if I > .15 else DUST[2] if I > -.3 else DUST[3]
                    c.px(x, y, col)
        # a solid base: every column the cloud reaches is filled down to the ground, so nothing behind it shows
        for x in range(DW):
            ys = [y for y in range(DH) if c.solid(x, y)]
            if not ys:
                continue
            for y in range(ys[-1] + 1, DH):
                c.px(x, y, DUST[2] if y < DH - 4 else DUST[3])
        # soft rim and fade: only the cloud's outer edge is semi-transparent, so puffs inside never show rings
        edge = [(x, y) for y in range(DH - 12) for x in range(DW) if c.solid(x, y) and
                any(not c.solid(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, -1)))]
        for x, y in edge:
            v = c.get(x, y)
            c.px(x, y, v[:3] + (150,))
        if fade < 1:
            for y in range(DH):
                for x in range(DW):
                    v = c.get(x, y)
                    if v[3]:
                        a = int(v[3] * fade)
                        c.px(x, y, v[:3] + (a,) if a >= 64 else (0, 0, 0, 0))
        # bits of debris thrown up in the first frames
        if f < 6:
            rr = rng(100 + f)
            for _ in range(14 - 2 * f):
                x = DW / 2 + rr.uniform(-50, 50)
                y = DH - 4 - rr.uniform(0, 30) * (1 - abs(x - DW / 2) / 60) - f * 2
                c.px(int(x), int(y), hexc('#3a2a24'))
        frames.append(c.im)
    return frames


def burst(f):
    c = Canvas(16, 16)
    cx = cy = 7.5
    R = [3, 6, 7.5, 7][f]
    rays = 8
    for y in range(16):
        for x in range(16):
            dx, dy = x + .5 - cx, y + .5 - cy
            d = math.hypot(dx, dy)
            a = math.atan2(dy, dx)
            spike = R * (0.55 + 0.45 * abs(math.cos(a * rays / 2)))
            if f == 3 and d < R * .55:
                continue          # last frame: a ring breaking up
            if d <= spike:
                col = hexc('#ffffff') if d < spike * .45 else hexc('#ffe46a') if d < spike * .75 else hexc('#ff8a2a')
                if f == 3 and (x + y) % 2:
                    continue
                c.px(x, y, col)
    return c.im


def chunk(f, pal, shape='block', seed=0):
    c = Canvas(16, 16)
    ang = f * math.pi / 2 + .3
    if shape == 'glass':
        pts = [(0, -4), (2.5, 2), (-2, 3)]
        pts2 = [(4, -2), (6, 1), (3, 2)]
        for poly, col in ((pts, pal[1]), (pts2, pal[0])):
            P = [(7.5 + x * math.cos(ang) - y * math.sin(ang), 7.5 + x * math.sin(ang) + y * math.cos(ang)) for x, y in poly]
            fill(c, P, col)
        return c.im
    w, h = (6, 4) if shape == 'block' else (8, 3)
    P = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    P = [(7.5 + x * math.cos(ang) - y * math.sin(ang), 7.5 + x * math.sin(ang) + y * math.cos(ang)) for x, y in P]
    fill(c, P, pal[1])
    # light top-left half
    for y in range(16):
        for x in range(16):
            if c.solid(x, y) and not c.solid(x - 1, y - 1):
                c.px(x, y, pal[0])
    c.outline_outside(lambda n: INK)
    return c.im


def fill(c, P, col):
    for y in range(16):
        for x in range(16):
            qx, qy = x + .5, y + .5
            ins = False
            j = len(P) - 1
            for i in range(len(P)):
                if (P[i][1] > qy) != (P[j][1] > qy) and qx < (P[j][0] - P[i][0]) * (qy - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]:
                    ins = not ins
                j = i
            if ins:
                c.px(x, y, col)


def hpbar():
    c = Canvas(42, 7)
    c.rect(0, 0, 42, 7, INK)
    c.rect(1, 1, 40, 5, hexc('#3a3442'))
    c.hline(1, 40, 1, hexc('#5a5262'))
    c.rect(2, 2, 38, 3, hexc('#1c1820'))           # empty track; the game fills x 2..39, y 2..4
    # a tiny building icon on the left end is left to the game (label) – keep the frame plain
    return c.im


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    dust = dust_frames()
    ds = Image.new('RGBA', (DW * DN, DH), (0, 0, 0, 0))
    for i, f in enumerate(dust):
        ds.alpha_composite(f, (i * DW, 0))
    ds.save(OUT / 'kaos-dust.png')
    rows = [
        ('impact', [burst(f) for f in range(4)]),
        ('chunk_bronze', [chunk(f, [hexc('#7e4e2c'), hexc('#5e3620')]) for f in range(4)]),
        ('chunk_brick', [chunk(f, [hexc('#7a3226'), hexc('#5c221e')]) for f in range(4)]),
        ('chunk_panel', [chunk(f, [hexc('#7a5250'), hexc('#5a3a40')], 'panel') for f in range(4)]),
        ('glass', [chunk(f, [hexc('#f0be8c'), hexc('#8a4a32')], 'glass') for f in range(4)]),
    ]
    fx = Image.new('RGBA', (16 * 4, 16 * len(rows)), (0, 0, 0, 0))
    meta = {'cell': [16, 16], 'fx': {}}
    for r, (name, frs) in enumerate(rows):
        for i, im in enumerate(frs):
            fx.alpha_composite(im, (i * 16, r * 16))
        meta['fx'][name] = dict(row=r, frames=4, fps=16 if name == 'impact' else 12)
    fx.save(OUT / 'kaos-fx.png')
    hb = hpbar()
    hb.save(OUT / 'kaos-hpbar.png')
    meta['dust'] = dict(file='kaos-dust.png', w=DW, h=DH, frames=DN, fps=6, opaque_until=6)
    meta['debris'] = {'postgiro': ['chunk_bronze', 'glass'], 'radhuset': ['chunk_brick', 'glass'], 'munch': ['chunk_panel', 'glass']}
    meta['hpbar'] = dict(file='kaos-hpbar.png', w=42, h=7, fill=[2, 2, 38, 3],
                         colors={'high': '#5fd36a', 'mid': '#ffd23a', 'low': '#ff4a3a'})
    (OUT / 'kaos-fx.json').write_text(json.dumps(meta, separators=(',', ':')))
    return ds, fx, hb


if __name__ == '__main__':
    ds, fx, hb = build()
    if '--sheet' in sys.argv:
        out = sys.argv[sys.argv.index('--sheet') + 1]
        bg = Image.new('RGBA', (ds.width + 8, ds.height + fx.height + 20), (236, 232, 224, 255))
        bg.alpha_composite(ds, (4, 4))
        bg.alpha_composite(fx, (4, ds.height + 10))
        bg.alpha_composite(hb, (80, ds.height + 10))
        bg.resize((bg.width * 2, bg.height * 2), Image.NEAREST).save(out)
