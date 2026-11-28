#!/usr/bin/env python3
"""Generic filler skylines: black silhouettes (no windows, no glow) to place between and behind the landmark
skylines and fill the gaps. Lower than the landmarks (40-60 px vs 70-104 px), so the landmarks stand out above them.

  assets/backgrounds/filler-skyline-1.png  (+ .json)   40 px tall
  assets/backgrounds/filler-skyline-2.png  (+ .json)   50 px tall
  assets/backgrounds/filler-skyline-3.png  (+ .json)   60 px tall

Generic Oslo city fabric, no recognisable buildings: flat-roofed apartment blocks with rooftop boxes, pitched and
mansard roofs with chimneys, stepped office blocks, a few slab towers with a slanted top and the odd thin mast.
Buildings touch, so each strip is one unbroken silhouette with a straight ground line; the rooflines step down
towards both ends so a strip blends into whatever stands next to it. Pure black #000000 on transparent, no
anti-aliasing, no one-pixel nubs (masts excepted). Seeded, so a rebuild gives the same strips.
Usage: python3 tools/landmarks/filler_pixel.py
"""
import json
import random
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'assets' / 'backgrounds'
STRIPS = ((1, 170, 40, 21), (2, 230, 50, 32), (3, 290, 60, 43))      # n, width, height, seed


