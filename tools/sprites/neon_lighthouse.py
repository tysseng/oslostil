#!/usr/bin/env python3
"""Neon Oslo: the Dyna lighthouse (Joakim's photo, 1 Dec) in the approved neon style.

Near-black opaque surfaces, bright pink linework with darker pink shades, cyan towards the bottom
(the stone caisson and the water line), a cyan lantern and beam. Silhouette from the photo: stone
caisson with two fender tyres, tapering octagonal tower (three faces seen) with the band (here a
pink band), a gable window, a small door hood, the gallery with its railing, the glazed lantern (cyan light)
and the pointed roof with small gables, finial and vane.

Girl scale like the other props: 84 px tall, a little taller than the tram shelter (68).
Files (assets/sprites/):
  neon-lighthouse.png         36 × 84 sprite, base on the bottom row
  neon-lighthouse-light.png   the glow behind it, padded 16 px (68 × 116): draw at (x − 16, y − 16)
  neon-lighthouse-beam.png    the rotating lamp beam, 8 frames in a row, each BEAM_W × BEAM_H,
                              lamp centre at the cell centre; draw with `screen` in front, centred
                              on `lamp` (sprite coords)
  neon-lighthouse.json        {w, h, top, pad, lamp, beam: {w, h, frames, fps}}
`top` 0: scenery, not standable (it is taller than a double jump anyway).
Usage: python3 tools/sprites/neon_lighthouse.py
"""
import json
import math
from pathlib import Path
from PIL import Image, ImageFilter


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


INK = rgb('#0b0814')            # near-black surface
INK2 = rgb('#160e26')           # lit facet
INK3 = rgb('#1f1434')
PINK, PINK_M, PINK_D, PINK_DD = rgb('#ff2bd6'), rgb('#d01aa8'), rgb('#8a0c6a'), rgb('#4a0838')
CYAN, CYAN_M, CYAN_D, CYAN_DD = rgb('#2bf0ff'), rgb('#18b4cc'), rgb('#0a5a68'), rgb('#06303a')
LAMP_C, LAMP_W = rgb('#5af4ff'), rgb('#e4feff')      # the lantern: cyan light (Joakim, 1 Dec)
PURP = rgb('#3a1a5a')

W, H = 36, 84
CX = W / 2                      # centre line (between px 17 and 18)
PAD = 16
BEAM_W, BEAM_H, BEAM_FR = 240, 40, 8


class Px:
    def __init__(self):
        self.p = {}

    def set(self, x, y, c):
        if 0 <= x < W and 0 <= y < H:
            self.p[(x, y)] = c

    def get(self, x, y):
        return self.p.get((x, y))

    def span(self, y, xa, xb, c):
        for x in range(xa, xb + 1):
            self.set(x, y, c)

    def image(self):
        im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        for (x, y), c in self.p.items():
            im.putpixel((x, y), c + (255,))
        return im


def half_at(y, y0, y1, w0, w1):
    t = (y - y0) / ((y1 - y0) or 1)
    return (w0 + (w1 - w0) * t) / 2


