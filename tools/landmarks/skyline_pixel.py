#!/usr/bin/env python3
"""Shared helpers for pixel skylines made from a landmark vector master (see SKYLINES.md).

  silhouette(b, H, top_m)  vector master -> black/transparent mask, H px from top_m (metres) to the ground
  Win(mask)                window layer drawn by hand on the pixel grid (every pixel kept 1 px inside the mask)
  save(name, mask, win, b, ppm)  assets/backgrounds/<name>-skyline.png, -windows.png, .json
  window_glow(win)         pixel-art glow around the lit windows (nearest lit pixel's colour, stepped alpha), padded
  glow_only(name)          rebuild just <name>-skyline-windows-light.png (+ json entry) from the current windows layer

The barcode skyline (barcode_pixel.py) predates this module and keeps its own copy of the same steps.
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import landmarks as L  # noqa: E402

OUT = HERE.parents[1] / 'assets' / 'backgrounds'
SS = 8                                    # supersampling for the silhouette

# palette (synthwave): lit tones per hue + one dim tone for unlit glass. No yellow.
CY = ['#5ef2ff', '#9ffaff', '#33c9e8']
PK = ['#ff4fd8', '#ff8be6', '#e0359f']
PU = ['#a66bff', '#c9a2ff', '#7d4ae0']
BL = ['#4f8bff', '#7fb0ff']
DIM = '#22163a'

# window glow (same as barcode_pixel.py): <name>-skyline-windows-light.png, padded GLOW_PAD px on every side, drawn
# over the silhouette and beneath the sharp windows. Each pixel within ~4 px of a lit window takes the colour of the
# NEAREST lit window pixel, alpha stepping down with distance. Not a blur. Unlit (dim) glass does not glow.
GLOW_PAD = 16
GLOW_RINGS = ((1.5, 105), (2.3, 60), (3.2, 30), (4.2, 12))


class Grid:
    """Metres -> pixel grid of the cropped skyline."""

    def __init__(self, xl, top_m, ppm, w, h):
        self.xl, self.top, self.ppm, self.W, self.H = xl, top_m, ppm, w, h

    def x(self, xm):
        return round((xm - self.xl) * self.ppm)

    def y(self, ym):
        return round((self.top - ym) * self.ppm)


def silhouette(b, H, top_m=None):
    """Render b's SVG at SS x, reduce by coverage, threshold alpha at 50 %, crop: top_m = row 0, ground = last row,
    columns cropped to the building. Returns (mask 'L', Grid)."""
    top_m = max(b.ys) if top_m is None else top_m
    x0, x1, top, w, h = b.frame()
    ppm = H / top_m
    svg = b.svg()
    from playwright.sync_api import sync_playwright
    s = ppm * SS / L.S
    tmp = HERE / f'_{b.name}_ss.png'
    with sync_playwright() as p:
        br = p.chromium.launch()
        pg = br.new_page(viewport={'width': math.ceil(w * L.S), 'height': math.ceil(h * L.S)}, device_scale_factor=s)
        pg.set_content(f'<html><body style="margin:0;background:transparent">{svg}</body></html>')
        pg.locator('svg').screenshot(path=str(tmp), omit_background=True)
        br.close()
    big = Image.open(tmp).getchannel('A')
    tmp.unlink()
    oy = round((top - top_m) * ppm * SS)
    big = big.crop((0, oy, big.width - big.width % SS, oy + H * SS))
    small = big.resize((big.width // SS, H), Image.BOX)
    mask = small.point(lambda v: 255 if v >= 128 else 0)
    bx0, _, bx1, _ = mask.getbbox()
    mask = mask.crop((bx0, 0, bx1, H))
    tidy(mask)
    g = Grid(x0 + bx0 / ppm, top_m, ppm, mask.width, H)
    return mask, g


def tidy(mask):
    """Drop isolated pixels and one-pixel nubs on the outline."""
    m = mask.load()
    W, H = mask.size
    for _ in range(2):
        for y in range(H):
            for x in range(W):
                if not m[x, y]:
                    continue
                n4 = sum(1 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                         if 0 <= x + dx < W and 0 <= y + dy < H and m[x + dx, y + dy])
                if n4 <= 1 and y < H - 1:
                    m[x, y] = 0


def rgba(col):
    c = col.lstrip('#')
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), 255)


class Win:
    def __init__(self, mask, seed=11):
        self.mask = mask
        self.m = mask.load()
        self.W, self.H = mask.size
        self.im = Image.new('RGBA', mask.size, (0, 0, 0, 0))
        self.px = self.im.load()
        self.rnd = random.Random(seed)

    def inside(self, x, y, inset=1):
        for dx in range(-inset, inset + 1):
            for dy in range(-inset, inset + 1):
                xx, yy = x + dx, y + dy
                if not (0 <= xx < self.W and 0 <= yy < self.H) or not self.m[xx, yy]:
                    return False
        return True

    def dot(self, x, y, col):
        if self.inside(x, y):
            self.px[x, y] = rgba(col)

    def rect(self, x, y, w, h, col):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.dot(xx, yy, col)

    def lit(self, p, pal):
        """A lit tone from the palette, or the dim unlit tone."""
        return self.rnd.choice(pal) if self.rnd.random() < p else DIM


def outside(mask, win):
    """Window pixels that are not 1 px inside the silhouette (should be 0)."""
    m, w = mask.load(), win.load()
    W, H = mask.size
    bad = 0
    for y in range(H):
        for x in range(W):
            if w[x, y][3] and not all(0 <= x + dx < W and 0 <= y + dy < H and m[x + dx, y + dy]
                                      for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
                bad += 1
    return bad


def window_glow(win):
    W, Hh = win.width + 2 * GLOW_PAD, win.height + 2 * GLOW_PAD
    src = win.load()
    lit = {}
    for y in range(win.height):
        for x in range(win.width):
            r, g, b, a = src[x, y]
            if a and max(r, g, b) >= 100:                           # unlit (dim) glass does not glow
                lit[x + GLOW_PAD, y + GLOW_PAD] = (r, g, b)
    R = int(GLOW_RINGS[-1][0])
    offs = sorted(((dx, dy) for dx in range(-R, R + 1) for dy in range(-R, R + 1)), key=lambda o: o[0] ** 2 + o[1] ** 2)
    offs = [(dx, dy, math.hypot(dx, dy)) for dx, dy in offs if math.hypot(dx, dy) <= GLOW_RINGS[-1][0]]
    glow = Image.new('RGBA', (W, Hh), (0, 0, 0, 0))
    gp = glow.load()
    for y in range(Hh):
        for x in range(W):
            for dx, dy, d in offs:
                c = lit.get((x + dx, y + dy))
                if c:
                    a = 255 if d == 0 else next(al for lim, al in GLOW_RINGS if d <= lim)
                    gp[x, y] = c + (a,)
                    break
    return glow


def save_window_glow(name, win, meta):
    window_glow(win).save(OUT / f'{name}-skyline-windows-light.png')
    meta['windows']['light'] = {
        'file': f'{name}-skyline-windows-light.png', 'padding': GLOW_PAD,
        'layer': 'over silhouette, beneath sharp windows',
    }
    (OUT / f'{name}-skyline.json').write_text(json.dumps(meta, indent=2) + '\n', encoding='utf-8')


def glow_only(name):
    """Rebuild just the glow from the current windows layer, keeping the existing artwork."""
    win = Image.open(OUT / f'{name}-skyline-windows.png').convert('RGBA')
    meta = json.loads((OUT / f'{name}-skyline.json').read_text(encoding='utf-8'))
    save_window_glow(name, win, meta)
    print('wrote', OUT / f'{name}-skyline-windows-light.png', (win.width + 2 * GLOW_PAD, win.height + 2 * GLOW_PAD))


def save(name, mask, win, b, g):
    sil = Image.new('RGBA', mask.size, (0, 0, 0, 0))
    sil.paste((0, 0, 0, 255), (0, 0) + mask.size, mask)
    OUT.mkdir(parents=True, exist_ok=True)
    sil.save(OUT / f'{name}-skyline.png')
    win.save(OUT / f'{name}-skyline-windows.png')
    meta = {'file': f'{name}-skyline.png', 'w': mask.width, 'h': mask.height,
            'windows': {'file': f'{name}-skyline-windows.png'},
            'source': f'assets/landmarks/hires/{b.name}.svg', 'px_per_m': round(g.ppm, 4)}
    save_window_glow(name, win, meta)
    n = sum(1 for p in win.getdata() if p[3])
    print('wrote', OUT / f'{name}-skyline.png', mask.size, f'+ -windows.png ({n} px, {outside(mask, win)} outside) + -windows-light.png + .json')
    return sil


def sunset(w, h):
    im = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(im)
    stops = [(26, 12, 58), (120, 30, 110), (255, 92, 120), (255, 190, 110)]
    for y in range(h):
        t = y / max(1, h - 1) * (len(stops) - 1)
        i = min(int(t), len(stops) - 2)
        f = t - i
        d.line([(0, y), (w, y)], fill=tuple(round(stops[i][k] * (1 - f) + stops[i + 1][k] * f) for k in range(3)))
    return im
