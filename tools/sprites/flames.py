#!/usr/bin/env python3
"""More pixel-art flames, for setting Tokyoslo props and buildings on fire. 1:1 game px, girl scale.

Overlay sprites: draw them over a prop (after it), base on a surface of the prop (a roof, a counter, a window
sill, the ground next to it). Same palette and recipe as tools/sprites/fire.py (which stays as it is).

Sheets (same grid):
  assets/sprites/flames.png        the flames, smoke and embers
  assets/sprites/flames-light.png  a soft orange glow per flame frame, cells padded `light_pad` px on every
                                   side; draw with `screen` right after the flame, offset by -light_pad.
                                   Empty for smoke/embers (`light` false).
  assets/sprites/flames.json       {cell: [CW, CH], sprites: {name: {row, frames, fps, w, h}}}
Cells are CW × CH, one sprite per row, one column per frame; every sprite bottom-centred (base on the bottom
row, centre on x = CW/2). Frames loop.
Usage: python3 tools/sprites/flames.py
"""
import json
import math
import random
from pathlib import Path
from PIL import Image

CW, CH = 48, 48
FRAMES = 8
FIRE = [(0xff, 0xf6, 0xc8), (0xff, 0xd8, 0x4a), (0xff, 0x8a, 0x1a), (0xe2, 0x40, 0x1a), (0x8a, 0x18, 0x10)]
SMOKE = [(0xa8, 0x9e, 0xa4), (0x86, 0x7c, 0x84), (0x64, 0x5a, 0x64)]   # lighter than fire.py so it reads against the night sky
GLOW = (0xff, 0x7a, 0x22)
LP = 12                     # light cells are padded LP px on every side: (CW + 2LP) × (CH + 2LP)


def heat_idx(heat):
    return 0 if heat > .7 else 1 if heat > .45 else 2 if heat > .25 else 3 if heat > .1 else 4


class Canvas:
    """Keeps a heat index per pixel so overlapping flames merge (the hotter colour wins)."""
    def __init__(self):
        self.h = {}

    def put(self, x, y, i):
        if 0 <= x < CW and 0 <= y < CH and i < self.h.get((x, y), 9):
            self.h[(x, y)] = i

    def image(self):
        im = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
        for (x, y), i in self.h.items():
            im.putpixel((x, y), FIRE[i] + (255,))
        return im


def flame(cv, cx0, base, w, h, f, seed, lean=0.0, tongues=2, speed=1):
    """fire.py's flickering teardrop, any size; `lean` bends the tip sideways (px at the tip, + = right)."""
    r = random.Random(seed * 100 + f)
    ph = (f * speed) / FRAMES * 2 * math.pi + seed
    tip = cx0
    for y in range(h):
        t = y / max(h - 1, 1)
        half = w / 2 * (1 - t ** 1.25) * (0.85 + 0.15 * math.sin(ph * 2 + t * 6)) + 0.6
        sway = math.sin(ph + t * 4.5) * min(2.2, w / 6) * t + math.sin(ph * 3 + t * 9) * 0.7 * t
        cx = cx0 + sway + lean * t ** 1.6
        tip = cx
        for x in range(int(cx - half - 1), int(cx + half + 2)):
            d = abs(x + 0.5 - cx) / max(half, 0.6)
            if d > 1:
                continue
            heat = (1 - d) * (1 - t * 0.85) + r.uniform(-0.08, 0.08)
            cv.put(x, base - y, heat_idx(heat))
    for _ in range(tongues):                                 # loose tongues above the tip
        tx = int(tip + math.sin(ph + r.random() * 6) * max(w / 4, 1))
        ty = base - h - r.randint(0, 3)
        for k in range(r.randint(1, 3)):
            cv.put(tx, ty - k, 2 + (k > 0))