def draw():
    px = Px()
    base_top, ground = H - 12, H - 1
    # ---------------------------------------------------------------- caisson (cyan)
    for y in range(base_top, ground + 1):
        hw = half_at(y, base_top, ground, 28, 31)
        xa, xb = round(CX - hw), round(CX + hw) - 1
        for x in range(xa, xb + 1):
            px.set(x, y, INK2 if x < CX - 4 else INK)
        px.set(xa, y, CYAN_M)
        px.set(xb, y, CYAN_D)
    for x in range(round(CX - 14), round(CX + 14)):
        px.set(x, base_top, CYAN)                                    # top ledge
    for y in (base_top + 4, base_top + 8):                           # block courses
        hw = half_at(y, base_top, ground, 28, 31)
        for x in range(round(CX - hw) + 1, round(CX + hw) - 1):
            px.set(x, y, CYAN_DD)
    for y, off in ((base_top + 1, 0), (base_top + 5, 3), (base_top + 9, 0)):
        for x in range(round(CX - 13) + off, round(CX + 13), 6):
            for k in range(3):
                px.set(x, y + k, CYAN_DD)
    for x in range(round(CX - 15), round(CX + 16)):                  # water line
        px.set(x, ground, CYAN if x % 4 else CYAN_M)
    for tx, ty in ((CX + 5.5, base_top + 7.5), (CX + 11, base_top + 7.5)):   # fender tyres
        for y in range(H):
            for x in range(W):
                d = math.hypot(x + .5 - tx, y + .5 - ty)
                if d <= 3.2:
                    px.set(x, y, CYAN_M if d > 2.3 and (x + .5 - tx) + (y + .5 - ty) < 0 else (CYAN_D if d > 2.3 else INK))
                if d <= 1.0:
                    px.set(x, y, CYAN_DD)
    # ---------------------------------------------------------------- tower (pink)
    t_bot, t_top = base_top - 1, base_top - 47
    band = (t_bot - 25, t_bot - 20)                                  # the red band, from the photo
    for y in range(t_top, t_bot + 1):
        hw = half_at(y, t_bot, t_top, 20, 15)
        xa, xb = round(CX - hw), round(CX + hw) - 1
        fa, fb = round(CX - hw * 0.45), round(CX + hw * 0.45) - 1    # front facet edges
        for x in range(xa, xb + 1):
            c = INK3 if x < fa else (INK2 if x <= fb else INK)
            if band[0] <= y <= band[1]:
                c = PINK_D if x < fa else (PINK_M if x <= fb else PINK_DD)
            px.set(x, y, c)
        px.set(xa, y, PINK)                                          # bright silhouette edges
        px.set(xb, y, PINK_M)
        px.set(fa, y, PINK_D if not band[0] <= y <= band[1] else PINK)
        px.set(fb, y, PINK_DD if not band[0] <= y <= band[1] else PINK_M)
    for y in (band[0] - 1, band[1] + 1):                             # band edges
        hw = half_at(y, t_bot, t_top, 20, 15)
        px.span(y, round(CX - hw), round(CX + hw) - 1, PINK)
    for y in range(t_top + 5, t_bot, 6):                             # panel seams (the metal plates)
        if band[0] - 1 <= y <= band[1] + 1:
            continue
        hw = half_at(y, t_bot, t_top, 20, 15)
        for x in range(round(CX - hw) + 1, round(CX + hw) - 1):
            if px.get(x, y) in (INK, INK2, INK3):
                px.set(x, y, PURP)
    # gable window high on the front face
    wy = t_top + 13
    for j in range(5):
        for x in range(round(CX) - 1 - j // 2, round(CX) + 1 + j // 2):
            px.set(x, wy + j, PINK if j == 0 or x in (round(CX) - 1 - j // 2, round(CX) + j // 2) else CYAN_M)
    px.set(round(CX) - 1, wy + 3, CYAN)
    # side window boxes (the little dormers on the tower's sides in the photo)
    for sx in (-1, 1):
        hw = half_at(wy, t_bot, t_top, 20, 15)
        x = round(CX + sx * hw) - (1 if sx > 0 else 0)
        for y in range(wy - 1, wy + 4):
            px.set(x + sx, y, PINK_M)
        px.set(x + sx, wy + 1, CYAN)
    # door with its little hood, low on the right face
    dy0 = t_bot - 12
    hw = half_at(dy0, t_bot, t_top, 20, 15)
    dx = round(CX + hw * 0.7) - 1
    for y in range(dy0 + 2, t_bot - 3):
        px.set(dx, y, CYAN_D)
        px.set(dx - 1, y, CYAN_D)
    px.set(dx - 1, dy0 + 4, CYAN)
    for x in range(dx - 2, dx + 4):                                  # the hood sticks out right
        px.set(x, dy0 + 1, CYAN)
    px.set(dx + 3, dy0 + 2, CYAN_M)
    px.set(dx + 1, t_bot - 3, CYAN_D)                                # rail down to the caisson
    for y in range(t_bot - 2, base_top + 1):
        px.set(dx + 1 + (y - t_bot + 2) // 2, y, CYAN_D)
    # ---------------------------------------------------------------- gallery + railing
    g = t_top - 1
    px.span(g, round(CX - 10), round(CX + 10) - 1, PINK)
    px.span(g + 1, round(CX - 9), round(CX + 9) - 1, PINK_D)
    for x in range(round(CX - 10), round(CX + 10)):
        for y in (g - 1, g - 2, g - 3):
            if (x - round(CX - 10)) % 2 == 0 or x in (round(CX - 10), round(CX + 10) - 1):
                px.set(x, y, PINK_D)
        px.set(x, g - 4, PINK_M)                                     # top rail
    # ---------------------------------------------------------------- lantern
    l_bot, l_top = g - 1, g - 7
    for y in range(l_top, l_bot + 1):
        for x in range(round(CX - 5), round(CX + 5)):
            m = x in (round(CX - 5), round(CX + 5) - 1, round(CX) - 2, round(CX) + 1)
            px.set(x, y, INK if m else (LAMP_W if abs(x + .5 - CX) < 1.6 else LAMP_C))
    px.span(l_bot, round(CX - 5), round(CX + 5) - 1, PINK_D)
    lamp = (CX, (l_top + l_bot) / 2)
    # ---------------------------------------------------------------- roof
    r_bot, r_top = l_top - 1, l_top - 17
    for y in range(r_top, r_bot + 1):
        t = (r_bot - y) / (r_bot - r_top)
        hw = 7.2 * (1 - t) ** 0.85
        if hw < .5:
            px.set(round(CX) - 1, y, PINK)
            continue
        xa, xb = round(CX - hw), round(CX + hw) - 1
        for x in range(xa, xb + 1):
            px.set(x, y, INK2 if x < CX - 1 else INK)
        px.set(xa, y, PINK)
        px.set(xb, y, PINK_M)
        if xb - xa > 3:
            px.set(round(CX) - 1, y, PINK_D)                         # central ridge
    for sx in (-1, 1):                                               # small gables at the eaves
        bx = CX + sx * 4.5
        for j in range(4):
            for x in range(round(bx - (3 - j)), round(bx + (3 - j))):
                if px.get(x, r_bot - j) in (INK, INK2):
                    px.set(x, r_bot - j, INK3)
            px.set(round(bx - (3 - j)), r_bot - j, PINK)
            px.set(round(bx + (3 - j)) - 1, r_bot - j, PINK_M)
    px.span(r_bot, round(CX - 7), round(CX + 7) - 1, PINK)           # eaves
    # finial + vane (cyan accent)
    for y in range(r_top - 5, r_top):
        px.set(round(CX) - 1, y, CYAN_M)
    for x in range(round(CX) - 1, round(CX) + 3):
        px.set(x, r_top - 4, CYAN)
    px.set(round(CX) + 2, r_top - 5, CYAN)
    px.set(round(CX) - 2, r_top - 2, CYAN_M)
    px.set(round(CX), r_top - 2, CYAN_M)
    return px, lamp


def glow(img, lamp):
    """pink round the tower and roof, cyan round the caisson, yellow round the lantern"""
    big = Image.new('RGBA', (W + 2 * PAD, H + 2 * PAD), (0, 0, 0, 0))
    src = Image.new('RGBA', big.size, (0, 0, 0, 0))
    for y in range(H):
        for x in range(W):
            r, g, b, a = img.getpixel((x, y))
            if not a:
                continue
            if (r, g, b) in (PINK, PINK_M, CYAN, CYAN_M, LAMP_C, LAMP_W):
                src.putpixel((x + PAD, y + PAD), (r, g, b, 255))
    halo = src.filter(ImageFilter.GaussianBlur(4.5))
    halo2 = src.filter(ImageFilter.GaussianBlur(9))
    lx, ly = lamp[0] + PAD, lamp[1] + PAD
    lam = Image.new('RGBA', big.size, (0, 0, 0, 0))
    for y in range(big.height):
        for x in range(big.width):
            d = math.hypot(x + .5 - lx, y + .5 - ly)
            v = max(0.0, 1 - d / 15) ** 1.6
            if v > 0:
                lam.putpixel((x, y), CYAN + (round(v * 210),))
    for im in (halo2, halo, lam):
        big = Image.alpha_composite(big, im)
    # boost: the blurred alpha is weak, scale it up, keep it smooth
    a = big.getchannel('A').point(lambda v: min(255, int(v * 1.9)))
    big.putalpha(a)
    return big


def beam(f):
    """one frame of the turning beam: two cones out of the lamp, length ∝ |sin|, flash face-on"""
    im = Image.new('L', (BEAM_W, BEAM_H), 0)
    cx, cy = BEAM_W / 2, BEAM_H / 2
    ang = f * 2 * math.pi / BEAM_FR
    s = math.sin(ang)
    face = max(0.0, math.cos(ang))                     # towards the viewer → flash
    L = abs(s) * (BEAM_W / 2 - 4)
    side = 1 if s >= 0 else -1
    pix = im.load()
    for y in range(BEAM_H):
        for x in range(BEAM_W):
            dx, dy = (x + .5 - cx) * side, y + .5 - cy
            v = 0.0
            if dx > 0 and L > 4:
                spread = 2.0 + dx * 0.09
                if abs(dy) < spread and dx < L:
                    v = (1 - dx / L) ** 0.7 * (1 - abs(dy) / spread) ** 0.8 * 0.75
            back = -dx                                  # the opposite cone, fainter (behind)
            if back > 0 and L > 4:
                spread = 2.0 + back * 0.09
                if abs(dy) < spread and back < L * 0.6:
                    v = max(v, (1 - back / (L * 0.6)) ** 0.8 * (1 - abs(dy) / spread) * 0.25)
            d = math.hypot(x + .5 - cx, y + .5 - cy)
            v = max(v, max(0.0, 1 - d / (6 + 10 * face)) ** 1.5 * (0.35 + 0.65 * face))
            pix[x, y] = round(min(1.0, v) * 255)
    im = im.filter(ImageFilter.GaussianBlur(1.2))
    col = Image.new('RGBA', (BEAM_W, BEAM_H), rgb('#8af6ff') + (255,))
    col.putalpha(im)
    return col


def build(root):
    px, lamp = draw()
    img = px.image()
    img.save(root / 'neon-lighthouse.png')
    glow(img, lamp).save(root / 'neon-lighthouse-light.png')
    strip = Image.new('RGBA', (BEAM_W * BEAM_FR, BEAM_H), (0, 0, 0, 0))
    for f in range(BEAM_FR):
        strip.alpha_composite(beam(f), (f * BEAM_W, 0))
    strip.save(root / 'neon-lighthouse-beam.png')
    meta = {'file': 'neon-lighthouse.png', 'w': W, 'h': H, 'top': 0, 'pad': PAD,
            'light': 'neon-lighthouse-light.png', 'lamp': [lamp[0], lamp[1]],
            'beam': {'file': 'neon-lighthouse-beam.png', 'w': BEAM_W, 'h': BEAM_H, 'frames': BEAM_FR, 'fps': 6,
                     'blend': 'screen'}}
    (root / 'neon-lighthouse.json').write_text(json.dumps(meta, indent=1) + '\n')
    print('neon lighthouse', W, '×', H, 'lamp', lamp)


if __name__ == '__main__':
    import sys
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / 'assets' / 'sprites')
