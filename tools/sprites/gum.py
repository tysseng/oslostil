#!/usr/bin/env python3
"""The zombie child's pink chewing-gum bubble: blown, let go, drifting away, burst when hit.

  gum_blow   6 frames, 8 fps, once: the bubble swells out of the child's mouth (2 → 14 px). Align
             the cell's `mouth` point with the child's mouth (gum.json `child_mouth`, per idle frame);
             the bubble grows to the left, away from the face (the child faces left).
  gum_float  4 frames, 6 fps, loop: the free bubble (15 × 15) wobbling as it drifts up and away,
             a little gum nub at its back. Centred in the cell.
  gum_pop    5 frames, 16 fps, once: hit → it bursts into a ring of pink shreds, then limp strands
             that drop and vanish. Same centre as gum_float.

Sheet assets/sprites/gum.png, cells 32 × 32, one kind per row, one column per frame.
gum.json: {cell, mouth, centre, sprites: {name: {row, frames, fps, w, h, loop}}}; `mouth` is where the
blow frames attach, `centre` the float/pop centre (in cell px). w × h of gum_float = its hitbox.
Girl scale; glossy bubble-gum pink with a white highlight, tinted outline like the props.
Usage: python3 tools/sprites/gum.py
"""
import json
import math
import random
from pathlib import Path
from PIL import Image
try:
    from props import Canvas, RAMP, rgb, mix
except ImportError:
    from props_stub import Canvas, RAMP, rgb, mix

RAMP['gum'] = [rgb(c) for c in ('#7a1450', '#c42a7c', '#e8509c', '#ff7ab8', '#ffa8d2', '#ffe0f0')]
CELL = 32
MOUTH = (24, 16)          # blow frames: the bubble's right edge sits here
# the zombie child's mouth in passengers.png (cell px, row `child`), per idle frame: the child stands
# in its idle frames while blowing. Draw a gum_blow cell at child cell + CHILD_MOUTH − MOUTH.
CHILD_MOUTH = {'idle0': [14, 16], 'idle1': [14, 17]}
CENTRE = (16, 16)


def ball(cv, cx, cy, rx, ry):
    """a shaded bubble, light from the top left, specular highlight"""
    for y in range(CELL):
        for x in range(CELL):
            dx, dy = (x + .5 - cx) / rx, (y + .5 - cy) / ry
            d = dx * dx + dy * dy
            if d <= 1:
                lit = -(dx * 0.6 + dy * 0.8)                  # towards the light
                rim = d > 0.72
                t = 3
                if lit > 0.35:
                    t = 4
                if lit < -0.35 or (rim and lit < 0.1):
                    t = 2
                if rim and lit < -0.4:
                    t = 1
                cv.set(x, y, 'gum', t)
    # highlight: a small curved streak top-left
    if rx >= 3:
        hx, hy = cx - rx * 0.45, cy - ry * 0.5
        cv.set(math.floor(hx), math.floor(hy), 'gum', 5)
        if rx >= 5:
            cv.set(math.floor(hx) + 1, math.floor(hy) - 1, 'gum', 5)
            cv.set(math.floor(hx) - 1, math.floor(hy) + 1, 'gum', 5)
            cv.set(math.floor(hx), math.floor(hy) + 1, 'gum', 4)


def gum_blow(f):
    cv = Canvas(CELL, CELL)
    r = [1.2, 2.2, 3.4, 4.6, 5.8, 7.0][f]
    mx, my = MOUTH
    ball(cv, mx - r + .3, my, r, r * 0.96)
    cv.set(mx, my, 'gum', 2)                                  # the gum still in the lips
    cv.outline()
    cv.soften()
    return cv


def gum_float(f):
    cv = Canvas(CELL, CELL)
    cx, cy = CENTRE
    sq = [(7.5, 7.5), (7.8, 7.2), (7.5, 7.5), (7.2, 7.8)][f]  # gentle wobble
    ball(cv, cx, cy, *sq)
    nx = cx + round(sq[0]) - 0                                # nub where it left the mouth
    cv.set(nx, cy, 'gum', 2)
    cv.set(nx, cy + 1, 'gum', 1)
    cv.outline()
    cv.soften()
    return cv


def gum_pop(f):
    cv = Canvas(CELL, CELL)
    cx, cy = CENTRE
    rr = random.Random(3)
    if f == 0:                                                # the skin tears: ragged ring
        for y in range(CELL):
            for x in range(CELL):
                d = math.hypot(x + .5 - cx, y + .5 - cy)
                a = math.atan2(y + .5 - cy, x + .5 - cx)
                if 7.2 <= d <= 9.2 + 1.2 * math.sin(a * 5) and math.sin(a * 7) > -0.55:
                    cv.set(x, y, 'gum', 3 if a < 0 else 2)
        cv.outline()
        return cv
    shreds = [(i * 2 * math.pi / 9 + rr.uniform(-.25, .25), rr.uniform(.8, 1.2)) for i in range(9)]
    for a, v in shreds:
        d = (8.5 + 1.6 * f) * v
        x = cx + math.cos(a) * d
        y = cy + math.sin(a) * d + 0.7 * f * f              # strands sag and fall
        L = 3 if f < 3 else 2
        if f == 4 and v < 1:
            continue
        for k in range(L):                                   # a short limp strand, hanging down
            X, Y = round(x - math.cos(a) * k * 0.7), round(y + k * 0.8)
            cv.set(X, Y, 'gum', 3 if k == 0 else 2)
    cv.outline()
    return cv


KINDS = [('gum_blow', 6, 8, False, gum_blow), ('gum_float', 4, 6, True, gum_float), ('gum_pop', 5, 16, False, gum_pop)]


def build(root):
    cols = max(k[1] for k in KINDS)
    sheet = Image.new('RGBA', (CELL * cols, CELL * len(KINDS)), (0, 0, 0, 0))
    sprites = {}
    for row, (name, n, fps, loop, fn) in enumerate(KINDS):
        boxes = []
        for c in range(n):
            im = fn(c).image()
            boxes.append(im.getbbox())
            sheet.alpha_composite(im, (c * CELL, row * CELL))
        boxes = [b for b in boxes if b]
        w = max(b[2] for b in boxes) - min(b[0] for b in boxes)
        h = max(b[3] for b in boxes) - min(b[1] for b in boxes)
        if name == 'gum_float':
            b = boxes[0]
            w, h = b[2] - b[0], b[3] - b[1]
        sprites[name] = {'row': row, 'frames': n, 'fps': fps, 'w': w, 'h': h, 'loop': loop}
    meta = {'cell': [CELL, CELL], 'mouth': list(MOUTH), 'child_mouth': CHILD_MOUTH, 'centre': list(CENTRE), 'sprites': sprites}
    sheet.save(root / 'gum.png')
    (root / 'gum.json').write_text(json.dumps(meta, indent=1) + '\n')
    for k, m in sprites.items():
        print(f"  {k:10s} {m['w']:2d} × {m['h']:2d}  frames {m['frames']}")


if __name__ == '__main__':
    import sys
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / 'assets' / 'sprites')
