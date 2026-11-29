#!/usr/bin/env python3
"""Burning Tokyoslo trees: the two cherry trees (sakura, sakura2) on fire, 8 looping frames, girl scale.

  sakura_burning   the big spreading cherry tree, crown engulfed: the leaves are scorched brown, eaten
                   into holes, glowing through from inside, with flame tongues climbing out of the top . ≈ 90 px
  sakura2_burning  the smaller cherry tree, catching fire from the left: the left half is ablaze, the right
                   half dry, scorched leaves just starting to glow ................................. ≈ 85 px

Same skeleton and crown clumps as the cherry trees in trees.py (same seeds), but no pink: the crown is
dried/scorched foliage whose heat field rises through it every frame (charred leaves -> glowing ember ->
orange -> yellow-white), holes burned through it show the glowing branches, the bark is charred with
pulsing ember cracks, and flame tongues and sparks rise from the crown. The fire is part of the tree,
not an overlay. Flames use the FIRE palette of fire.py/flames.py and, like them, have no outline.

Drawn into the trees sheet by trees.py (one column per frame, frames/fps in trees.json), plus a glow
layer assets/sprites/trees-light.png: one (CELL + 2*LP)² cell per tree row/frame, empty for the static
trees; draw with `screen` after the tree, same frame, offset by -LP (`light_pad` in trees.json).
"""
import math
import random
from PIL import Image, ImageFilter

import trees as T
from props import Canvas, RAMP, rgb, mix

FRAMES, FPS = 8, 10
LP = 28                    # glow padding: wide enough that the blurred falloff reaches 0 inside the cell
FIRE = [rgb(c) for c in ('#fff6c8', '#ffd84a', '#ff8a1a', '#e2401a', '#8a1810')]
GLOW = (0xff, 0x7a, 0x22)
R = lambda *c: [rgb(x) for x in c]
RAMP.update({
    'barkC': R('#070303', '#120807', '#1e100b', '#2c1810', '#3c2216', '#523022'),   # charred bark
    'leafB': R('#140806', '#2a120a', '#46200e', '#663212', '#8a4a18', '#a8642a'),   # scorched dry leaves
    'ember': R('#3a0806', '#6a140c', '#a02410', '#d8401a', '#ff7a1a', '#ffc040'),   # glowing
})
TAU = 2 * math.pi


def hsh(x, y, s=0):
    return (((x * 73856093) ^ (y * 19349663) ^ (s * 83492791)) % 1009) / 1009


def crown_field(tips, seed, r0, r1, extra, squash):
    """the crown of trees.crown (same random sequence), as {(x, y): (light, d)} instead of drawn pixels"""
    rnd = random.Random(seed)
    clumps = [(x + rnd.uniform(-2, 2), y + rnd.uniform(-2, 1), rnd.uniform(r0, r1)) for x, y in tips]
    for _ in range(extra):
        a, b = rnd.sample(tips, 2)
        t = rnd.random()
        clumps.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + rnd.uniform(-2, 3), rnd.uniform(r0, r1)))
    clumps.sort(key=lambda c: c[1])
    field = {}
    for cx, cy, r in clumps:
        for y in range(math.floor(cy - r), math.ceil(cy + r) + 1):
            for x in range(math.floor(cx - r), math.ceil(cx + r) + 1):
                dx, dy = (x - cx) / r, (y - cy) / (r * squash)
                d = dx * dx + dy * dy
                if d > 1 or (d > 0.75 and (x * 7 + y * 13) % 5 == 0):
                    continue
                field[(x, y)] = (-(dx * 0.55 + dy * 0.85), d)
    return field


def rising(x, y, f, seed):
    """looping noise that drifts upwards (phase grows with the frame, so constant-phase lines move up)"""
    p = f / FRAMES * TAU
    return (math.sin(0.31 * x + 0.52 * y + p + seed)
            + 0.7 * math.sin(-0.27 * x + 0.71 * y + 2 * p + seed * 1.7)
            + 0.5 * math.sin(0.61 * x + 0.38 * y + p + seed * 2.3)) / 2.2


class Heat:
    """flame pixels as FIRE indices (0 hottest); the hottest wins"""
    def __init__(self):
        self.h = {}

    def put(self, x, y, i):
        i = max(0, min(4, i))
        if 0 <= x < T.CELL_W and 1 <= y < T.CELL_H and i < self.h.get((x, y), 9):
            self.h[(x, y)] = i


def heat_idx(v):
    return 0 if v > 0.78 else 1 if v > 0.55 else 2 if v > 0.33 else 3 if v > 0.14 else 4


