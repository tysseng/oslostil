"""Shared helpers for the pixel vehicles: drawn at 2× on a 2 px grid, delivered at 1×.

Method (ART_BRIEF «Vehicles»):
- The 2× master is twice the in-game width and height. Every horizontal or vertical edge starts and ends
  on an even coordinate; outlines and panel lines are 2 px wide; the smallest detail is 2 × 2 px.
- Only curves and diagonals (wheels, sloped noses, rounded corners) may cut through a 2 × 2 block. Those
  primitives register the pixels they touch in `aa_ok`, and `check_grid` fails on any other mixed block.
- `reduce` averages each 2 × 2 block with premultiplied alpha; `check_haze` fails on alpha 1–63.
- Master pixels are always fully opaque or fully transparent (no blending in the master).
"""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

INK = '#151a22'


def rgb(c: str) -> tuple[int, int, int, int]:
    c = c.lstrip('#')
    return int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), 255


def mix(a: str, b: str, t: float) -> str:
    """b over a at opacity t, as a solid colour (masters have no alpha blending)."""
    ra, rb = rgb(a), rgb(b)
    return '#%02x%02x%02x' % tuple(round(ra[i] * (1 - t) + rb[i] * t) for i in range(3))


def _even(*v):
    for n in v:
        assert n == int(n) and int(n) % 2 == 0, f'off the 2 px grid: {v}'


def quad(p0, p1, p2, n=12):
    """Points along a quadratic Bézier (for noses and rounded corners)."""
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]) for t in (i / n for i in range(1, n + 1))]


def _cover(w, h, draw, k=8):
    """Hard-edged mask: a pixel is in when at least half of it is covered (shapes in pixel-edge coordinates,
    so a polygon from x = 0 to x = 10 fills columns 0-9)."""
    big = Image.new('L', (w * k, h * k), 0)
    draw(ImageDraw.Draw(big), k)
    return big.resize((w, h), Image.BOX).point(lambda v: 255 if v >= 128 else 0)