def bed(cv, x0, x1, base, f, seed, rows=3):
    """A low glowing strip of burning stuff that the flames stand on (embers in a gutter, on a counter)."""
    r = random.Random(seed * 31 + f)
    for x in range(x0, x1):
        for k in range(rows):
            cv.put(x, base - k, 1 if k == 0 and r.random() < .5 else 2 if k < 2 else 3)
        if r.random() < .3:
            cv.put(x, base - rows, 3)


# ------------------------------------------------------------------------------------------ sprites
def s_lick(f):            # 8 × 12: a tiny tongue for edges, lantern tops, a window corner
    cv = Canvas(); flame(cv, CW / 2, CH - 1, 7, 11, f, 3, tongues=1); return cv


def s_flicker(f):         # 18 × 10: three small tongues in a row, for a sill or a bench seat
    cv = Canvas()
    for i, dx in enumerate((-6, 0, 6)):
        flame(cv, CW / 2 + dx, CH - 1, 6, 6 + (i == 1) * 3, f, 10 + i, tongues=1)
    return cv


def s_column(f):          # 14 × 40: a tall narrow pillar of fire for roof corners, poles, a sign post
    cv = Canvas(); flame(cv, CW / 2, CH - 1, 14, 38, f, 5, tongues=3); return cv


def s_bank(f):            # 46 × 22: a wide ragged wall of fire for a roof, a counter or a shop front
    cv = Canvas()
    bed(cv, 1, CW - 1, CH - 1, f, 7)
    for i, (dx, w, h) in enumerate(((-17, 10, 13), (-9, 12, 19), (0, 14, 21), (9, 12, 16), (17, 10, 12))):
        flame(cv, CW / 2 + dx, CH - 2, w, h, f, 20 + i, tongues=1)
    return cv


def s_bank_s(f):          # 28 × 15: half a bank, for a yatai counter or a bench
    cv = Canvas()
    bed(cv, 10, CW - 10, CH - 1, f, 8, rows=2)
    for i, (dx, w, h) in enumerate(((-9, 9, 10), (0, 11, 13), (8, 9, 9))):
        flame(cv, CW / 2 + dx, CH - 2, w, h, f, 30 + i, tongues=1)
    return cv


def _wind(f, lean):       # 26 × 22: a flame bent by the wind (or licking out of a window and up the wall)
    cv = Canvas()
    flame(cv, CW / 2 - lean * .35, CH - 1, 12, 21, f, 40, lean=lean, tongues=2)
    flame(cv, CW / 2 - lean * .35 + (5 if lean > 0 else -5), CH - 1, 7, 12, f, 41, lean=lean * .6, tongues=0)
    return cv


def s_wind_r(f): return _wind(f, 11)
def s_wind_l(f): return _wind(f, -11)


def s_blaze(f):           # 30 × 44: a big roaring fire for a whole stall or a burning konbini roof
    cv = Canvas()
    bed(cv, 9, CW - 9, CH - 1, f, 9)
    flame(cv, CW / 2 - 8, CH - 2, 14, 26, f, 50, lean=-2, tongues=1)
    flame(cv, CW / 2 + 8, CH - 2, 14, 27, f, 51, lean=2, tongues=1)
    flame(cv, CW / 2, CH - 2, 22, 38, f, 52, tongues=3)
    return cv


def s_embers(f):          # 20 × 40: sparks rising from a fire; loops, put it above any flame
    im = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    r = random.Random(77)
    for _ in range(9):
        x0, p0, drift, big = r.uniform(-8, 8), r.random(), r.uniform(-4, 4), r.random() < .35
        p = (p0 + f / FRAMES) % 1
        x = int(round(CW / 2 + x0 + drift * p + math.sin(p * 9 + x0) * 1.2))
        y = CH - 1 - int(p * 38)
        c = FIRE[1] if p < .3 else FIRE[2] if p < .65 else FIRE[3]
        for dx, dy in ((0, 0), (1, 0)) if big and p < .6 else ((0, 0),):
            if 0 <= x + dx < CW and 0 <= y + dy < CH:
                im.putpixel((x + dx, y + dy), c + (255,))
    return im


