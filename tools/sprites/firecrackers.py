#!/usr/bin/env python3
"""Red firecrackers («kinaputter»), for a weapon to be added later.

  firecracker        one red cracker lying diagonally (bottom-left → top-right), gold end bands and
                     label, fuse out of the top end; 1 frame (static: inventory / pickup / thrown)
  firecracker_lit    the same with the fuse burning: 4 frames of sparks at 16 fps
  firecracker_throw  thrown: the lit cracker tumbling (45° a frame), fuse sparking, sparks trailing
                     behind; 8 frames at 16 fps, loop, spinning round `spin` (the cell centre, not
                     the base); row 3. Then play firecracker_blow where it lands / hits
  firecracker_blow   the explosion, 8 frames at 16 fps (once): white flash → orange burst with spikes
                     → shreds of red paper and gold sparks flying out → grey smoke that thins out

Sheet assets/sprites/firecrackers.png, cells 64 × 64, one kind per row, one column per frame.
Resting crackers are bottom-centred; the blast is centred in its cell so its burst, debris and
glow have room on every side. firecrackers-light.png: same grid, a smooth glow for the lit fuse and the
blast (draw with `screen` after the sprite). firecrackers.json:
{cell: [64, 64], sprites: {name: {row, frames, fps, w, h, loop, light}}}; `blast` gives the blast
centre in the cell; `boss_damage` 3 = triple damage on Kaos-trikken. Girl scale: the cracker is 19 × 17 px incl. the wavy fuse (Joakim, 1 Dec: one cracker, diagonal).
Usage: python3 tools/sprites/firecrackers.py
"""
import json
import math
import random
from pathlib import Path
from PIL import Image
try:
    from props import Canvas, RAMP, rgb, mix, field_image
except ImportError:
    from props_stub import Canvas, RAMP, rgb, mix, field_image

R = lambda *c: [rgb(x) for x in c]
RAMP.update({
    'cracker': R('#3a0610', '#7a0c18', '#b8141e', '#e42a24', '#ff5a40', '#ff9a80'),
    'gold':    R('#4a3008', '#8a6010', '#c09020', '#f0c030', '#ffe070', '#fff6c0'),
    'fuse':    R('#2a1a0a', '#4a3018', '#6a4a28', '#8a6a40', '#b08c58', '#d8b880'),
    'string':  R('#3a3020', '#7a6a4a', '#b0a07a', '#d8ccaa', '#eee6cc', '#ffffff'),
})
FIRE = R('#fffbe0', '#fff07a', '#ffc23a', '#ff8a1e', '#e8481a', '#9a1e12')   # hot → cool
SMOKE = R('#e4e2e6', '#bdbbc4', '#94929e', '#6c6a78')
CELL = 64
FUSE_TIP = (0, 0)   # set when the cracker is drawn
CX, BASE = CELL // 2, CELL - 1
BLAST_Y = CELL // 2


def cracker(cv, x0, y0, x1, y1):
    """One red cracker lying diagonally from (x0, y0) (bottom-left) to (x1, y1) (top-right): a
    3 px thick paper tube, gold bands at both ends and a gold label in the middle, a twisted fuse
    out of the top end. Returns the fuse tip."""
    L = math.hypot(x1 - x0, y1 - y0)
    ux, uy = (x1 - x0) / L, (y1 - y0) / L                 # along the tube
    nx, ny = -uy, ux                                      # across (points up-left for this slant)
    for y in range(CELL):
        for x in range(CELL):
            px_, py_ = x + .5 - x0, y + .5 - y0
            t = px_ * ux + py_ * uy
            n = px_ * nx + py_ * ny
            if -0.3 <= t <= L + 0.3 and abs(n) <= 1.75:
                tone = 4 if n < -0.6 else (3 if n < 0.6 else 2)   # lit from the top left
                mat = 'cracker'
                if t < 1.6 or t > L - 1.6:
                    mat = 'gold'
                elif abs(t - L / 2) < 1.2:
                    mat = 'gold'
                    tone = min(tone, 3)
                cv.set(x, y, mat, tone)
    # fuse: a wavy string out of the top end, curling up and to the right (Joakim, 1 Dec)
    pts = []
    for i in range(1, 25):
        t = i * 0.4                                       # ~9 px along the tube's axis
        w = math.sin(t * 0.95) * 1.8                      # one and a half waves across it
        x = round(x1 + ux * (t + 1) + nx * w)
        y = round(y1 + uy * (t + 1) + ny * w)
        if not pts or pts[-1] != (x, y):
            pts.append((x, y))
    clean = []                                            # pixel-perfect line: drop L-corner pixels
    for i, q in enumerate(pts):
        if 0 < i < len(pts) - 1 and clean and abs(clean[-1][0] - pts[i + 1][0]) == 1 and abs(clean[-1][1] - pts[i + 1][1]) == 1:
            continue
        clean.append(q)
    pts = clean
    cv.fuse = pts                                         # drawn after the outline: a thin 1 px line
    return pts[-1]


