#!/usr/bin/env python3
"""Kaos-trikken's death: the boss bursts into its parts under a big explosion.

The flying is code; this makes the pieces and the effects.

  kaostrikken-parts.png    one row per part, 4 columns = the part turned 0°, 90°, 180°, 270° clockwise
                           (exact pixel turns, so a tumbling part stays crisp). Square cells, part centred.
  kaostrikken-boom.png     the big explosion, `boom` frames of BOOM × BOOM, centred on the cell centre
  kaostrikken-pops.png     small explosions to pepper over the body while it shudders (`die` anim)
  *-light.png              same grid, draw with `screen` after the sprite
  kaostrikken-death.json   all the numbers (see the Props/boss note in ART_BRIEF.md)

Each part's `cx, cy` is its centre in the boss cell (144 × 128, same as kaostrikken.png, facing left), so
part k starts at boss_cell_left + cx, boss_cell_top + cy and the assembled parts look like the `idle` frame.
`vx, vy` (game px/s), `spin` (quarter turns per second, + = clockwise) and `gravity` are suggestions.
The `die` shudder frames are in kaostrikken.png itself (tools/sprites/boss.py).
Usage: python3 tools/sprites/boss_death.py
"""
import json
import math
import random
from pathlib import Path
from PIL import Image, ImageChops
import boss as B
from boss import Painter, Pose, GREY, GREY_FAR, BLUE, BLUE_FAR, GLASS, REFL, YEL, YEL_DK, RED, RED_DK, OX, CW, CH
from props import field_image, rgb

ROOT = Path(__file__).resolve().parents[2] / 'assets' / 'sprites'
S = Pose(glow=0.4)          # idle frame 0 pose, lights dimmed


def outline(im):
    """The boss outline: OUT on the transparent pixels next to the part."""
    w, h = im.size
    a = Image.new('L', (w + 2, h + 2), 0)
    a.paste(im.split()[3].point(lambda v: 255 if v > 0 else 0), (1, 1))
    g = a
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        g = ImageChops.lighter(g, ImageChops.offset(a, dx, dy))
    ring = ImageChops.subtract(g, a).crop((1, 1, w + 1, h + 1))
    base = Image.new('RGBA', im.size, (0, 0, 0, 0))
    base.paste(Image.new('RGBA', im.size, B.OUT), (0, 0), ring)
    base.alpha_composite(im)
    return base


def part(fn, box=None):
    """Draw with fn(p) into a fresh boss cell; keep only `box` (layout coords x0, y0, x1, y1) if given."""
    p = Painter()
    fn(p)
    im = p.im
    if box:
        x0, y0, x1, y1 = box
        m = Image.new('L', im.size, 0)
        m.paste(255, (x0 + OX, y0, x1 + OX + 1, y1 + 1))
        im = Image.composite(im, Image.new('RGBA', im.size, (0, 0, 0, 0)), m)
    im = outline(im)
    bb = im.getbbox()
    return im.crop(bb), bb


def J(pt, s=S):
    return (pt[0] + s.ux, pt[1] + s.uy)


# ------------------------------------------------------------------ the parts (layout = boss.py)
def upper_arm(near):
    G = GREY if near else GREY_FAR
    sh = J((92, 58) if near else (32, 57)); el = J(S.near_el if near else S.far_el)
    def f(p):
        p.limb(sh, el, 8, G); p.piston((sh[0] + 3, sh[1] + 2), (el[0] + 3, el[1] - 2), G)
    return f