def tongue(hm, cx0, base, w, h, f, seed, speed=1):
    """a flickering teardrop flame (fire.py's recipe) with a rounded bottom, rooted inside the crown"""
    r = random.Random(seed * 100 + f)
    ph = f * speed / FRAMES * TAU + seed
    h = h * (0.82 + 0.18 * math.sin(ph * 2) + 0.08 * math.sin(ph * 3 + 1))
    tip = cx0
    n = max(2, round(h))
    for y in range(n):
        t = y / (n - 1)
        half = w / 2 * (1 - t ** 1.2) * (0.85 + 0.15 * math.sin(ph * 2 + t * 6)) + 0.5
        cx = cx0 + math.sin(ph + t * 4.5) * min(2.4, w / 4) * t + math.sin(ph * 3 + t * 9) * 0.7 * t
        tip = cx
        for x in range(int(cx - half - 1), int(cx + half + 2)):
            d = abs(x + 0.5 - cx) / max(half, 0.6)
            if d <= 1:
                hm.put(x, base - y, heat_idx((1 - d) * (1 - t * 0.8) + 0.12 + r.uniform(-0.07, 0.07)))
    rb = w / 2 * (0.85 + 0.15 * math.sin(ph * 2)) + 0.5     # a rounded bottom: half a disc under the base
    for dy in range(1, math.ceil(rb * 0.8) + 1):
        half = rb * math.sqrt(max(0.0, 1 - (dy / (rb * 0.8 + 0.5)) ** 2))
        for x in range(int(cx0 - half - 1), int(cx0 + half + 2)):
            d = abs(x + 0.5 - cx0) / max(half, 0.6)
            if d <= 1:
                hm.put(x, base + dy, heat_idx((1 - d) * (1 - dy / (rb + 1)) * 0.9 + 0.12 + r.uniform(-0.07, 0.07)))
    if r.random() < 0.7:                                    # a loose lick above the tip
        tx, ty = round(tip + r.uniform(-1, 1)), base - n - r.randint(1, 3)
        for k in range(r.randint(1, 2)):
            hm.put(tx, ty - k, 2 + k)


SPECS = {
    # name: base tree's grow args, crown args, side bias (heat added per px of x from the centre), seed
    'sakura_burning':  dict(grow=(7, 20, 0.58, 3, 14), gk=dict(shrink=0.8, wide=1.25, lean=1),
                            crown=(2, 7, 10, 30, 0.8), bias=0.0, base=0.18, tongues=8, tall=(10, 30), seed=1),
    'sakura2_burning': dict(grow=(17, 18, 0.55, 3, 12), gk=dict(shrink=0.8, wide=1.1),
                            crown=(9, 7, 10, 24, 0.85), bias=-0.022, base=0.0, tongues=5, tall=(12, 20), seed=4),
}
ORDER = list(SPECS)


