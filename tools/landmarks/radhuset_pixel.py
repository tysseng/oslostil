#!/usr/bin/env python3
"""Pixel skyline of Oslo rådhus for the game backgrounds (see SKYLINES.md).

  assets/backgrounds/radhuset-skyline.png          silhouette, black on transparent, 70 px from mast top to ground
  assets/backgrounds/radhuset-skyline-windows.png  lit windows + the clock face, same size, redrawn on the pixel grid
  assets/backgrounds/radhuset-skyline-windows-light.png  window glow, padded 16 px (skyline_pixel.window_glow)
  assets/backgrounds/radhuset-skyline.json

Seen as in the approved master (radhuset.v2): west tower with slit and mast on the left, clock tower on the right.
The clock is drawn on the window layer so it lights up with the windows. Main hue pink, towers purple, clock cyan.
Usage: python3 tools/landmarks/radhuset_pixel.py            (all layers)
       python3 tools/landmarks/radhuset_pixel.py --glow-only  (just the glow, from the current windows layer)
"""
import math

import sys

import landmarks as L
import skyline_pixel as S
from skyline_pixel import CY, PK, PU, DIM

NAME, H = 'radhuset', 70


def windows(mask, g):
    w = S.Win(mask, seed=7)
    r = w.rnd

    def R(x0, y0, x1, y1, col, wpx=None):            # rectangle in metres (x0 < x1, y0 < y1); wpx fixes the width
        X0, X1, Y0, Y1 = g.x(x0), g.x(x1), g.y(y1), g.y(y0)
        w.rect(X0, Y0, wpx or max(1, X1 - X0), max(1, Y1 - Y0), col)

    # main block: ground-floor colonnade (16 openings), lit in runs
    on = True
    for i in range(16):
        x = -46.3 + i * (89 / 15)
        if r.random() < .3:
            on = not on
        R(x, 1.2, x + 3.6, 6.8, r.choice(PK) if on else DIM)
    # small square windows (15) and tall upper-storey windows (15), whole storeys mostly lit
    for (y0, y1, wd, dx, p) in ((10.2, 13.2, 2.4, 1.2, .55), (16.2, 21.4, 3.2, 1.6, .7)):
        for i in range(15):
            x = -45 + i * (90 / 14) - dx
            R(x, y0, x + wd, y1, w.lit(p, PK))

    for x0, top, clock in ((-36, 66, False), (18, 66, True)):
        # top row of six small windows, lit together
        col = r.choice(PU)
        for i in range(6):
            xa = x0 + 1.6 + i * 2.7
            R(xa, top - 3.2, xa + 1.2, top - 1.3, col if r.random() < .8 else DIM, 1)
        if clock:
            cx, cy = g.x(x0 + 9), g.y(top - 10)
            for yy in range(cy - 3, cy + 4):         # dial: dim face, cyan ring
                for xx in range(cx - 3, cx + 4):
                    d = math.hypot(xx - cx, yy - cy)
                    if d <= 3.5:
                        w.dot(xx, yy, CY[0] if d > 2.5 else DIM)
            for xx, yy in ((cx, cy), (cx, cy - 1), (cx, cy - 2), (cx + 1, cy)):
                w.dot(xx, yy, CY[1])                 # hands at 12 and 3: reads as a clock at this size
            for i in range(4):                       # four windows over the little balcony
                xa = x0 + 2.2 + i * 3.9
                R(xa, 46, xa + 1.6, 50.8, w.lit(.75, PU), 2)
        else:
            sx = g.x(x0 + 8.2)
            w.rect(sx, g.y(top - 4.5), 2, g.y(44.5) - g.y(top - 4.5), PU[1])      # tall slit, lit full height
            for i in (0, 3):
                xa = x0 + 2.0 + i * 4.2
                R(xa, 46, xa + 1.6, 50.8, w.lit(.7, PU), 2)
            yy0, yy1 = g.y(55.7), g.y(52.5)
            for i in range(4):                       # cross row: flanks kept 1 px clear of the slit
                xa = g.x(x0 + 2.0 + i * 4.2)
                if i == 1:
                    xa = min(xa, sx - 3)
                if i == 2:
                    xa = max(xa, sx + 3)
                w.rect(xa, yy0, 2, yy1 - yy0, w.lit(.7, PU))
    return w.im


def main():
    if '--glow-only' in sys.argv:
        S.glow_only(NAME)
        return
    b = L.radhuset()
    mask, g = S.silhouette(b, H)
    m = mask.load()
    mx = g.x(-27)                                    # the mast (thinner than a pixel, so drawn by hand) + cross bar
    for y in range(0, g.y(66)):
        m[mx, y] = 255
    for dx in (-1, 1):
        m[mx + dx, g.y(72.75)] = 255
    win = windows(mask, g)
    S.save(NAME, mask, win, b, g)


if __name__ == '__main__':
    main()
