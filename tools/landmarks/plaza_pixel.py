#!/usr/bin/env python3
"""Pixel skyline of Radisson Blu Plaza (the knife-edge sliver) for the game backgrounds (see SKYLINES.md).

  assets/backgrounds/plaza-skyline.png          silhouette, black on transparent, 100 px from the sharp top to ground
  assets/backgrounds/plaza-skyline-windows.png  lit windows, same size, redrawn on the pixel grid
  assets/backgrounds/plaza-skyline-windows-light.png  window glow, padded 16 px (skyline_pixel.window_glow)
  assets/backgrounds/plaza-skyline.json

Blue glass curtain wall: a grid of 1 x 2 panes (one per storey), lit floor by floor in blue / cyan, rows cut off
by the slanted top, plus the bright sharp edge on the right as one lit column.
Usage: python3 tools/landmarks/plaza_pixel.py            (all layers)
       python3 tools/landmarks/plaza_pixel.py --glow-only  (just the glow, from the current windows layer)
"""
import sys

import landmarks as L
import skyline_pixel as S
from skyline_pixel import CY, BL, DIM

NAME, H = 'plaza', 100


def windows(mask, g):
    w = S.Win(mask, seed=5)
    r = w.rnd
    W = mask.width
    edge = W - 2                                     # the sharp edge catching the light
    cols = list(range(1, edge - 1, 2))
    y = H - 3
    while y > 0:
        mode = r.random()
        base = r.choice(BL + CY[:1])
        for x in cols:
            if mode < .45:                           # whole storey lit
                col = base
            elif mode < .7:                          # storey dark
                col = DIM
            else:
                col = w.lit(.55, BL + CY)
            w.rect(x, y, 1, 2, col)
        y -= 3
    for y in range(H):
        w.dot(edge, y, CY[1])
    return w.im


def main():
    if '--glow-only' in sys.argv:
        S.glow_only(NAME)
        return
    b = L.plaza()
    mask, g = S.silhouette(b, H)
    win = windows(mask, g)
    S.save(NAME, mask, win, b, g)


if __name__ == '__main__':
    main()
