"""Tiny pixel helpers shared by the Kaos (Rampage homage) generators. Pure Pillow, no numpy.

Everything is drawn 1:1 on the game's pixel grid: no scaling, no smoothing.
"""
import random
from PIL import Image

INK = (0x15, 0x1a, 0x22, 255)          # house outline colour


def hexc(h, a=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def mix(c1, c2, t):
    return tuple(round(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)) + (c1[3] if len(c1) > 3 else 255,)


def dark(c, t=0.45):
    return mix(c, INK, t)


def light(c, t=0.3):
    return mix(c, (255, 255, 255, 255), t)


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.p = self.im.load()

    def ok(self, x, y):
        return 0 <= x < self.w and 0 <= y < self.h

    def px(self, x, y, c):
        if self.ok(x, y):
            self.p[x, y] = c

    def get(self, x, y):
        return self.p[x, y] if self.ok(x, y) else (0, 0, 0, 0)

    def solid(self, x, y):
        return self.get(x, y)[3] > 0

    def rect(self, x, y, w, h, c):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.px(xx, yy, c)

    def hline(self, x0, x1, y, c):
        for x in range(x0, x1 + 1):
            self.px(x, y, c)

    def vline(self, x, y0, y1, c):
        for y in range(y0, y1 + 1):
            self.px(x, y, c)

    def outline_inside(self, col=INK, floor=True):
        """Paint every opaque pixel that touches transparency (4-neighbour) in `col` (inner 1 px outline).
        With floor=True the bottom row is not treated as an edge (the base sits on the ground)."""
        edge = []
        for y in range(self.h):
            for x in range(self.w):
                if not self.solid(x, y):
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if floor and ny >= self.h:
                        continue
                    if not self.solid(nx, ny):
                        edge.append((x, y))
                        break
        for x, y in edge:
            self.p[x, y] = col if not callable(col) else col(self.p[x, y])

    def outline_outside(self, tint=None):
        """Selective outside outline: transparent pixels next to opaque ones get a dark tint of that neighbour."""
        add = []
        for y in range(self.h):
            for x in range(self.w):
                if self.solid(x, y):
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    if self.solid(x + dx, y + dy):
                        n = self.get(x + dx, y + dy)
                        add.append((x, y, tint(n) if tint else INK))
                        break
        for x, y, c in add:
            self.p[x, y] = c


def contact(items, scale=4, bg=(236, 232, 224, 255), pad=8, girl=None, label=None):
    """items: list of PIL images placed left to right on a light background, bottoms aligned, ×scale nearest."""
    if girl is not None:
        items = items + [girl]
    H = max(i.height for i in items) + pad * 2
    W = sum(i.width for i in items) + pad * (len(items) + 1)
    sheet = Image.new('RGBA', (W, H), bg)
    x = pad
    for i in items:
        sheet.alpha_composite(i, (x, H - pad - i.height))
        x += i.width + pad
    return sheet.resize((W * scale, H * scale), Image.NEAREST)


def rng(seed):
    return random.Random(seed)