class Canvas2x:
    def __init__(self, w: int, h: int):
        _even(w, h)
        self.w, self.h = w, h
        self.img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.aa_ok = np.zeros((h, w), bool)
        self.d = ImageDraw.Draw(self.img)

    # --- grid shapes -------------------------------------------------------------------------
    def rect(self, x, y, w, h, fill, outline=None, clip=None):
        """Filled rect on the grid; optional 2 px outline inside the rect."""
        _even(x, y, w, h)
        self._paint(lambda d: d.rectangle([x, y, x + w - 1, y + h - 1], fill=255), fill, clip)
        if outline:
            self.frame(x, y, w, h, outline, clip=clip)

    def frame(self, x, y, w, h, col=INK, t=2, clip=None):
        _even(x, y, w, h, t)
        for r in ((x, y, w, t), (x, y + h - t, w, t), (x, y, t, h), (x + w - t, y, t, h)):
            self.rect(*r, col, clip=clip)

    # --- free shapes (register their edges as allowed antialiasing) ---------------------------
    def poly(self, pts, fill, outline=None, clip=None):
        m = _cover(self.w, self.h, lambda d, k: d.polygon([(x * k, y * k) for x, y in pts], fill=255))
        self._paint_mask(m, fill, clip)
        self._allow_edges(m)
        if outline:
            self.outline_mask(m, outline, clip)
        return m

    def circle(self, cx, cy, r, fill, outline=None, clip=None):
        return self.ellipse(cx, cy, r, r, fill, outline, clip)

    def ellipse(self, cx, cy, rx, ry, fill, outline=None, clip=None):
        m = _cover(self.w, self.h, lambda d, k: d.ellipse([(cx - rx) * k, (cy - ry) * k, (cx + rx) * k, (cy + ry) * k], fill=255))
        self._paint_mask(m, fill, clip)
        self._allow_edges(m)
        if outline:
            self.outline_mask(m, outline, clip)
        return m

    def outline_mask(self, m: Image.Image, col=INK, clip=None):
        """2 px outline just inside a mask (exact on straight edges, approximate on curves)."""
        inner = m.filter(ImageFilter.MinFilter(5))
        ring = Image.fromarray(((np.array(m) > 0) & (np.array(inner) == 0)).astype(np.uint8) * 255)
        self._paint_mask(ring, col, clip)
        self._allow_edges(inner)

    # --- internals ---------------------------------------------------------------------------
    def _paint(self, draw, fill, clip):
        m = Image.new('L', (self.w, self.h), 0)
        draw(ImageDraw.Draw(m))
        self._paint_mask(m, fill, clip)

    def _paint_mask(self, m, fill, clip):
        if clip is not None:
            m = Image.fromarray(np.minimum(np.array(m), np.array(clip)))
        self.img.paste(Image.new('RGBA', (self.w, self.h), rgb(fill)), (0, 0), m)

    def _allow_edges(self, m):
        """Every 2 × 2 block a free shape's edge passes through may come out mixed."""
        a = np.array(m) > 0
        b = a.reshape(self.h // 2, 2, self.w // 2, 2)
        mixed = b.any(axis=(1, 3)) & ~b.all(axis=(1, 3))
        self.aa_ok |= np.repeat(np.repeat(mixed, 2, 0), 2, 1)

    def allow(self, x, y, w, h):
        """Mark an area as free-form (e.g. diagonal reflections)."""
        self.aa_ok[y:y + h, x:x + w] = True

    def mirror(self):
        """Flip left-right in place (the width is even, so the grid survives)."""
        self.img = self.img.transpose(Image.FLIP_LEFT_RIGHT)
        self.d = ImageDraw.Draw(self.img)
        self.aa_ok = self.aa_ok[:, ::-1].copy()

    def paste(self, other: 'Canvas2x', x, y, mirror=False):
        _even(x, y)
        img, ok = other.img, other.aa_ok
        if mirror:
            img, ok = img.transpose(Image.FLIP_LEFT_RIGHT), ok[:, ::-1]
        self.img.alpha_composite(img, (x, y))
        self.aa_ok[y:y + other.h, x:x + other.w] |= ok


def check_grid(c: Canvas2x) -> int:
    """Count mixed 2 × 2 blocks outside the free shapes. Must be 0."""
    a = np.array(c.img).astype(np.int32)
    a = a.reshape(c.h // 2, 2, c.w // 2, 2, 4)
    mixed = (a != a[:, :1, :, :1, :]).any(axis=(1, 3, 4))
    ok = c.aa_ok.reshape(c.h // 2, 2, c.w // 2, 2).any(axis=(1, 3))
    bad = mixed & ~ok
    return int(bad.sum())


def reduce(img: Image.Image) -> Image.Image:
    """2:1 box average with premultiplied alpha."""
    a = np.array(img).astype(np.float64)
    h, w = a.shape[0] // 2, a.shape[1] // 2
    al = a[..., 3:4] / 255
    pm = a[..., :3] * al
    s = pm.reshape(h, 2, w, 2, 3).sum(axis=(1, 3))
    sa = al.reshape(h, 2, w, 2, 1).sum(axis=(1, 3))
    out = np.zeros((h, w, 4))
    nz = sa[..., 0] > 0
    out[nz, :3] = s[nz] / sa[nz]
    out[..., 3] = sa[..., 0] / 4 * 255
    return Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8), 'RGBA')


def check_haze(img: Image.Image) -> int:
    al = np.array(img)[..., 3]
    return int(((al >= 1) & (al <= 63)).sum())


def trim_bottom(img: Image.Image) -> Image.Image:
    """Trim to the alpha box (wheel bottoms on the last row)."""
    return img.crop(img.getbbox())


# 3 × 5 pixel font (I and 1 narrower); one glyph pixel = one game px = 2 × 2 master px
FONT = {
    '1': ['.X', 'XX', '.X', '.X', '.X'],
    '3': ['XXX', '..X', '.XX', '..X', 'XXX'],
    'L': ['X..', 'X..', 'X..', 'X..', 'XXX'],
    'I': ['X', 'X', 'X', 'X', 'X'],
    'E': ['XXX', 'X..', 'XX.', 'X..', 'XXX'],
    'A': ['.X.', 'X.X', 'XXX', 'X.X', 'X.X'],
    'K': ['X.X', 'X.X', 'XX.', 'X.X', 'X.X'],
    'R': ['XX.', 'X.X', 'XX.', 'X.X', 'X.X'],
    'S': ['XXX', 'X..', 'XXX', '..X', 'XXX'],
    'Ø': ['XXX', 'X.X', 'XXX', 'X.X', 'XXX'],
    'N': ['X.X', 'XXX', 'XXX', 'X.X', 'X.X'],
    'O': ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'],
    '0': ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'],
    '2': ['XX.', '..X', '.X.', 'X..', 'XXX'],
    'T': ['XXX', '.X.', '.X.', '.X.', '.X.'],
    'Y': ['X.X', 'X.X', '.X.', '.X.', '.X.'],
    ' ': ['.', '.', '.', '.', '.'],
}


def text_width(s: str) -> int:
    """Width in game px (1 px between glyphs)."""
    return sum(len(FONT[ch][0]) for ch in s) + len(s) - 1


def text(c: Canvas2x, x, y, s: str, col: str):
    """Draw text at master (x, y); each glyph pixel is 2 × 2."""
    for ch in s:
        g = FONT[ch]
        for r, row in enumerate(g):
            for k, v in enumerate(row):
                if v == 'X':
                    c.rect(x + 2 * k, y + 2 * r, 2, 2, col)
        x += 2 * (len(g[0]) + 1)