def forearm(near):
    G, Bl = (GREY, BLUE) if near else (GREY_FAR, BLUE_FAR)
    el = J(S.near_el if near else S.far_el); wr = J(S.near_wr if near else S.far_wr)
    def f(p):
        p.limb(el, wr, 12, Bl)
        mx, my = el[0] * .4 + wr[0] * .6, el[1] * .4 + wr[1] * .6
        p.line((mx - 4, my), (mx + 4, my), GLASS); p.line((mx - 4, my + 1), (mx + 4, my + 1), GLASS)
        fx, fy = wr; w, h = (13, 11) if near else (11, 10)
        p.panel(fx - w // 2 - 1, fy - 1, fx + w // 2, fy + h - 1, G, 2)
        for k in range(3):
            p.line((fx - w // 2 + 1, fy + 2 + k * 2), (fx - w // 2 + 5, fy + 2 + k * 2), G[3])
        p.rect(fx + w // 2 - 3, fy + 1, fx + w // 2 - 1, fy + 4, G[1])
    return f


def joint_wheel(pt, far, r=5):
    return lambda p: p.wheel(pt[0], pt[1], r, 0.4, far=far)


def leg_pts(near):
    hip = J((67 if near else 47, 99))
    return hip, (S.near_knee if near else S.far_knee), (S.near_ankle if near else S.far_ankle)


def thigh(near):
    G = GREY if near else GREY_FAR
    hip, kn, _ = leg_pts(near)
    def f(p):
        p.limb(hip, kn, 10, G); p.piston((hip[0] + 3, hip[1] + 1), (kn[0] + 3, kn[1] - 2), G)
    return f


def shin(near):
    Bl = BLUE if near else BLUE_FAR
    _, kn, an = leg_pts(near)
    def f(p):
        p.limb(kn, an, 12, Bl)
        p.line((an[0] - 5, an[1] - 2), (an[0] + 5, an[1] - 2), B.BLACK)
        p.line((kn[0] - 3, kn[1] + 6), (an[0] - 3, an[1] - 5), Bl[0])
    return f


def foot(near):
    G = GREY if near else GREY_FAR
    fx, fy = leg_pts(near)[2]
    def f(p):
        p.panel(fx - 13, fy - 1, fx + 8, fy + 3, G, 1)
        p.poly([(fx - 13, fy - 1), (fx - 16, fy + 3), (fx - 13, fy + 3)], G[3], G[4])
        p.rect(fx - 4, fy - 3, fx + 2, fy - 1, G[3], G[4])
        p.wheel(fx - 8, fy + 3, 3, 0, far=not near); p.wheel(fx + 4, fy + 3, 3, 0, far=not near)
    return f


HX, HY = 26 + S.ux, 7 + S.uy                      # head origin in boss.py
JAW = (HX - 1, HY + 36, HX + 35, HY + 43)         # skirt + coupler under the nose

# (name, draw, keep-box, z) — z is boss.py's draw order (low = behind)
PARTS = [
    ('arm_far_upper',  upper_arm(False), None, 0),
    ('arm_far_fore',   forearm(False), None, 1),
    ('wheel_far_elbow', joint_wheel(J(S.far_el), True), None, 2),
    ('shoulder_far',   lambda p: B.shoulder(p, S, False), None, 3),
    ('leg_far_thigh',  thigh(False), None, 4),
    ('leg_far_shin',   shin(False), None, 5),
    ('wheel_far_knee', joint_wheel(S.far_knee, True), None, 6),
    ('foot_far',       foot(False), None, 7),
    ('leg_near_thigh', thigh(True), None, 8),
    ('leg_near_shin',  shin(True), None, 9),
    ('wheel_near_knee', joint_wheel(S.near_knee, False), None, 10),
    ('foot_near',      foot(True), None, 11),
    ('pelvis',         lambda p: B.abdomen_pelvis(p, S), None, 12),
    ('hip_plate_far',  lambda p: B.hip_plates(p, S), (30, 90, 56, 112), 13),
    ('hip_plate_near', lambda p: B.hip_plates(p, S), (57, 90, 82, 112), 14),
    ('chest',          lambda p: B.chest(p, S), None, 15),
    ('head',           lambda p: B.head(p, S), (HX - 2, HY - 8, HX + 58, JAW[1] - 1), 16),
    ('jaw',            lambda p: B.head(p, S), JAW, 17),
    ('shoulder_near',  lambda p: B.shoulder(p, S, True), None, 18),
    ('arm_near_upper', upper_arm(True), None, 19),
    ('arm_near_fore',  forearm(True), None, 20),
    ('wheel_near_elbow', joint_wheel(J(S.near_el), False), None, 21),
]


# small debris bits, spawned at random points on the body (no fixed place)
def bit(draw):
    def f(p):
        draw(p)
    return f


BITS = [
    ('bit_bolt',  lambda p: (p.rect(60, 60, 63, 63, GREY[2], GREY[4]), p.px(61, 61, GREY[0]), p.px(62, 62, GREY[3])), 6),
    ('bit_glass', lambda p: (p.poly([(60, 60), (66, 61), (61, 67)], GLASS, B.OUT), p.line((61, 62), (63, 61), REFL)), 6),
    ('bit_plate', lambda p: (p.poly([(58, 62), (66, 60), (68, 64), (59, 66)], BLUE[2], BLUE[4]),
                             p.line((59, 63), (65, 61), BLUE[0])), 5),
    ('bit_rail',  lambda p: (p.line((60, 58), (61, 67), YEL, 2), p.px(60, 58, YEL_DK)), 3),
    ('bit_lamp',  lambda p: (p.ellipse(60, 60, 64, 64, fill=RED_DK, outline=B.OUT), p.px(61, 61, RED)), 2),
]


def build_parts():
    pieces = []
    for name, fn, box, z in PARTS:
        im, bb = part(fn, box)
        pieces.append((name, im, bb, z, None))
    for name, fn, count in BITS:
        im, bb = part(fn)
        pieces.append((name, im, bb, None, count))
    cell = max(max(im.size) for _, im, *_ in pieces)
    cell += cell % 2
    sheet = Image.new('RGBA', (cell * 4, cell * len(pieces)), (0, 0, 0, 0))
    meta, rnd = [], random.Random(666)
    BX, BY = B.ANCHOR_X, 72                        # body centre in the boss cell
    for row, (name, im, bb, z, count) in enumerate(pieces):
        rot = im
        for c in range(4):
            sheet.alpha_composite(rot, (c * cell + (cell - rot.width) // 2, row * cell + (cell - rot.height) // 2))
            rot = rot.transpose(Image.ROTATE_270)  # +90° clockwise
        w, h = im.size
        cx, cy = bb[0] + w / 2, bb[1] + h / 2
        e = {'name': name, 'row': row, 'w': w, 'h': h}
        dx, dy = cx - BX, cy - BY
        d = math.hypot(dx, dy) or 1
        light = 1.6 - min(1.0, w * h / 1500)       # small parts fly faster
        sp = rnd.uniform(70, 110) * light
        if count is None:
            e.update(cx=round(cx, 1), cy=round(cy, 1), z=z)
            e.update(vx=round(dx / d * sp), vy=round(dy / d * sp * .6 - rnd.uniform(140, 210) * light))
        else:
            e.update(count=count, vx=[-160, 160], vy=[-260, -120])
        e['spin'] = round(rnd.choice((-1, 1)) * rnd.uniform(4, 10) * light, 1)
        meta.append(e)
    return sheet, cell, meta


# ------------------------------------------------------------------ explosions
FIRE = [rgb(c) for c in ('#fffbe0', '#fff07a', '#ffc23a', '#ff8a1e', '#e8481a', '#9a1e12')]
SMOKE = [rgb(c) for c in ('#bdbbc4', '#94929e', '#6c6a78', '#45434f')]
DEBRIS = [BLUE[2], BLUE[3], GREY[2], GREY[3], GLASS, B.BLACK]


def blast(N, f, n, scale, seed, debris=True):
    """One frame of an explosion centred in an N × N cell (firecrackers.py style, bigger)."""
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    C = N / 2
    r = random.Random(seed * 100 + f)
    rr = random.Random(seed)
    t = f / (n - 1)
    fire_end = int(n * .6)
    if f < fire_end:
        rad = scale * [0.25, 0.55, 0.8, 0.95, 1.0, 0.97, 0.9, 0.85][min(7, round(f * 7 / max(1, fire_end - 1)))]
        spikes = [(i * 2 * math.pi / 12 + rr.uniform(-.2, .2), rr.uniform(1.25, 1.6)) for i in range(12)]
        lobes = [(rr.uniform(0, 2 * math.pi), rr.uniform(.35, .6), rr.uniform(.35, .5)) for _ in range(6)]
        hot = f / max(1, fire_end - 1)
        for y in range(N):
            for x in range(N):
                dx, dy = x + .5 - C, y + .5 - C
                d, a = math.hypot(dx, dy), math.atan2(dy, dx)
                reach = rad
                for sa, sl in spikes:
                    da = abs((a - sa + math.pi) % (2 * math.pi) - math.pi)
                    if da < .22:
                        reach = max(reach, rad * (sl - da * 2))
                for la, lo, lr in lobes:                     # billowing lumps on the rim
                    lx, ly = C + math.cos(la) * rad * lo * 1.6, C + math.sin(la) * rad * lo * 1.6
                    if math.hypot(x + .5 - lx, y + .5 - ly) < rad * lr:
                        reach = max(reach, d + .5)
                if d <= reach:
                    k = d / max(1, reach)
                    heat = hot * .55 + k * .75 + r.uniform(-.07, .07)
                    i = min(5, max(0, int(heat * 5.5)))
                    if hot > .7 and k < (hot - .7) * 2:      # the core turns to smoke
                        im.putpixel((x, y), SMOKE[1 + (k > .3)])
                    else:
                        im.putpixel((x, y), FIRE[i])
    if f >= fire_end - 1:                                    # smoke cloud rising and breaking up
        st = (f - fire_end + 1) / max(1, n - fire_end)
        puffs = [(rr.uniform(-.6, .6), rr.uniform(-.6, .4), rr.uniform(.3, .45)) for _ in range(7)]
        for k, (px_, py_, pr) in enumerate(puffs):
            rad = scale * pr * (1 + .5 * st) * (1 - .35 * st * st)
            cx, cy = C + px_ * scale * (1 + .4 * st), C + py_ * scale - scale * .5 * st
            for y in range(N):
                for x in range(N):
                    d = math.hypot(x + .5 - cx, y + .5 - cy)
                    if d <= rad:
                        if st > .6 and (x + y + k) % 2:         # thin, broken up
                            continue
                        lit = (x - cx) + (y - cy) < -rad * .5
                        tone = (0 if lit else 1 if d < rad * .75 else 2) + (st > .5)
                        if im.getpixel((x, y))[3] == 0 or f >= fire_end:
                            im.putpixel((x, y), SMOKE[min(3, tone)])
    if debris and 0 < f < n - 1:                             # tram bits and sparks on arcs
        for k in range(22):
            a = rr.uniform(-math.pi, math.pi)
            v = rr.uniform(.7, 1.3)
            d = scale * (.3 + v * 1.25 * t)
            x = round(C + math.cos(a) * d)
            y = round(C + math.sin(a) * d * .85 + scale * .5 * t * t)
            if not (1 <= x < N - 2 and 1 <= y < N - 2):
                continue
            if k % 3 == 0:
                im.putpixel((x, y), FIRE[1 if f < n * .6 else 2])
            else:
                c = DEBRIS[k % len(DEBRIS)]
                for ox, oy in ((0, 0), (1, 0), (0, 1)) if k % 2 else ((0, 0), (1, 0)):
                    im.putpixel((x + ox, y + oy), c)
    return im


def blast_light(N, f, n, scale):
    C = N / 2
    s = [1.0, 1.0, .9, .75, .55, .38, .24, .12, .05, 0, 0, 0][min(11, round(f * 11 / (n - 1)))]
    rad = scale * (1.2 + .6 * min(1, f / 3))
    return [[max(0.0, 1 - math.hypot(x + .5 - C, y + .5 - C) / rad) ** 1.3 * s for x in range(N)] for y in range(N)]


def fx_sheet(N, n, scale, seeds, debris):
    sheet = Image.new('RGBA', (N * n, N * len(seeds)), (0, 0, 0, 0))
    light = sheet.copy()
    for row, sd in enumerate(seeds):
        for f in range(n):
            sheet.alpha_composite(blast(N, f, n, scale, sd, debris), (f * N, row * N))
            light.alpha_composite(field_image(blast_light(N, f, n, scale), rgb('#ffb04a'), blur=2), (f * N, row * N))
    return sheet, light


BOOM, BOOM_N = 128, 12
POP, POP_N = 40, 7


def main():
    parts, cell, pmeta = build_parts()
    parts.save(ROOT / 'kaostrikken-parts.png')
    boom, boom_l = fx_sheet(BOOM, BOOM_N, 40, [6], True)
    boom.save(ROOT / 'kaostrikken-boom.png'); boom_l.save(ROOT / 'kaostrikken-boom-light.png')
    pops, pops_l = fx_sheet(POP, POP_N, 11, [1, 2, 3], False)
    pops.save(ROOT / 'kaostrikken-pops.png'); pops_l.save(ROOT / 'kaostrikken-pops-light.png')
    meta = {
        'boss_cell': [CW, CH], 'anchorX': B.ANCHOR_X,
        'parts': {'file': 'kaostrikken-parts.png', 'cell': cell, 'turns': 4, 'gravity': 420,
                  'note': 'cx, cy = part centre in the boss cell (facing left; mirror x if the boss is flipped). '
                          'Column k = turned k × 90° clockwise. Draw in z order. bit_* have no place: spawn '
                          '`count` of each at random body points with vx, vy picked in the ranges.',
                  'list': pmeta},
        'boom': {'file': 'kaostrikken-boom.png', 'light': 'kaostrikken-boom-light.png', 'w': BOOM, 'h': BOOM,
                 'frames': BOOM_N, 'fps': 14, 'centre': [BOOM // 2, BOOM // 2], 'at': [B.ANCHOR_X, 72],
                 'parts_fly_on_frame': 2},
        'pops': {'file': 'kaostrikken-pops.png', 'light': 'kaostrikken-pops-light.png', 'w': POP, 'h': POP,
                 'rows': 3, 'frames': POP_N, 'fps': 16, 'centre': [POP // 2, POP // 2]},
        'sequence': "play kaostrikken.png `die` (shudder, 8 fps, pops at random body points), then `boom` at "
                    "`at`; on `parts_fly_on_frame` hide the boss and launch the parts; they fall off screen.",
    }
    (ROOT / 'kaostrikken-death.json').write_text(json.dumps(meta, indent=1) + '\n')
    print('parts', parts.size, 'cell', cell, len(pmeta))


if __name__ == '__main__':
    main()