def frame(name, f):
    s = SPECS[name]
    segs, tips = T.grow(*s['grow'], **s['gk'])
    cv = Canvas(T.CELL_W, T.CELL_H)
    T.draw_wood(cv, segs, 'barkC')
    wood = [(x, y) for y in range(cv.h) for x in range(cv.w) if cv.mat[y][x] == 'barkC']
    field = crown_field(tips, *s['crown'])
    sd = s['seed']
    cx_tree = T.CX

    def heat(x, y):
        """how hot the crown is at (x, y): interior and the burning side hotter, rising flicker"""
        light, d = field[(x, y)]
        v = 0.42 * rising(x, y, f, sd) + 0.28 * (hsh(x, y, sd) - 0.5) + 0.3 * (1 - d) + s['base']
        v += min(0.16, s['bias'] * (x - cx_tree))
        return v

    # burned-through holes (fixed, so the crown keeps its shape), more on the hot side
    hot = {p: heat(*p) for p in field}

    def hole(x, y):
        light, d = field[(x, y)]
        k = 0.08 + 0.22 * max(0.0, min(1.0, 0.3 + s['bias'] * (x - cx_tree) * 5)) if s['bias'] else 0.26
        return d < 0.85 and hsh(x // 2, y // 2, sd + 7) < k

    # glowing cracks in the charred bark, pulsing (drawn first so crown covers them)
    for x, y in wood:
        hv = hsh(x, y, sd + 3)
        if hv < 0.16 or (y < T.GY - 14 and hv < 0.3):
            pulse = 0.5 + 0.5 * math.sin(f / FRAMES * TAU * (1 + (hv * 100) % 2) + hv * 40)
            cv.set(x, y, 'ember', 1 + round(pulse * 3))

    for (x, y), (light, d) in field.items():
        if hole(x, y):
            continue
        v = hot[(x, y)]
        if v > 0.36:                                         # burning: becomes flame further down
            continue
        if v > 0.2:
            cv.set(x, y, 'ember', 2 + (v > 0.28) + (v > 0.33))
        elif v > 0.1:
            cv.set(x, y, 'ember', 1 + (light > 0.2))
        else:
            n = hsh(x, y, 11) - 0.5
            lv = light * 0.7 + n * 0.45 - d * 0.35
            cv.set(x, y, 'leafB', 5 if lv > 0.55 else 4 if lv > 0.18 else 3 if lv > -0.2 else 2 if lv > -0.55 else 1)
    cv.outline()
    cv.soften()

    hm = Heat()
    # the hottest crown pixels are flames themselves
    for (x, y), v in hot.items():
        if v > 0.36 and not hole(x, y):
            hm.put(x, y, heat_idx(v - 0.12))
    # flame tongues climbing out of the crown top
    xs = [x for x, _ in field]
    x0, x1 = min(xs), max(xs)
    top = {}
    for (x, y) in field:
        top[x] = min(top.get(x, 999), y)
    rnd = random.Random(sd * 13)
    for i in range(s['tongues']):
        t = (i + 0.5) / s['tongues']
        x = round(x0 + 4 + (x1 - x0 - 8) * t + rnd.uniform(-4, 4))
        side = s['bias'] * (x - cx_tree)                     # the cool side gets small or no tongues
        if side < -0.06 and i % 2:
            continue
        hgt = rnd.uniform(*s['tall']) * (1 - 2.2 * max(0.0, -side)) * (1 - 0.35 * abs(t - 0.5))
        if hgt < 5:
            continue
        base = top.get(x, top[min(top, key=lambda k: abs(k - x))]) + 5
        tongue(hm, x, base, rnd.uniform(6, 12) * (0.6 + hgt / 40), hgt, f, sd * 10 + i, speed=1 + (i % 3 == 0))
    # small flames licking out of the crown sides and up a limb
    for i, (x, y) in enumerate(tips):
        if hsh(round(x), round(y), sd + 5) < 0.35 and s['bias'] * (x - cx_tree) > -0.05:
            tongue(hm, round(x), round(y) + 3, 5, 8, f, sd * 31 + i, speed=2)
    fx, fy = round(segs[0][2]), round(segs[0][3])
    tongue(hm, fx - 1, fy + 4, 4, 7, f, sd * 47, speed=2)    # at the fork of the trunk
    # sparks rising (looping: position from (f / FRAMES + offset) mod 1)
    srnd = random.Random(sd * 99)
    ytop = min(top.values())
    for k in range(12):
        sx, off, spd = srnd.uniform(x0 + 4, x1 - 4), srnd.random(), srnd.uniform(0.8, 1.2)
        if s['bias'] * (sx - cx_tree) < -0.08:
            continue
        t = (f / FRAMES * (1 if spd < 1 else 2) + off) % 1
        y = ytop + 6 - t * 26
        x = sx + math.sin(t * TAU + off * 9) * 3
        if y >= 1:
            hm.put(round(x), round(y), 1 if t < 0.4 else 2 if t < 0.75 else 3)

    for (x, y), i in hm.h.items():
        cv.c(x, y, FIRE[i], 'fire')
    return cv.image(), hm


def light(hm, f):
    """soft orange glow round the flames and embers, flickering a little; cell padded LP each side"""
    a = Image.new('L', (T.CELL_W + 2 * LP, T.CELL_H + 2 * LP), 0)
    for (x, y), i in hm.h.items():
        a.putpixel((x + LP, y + LP), (255, 230, 190, 120, 60)[i])
    a = a.filter(ImageFilter.GaussianBlur(7))
    e = a.getpixel                                        # the falloff must have died out at the cell edge
    w, h = a.size
    assert max(max(e((x, 0)), e((x, h - 1))) for x in range(w)) == 0 and max(max(e((0, y)), e((w - 1, y))) for y in range(h)) == 0, 'glow clipped'
    k = 2.4 + 0.35 * math.sin(f / FRAMES * TAU * 2)
    a = a.point(lambda v: int(150 * (1 - math.exp(-v * k / 150))))   # soft knee, no flat clipped plateau
    out = Image.new('RGBA', a.size, GLOW + (0,))
    out.putalpha(a)
    return out


def frames(name):
    """[(sprite, glow)] × FRAMES"""
    out = []
    for f in range(FRAMES):
        im, hm = frame(name, f)
        out.append((im, light(hm, f)))
    return out
