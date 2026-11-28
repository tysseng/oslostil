#!/usr/bin/env python3
"""Pixel skyline of Postgirobygget for the game backgrounds (see SKYLINES.md).

  assets/backgrounds/postgiro-skyline.png          silhouette, black on transparent, 90 px from the taller roof
                                                   to the ground (antenna stub left out) + roof signs above it
  assets/backgrounds/postgiro-skyline-windows.png  lit windows, same size, redrawn on the pixel grid
  assets/backgrounds/postgiro-skyline-windows-light.png  window glow, padded 16 px (skyline_pixel.window_glow)
  assets/backgrounds/postgiro-skyline-pupil.png    the pupil sprite (4 x 4 black disc), drawn by the game per eye
  assets/backgrounds/postgiro-skyline.json

Two slabs: ribbon windows between bronze spandrels (1 px ribbons every 3 px, broken by the mullions, lit in runs),
both stopping at the same height, then the all-glass top floors as vertical bars; glazed lobby; the glass core as
a column of dots. Left slab purple, right slab pink, core cyan.
Two «eyes» on round boards standing on posts on the right slab's roof (the canvas grows 14 px upwards for them;
the building itself stays 90 px). Each eye is two semicircles on the window layer, so they glow: left dark cyan over
pink, right bright cyan over dark cyan (Joakim, 28 Nov). The pupil is one separate black sprite,
postgiro-skyline-pupil.png; the json lists the eye centres and how far the pupil may travel, so the game can draw
one per eye looking at the player.
Usage: python3 tools/landmarks/postgiro_pixel.py            (all layers)
       python3 tools/landmarks/postgiro_pixel.py --glow-only  (just the glow, from the current windows layer)
"""
import sys

import landmarks as L
import skyline_pixel as S
from skyline_pixel import CY, PK, PU, DIM

NAME, H = 'postgiro', 90
L0, L1, LT = 0.0, 32.4, 103.0
C0, C1, CT = 32.4, 36.4, 101.5
R0, R1, RT = 36.4, 68.8, 111.0
GLASS = LT - 12.0


def windows(mask, g):
    w = S.Win(mask, seed=3)
    r = w.rnd
    for x0, x1, top, pal in ((L0, L1, LT, PU), (R0, R1, RT, PK)):
        xa, xb = g.x(x0) + 1, g.x(x1) - 2            # dark corner strip on the right stays unlit
        # ribbons: 2 px of glass then a 1 px mullion gap, lit in runs
        y = g.y(GLASS) + 2
        while y < g.y(4.0) - 1:
            x = xa
            on = r.random() < .6
            full = r.random() < .15                  # some storeys fully lit
            while x < xb:
                run = r.randint(2, 4) * 3
                for k in range(run):
                    xx = x + k
                    if xx < xb and (xx - xa) % 3 != 2:
                        w.dot(xx, y, (pal[0] if full else (r.choice(pal) if on else DIM)))
                x += run
                on = not on if r.random() < .65 else on
            y += 3
        # all-glass top floors: vertical bars, two storeys of bars split by a dark line
        yt, yb = g.y(top) + 1, g.y(GLASS)
        mid = (yt + yb) // 2
        for xx in range(xa, xb, 2):
            col = w.lit(.75, pal[:2])
            w.rect(xx, yt, 1, mid - yt, col)
            w.rect(xx, mid + 1, 1, yb - mid - 1, w.lit(.75, pal[:2]))
        # lobby
        for xx in range(xa, xb, 2):
            w.rect(xx, g.y(4.0), 1, g.H - g.y(4.0), w.lit(.8, pal[1:2]))
    eyes(w)
    cx = g.x((C0 + C1) / 2)
    for yy in range(g.y(CT) + 1, g.H - 1, 2):
        w.dot(cx, yy, w.lit(.6, CY))
    return w.im