def firecracker(lit=None):
    global FUSE_TIP
    cv = Canvas(CELL, CELL)
    tip = cracker(cv, CX - 6, BASE - 2, CX + 2, BASE - 10)
    FUSE_TIP = (tip[0] + .5, tip[1] - .5)
    cv.outline()
    cv.soften()
    for k, (x, y) in enumerate(cv.fuse):                 # no outline on the fuse, so the wave reads
        cv.c(x, y, RAMP['fuse'][1 if k % 4 == 3 else 2], 'fuse')
    if lit is not None:                                      # fizzing sparks at the fuse tip
        r = random.Random(lit * 13 + 5)
        cv.c(tip[0], tip[1], FIRE[0], 'gold')
        cv.c(tip[0] + 1, tip[1] - 1, FIRE[1], 'gold')
        for _ in range(5 + lit % 2 * 2):
            a = r.uniform(-math.pi, 0.2)
            d = r.uniform(1.5, 4.5)
            x, y = round(tip[0] + math.cos(a) * d), round(tip[1] - 1 + math.sin(a) * d)
            if cv.get(x, y) is None:
                cv.c(x, y, FIRE[r.choice((0, 1, 1, 2))], 'gold')
    return cv


def blast(f):
    """Explosion frame f (0–7), centred at (CX, BC)."""
    cv = Canvas(CELL, CELL)
    BC = BLAST_Y
    r = random.Random(100 + f)
    rr = random.Random(7)                                    # fixed directions for spikes/shreds
    if f <= 4:                                               # fireball with spikes
        rad = [5, 9, 12, 13, 12][f]
        spikes = [(i * 2 * math.pi / 10 + rr.uniform(-.2, .2), rr.uniform(1.3, 1.65)) for i in range(10)]
        for y in range(CELL):
            for x in range(CELL):
                dx, dy = x + .5 - CX, (y + .5 - BC) * 1.08
                d = math.hypot(dx, dy)
                a = math.atan2(dy, dx)
                reach = rad
                for sa, sl in spikes:
                    da = abs((a - sa + math.pi) % (2 * math.pi) - math.pi)
                    if da < 0.28:
                        reach = max(reach, rad * (sl - da * 1.6))
                if d <= reach and y <= BASE:
                    k = d / max(1, reach)
                    heat = [0.0, 0.25, 0.45, 0.6, 0.75][f] + k * 0.7 + r.uniform(-.08, .08)
                    i = min(5, max(0, int(heat * 5)))
                    if f >= 4 and k < 0.4:                  # the core starts turning to smoke
                        cv.c(x, y, SMOKE[1 if f == 3 else 2], 'dark')
                    else:
                        cv.c(x, y, FIRE[i], 'dark')
    # shreds of red paper and gold sparks flying outwards on arcs
    for n in range(14):
        a = rr.uniform(-math.pi, 0.15 * math.pi)
        v = rr.uniform(0.8, 1.3)
        if f < 1:
            continue
        t = f / 7
        d = 6 + v * 20 * t
        x = CX + math.cos(a) * d
        y = BC + math.sin(a) * d * 0.9 + 22 * t * t              # gravity pulls them down
        x, y = round(x), round(y)
        if not (0 <= x < CELL and 0 <= y <= BASE):
            continue
        if n % 3 == 0:
            if f < 7:
                cv.c(x, y, FIRE[1 if f < 5 else 2], 'gold')
        else:
            col = RAMP['cracker'][3 if (n + f) % 2 else 2]
            cv.c(x, y, col, 'cracker')
            if (n + f) % 3 == 0:
                cv.c(x + 1, y, RAMP['cracker'][1], 'cracker')
    if f >= 4:                                               # smoke puffs rising and thinning
        t = (f - 4) / 3
        for k, (dx, dy, rad) in enumerate(((-5, -3, 6), (5, -2, 5), (0, -8, 6), (-2, 2, 5))):
            rad = rad * (1 + 0.25 * t) - (2.5 if f == 7 else 0)
            cy = BC + dy - 6 * t
            for y in range(CELL):
                for x in range(CELL):
                    d = math.hypot(x + .5 - CX - dx, y + .5 - cy)
                    if d <= rad and y <= BASE:
                        tone = 0 if (x - CX - dx) + (y - cy) < -rad * .6 else (1 if d < rad * .7 else 2)
                        tone = min(3, tone + (f - 4) // 2)
                        if f == 7 and (x + y) % 2:                # last frame: thin, broken up
                            continue
                        cv.c(x, y, SMOKE[tone], 'dark')
    return cv


def blast_light(f):
    BC = BLAST_Y
    s = [1.0, 1.0, 0.85, 0.6, 0.35, 0.18, 0.08, 0.0][f]
    rad = [10, 16, 20, 22, 22, 22, 22, 22][f]
    A = [[0.0] * CELL for _ in range(CELL)]
    for y in range(CELL):
        for x in range(CELL):
            d = math.hypot(x + .5 - CX, y + .5 - BC)
            A[y][x] = max(0.0, 1 - d / rad) ** 1.4 * s
    return A


THROW_FR = 8
SPIN_C = (CX, CELL // 2)                                   # throw frames spin round the cell centre


def firecracker_throw(f):
    """Thrown: the lit cracker tumbling, 45° per frame, fuse sparking, a few sparks trailing."""
    global FUSE_TIP
    cv = Canvas(CELL, CELL)
    a = -math.pi / 4 + f * 2 * math.pi / THROW_FR         # frame 0 = the resting diagonal
    hx, hy = math.cos(a) * 5.5, math.sin(a) * 5.5
    cx, cy = SPIN_C
    tip = cracker(cv, cx - hx, cy - hy, cx + hx, cy + hy)
    FUSE_TIP = (tip[0] + .5, tip[1] + .5)
    cv.outline()
    cv.soften()
    for k, (x, y) in enumerate(cv.fuse):
        cv.c(x, y, RAMP['fuse'][1 if k % 4 == 3 else 2], 'fuse')
    r = random.Random(f * 7 + 1)
    cv.c(tip[0], tip[1], FIRE[0], 'gold')
    for _ in range(5):                                    # sparks round the burning tip
        d, b = r.uniform(1.2, 3.2), r.uniform(0, 2 * math.pi)
        x, y = round(tip[0] + math.cos(b) * d), round(tip[1] + math.sin(b) * d)
        if cv.get(x, y) is None:
            cv.c(x, y, FIRE[r.choice((0, 1, 1, 2))], 'gold')
    for k in range(3):                                    # sparks left behind (it flies right, to the enemies)
        x, y = round(tip[0] - 3 - k * 3 + r.uniform(-1, 1)), round(tip[1] + r.uniform(-1.5, 1.5))
        if cv.get(x, y) is None:
            cv.c(x, y, FIRE[2 + (k > 0)], 'gold')
    return cv


def throw_light(f):
    firecracker_throw(f)
    tx, ty = FUSE_TIP
    A = [[0.0] * CELL for _ in range(CELL)]
    for y in range(CELL):
        for x in range(CELL):
            d = math.hypot(x + .5 - tx, y + .5 - ty)
            A[y][x] = max(0.0, 1 - d / 7) ** 1.5 * (0.55 if f % 2 else 0.45)
    return A


def fuse_light(f):
    tx, ty = FUSE_TIP
    A = [[0.0] * CELL for _ in range(CELL)]
    s = 0.55 if f % 2 else 0.45
    for y in range(CELL):
        for x in range(CELL):
            d = math.hypot(x + .5 - tx, y + .5 - ty)
            A[y][x] = max(0.0, 1 - d / 7) ** 1.5 * s
    return A


KINDS = [  # name, frames, fps, loop, draw(f), light(f) or None
    ('firecracker', 1, 1, True, lambda f: firecracker(), None),
    ('firecracker_lit', 4, 16, True, lambda f: firecracker(f), fuse_light),
    ('firecracker_blow', 8, 16, False, blast, blast_light),
    ('firecracker_throw', THROW_FR, 16, True, firecracker_throw, throw_light),
]
BOSS_DAMAGE = 3        # Joakim, 1 Dec: a firecracker does triple damage to Kaos-trikken


def build(root):
    cols = max(k[1] for k in KINDS)
    sheet = Image.new('RGBA', (CELL * cols, CELL * len(KINDS)), (0, 0, 0, 0))
    light = Image.new('RGBA', sheet.size, (0, 0, 0, 0))
    sprites = {}
    for row, (name, n, fps, loop, fn, lf) in enumerate(KINDS):
        boxes = []
        for c in range(n):
            im = fn(c).image()
            boxes.append(im.getbbox())
            sheet.alpha_composite(im, (c * CELL, row * CELL))
            if lf:
                light.alpha_composite(field_image(lf(c), rgb('#ffb04a'), blur=1.6), (c * CELL, row * CELL))
        boxes = [b for b in boxes if b]
        w = max(b[2] for b in boxes) - min(b[0] for b in boxes)
        h = max(b[3] for b in boxes) - min(b[1] for b in boxes)
        sprites[name] = {'row': row, 'frames': n, 'fps': fps, 'w': w, 'h': h, 'loop': loop, 'light': lf is not None}
    meta = {'cell': [CELL, CELL], 'blast': [CX, BLAST_Y], 'spin': list(SPIN_C), 'boss_damage': BOSS_DAMAGE,
            'sprites': sprites}
    sheet.save(root / 'firecrackers.png')
    light.save(root / 'firecrackers-light.png')
    (root / 'firecrackers.json').write_text(json.dumps(meta, indent=1) + '\n')
    for k, m in sprites.items():
        print(f"  {k:17s} {m['w']:2d} × {m['h']:2d}  frames {m['frames']}")


if __name__ == '__main__':
    import sys
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / 'assets' / 'sprites')