class Strip:
    def __init__(self, w, h):
        self.W, self.H = w, h
        self.im = Image.new('L', (w, h), 0)
        self.m = self.im.load()

    def fill(self, x0, x1, top):
        """Fill columns x0..x1-1 from row `top` down to the ground."""
        for x in range(max(0, x0), min(self.W, x1)):
            for y in range(max(0, top), self.H):
                self.m[x, y] = 255

    # building types ---------------------------------------------------------------------------------------
    def flat(self, x, w, h, r):
        top = self.H - h
        self.fill(x, x + w, top)
        if w >= 8 and r.random() < .6:                                   # rooftop box (lift / plant room)
            bw = r.randint(3, max(3, w // 3))
            bx = x + r.randint(1, w - bw - 1)
            self.fill(bx, bx + bw, top - r.randint(2, 3))
        if r.random() < .25:                                             # parapet step at one end
            sw = r.randint(2, 3)
            sx = x if r.random() < .5 else x + w - sw
            self.fill(sx, sx + sw, top - 1)

    def pitched(self, x, w, h, r):
        """Gable roof seen side-on, pixel stairs at 1:1 or 2:1, plus a chimney or two."""
        eave = self.H - h
        self.fill(x, x + w, eave)
        run = r.choice((1, 2))
        for i in range(w // 2 + 1):
            rise = i // run
            self.fill(x + i, x + i + 1, eave - rise)
            self.fill(x + w - 1 - i, x + w - i, eave - rise)
        for _ in range(r.choice((1, 1, 2))):
            cx = x + r.randint(2, max(2, w - 4))
            dist = min(cx - x, x + w - 1 - cx)
            self.fill(cx, cx + 2, eave - dist // run - 3)

    def mansard(self, x, w, h, r):
        """Mansard: steep sides 2 px out per row for 2 rows, flat top, chimneys."""
        eave = self.H - h
        self.fill(x, x + w, eave)
        self.fill(x + 1, x + w - 1, eave - 2)
        self.fill(x + 2, x + w - 2, eave - 4)
        for cx in range(x + 3, x + w - 4, r.randint(5, 8)):
            if r.random() < .7:
                self.fill(cx, cx + 2, eave - 6)

    def stepped(self, x, w, h, r):
        """Office block with one or two setbacks."""
        top = self.H - h
        steps = r.choice((1, 2))
        lo = top + r.randint(4, 8) * steps
        self.fill(x, x + w, lo)
        inset = max(2, w // 5)
        self.fill(x + inset, x + w - inset, lo - (lo - top) // steps)
        if steps == 2:
            self.fill(x + 2 * inset, x + w - 2 * inset, top)

    def slab(self, x, w, h, r):
        """Slim modern slab with a slanted top, rising left or right."""
        top = self.H - h
        drop = r.randint(2, max(2, w // 2))
        left_high = r.random() < .5
        for i in range(w):
            t = i / max(1, w - 1)
            k = round(drop * (t if left_high else 1 - t))
            self.fill(x + i, x + i + 1, top + k)

    def mast(self, x, w, h, r):
        """A thin mast on top of whatever is under column x (the only 1 px wide feature)."""
        cx = x + w // 2
        col = [y for y in range(self.H) if self.m[cx, y]]
        if col:
            top = col[0]
            for y in range(max(0, top - r.randint(4, 7)), top):
                self.m[cx, y] = 255

    def tidy(self):
        """Drop one-pixel nubs (except mast columns, which are at least 4 px tall and have a roof under them)."""
        for _ in range(2):
            for y in range(self.H - 1):
                for x in range(self.W):
                    if not self.m[x, y]:
                        continue
                    left = x > 0 and self.m[x - 1, y]
                    right = x < self.W - 1 and self.m[x + 1, y]
                    up = y > 0 and self.m[x, y - 1]
                    down = self.m[x, y + 1]
                    if not (left or right) and not up and down and not (y + 1 < self.H and self.m[x, y + 2] and
                                                                        not (x > 0 and self.m[x - 1, y + 1])):
                        self.m[x, y] = 0                                 # single pixel sitting on a roof edge


def build(w, h, seed):
    r = random.Random(seed)
    s = Strip(w, h)
    kinds = [s.flat, s.flat, s.flat, s.pitched, s.pitched, s.mansard, s.stepped, s.slab]
    x = 0
    tallest = None
    while x < w:
        bw = r.randint(9, 26)
        if w - (x + bw) < 9:                                             # last building takes the rest
            bw = w - x
        edge = min(x + bw / 2, w - (x + bw / 2)) / (w / 2)                # 0 at the ends, 1 in the middle
        hmax = h * (.55 + .45 * min(1, edge * 2.2))
        bh = r.randint(max(10, round(h * .35)), max(11, round(hmax)))
        kind = r.choice(kinds)
        if kind == s.slab:
            bw = min(bw, 14)
            bh = max(bh, round(h * .8))
        kind(x, bw, min(bh, h), r)
        if r.random() < .12 and kind in (s.flat, s.stepped):
            s.mast(x, bw, bh, r)
        if tallest is None or bh > tallest[1]:
            tallest = (x, bh, bw)
        x += bw
    # make sure one building reaches the full height, so the strip is exactly h tall
    tx, _, tw = tallest
    rows = [y for y in range(h) if any(s.m[xx, y] for xx in range(w))]
    if rows[0] > 0:
        s.stepped(tx, max(tw, 10), h - 4, random.Random(seed + 1))
        s.fill(tx + max(tw, 10) // 3, tx + max(tw, 10) - max(tw, 10) // 3, 0)
    s.tidy()
    return s.im


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for n, w, h, seed in STRIPS:
        mask = build(w, h, seed)
        sil = Image.new('RGBA', mask.size, (0, 0, 0, 0))
        sil.paste((0, 0, 0, 255), (0, 0) + mask.size, mask)
        name = f'filler-skyline-{n}'
        sil.save(OUT / f'{name}.png')
        meta = {'file': f'{name}.png', 'w': w, 'h': h, 'windows': None,
                'parallax': 0.1, 'layer': 'behind landmark skylines',
                'source': 'tools/landmarks/filler_pixel.py (generated, generic buildings, silhouette only)'}
        (OUT / f'{name}.json').write_text(json.dumps(meta, indent=2) + '\n', encoding='utf-8')
        top = min(y for y in range(h) for x in range(w) if mask.getpixel((x, y)))
        print('wrote', OUT / f'{name}.png', (w, h), 'top row', top)


if __name__ == '__main__':
    main()