def s_plume(f):           # 30 × 40: a dark smoke plume that rolls upward and loops (no movement needed)
    im = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
    puffs = []
    for k in range(4):
        p = (k / 4 + f / (FRAMES * 4)) % 1                  # each puff climbs a quarter of the way per loop
        rad = 4 + p * 9
        puffs.append((p, CW / 2 + math.sin(p * 4 + k) * 3 + p * 4, CH - 1 - rad - p * 22, rad))
    for p, cx, cy, rad in sorted(puffs, key=lambda q: -q[0]):  # oldest (top) first, newest drawn over it
        alpha = int(230 * (1 - p ** 1.6))
        if alpha < 70:
            continue
        for y in range(int(cy - rad), int(cy + rad) + 1):
            for x in range(int(cx - rad), int(cx + rad) + 1):
                if not (0 <= x < CW and 0 <= y < CH):
                    continue
                d = math.hypot(x + .5 - cx, y + .5 - cy)
                if d <= rad:
                    shade = SMOKE[0] if d < rad * .55 and y < cy else SMOKE[1] if d < rad * .85 else SMOKE[2]
                    im.putpixel((x, y), shade + (alpha,))
    return im


SPRITES = [  # name, function, fps, has light
    ('lick', s_lick, 12, True), ('flicker', s_flicker, 12, True), ('column', s_column, 12, True),
    ('bank', s_bank, 12, True), ('bank_small', s_bank_s, 12, True), ('wind_r', s_wind_r, 12, True),
    ('wind_l', s_wind_l, 12, True), ('blaze', s_blaze, 12, True), ('embers', s_embers, 10, False),
    ('plume', s_plume, 8, False),
]


def to_image(x):
    return x.image() if isinstance(x, Canvas) else x


def light(im, f):
    """Soft orange glow round the flame's pixels: a smooth blurred falloff, flickering a little per frame."""
    from PIL import ImageFilter
    big = Image.new('L', (CW + 2 * LP, CH + 2 * LP), 0)
    big.paste(im.getchannel('A'), (LP, LP))
    a = big.filter(ImageFilter.GaussianBlur(6))
    k = 1.9 + 0.25 * math.sin(f / FRAMES * 2 * math.pi * 2)
    a = a.point(lambda v: min(150, int(v * k)))
    out = Image.new('RGBA', a.size, GLOW + (0,))
    out.putalpha(a)
    return out


def bbox_all(frames):
    xs, ys = [], []
    for im in frames:
        b = im.getbbox()
        if b:
            xs += [b[0], b[2]]; ys += [b[1], b[3]]
    return max(xs) - min(xs), CH - min(ys)


def main():
    root = Path(__file__).resolve().parents[2]
    sheet = Image.new('RGBA', (CW * FRAMES, CH * len(SPRITES)), (0, 0, 0, 0))
    glow = Image.new('RGBA', ((CW + 2 * LP) * FRAMES, (CH + 2 * LP) * len(SPRITES)), (0, 0, 0, 0))
    meta = {}
    for row, (name, fn, fps, lit) in enumerate(SPRITES):
        frames = [to_image(fn(f)) for f in range(FRAMES)]
        for f, im in enumerate(frames):
            sheet.alpha_composite(im, (f * CW, row * CH))
            if lit:
                glow.alpha_composite(light(im, f), (f * (CW + 2 * LP), row * (CH + 2 * LP)))
        w, h = bbox_all(frames)
        meta[name] = {'row': row, 'frames': FRAMES, 'fps': fps, 'w': w, 'h': h, 'light': lit}
    out = root / 'assets' / 'sprites' / 'flames.png'
    sheet.save(out)
    glow.save(out.with_name('flames-light.png'))
    out.with_suffix('.json').write_text(json.dumps({'cell': [CW, CH], 'light_pad': LP, 'sprites': meta}, indent=1) + '\n')
    print(out, sheet.size, {k: (v['w'], v['h']) for k, v in meta.items()})


if __name__ == '__main__':
    main()
