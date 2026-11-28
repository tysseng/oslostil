#!/usr/bin/env python3
"""Pixel version of the Barcode skyline for the game backgrounds.

  assets/backgrounds/barcode-skyline.png          silhouette: black on transparent, tallest tower = 100 px
  assets/backgrounds/barcode-skyline-windows.png  lit windows, same size, redrawn by hand on the pixel grid
                                                   (cyan / pink / purple, after inspiration/synthwave/skyline*)
  assets/backgrounds/barcode-skyline.json

The silhouette is the vector master (landmarks.barcode) rendered 8x and reduced by coverage; the windows are a
reinterpretation per building (not scaled-down vector windows), front facades only, one style per building.
Usage: python3 tools/landmarks/barcode_pixel.py
Glow only, preserving existing artwork: python3 tools/landmarks/barcode_pixel.py --glow-only
The window glow is barcode-skyline-windows-light.png, padded 16 px on each side;
draw it over the silhouette, then draw the crisp window layer.
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import landmarks as L  # noqa: E402

OUT = HERE.parents[1] / 'assets' / 'backgrounds'
H = 100                                   # px from the top of the tallest tower to the ground line
SS = 8                                    # supersampling for the silhouette

# palette (synthwave): lit tones per hue + one dim tone for unlit glass
CY = ['#5ef2ff', '#9ffaff', '#33c9e8']
PK = ['#ff4fd8', '#ff8be6', '#e0359f']
PU = ['#a66bff', '#c9a2ff', '#7d4ae0']
BL = ['#4f8bff', '#7fb0ff']
DIM = '#22163a'
GLOW_PAD = 16


# glow rings around each lit window: distance (px) -> alpha. The glow takes the colour of the NEAREST lit
# window pixel, so it follows each window's outline and colour instead of blurring neighbours into each other.
GLOW_RINGS = ((1.5, 105), (2.3, 60), (3.2, 30), (4.2, 12))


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


def save_window_glow(win, meta):
    window_glow(win).save(OUT / 'barcode-skyline-windows-light.png')
    meta['windows']['light'] = {
        'file': 'barcode-skyline-windows-light.png', 'padding': GLOW_PAD,
        'layer': 'over silhouette, beneath sharp windows',
    }
    (OUT / 'barcode-skyline.json').write_text(json.dumps(meta, indent=2) + '\n', encoding='utf-8')


def silhouette():
    b = L.barcode()
    x0, x1, top, w, h = b.frame()
    ppm = H / max(b.ys)                                              # px per metre
    svg = b.svg()
    from playwright.sync_api import sync_playwright
    s = ppm * SS / L.S                                               # device scale on the 10 px/m SVG
    with sync_playwright() as p:
        br = p.chromium.launch()
        pg = br.new_page(viewport={'width': math.ceil(w * L.S), 'height': math.ceil(h * L.S)}, device_scale_factor=s)
        pg.set_content(f'<html><body style="margin:0;background:transparent">{svg}</body></html>')
        tmp = HERE / '_barcode_ss.png'
        pg.locator('svg').screenshot(path=str(tmp), omit_background=True)
        br.close()
    big = Image.open(tmp).getchannel('A')
    tmp.unlink()
    # crop so the tallest top is row 0 and the ground is the last row, then reduce by coverage
    oy = round((top - max(b.ys)) * ppm * SS)                         # rows of padding above the top
    ox = round((0 - x0) * ppm * SS)                                  # columns left of x = 0
    Wpx = math.ceil((max(b.xs) - 0) * ppm)
    big = big.crop((ox, oy, ox + Wpx * SS, oy + H * SS))
    small = big.resize((Wpx, H), Image.BOX)
    mask = small.point(lambda v: 255 if v >= 128 else 0)
    # tidy: drop isolated pixels and one-pixel nubs on the outline
    m = mask.load()
    for _ in range(2):
        for y in range(H):
            for x in range(Wpx):
                if not m[x, y]:
                    continue
                n4 = sum(1 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                         if 0 <= x + dx < Wpx and 0 <= y + dy < H and m[x + dx, y + dy])
                if n4 <= 1 and y < H - 1:
                    m[x, y] = 0
    return mask, ppm


class Win:
    def __init__(self, mask):
        self.mask = mask
        self.m = mask.load()
        self.W, self.H = mask.size
        self.im = Image.new('RGBA', mask.size, (0, 0, 0, 0))
        self.px = self.im.load()
        self.rnd = random.Random(11)

    def inside(self, x, y, inset=1):
        for dx in range(-inset, inset + 1):
            for dy in range(-inset, inset + 1):
                xx, yy = x + dx, y + dy
                if not (0 <= xx < self.W and 0 <= yy < self.H) or not self.m[xx, yy]:
                    return False
        return True

    def dot(self, x, y, col):
        if self.inside(x, y):
            c = col.lstrip('#')
            self.px[x, y] = (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), 255)

    def rect(self, x, y, w, h, col):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.dot(xx, yy, col)

    def lit(self, p, pal):
        """A lit tone from the palette, or the dim unlit tone."""
        return self.rnd.choice(pal) if self.rnd.random() < p else DIM


# photo px (barcode3.JPG) -> pixel grid: 1 px = 3.4 photo px, x = 15 and y = 18 (top of the tallest tower) at 0
X = lambda x: round((x - 15) / 3.4)
Y = lambda y: round((y - 18) / 3.4)


def windows(mask):
    w = Win(mask)
    r = w.rnd

    # 1 glass office: horizontal ribbons, lit in runs
    for y in range(Y(124) + 1, Y(345), 4):
        x = X(15) + 1
        on = r.random() < .6
        while x < X(80):
            run = r.randint(3, 8)
            col = r.choice(CY) if on else DIM
            for xx in range(x, min(x + run, X(80))):
                w.dot(xx, y, col)
                w.dot(xx, y + 1, col)
            x += run
            on = not on if r.random() < .7 else on

    # 2 white block + box + core: narrow upright windows, 1 x 2
    for yy in (Y(76), Y(94), Y(111)):
        for xx in range(X(193), X(260), 3):
            w.rect(xx, yy, 1, 2, w.lit(.55, PK))
    for yy in range(Y(135), Y(190), 4):
        for xx in range(X(211), X(250), 3):
            w.rect(xx, yy, 1, 2, w.lit(.35, PU))
    for yy in range(Y(199), Y(318), 5):
        for i, xx in enumerate(range(X(137), X(240), 3)):
            w.rect(xx + (yy // 5 + i) % 2 * 0, yy, 1, 2, w.lit(.5, PK))
    w.rect(X(176) + 1, Y(324), X(226) - X(176) - 1, 3, PK[1])

    # 3 dark balcony tower: grid of 2 x 2 panes, pitch 3 x 4; behind building 2's box only below it
    for yy in range(Y(33), Y(340), 4):
        for xx in range(X(258), X(344), 3):
            if xx <= X(263) + 1 and yy <= Y(130):
                continue
            w.rect(xx, yy, 2, 2, w.lit(.45, CY + BL))
    for yy in range(Y(176), Y(350), 3):                          # low annex: 2-px strips
        w.rect(X(374), yy, 3, 1, w.lit(.4, BL))
        w.rect(X(386), yy, 3, 1, w.lit(.4, BL))

    # 4 Deloitte: pixel triangles on a 5 x 5 grid, four orientations, 1 px of white frame between
    x0, x1, y0, y1 = X(399), X(478), Y(122), Y(320)
    tri = {0: lambda i, j, n: j <= i, 1: lambda i, j, n: j <= n - 1 - i,
           2: lambda i, j, n: j >= i, 3: lambda i, j, n: j >= n - 1 - i}
    yy = y0
    while yy + 3 <= y1:
        xx = x0 + (r.randint(0, 1))
        while xx + 3 <= x1:
            if r.random() < .9:
                o, n = r.randint(0, 3), r.choice((4, 4, 5))
                col = r.choice(PK + PK + CY[:2]) if r.random() < .9 else DIM
                for j in range(n):
                    for i in range(n):
                        if tri[o](i, j, n) and xx + i < x1 and yy + j < y1:
                            w.dot(xx + i, yy + j, col)
            xx += 5 + (1 if n == 5 else 0)
        yy += 5
    for xx in range(X(397) + 1, X(499) - 1, 3):                  # glazed base
        w.rect(xx, Y(324) + 1, 2, Y(356) - Y(324) - 1, w.lit(.7, PK))
    for yy in range(Y(90), Y(118), 3):                            # glazed top floors of the rear volume
        for xx in range(X(450), X(493), 2):
            w.dot(xx, yy, w.lit(.5, CY))

    # 5 dark tower: the «barcode» of random 1-px strips, rows every 3 px
    for yy in range(Y(24), Y(294), 3):
        xx = X(607) + 1 + r.randint(0, 2)
        while xx < X(710):
            run = r.randint(2, 9)
            if r.random() < .68:
                col = r.choice(CY + CY + PK[:1] + BL)
                for k in range(run):
                    if xx + k < X(710):
                        w.dot(xx + k, yy, col)
            xx += run + r.randint(1, 3)
    for xx in range(X(608), X(709), 3):                           # lobby
        w.rect(xx, Y(300) + 1, 2, Y(356) - Y(300) - 1, w.lit(.75, CY))

    # 6 slim grey tower: framed windows offset left / right, as in the vector
    rows6 = [(101, 763, 790), (117, 775, 790), (133, 763, 790), (150, 763, 790), (166, 763, 790), (182, 777, 805),
             (199, 790, 805), (216, 763, 790), (232, 763, 782), (248, 777, 805), (264, 763, 790), (281, 763, 790),
             (296, 780, 805)]
    for y, a, b_ in rows6:
        col = w.lit(.75, PU)
        w.rect(X(a) + (1 if a == 763 else 0), Y(y) + 1, max(2, X(b_) - X(a) - (1 if a == 763 else 0)), 2, col)
    w.rect(X(763) + 1, Y(314) + 1, X(804) - X(763) - 1, Y(356) - Y(314) - 1, PU[1])

    # 7 blue glass tower: full-width glazed storeys with a dark band between, lit floor by floor
    yy = Y(117)
    while yy + 3 < Y(328):
        col = r.choice(CY) if r.random() < .7 else DIM
        for xx in range(X(869) + 1, X(918)):
            if (xx - X(869)) % 4 != 0:
                w.rect(xx, yy + 1, 1, 4, col)
        yy += 6

    # 8 beige stepped tower: paired windows, white bar bands as vertical stripes, glass entrance
    for y0 in range(158, 345, 20):
        for xa in (1047, 1078, 1110, 1142, 1173):
            if (xa >= 1108 and y0 >= 298) or (xa == 1173 and y0 >= 278):
                continue
            col = w.lit(.6, PK)
            w.rect(X(xa), Y(y0) + 1, 1, 2, col)
            w.rect(X(xa) + 2, Y(y0) + 1, 1, 2, col)
    for xa, ya, xb, yb in ((1015, 52, 1058, 66), (1028, 115, 1160, 152), (1123, 45, 1141, 115)):
        for xx in range(X(xa) + 1, X(xb), 2):
            w.rect(xx, Y(ya) + 1, 1, Y(yb) - Y(ya) - 1, w.lit(.8, CY))
    for (xa, ya) in ((1068, 66), (1068, 86), (1100, 66), (1100, 86), (1048, 102), (1078, 102), (1110, 102), (1146, 72)):
        w.rect(X(xa), Y(ya) + 1, 2, 2, w.lit(.6, PK))
    w.rect(X(1032), Y(72), 4, 4, w.lit(1, PU))
    for xx in range(X(1108) + 1, X(1200) - 1, 2):
        w.rect(xx, Y(300) + 1, 1, Y(356) - Y(300) - 1, PK[1] if xx % 4 else PK[0])

    # 9 terraced tower: terrace rows as wide as the white block, lit in full; white block «pixel» windows
    for i, e in enumerate((1363, 1370, 1377, 1383)):
        ty = 126.5 + 15.5 * i
        xr, xl = X(e), X(e - 120)
        col = (PU[1], PK[1], PU[0], PK[0])[i]
        for xx in range(xl, xr):
            if (xx - xl) % 3 != 2:
                w.rect(xx, Y(ty + 4), 1, 2, col)
    for rr in range(8):
        for c in range(8):
            xa = 1276 + c * 15.2
            ya = 200 + rr * 20
            small = r.random() < (.12 + .05 * rr if c > 2 else .1)
            col = w.lit(.6, CY + PU[:1])
            if small:
                w.dot(X(xa) + 1, Y(ya) + 1, col)
            else:
                w.rect(X(xa), Y(ya) + 1, 2, 2, col)
    return w.im


def main():
    if '--glow-only' in sys.argv:
        win = Image.open(OUT / 'barcode-skyline-windows.png').convert('RGBA')
        meta = json.loads((OUT / 'barcode-skyline.json').read_text(encoding='utf-8'))
        save_window_glow(win, meta)
        return
    mask, ppm = silhouette()
    sil = Image.new('RGBA', mask.size, (0, 0, 0, 0))
    sil.paste((0, 0, 0, 255), (0, 0) + mask.size, mask)
    win = windows(mask)
    OUT.mkdir(parents=True, exist_ok=True)
    sil.save(OUT / 'barcode-skyline.png')
    win.save(OUT / 'barcode-skyline-windows.png')
    meta = {'file': 'barcode-skyline.png', 'w': mask.width, 'h': mask.height,
            'windows': {'file': 'barcode-skyline-windows.png'},
            'source': 'assets/landmarks/hires/barcode.svg', 'px_per_m': round(ppm, 4)}
    (OUT / 'barcode-skyline.json').write_text(json.dumps(meta, indent=2) + '\n', encoding='utf-8')
    save_window_glow(win, meta)
    print('wrote', OUT / 'barcode-skyline.png', mask.size, '+ -windows.png + .json')


if __name__ == '__main__':
    main()
