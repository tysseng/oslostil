#!/usr/bin/env python3
"""Kaos level (Rampage homage): smashable middle-background landmarks.

Simplified, chunky Rampage-style versions of Postgirobygget, Rådhuset and MUNCH, drawn 1:1 on the pixel grid
(no scaling), flat front elevations with a #151a22 outline and 3-tone shading lit from the top left.
Scale: about 1.1 px per metre (Postgiro 122 px tall), so a 40 px monster covers ~7 floors like in Rampage.

Each building is one PNG with four frames side by side (stage 0 intact, 1 cracked, 2 broken, 3 holes) of the same
size. The game damages the building cell by cell: a cell is an 8 × 8 square of the image, and the game draws each
cell from the frame that matches that cell's damage (drawImage with a source rect). Edge cells at stage 3 have
transparent bites so the silhouette gets chewed.

Writes
  assets/backgrounds/kaos-postgiro.png, kaos-radhuset.png, kaos-munch.png   (4 frames each, w*4 × h)
  assets/backgrounds/kaos-postgiro-rubble.png                               (rubble heap left after the fall)
  assets/backgrounds/kaos-buildings.json
Usage: python3 tools/kaos/buildings.py [--sheet out.png]
"""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from px import Canvas, INK, hexc, mix, dark, light, rng, contact  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'backgrounds'
CELL = 8
STAGES = 4

# Colours graded for Kollektivkaos (burning Tokyoslo: sky #2a0700 → #a33a06, street plums #14050c–#34101a,
# lit windows #b07438): dark dusk materials a step lighter than the Tokyoslo street, glass reflecting the orange sky.
GLASS_D, GLASS_M, GLASS_L, GLASS_H = hexc('#140810'), hexc('#26121c'), hexc('#4a2228'), hexc('#8a4a32')
LIT, LIT2 = hexc('#b07438'), hexc('#dca050')
HOLE, HOLE2, EMBER = hexc('#0a0206'), hexc('#160810'), hexc('#c0501a')
GLASSY = {GLASS_D, GLASS_M, GLASS_L, GLASS_H, LIT, LIT2}


