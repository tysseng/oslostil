#!/usr/bin/env python3
"""Neon Oslo: the Trafikanten tower (Joakim's photos, 1 Dec) in the approved neon style.

Front elevation, drawn on the pixel grid at native size. Silhouette from the photos, bottom to top:
  - the low base building (second photo): near-black block with cyan edges, two blank sign bands
    (no real logos) and tall windows with lit horizontal bars, cyan toward the bottom;
  - the lattice shaft: pale cyan corner/middle posts, diagonal bracing, and the horizontal rungs.
    The lower part has lit PINK rungs (red in the photo) in groups, with a pale rung between groups;
    the top part has the same rungs unlit, drawn black;
  - a collar with the thin rods sticking out sideways;
  - the clock box with a neon frame and side wings: the clock on the top LEFT panel, a dark panel
    on the right (the real one carries a railway logo, left out);
  - the lattice mast with guy wires on top.

Twice the height of the neon lamp post (64 px sprite, about 61 px visible): 124 px.
Files (default assets/sprites/, or the folder given as the first argument):
  neon-trafikanten.png         W × H sprite, base on the bottom row, bottom-centred
  neon-trafikanten-light.png   glow behind it, padded 16 px: draw at (x − 16, y − 16)
  neon-trafikanten-front.png   pink light over the lit rungs and the clock, same padding:
                               draw AFTER the sprite at (x − 16, y − 16) with `screen`
  neon-trafikanten.json        {file, w, h, top, pad, light, front, clock}
`top` 0: scenery, not standable (far taller than a double jump).
Usage: python3 tools/sprites/neon_trafikanten.py [out_dir]
"""
import json
import math
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


INK = rgb('#0b0814')            # near-black surface
INK2 = rgb('#160e26')           # lit facet
INK3 = rgb('#1f1434')
BLK = rgb('#05030a')            # the unlit rungs: black
PINK, PINK_M, PINK_D, PINK_DD = rgb('#ff2bd6'), rgb('#d01aa8'), rgb('#8a0c6a'), rgb('#4a0838')
CYAN, CYAN_M, CYAN_D, CYAN_DD = rgb('#2bf0ff'), rgb('#18b4cc'), rgb('#0a5a68'), rgb('#06303a')
PALE, PALE_M = rgb('#c8fbff'), rgb('#7fd8e6')      # the white neon posts, cyan-tinted
PURP, PURP_M = rgb('#3a1a5a'), rgb('#5a2a86')

W, H = 48, 124
OX = 4                          # layout drawn 4 px in from the left (widened box, 1 Dec)
PAD = 16

# vertical layout (y = top row of each part)
MAST_T = 0
BOX_T, BOX_B = 22, 38           # clock box
COLLAR = 39
SHAFT_T, SHAFT_B = 41, 99       # lattice
BASE_T, BASE_B = 100, H - 1     # base building


class Px:
    def __init__(self):
        self.p = {}

    def set(self, x, y, c):
        x += OX
        if 0 <= x < W and 0 <= y < H:
            self.p[(x, y)] = c

    def get(self, x, y):
        return self.p.get((x + OX, y))

    def span(self, y, xa, xb, c):
        for x in range(xa, xb + 1):
            self.set(x, y, c)

    def vspan(self, x, ya, yb, c):
        for y in range(ya, yb + 1):
            self.set(x, y, c)

    def rect(self, xa, ya, xb, yb, c):
        for y in range(ya, yb + 1):
            self.span(y, xa, xb, c)

    def line(self, x0, y0, x1, y1, c, only=None):
        n = max(abs(x1 - x0), abs(y1 - y0)) or 1
        for i in range(n + 1):
            x, y = round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)
            if only is None or self.get(x, y) in only:
                self.set(x, y, c)

    def image(self):
        im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        for (x, y), c in self.p.items():
            im.putpixel((x, y), c + (255,))
        return im