# the two «eyes» on the roof: centre (skyline px, on a pixel corner), top colour, bottom colour
EYES = ((35.0, CY[2], PK[0]), (48.0, CY[1], CY[2]))
EYE_R = 4.7                                                 # ~10 px across incl. the soft edge: two semicircles
SIGN_R = 6.4                                                # dark round board behind each eye (silhouette), 12 px
SIGN_H, POSTS = 12, 2                                       # board rows, rows of posts down to the roof
EXTRA = SIGN_H + POSTS                                      # rows added above the 90 px building
EYE_CY = SIGN_H / 2
PUPIL = 4                                                   # pupil sprite: 4 x 4 black disc (corners cut)
PUPIL_TRAVEL = 2                                            # max pupil offset from the eye centre, px


def _d(x, y, cx, cy):
    return ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2) ** .5   # distance from a pixel's centre


def roof_signs(mask, g):
    """Grow the canvas upwards and stand two round boards on posts on the right slab's roof."""
    from PIL import Image
    big = Image.new('L', (mask.width, mask.height + EXTRA), 0)
    big.paste(mask, (0, EXTRA))
    m = big.load()
    for cx, _, _ in EYES:
        for yy in range(SIGN_H):
            for xx in range(int(cx) - 7, int(cx) + 7):
                if _d(xx, yy, cx, EYE_CY) <= SIGN_R:
                    m[xx, yy] = 255
        for px in (int(cx) - 3, int(cx) + 2):
            for yy in range(SIGN_H, EXTRA):
                m[px, yy] = 255
    g.top += EXTRA / g.ppm
    g.H += EXTRA
    return big


def eyes(w):
    """The eyes on the window layer (so they glow): a disc, top half one colour, bottom half the other.
    Anti-aliased the pixel-art way: edge pixels stay opaque but mix the eye colour with the black board by how much
    of the pixel the circle covers (8 x 8 samples), so the outline reads round. The pupil is a separate sprite."""
    n = 8
    for cx, top, bot in EYES:
        for yy in range(SIGN_H):
            for xx in range(int(cx) - 6, int(cx) + 6):
                cov = sum(1 for i in range(n) for j in range(n)
                          if (xx + (i + .5) / n - cx) ** 2 + (yy + (j + .5) / n - EYE_CY) ** 2 <= EYE_R ** 2) / n ** 2
                if cov < .12:
                    continue
                c = (top if yy + .5 < EYE_CY else bot).lstrip('#')
                rgb = [round(int(c[k:k + 2], 16) * min(1, cov * 1.08)) for k in (0, 2, 4)]
                w.dot(xx, yy, '#%02x%02x%02x' % tuple(rgb))


def pupil():
    from PIL import Image
    im = Image.new('RGBA', (PUPIL, PUPIL), (0, 0, 0, 255))
    for x, y in ((0, 0), (PUPIL - 1, 0), (0, PUPIL - 1), (PUPIL - 1, PUPIL - 1)):
        im.putpixel((x, y), (0, 0, 0, 0))
    return im


def save_eyes():
    import json
    pupil().save(S.OUT / f'{NAME}-skyline-pupil.png')
    meta_p = S.OUT / f'{NAME}-skyline.json'
    meta = json.loads(meta_p.read_text(encoding='utf-8'))
    meta['eyes'] = {
        'pupil': {'file': f'{NAME}-skyline-pupil.png', 'w': PUPIL, 'h': PUPIL},
        'centres': [[cx, EYE_CY] for cx, _, _ in EYES],
        'travel': PUPIL_TRAVEL,
        'layer': 'over the sharp windows; one pupil per eye, drawn with its centre at eye centre + offset '
                 '(offset length <= travel, pointing at the player)',
    }
    meta_p.write_text(json.dumps(meta, indent=2) + '\n', encoding='utf-8')


def main():
    if '--glow-only' in sys.argv:
        S.glow_only(NAME)
        return
    b = L.postgiro()
    mask, g = S.silhouette(b, H, top_m=RT)
    mask = roof_signs(mask, g)
    win = windows(mask, g)
    S.save(NAME, mask, win, b, g)
    save_eyes()


if __name__ == '__main__':
    main()