# ---------------------------------------------------------------- Postgirobygget
def postgiro():
    W, H = 66, 122
    c = Canvas(W, H)
    B = [hexc('#7e4e2c'), hexc('#5e3620'), hexc('#422218'), hexc('#2c1410')]   # bronze at dusk light, mid, dark, deep
    r = rng(11)

    def slab(x0, w, top, seed):
        rr = rng(seed)
        x1 = x0 + w - 1
        c.rect(x0, top, w, H - top, B[1])
        crown = top + 11
        # all-glass top floors: vertical glass bars
        for y in range(top + 1, crown):
            for x in range(x0 + 1, x1):
                k = (x - x0) % 3
                col = GLASS_M if k else GLASS_D
                if y == top + 1 or y == (top + crown) // 2:
                    col = GLASS_D
                c.px(x, y, col)
        for x in range(x0 + 1, x1, 3):
            c.px(x + 1, top + 2, GLASS_H)
        c.hline(x0 + 1, x1 - 1, crown, B[0])
        c.hline(x0 + 1, x1 - 1, crown + 1, B[2])
        # storeys: 5 px each = 2 px bronze spandrel + 3 px ribbon window, mullions every 5 px
        y = crown + 2
        while y + 5 <= H - 9:
            c.hline(x0 + 1, x1 - 1, y, B[0])
            c.hline(x0 + 1, x1 - 1, y + 1, B[1])
            lit_run = rr.random() < 0.08
            for x in range(x0 + 1, x1):
                m = (x - x0 - 1) % 5
                for k in range(3):
                    if m == 4:
                        col = B[2]
                    elif lit_run:
                        col = LIT if k else mix(LIT, B[2], .35)
                    else:
                        col = GLASS_D if k == 0 else GLASS_M
                    c.px(x, y + 2 + k, col)
                if m == 0 and not lit_run:
                    c.px(x, y + 3, GLASS_L)
            y += 5
        # lobby
        c.rect(x0 + 1, y, w - 2, H - y, B[3])
        for x in range(x0 + 2, x1 - 1):
            for yy in range(y + 2, H):
                c.px(x, yy, LIT2 if (x - x0) % 6 not in (0, 1) and yy > y + 3 else B[2])
        c.hline(x0 + 1, x1 - 1, y, B[0])
        c.hline(x0 + 1, x1 - 1, y + 1, B[2])
        # side shading: light left edge, darker right edge (top-left light)
        for yy in range(top + 1, H):
            if c.get(x0 + 1, yy) in (B[1], B[2]):
                c.px(x0 + 1, yy, B[0])
            for dx in (1, 2):
                v = c.get(x1 - dx, yy)
                c.px(x1 - dx, yy, dark(v, .35 if dx == 1 else .18))

    slab(0, 31, 12, 3)        # left slab (103 m)
    slab(35, 31, 0, 4)        # right slab (111 m)
    # glazed core between them, a bit lower than the left slab
    for y in range(20, H):
        for x in range(31, 35):
            c.px(x, y, GLASS_L if (y // 3) % 2 == 0 and x in (32, 33) else GLASS_M)
    c.hline(31, 34, 20, B[0])
    c.outline_inside(INK)
    return c, dict(name='postgiro', falls=True)


# ---------------------------------------------------------------- Rådhuset
def radhuset():
    """Traced from the elevation master radhuset.v2 and the photos: a wide brick block, blank upper wall,
    one row of big windows over a stone balcony rail, a row of small stone-framed windows, a pale stone ground
    floor with tall windows; two towers standing on the roof, windows only near their tops (west: long slit,
    spire; east: clock over four tall windows on a ledge), the right quarter of each tower in shade."""
    W, H = 125, 98
    c = Canvas(W, H)
    K = [hexc('#7a3226'), hexc('#5c221e'), hexc('#421618'), hexc('#2c0e12')]   # brick at dusk
    S = [hexc('#9a7a66'), hexc('#7a5a4e'), hexc('#56383a')]                   # stone, lit warm
    G = [hexc('#e0a848'), hexc('#a87428'), hexc('#6a4418')]                   # gold
    STAT = hexc('#2e3434')                                                     # bronze statue
    TOWERS = (19, 88)
    TW = 23
    r = rng(5)

    def glass(x, y, w, h, lit, mull=True):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                col = (LIT if lit else GLASS_M)
                if yy == y:
                    col = mix(col, INK, .45)
                if mull and w >= 4 and xx == x + w // 2:
                    col = mix(col, INK, .3) if lit else GLASS_D
                if mull and h >= 6 and yy == y + h // 3:
                    col = mix(col, INK, .3) if lit else GLASS_D
                c.px(xx, yy, col)
        if not lit:
            c.px(x, y + 1, GLASS_L)
        elif w > 1:
            c.px(x, y + 1, LIT2)

    # ---- block
    c.rect(0, 38, W, H - 38, K[1])
    c.hline(0, W - 1, 38, S[0])                      # roof cornice
    for y in range(39, 86):                          # sparse brick courses
        for x in range(W):
            if (x * 7 + y * 13) % 29 == 0:
                c.px(x, y, mix(K[1], K[2], .6))
    c.hline(0, W - 1, 67, K[2])
    for k in range(15):                              # big windows in dark frames
        x = 4 + 8 * k
        c.rect(x, 68, 5, 8, K[3])                     # dark reveal, 3 px brick piers between
        glass(x, 69, 5, 7, r.random() < .3)
    c.hline(1, W - 2, 76, S[0])                      # balcony rail
    c.hline(1, W - 2, 77, S[2])
    c.hline(0, W - 1, 79, K[2])
    for k in range(15):                              # small windows, pale stone frames
        x = 5 + 8 * k
        c.rect(x - 1, 80, 5, 5, S[0])
        glass(x, 81, 3, 3, r.random() < .3, mull=False)
    c.hline(0, W - 1, 86, S[2])                      # stone ground floor
    c.rect(0, 87, W, H - 87, S[1])
    c.hline(0, W - 1, 87, S[0])
    for x0 in (14, 58, 102):                          # blank gold plaques
        c.hline(x0, x0 + 7, 88, G[1])
    for k in range(15):
        glass(4 + 8 * k, 90, 5, 8, r.random() < .4)
    for y in range(39, H):                           # block ends
        if c.get(1, y) == K[1]:
            c.px(1, y, K[0])
    # statue on the east part of the wall (the man with raised arms), dark bronze
    sx = 100
    fig = ['X...X', '.X.X.', '..X..', '.XXX.', 'X.XX.X'[:5], '.XXX.', '.XXX.', '..XX.', '..XX.', '..X..']
    for dy, row in enumerate(fig):
        for dx, ch in enumerate(row):
            if ch == 'X':
                c.px(sx - 2 + dx, 42 + dy, STAT)
    for dx in (-6, -5, 5, 6):                        # the two small reliefs beside it
        c.px(sx + dx, 49, STAT); c.px(sx + dx, 50, STAT)
    # ---- towers
    for tx in TOWERS:
        c.rect(tx, 10, TW, 28, K[1])
        for y in range(10, 38):
            c.px(tx, y, K[0])
            for x in range(tx + TW - 6, tx + TW):    # side face in shade
                c.px(x, y, K[2] if x > tx + TW - 6 else mix(K[1], K[2], .5))
        c.hline(tx - 1, tx + TW, 9, S[0])            # parapet
        for k in range(5):                            # row of small top windows
            glass(tx + 2 + 4 * k, 12, 2, 2, r.random() < .3, mull=False)
    tx = TOWERS[0]                                    # west tower: spire, long slit, flanking windows
    c.vline(tx + 11, 0, 8, K[3])
    c.hline(tx + 10, tx + 12, 1, K[3])
    glass(tx + 10, 16, 2, 20, True, mull=False)
    for xx in range(tx + 10, tx + 12):
        for yy in range(17, 36, 3):
            c.px(xx, yy, mix(LIT, INK, .35))
    for x in (tx + 3, tx + 7, tx + 14):
        glass(x, 23, 2, 4, r.random() < .4, mull=False)
    glass(tx + 3, 30, 2, 5, r.random() < .4, mull=False)
    tx = TOWERS[1]                                    # east tower: clock, four tall windows on a ledge
    cx, cy, R = tx + 9.5, 22.5, 4.6
    for y in range(int(cy - R) - 1, int(cy + R) + 2):
        for x in range(int(cx - R) - 1, int(cx + R) + 2):
            d = math.hypot(x + .5 - cx, y + .5 - cy)
            if d <= R - 1.2:
                c.px(x, y, hexc('#1e1418'))
            elif d <= R:
                c.px(x, y, G[0] if (x - cx) + (y - cy) < -1 else (G[1] if (x - cx) + (y - cy) < 2 else G[2]))
    c.px(int(cx), int(cy) - 1, G[0]); c.px(int(cx), int(cy), G[0]); c.px(int(cx) - 1, int(cy) + 1, G[0])
    for k in range(4):
        glass(tx + 2 + 5 * k, 29, 2, 6, r.random() < .4, mull=False)
    c.hline(tx - 1, tx + TW, 35, S[0])
    c.outline_inside(INK)
    return c, dict(name='radhuset', falls=False)


# ---------------------------------------------------------------- MUNCH
def munch():
    W, H = 76, 116
    c = Canvas(W, H)
    A = [hexc('#7a5250'), hexc('#5a3a40'), hexc('#422834'), hexc('#2e1824')]   # aluminium reflecting the fire sky
    Cn = [hexc('#6a4a46'), hexc('#4e343a'), hexc('#36222c')]                   # wing concrete
    TX0, TW = 20, 46
    KINK = 46          # y of the bend: below it vertical, above it the top leans left
    LEAN = 16          # px the roof is shifted left

    def off(y):
        return round((KINK - y) * LEAN / KINK) if y < KINK else 0

    # low wing on the left
    WT = H - 30
    c.rect(0, WT, 26, H - WT, Cn[1])
    c.hline(0, 25, WT, Cn[0])
    for y in range(WT + 6, H - 2, 8):
        c.rect(2, y, 22, 3, GLASS_M)
        c.hline(2, 23, y, GLASS_D)
        for x in range(2, 24, 4):
            c.px(x, y + 1, GLASS_L)
    c.rect(4, H - 7, 18, 7, GLASS_D)
    for x in range(5, 21, 3):
        c.vline(x, H - 5, H - 1, LIT2)
    # tower
    for y in range(0, H):
        o = off(y)
        for x in range(TX0 - o, TX0 - o + TW):
            u = x - (TX0 - o)                       # position across the facade, follows the lean
            rib = u % 4
            col = A[1] if rib in (1, 2) else (A[0] if rib == 0 else A[2])
            if y % 9 == 0:
                col = A[2]                             # horizontal panel joint
            if u >= TW - 3:
                col = dark(col, .25 if u == TW - 1 else .12)
            c.px(x, y, col)
    # the top (leaning part) is lighter: it tips towards the light
    for y in range(0, KINK):
        o = off(y)
        for x in range(TX0 - o, TX0 - o + TW):
            c.px(x, y, mix(c.get(x, y), A[0], .25))
    # glass bands: the top floor and the bend, plus scattered windows
    for y0, h in ((4, 4), (KINK - 2, 4)):
        for y in range(y0, y0 + h):
            o = off(y)
            for x in range(TX0 - o + 2, TX0 - o + TW - 2):
                u = x - (TX0 - o)
                col = GLASS_D if y == y0 else (LIT if (u // 6) % 3 == 1 else GLASS_M)
                if u % 6 == 0:
                    col = A[3]
                c.px(x, y, col)
    r = rng(8)
    for y in range(14, H - 10, 9):
        if KINK - 4 <= y <= KINK + 3:
            continue
        for k in range(2):
            u = r.randint(3, TW - 10)
            o = off(y + 3)
            lit = r.random() < .35
            for yy in range(y + 2, y + 6):
                for xx in range(u, u + 6):
                    c.px(TX0 - off(yy) + xx, yy, (LIT if lit else GLASS_M) if yy > y + 2 else GLASS_D)
            c.px(TX0 - off(y + 3) + u, y + 3, GLASS_L if not lit else LIT2)
    # ground floor glazing
    for y in range(H - 8, H):
        for x in range(TX0 + 2, TX0 + TW - 2):
            c.px(x, y, GLASS_D if y == H - 8 else (LIT2 if (x - TX0) % 5 else A[3]))
    # roof edge highlight
    c.hline(TX0 - LEAN, TX0 - LEAN + TW - 1, 0, A[0])
    c.outline_inside(INK)
    return c, dict(name='munch', falls=False)


# ---------------------------------------------------------------- damage frames
def cells_of(c):
    out = []
    for cy in range(0, c.h, CELL):
        for cx in range(0, c.w, CELL):
            n = sum(1 for y in range(cy, min(cy + CELL, c.h)) for x in range(cx, min(cx + CELL, c.w)) if c.solid(x, y))
            if n >= CELL * CELL * 0.35:
                out.append((cx // CELL, cy // CELL))
    return out


def damaged(base, cells, stage, seed):
    """Return a copy of `base` with every listed cell at damage `stage` (1 cracked, 2 broken, 3 hole)."""
    c = Canvas(base.w, base.h)
    c.im = base.im.copy()
    c.p = c.im.load()
    orig = base
    for (gx, gy) in cells:
        r = rng(seed * 1000 + gx * 37 + gy * 101)
        x0, y0 = gx * CELL, gy * CELL
        inside = lambda x, y: x0 <= x < x0 + CELL and y0 <= y < y0 + CELL and orig.solid(x, y)
        # ---- cracks (stage >= 1): one or two random-walk cracks from a point near the centre
        cracks = []
        for _ in range(1 + (r.random() < .6)):
            x, y = x0 + r.randint(2, 5), y0 + r.randint(2, 5)
            dx, dy = r.choice((-1, 1)), r.choice((-1, 1))
            for _ in range(r.randint(4, 7)):
                cracks.append((x, y))
                if r.random() < .5:
                    x += dx
                else:
                    y += dy
                if r.random() < .25:
                    dx = -dx
        for x, y in cracks:
            if inside(x, y):
                v = orig.get(x, y)
                c.px(x, y, (240, 190, 140, 255) if v[:3] in [g[:3] for g in GLASSY] else dark(v, .55))
        if stage == 1:
            continue
        # ---- broken (stage >= 2): glass gone, a couple of chipped bites
        for y in range(y0, y0 + CELL):
            for x in range(x0, x0 + CELL):
                if inside(x, y) and orig.get(x, y) in GLASSY and r.random() < .85:
                    c.px(x, y, HOLE2 if (y - y0) % 4 else HOLE)
        for _ in range(r.randint(1, 2)):
            bx, by, br = x0 + r.uniform(1, 6), y0 + r.uniform(1, 6), r.uniform(1.0, 1.8)
            for y in range(y0, y0 + CELL):
                for x in range(x0, x0 + CELL):
                    d = math.hypot(x + .5 - bx, y + .5 - by)
                    if inside(x, y):
                        if d < br:
                            c.px(x, y, HOLE)
                        elif d < br + 1 and (x + .5 - bx) + (y + .5 - by) > 0:
                            c.px(x, y, light(orig.get(x, y), .25))
        if stage == 2:
            continue
        # ---- hole (stage 3): a jagged blob over most of the cell, embers at the bottom, chewed edges
        rad = [3.0 + r.uniform(-.4, 1.1) for _ in range(8)]
        cxh, cyh = x0 + CELL / 2 + r.uniform(-.7, .7), y0 + CELL / 2 + r.uniform(-.7, .7)

        def in_hole(x, y):
            a = math.atan2(y + .5 - cyh, x + .5 - cxh)
            k = (a + math.pi) / (2 * math.pi) * 8
            i = int(k) % 8
            t = k - int(k)
            rr = rad[i] * (1 - t) + rad[(i + 1) % 8] * t
            return math.hypot(x + .5 - cxh, y + .5 - cyh) < rr
        for y in range(y0, y0 + CELL):
            for x in range(x0, x0 + CELL):
                if not inside(x, y):
                    continue
                if in_hole(x, y):
                    edge = any(not orig.solid(x + dx, y + dy) for dx in (-2, -1, 0, 1, 2) for dy in (-1, 0, 1)
                               if not (y + dy >= orig.h))
                    if edge:
                        c.px(x, y, (0, 0, 0, 0))          # chewed silhouette
                    else:
                        c.px(x, y, EMBER if (not in_hole(x, y + 1) and r.random() < .7) else (HOLE if r.random() < .8 else HOLE2))
        # rim: light broken edge on the lower-right inner side of the hole (lit from the top left), dark on top-left
        for y in range(y0, y0 + CELL):
            for x in range(x0, x0 + CELL):
                if not inside(x, y) or in_hole(x, y):
                    continue
                if not c.solid(x, y):
                    continue
                if in_hole(x - 1, y) or in_hole(x, y - 1):
                    c.px(x, y, light(orig.get(x, y), .3))
                elif in_hole(x + 1, y) or in_hole(x, y + 1):
                    c.px(x, y, dark(orig.get(x, y), .5))
        # re-outline pixels next to new transparency
        for y in range(y0, y0 + CELL):
            for x in range(x0, x0 + CELL):
                if c.solid(x, y) and any(not c.solid(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, -1))):
                    c.px(x, y, INK)
    return c


def rubble(w, pal, seed=2):
    """A low heap of broken slab pieces, base on the bottom row."""
    h = 18
    c = Canvas(w, h)
    r = rng(seed)
    for x in range(w):
        t = abs(x - w / 2) / (w / 2)
        top = int(h - (h - 3) * (1 - t ** 1.6) - r.randint(0, 2))
        for y in range(max(0, top), h):
            c.px(x, y, pal[1])
    for _ in range(40):                               # chunks
        bx, by = r.randint(2, w - 4), r.randint(6, h - 2)
        bw, bh = r.randint(2, 6), r.randint(2, 3)
        if not c.solid(bx, by - 1):
            continue
        col = r.choice(pal[:3] + [GLASS_M, GLASS_D])
        for y in range(by, by + bh):
            for x in range(bx, bx + bw):
                if c.solid(x, y):
                    c.px(x, y, col)
        c.hline(bx, bx + bw - 1, by, light(col, .3))
    for _ in range(10):                               # rebar sticking out
        x = r.randint(4, w - 5)
        y = next((yy for yy in range(h) if c.solid(x, yy)), h - 1)
        for k in range(r.randint(2, 4)):
            c.px(x + (k if r.random() < .5 else 0), y - k, hexc('#3a3236'))
    for _ in range(14):
        x, y = r.randint(2, w - 3), r.randint(10, h - 1)
        if c.solid(x, y):
            c.px(x, y, EMBER if r.random() < .6 else LIT)
    c.outline_outside(lambda n: INK)
    c2 = Canvas(w, h)
    c2.im = c.im
    c2.p = c.p
    return c2


def build():
    meta = {}
    sheets = []
    for fn in (postgiro, radhuset, munch):
        base, info = fn()
        name = info['name']
        cells = cells_of(base)
        frames = [base] + [damaged(base, cells, s, seed=len(name) + s) for s in (1, 2, 3)]
        from PIL import Image
        strip = Image.new('RGBA', (base.w * STAGES, base.h), (0, 0, 0, 0))
        for i, f in enumerate(frames):
            strip.alpha_composite(f.im, (i * base.w, 0))
        OUT.mkdir(parents=True, exist_ok=True)
        strip.save(OUT / f'kaos-{name}.png')
        # climbing edges and roofs from the intact silhouette
        edges = []
        for y in range(0, base.h, 2):
            xs = [x for x in range(base.w) if base.solid(x, y)]
            if xs:
                edges.append([y, xs[0], xs[-1]])
        tops = [next((y for y in range(base.h) if base.solid(x, y)), None) for x in range(base.w)]
        roofs, x = [], 0
        while x < base.w:
            if tops[x] is None:
                x += 1
                continue
            x1 = x
            while x1 + 1 < base.w and tops[x1 + 1] == tops[x]:
                x1 += 1
            if x1 - x + 1 >= 6:
                roofs.append([x, x1, tops[x]])
            x = x1 + 1
        meta[name] = dict(
            file=f'kaos-{name}.png', w=base.w, h=base.h, stages=STAGES, cell=CELL,
            cells=[list(cc) for cc in cells], hits_per_cell=STAGES - 1, hp=len(cells) * (STAGES - 1),
            falls=info['falls'], collapse_at=round(len(cells) * (STAGES - 1) * .55) if info['falls'] else None,
            edges=edges, roofs=roofs,
        )
        sheets.append(frames)
    rb = rubble(78, [hexc('#7e4e2c'), hexc('#5e3620'), hexc('#422218'), hexc('#2c1410')])
    rb.im.save(OUT / 'kaos-postgiro-rubble.png')
    meta['postgiro']['rubble'] = dict(file='kaos-postgiro-rubble.png', w=rb.w, h=rb.h)
    (OUT / 'kaos-buildings.json').write_text(json.dumps(meta, separators=(',', ':')))
    return sheets, rb, meta


if __name__ == '__main__':
    sheets, rb, meta = build()
    for k, v in meta.items():
        print(k, v['w'], 'x', v['h'], 'cells', len(v['cells']), 'hp', v['hp'], 'roofs', v['roofs'])
    if '--sheet' in sys.argv:
        from PIL import Image
        out = sys.argv[sys.argv.index('--sheet') + 1]
        girl = Image.open(ROOT / 'assets/sprites/victoria.png').crop((0, 0, 24, 32))
        items = [f.im for fr in sheets for f in fr] + [rb.im]
        contact(items, scale=3, girl=girl).save(out)