def draw():
    px = Px()
    # ---------------------------------------------------------------- base building (cyan, bottom)
    bxa, bxb = 7, 32                                       # 26 wide, a little wider than the shaft
    px.rect(bxa, BASE_T, bxb, BASE_B, INK)
    px.rect(bxa + 1, BASE_T + 1, bxa + 3, BASE_B, INK2)    # lit left pier
    px.vspan(bxa, BASE_T, BASE_B, CYAN_M)
    px.vspan(bxb, BASE_T, BASE_B, CYAN_D)
    px.span(BASE_T, bxa - 1, bxb + 1, CYAN)                # cornice where the shaft stands
    px.span(BASE_T + 1, bxa, bxb, CYAN_D)
    # two sign bands (the real ones read «Ruter#»: left blank, a faint pink strip instead)
    for sx in (bxa + 2, bxa + 14):
        px.rect(sx, BASE_T + 3, sx + 9, BASE_T + 5, INK3)
        px.span(BASE_T + 4, sx + 1, sx + 8, PINK_DD)
        px.span(BASE_T + 4, sx + 2, sx + 6, PINK_D)
    # two tall windows with lit horizontal bars (the second photo)
    for wx in (bxa + 3, bxa + 15):
        wa, wb = BASE_T + 8, BASE_T + 18
        px.rect(wx, wa, wx + 7, wb, CYAN_DD)
        px.vspan(wx - 1, wa, wb, CYAN_D)
        px.vspan(wx + 8, wa, wb, CYAN_D)
        px.span(wa - 1, wx - 1, wx + 8, CYAN_M)
        for y in range(wa + 1, wb, 2):
            px.span(y, wx + 1, wx + 6, CYAN_M if y < wb - 2 else CYAN)
            px.set(wx + 3, y, PALE_M)
        px.span(wb + 1, wx - 1, wx + 8, CYAN_D)
    # pier between the windows and the lit entrance strip at street level
    px.span(BASE_B - 2, bxa + 1, bxb - 1, CYAN_DD)
    px.span(BASE_B - 1, bxa + 1, bxb - 1, INK2)
    px.rect(bxa + 11, BASE_B - 3, bxa + 13, BASE_B - 1, CYAN_M)
    px.span(BASE_B, bxa, bxb, CYAN)                        # ground line

    # ---------------------------------------------------------------- lattice shaft
    sxa, sxb = 9, 30                                       # 22 wide
    mid = (sxa + sxb) // 2                                 # middle post (two pixels: 19, 20)
    px.rect(sxa, SHAFT_T, sxb, SHAFT_B, INK)
    # diagonal bracing, one X per bay of 8 rows in each half
    for y0 in range(SHAFT_T, SHAFT_B, 8):
        y1 = min(y0 + 8, SHAFT_B)
        for xa, xb in ((sxa + 1, mid - 1), (mid + 2, sxb - 1)):
            px.line(xa, y0, xb, y1, PURP, only=(INK,))
            px.line(xb, y0, xa, y1, PURP, only=(INK,))
    # the frosted core behind (dim, brighter toward the top like the photo)
    for y in range(SHAFT_T + 2, SHAFT_B):
        if (y - SHAFT_T) % 8 == 4:
            px.set(mid - 4, y, PURP_M)
            px.set(mid + 5, y, PURP_M)
    # rungs: every 3 rows. Top part unlit (black), lower part lit pink in groups of 4, pale between.
    lit_from = SHAFT_T + 21                                # where the pink starts
    rows = list(range(SHAFT_T + 2, SHAFT_B - 1, 3))
    k = 0
    for y in rows:
        if y < lit_from:
            px.span(y, sxa - 2, sxb + 2, BLK)
            continue
        if k % 5 == 0:                                     # pale rung between the pink groups
            px.span(y, sxa - 2, sxb + 2, PALE_M)
        else:
            px.span(y, sxa - 2, sxb + 2, PINK)
            px.set(sxa - 2, y, PINK_M)                     # tube ends stick out, a shade darker
            px.set(sxb + 2, y, PINK_M)
            px.span(y + 1, sxa + 1, sxb - 1, PINK_DD)      # the tube's soft underside
        k += 1
    # posts on top of the rungs: outer corners and the middle pair (pale cyan, the white neon)
    for x, c in ((sxa, PALE), (sxa + 1, PALE_M), (sxb, PALE_M), (sxb - 1, CYAN_D),
                 (mid, PALE), (mid + 1, PALE_M)):
        px.vspan(x, SHAFT_T, SHAFT_B, c)
    px.span(SHAFT_B, sxa, sxb, CYAN_M)                     # foot ring

    # ---------------------------------------------------------------- collar + rods
    px.span(COLLAR, -2 + 3, 41 - 3, PALE_M)               # as wide as the clock box (its cxa..cxb)
    px.span(COLLAR + 1, sxa - 1, sxb + 1, INK3)
    px.set(sxa - 1, COLLAR + 1, PALE_M)
    px.set(sxb + 1, COLLAR + 1, CYAN_D)
    for sgn, x0 in ((-1, sxa - 3), (1, sxb + 3)):           # the thin rods out to the sides
        for i in range(6):
            px.set(x0 + sgn * i, COLLAR + 1 + i // 3, PURP_M if i < 4 else PURP)
    px.set(sxa - 6, COLLAR + 3, PINK_D)                    # a little camera on the left rod
    px.set(sxa - 6, COLLAR + 4, PINK_DD)

    # ---------------------------------------------------------------- clock box
    oxa, oxb = -2, 41                                      # with the side wings (wider, Joakim 1 Dec)
    wing = 3
    cxa, cxb = oxa + wing, oxb - wing                      # the main box: 26 wide
    # wings (darker, set back)
    for xa, xb in ((oxa, cxa - 1), (cxb + 1, oxb)):
        px.rect(xa, BOX_T + 2, xb, BOX_B - 1, INK)
        px.span(BOX_T + 2, xa, xb, CYAN_M)
        px.span(BOX_B - 1, xa, xb, CYAN_D)
    px.vspan(oxa, BOX_T + 2, BOX_B - 1, CYAN)
    px.vspan(oxb, BOX_T + 2, BOX_B - 1, CYAN_M)
    for y in range(BOX_T + 4, BOX_B - 2, 2):              # louvres on the wings
        px.span(y, oxa + 1, cxa - 1, INK3)
        px.span(y, cxb + 1, oxb - 1, INK3)
    # box face + neon frame
    px.rect(cxa, BOX_T, cxb, BOX_B, INK)
    px.span(BOX_T, cxa, cxb, PALE)
    px.span(BOX_B, cxa, cxb, PALE_M)
    px.vspan(cxa, BOX_T, BOX_B, PALE)
    px.vspan(cxb, BOX_T, BOX_B, PALE_M)
    split = (cxa + cxb) // 2 + 1                           # the corner between the two panels
    px.vspan(split, BOX_T, BOX_B, PALE_M)
    # left panel: the clock
    ccx, ccy = (cxa + split) / 2 + .5, (BOX_T + BOX_B + 1) / 2 + .5  # one px less below the clock
    r = 6.1
    for y in range(BOX_T + 1, BOX_B):
        for x in range(cxa + 1, split):
            d = math.hypot(x + .5 - ccx, y + .5 - ccy)
            if r - 1.05 <= d <= r:
                ang = math.atan2(y + .5 - ccy, x + .5 - ccx)
                tick = (round(ang / (math.pi / 6)) * (math.pi / 6) - ang)
                px.set(x, y, PINK if abs(tick) < .2 else PINK_M)
            elif d < r - 1.05:
                px.set(x, y, INK2 if d < r - 2 else INK3)
    for a in range(12):                                    # hour dots just inside the ring
        if a % 3:
            continue
        ang = a * math.pi / 6
        x, y = ccx + (r - 2.2) * math.cos(ang), ccy + (r - 2.2) * math.sin(ang)
        px.set(math.floor(x), math.floor(y), PINK_D)
    hx, hy = math.floor(ccx), math.floor(ccy)
    px.set(hx, hy, PALE)
    px.line(hx, hy, hx + 3, hy - 2, PINK)                  # hour hand towards two
    px.line(hx, hy, hx - 1, hy - 4, PINK)                  # minute hand towards eleven
    px.set(hx, hy, PALE)
    # right panel: dark (no logo), a pink double line as a quiet accent
    px.rect(split + 1, BOX_T + 1, cxb - 1, BOX_B - 1, INK)
    px.rect(split + 1, BOX_T + 1, split + 2, BOX_B - 1, INK2)
    for y in (BOX_T + 8, BOX_T + 10):
        px.span(y, split + 3, cxb - 3, PINK_D)
    px.span(BOX_T + 9, split + 3, cxb - 3, PINK_DD)
    # no frame line along the box bottom: the collar line below it runs the full width instead
    px.span(BOX_B, cxa + 1, cxb - 1, INK)

    # ---------------------------------------------------------------- mast (pink, top)
    m_top = MAST_T + 3
    def mx(y):                                             # tapers from 12 wide to 8 wide
        t = (y - m_top) / (BOX_T - 1 - m_top)
        return round(16 - 2 * t), round(23 + 2 * t)
    for y in range(m_top, BOX_T):
        a, b = mx(y)
        px.set(a, y, PINK_M)
        px.set(b, y, PINK_D)
    px.span(m_top, *mx(m_top), PINK)
    for y0 in range(m_top, BOX_T - 1, 6):                  # cross-braced bays
        y1 = min(y0 + 6, BOX_T - 1)
        (a0, b0), (a1, b1) = mx(y0), mx(y1)
        px.line(a0 + 1, y0 + 1, b1 - 1, y1 - 1, PURP_M, only=(None,))
        px.line(b0 - 1, y0 + 1, a1 + 1, y1 - 1, PURP_M, only=(None,))
        px.span(y1, a1, b1, PINK_D)
    a, b = mx(m_top)
    px.vspan(a, MAST_T, m_top, PINK)                       # the two post tips
    px.vspan(b, MAST_T + 1, m_top, PINK_M)
    mxa, mxb = a, b
    # guy wires from the mast top out to the box corners
    px.line(mxa, m_top + 1, cxa + 1, BOX_T - 1, PURP_M, only=(None,))
    px.line(mxb, m_top + 1, cxb - 1, BOX_T - 1, PURP_M, only=(None,))
    return px, (ccx + OX, ccy)


def glow(img, clock):
    """pink round the rungs, mast and clock, pale cyan round the posts and frame, cyan below"""
    big = Image.new('RGBA', (W + 2 * PAD, H + 2 * PAD), (0, 0, 0, 0))
    src = Image.new('RGBA', big.size, (0, 0, 0, 0))
    bright = (PINK, PINK_M, CYAN, CYAN_M, PALE, PALE_M)
    for y in range(H):
        for x in range(W):
            r, g, b, a = img.getpixel((x, y))
            if a and (r, g, b) in bright:
                c = (r, g, b)
                if c in (PALE, PALE_M):
                    c = CYAN_M                             # keep the halo coloured, not white
                src.putpixel((x + PAD, y + PAD), c + (255,))
    halo = src.filter(ImageFilter.GaussianBlur(3.5))
    halo2 = src.filter(ImageFilter.GaussianBlur(8))
    cx, cy = clock[0] + PAD, clock[1] + PAD
    clk = Image.new('RGBA', big.size, (0, 0, 0, 0))
    for y in range(big.height):
        for x in range(big.width):
            v = max(0.0, 1 - math.hypot(x + .5 - cx, y + .5 - cy) / 13) ** 1.6
            if v > 0:
                clk.putpixel((x, y), PINK + (round(v * 150),))
    for im in (halo2, halo, clk):
        big = Image.alpha_composite(big, im)
    big.putalpha(big.getchannel('A').point(lambda v: min(255, int(v * 1.6))))
    return big


def front_light(img, clock):
    """the light in FRONT of the sprite: a soft pink haze over the lit rungs and the clock
    (the back glow is hidden behind the opaque shaft). Padded like the glow; draw with `screen`."""
    mask = Image.new('L', (W + 2 * PAD, H + 2 * PAD), 0)    # blur a mask, not RGBA (no dark fringes)
    for y in range(H):
        for x in range(W):
            r, g, b, a = img.getpixel((x, y))
            if not a or (r, g, b) not in (PINK, PINK_M):
                continue
            in_clock = math.hypot(x + .5 - clock[0], y + .5 - clock[1]) < 8
            if in_clock or y >= SHAFT_T:
                mask.putpixel((x + PAD, y + PAD), 255)
    soft = mask.filter(ImageFilter.GaussianBlur(1.6)).point(lambda v: min(255, int(v * 1.6)))
    wide = mask.filter(ImageFilter.GaussianBlur(5)).point(lambda v: min(255, int(v * 3.0)))
    far = mask.filter(ImageFilter.GaussianBlur(10)).point(lambda v: min(150, int(v * 5.0)))  # reaches well outside the tower
    wide = ImageChops.lighter(wide, far)
    alpha = ImageChops.lighter(soft, wide).point(lambda v: min(200, v))
    out = Image.new('RGBA', mask.size, PINK + (0,))
    out.putalpha(alpha)
    return out


def build(root):
    root.mkdir(parents=True, exist_ok=True)
    px, clock = draw()
    img = px.image()
    img.save(root / 'neon-trafikanten.png')
    glow(img, clock).save(root / 'neon-trafikanten-light.png')
    front_light(img, clock).save(root / 'neon-trafikanten-front.png')
    meta = {'file': 'neon-trafikanten.png', 'w': W, 'h': H, 'top': 0, 'pad': PAD,
            'light': 'neon-trafikanten-light.png',
            'front': {'file': 'neon-trafikanten-front.png', 'blend': 'screen'}, 'clock': [clock[0], clock[1]]}
    (root / 'neon-trafikanten.json').write_text(json.dumps(meta, indent=1) + '\n')
    print('neon trafikanten', W, '×', H, '→', root)


if __name__ == '__main__':
    import sys
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / 'assets' / 'sprites')
