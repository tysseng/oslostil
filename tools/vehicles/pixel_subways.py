#!/usr/bin/env python3
"""Pixel subways, drawn at 2× on the 2 px grid and reduced 2:1 (see pixel2x.py and ART_BRIEF rule 4).
Builds the new subway (`subway-new`), the vintage teak subway (`subway-vintage`, see `build_vintage`) and the old
red and blue subway (`subway-old`, see `build_old`).

New subway (`subway-new`): today's light-grey T-bane, 3 cars, TRAIN_PPM 10, 548 × 46 game px.
Proportions and colours from tools/vehicles/subways.py (`metro_car`, `lit_window`, MX), redrawn on the grid.
It arrives from the LEFT and drives RIGHT (scenes.ts drawSubway: drawn at nose − w), so the front is the right
end. Both ends are the same steeply slanted cab in body colour (ART_BRIEF «Vehicle-specific fixes»), so the body
is symmetric; the vector master has no lamps, so there is no light layer yet (ask Joakim first).
The tail car is the cab car mirrored; panes and doors are drawn after the flip, so every reflection leans the same way.

Joakim (29 Nov): every window (cab windows too) is lit warm yellow and glows; windows and doors are rounded.
  - window panes: all four corners rounded; doors: rounded top corners; door panes: rounded all round.
  - `subway-new-glow.png`: warm glow round the lit panes (padded GLOW_PAD, drawn with `screen` right after the
    train, like the tomato soup train's glow).

Usage: python3 tools/vehicles/pixel_subways.py [outdir] [--no-glow]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from pixel2x import INK, Canvas2x, check_grid, check_haze, mix, quad, reduce, trim_bottom

# subways.py MX, plus lit_window's pole colour and the roof-equipment / underfloor greys
MX = dict(body='#e8eaeb', body_hi='#f7f8f8', body_lo='#c3c7cb', roof='#d4d7da', band='#3b4048', door='#626973',
          door_lo='#4b515a', lit='#f3c76a', lit_hi='#ffe3a3', pole='#c98d2b', under='#2c3036',
          equip='#b8bdc2', box='#3a3f48', bogie='#2c3036', tyre='#2b2e36', hub='#8b919c',
          bellows='#3a3f48', bellows_line='#4a4e58')
SHINE = mix(MX['lit'], '#ffffff', .25)          # lit_window's white reflection (opacity .25)

# --- scale -------------------------------------------------------------------------------------------------
# SVG: 50 units per metre; game TRAIN_PPM 10 → 2× master 20 px/m = units / 2.5.
# y = units / 2.5 − 12.8: roof equipment top (36) → 1.6 ≈ 2, body top (52) → 8, body bottom (226) → 77.6 ≈ 78,
# wheel bottoms (262) → 92 = canvas bottom. Straight edges rounded to even numbers.
H2 = 92
CAR, GAP = 360, 8                 # 900 units → 360; the 20-unit gap → 8
W2 = 3 * CAR + 2 * GAP            # 1096 → 548 game px
T, B = 8, 78                      # body top / bottom
ROOF, HI, BAND, LO, UNDER = (8, 14), (14, 16), (20, 46), (68, 74), (74, 78)
WIN_Y = (22, 46)                  # side and cab panes (lit_window at top+35, 58 tall), ink outline included
WIN_W, DOOR_W = 40, 42            # 100 units → 40; door 100 → 40, +2 so both leaves are equal round the 2 px line
DOOR_Y = (18, 76)                 # top+24 … bot−2
DPANE_Y = (22, 46, 52)            # door panes: top and outer bottom level with the side windows, bottom slanting
                                  # down to 52 at the door's centre (photo, Joakim 29 Nov)
DPANE_W, DPANE_PAD = 14, 2        # pane width; equal padding to the door edge and to the centre line (18 px leaves)
KICK_Y = (68, 72)                 # darker kick strip (bot−24, 10 tall)
CABWIN = (28, 24)                 # cab side window x, width (units 70, 60) – lit too (ART_BRIEF)
CAB_BAND_END = 58                 # the dark window band starts here on the cab car (cab window end + 14 units)
R = dict(pane=4, door=6, dpane=3, dpane_top=3, cab=5, equip=3)   # corner radii (2× px)
EPS = 1 / 8                       # PIL fills a hair past right/bottom edges; pulling those in keeps the corners round
GLOW_PAD = 16

# layout per car (car-local 2× px, from metro_car's units / 2.5, made even). The tail car is the cab mirrored.
LAYOUT = {
    'cab': dict(doors=[86, 224], wins=[132, 176, 272], equip=[108]),
    'mid': dict(doors=[72, 224], wins=[12, 118, 166, 276], equip=[90, 216]),
}
BOGIES = [68, 292]                # bogie(x + 170) and bogie(x + L − 170)


def rounded(x, y, w, h, r, top=True, bottom=True):
    """Rect outline with rounded corners (quadratic, size r) for Canvas2x.poly."""
    w, h = w - EPS, h - EPS
    pts = []
    if top:
        pts += [(x, y + r)] + quad((x, y + r), (x, y), (x + r, y), 6) + [(x + w - r, y)] + quad((x + w - r, y), (x + w, y), (x + w, y + r), 6)
    else:
        pts += [(x, y), (x + w, y)]
    if bottom:
        pts += [(x + w, y + h - r)] + quad((x + w, y + h - r), (x + w, y + h), (x + w - r, y + h), 6)
        pts += [(x + r, y + h)] + quad((x + r, y + h), (x, y + h), (x, y + h - r), 6)
    else:
        pts += [(x + w, y + h), (x, y + h)]
    return pts


def cab_outline():
    """metro_car 'cab', nose on the left: vertical foot from the bottom up 40 units, then a steep slant back 24
    units to the roof corner (rounded), rounded bottom-front corner; square-ish rear with a 10-unit roof radius."""
    L = CAR
    pts = [(14.4, T), (L - 4, T)] + quad((L - 4, T), (L, T), (L, T + 4)) + [(L, B), (3.2, B)]
    pts += quad((3.2, B), (0, B), (0, B - 3.2), 4)
    pts += [(0, 62), (9.6, 12.8)] + quad((9.6, 12.8), (10.4, T), (14.4, T), 6)
    return pts


def box_outline():
    L, r = CAR, 4
    pts = [(r, T), (L - r, T)] + quad((L - r, T), (L, T), (L, T + r)) + [(L, B), (0, B), (0, T + r)]
    return pts + quad((0, T + r), (0, T), (r, T))


def round_poly(pts, r, n=8):
    """Closed polygon with every corner filleted by a circular arc of radius r (or one radius per corner)."""
    import math
    out = []
    rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
    for i in range(len(pts)):
        r = rs[i]
        (xa, ya), (xb, yb), (xc, yc) = pts[i - 1], pts[i], pts[(i + 1) % len(pts)]
        u = (xa - xb, ya - yb); v = (xc - xb, yc - yb)
        lu, lv = math.hypot(*u), math.hypot(*v)
        u, v = (u[0] / lu, u[1] / lu), (v[0] / lv, v[1] / lv)
        th = math.acos(max(-1, min(1, u[0] * v[0] + u[1] * v[1])))
        d = min(r / math.tan(th / 2), lu / 2, lv / 2)          # tangent distance from the corner
        rr = d * math.tan(th / 2)
        p, q = (xb + u[0] * d, yb + u[1] * d), (xb + v[0] * d, yb + v[1] * d)
        bis = (u[0] + v[0], u[1] + v[1]); lb = math.hypot(*bis)
        cx, cy = xb + bis[0] / lb * rr / math.sin(th / 2), yb + bis[1] / lb * rr / math.sin(th / 2)
        a0, a1 = math.atan2(p[1] - cy, p[0] - cx), math.atan2(q[1] - cy, q[0] - cx)
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [(cx + rr * math.cos(a0 + da * k / n), cy + rr * math.sin(a0 + da * k / n)) for k in range(n + 1)]
    return out


def lit_pane(c, x, y, w, h, r, shape=None):
    """subways.lit_window: warm lit glass in a 2 px ink outline, a lighter top third, a grab pole and one white
    reflection leaning top-right → bottom-left. Rounded corners all round (Joakim, 29 Nov). shape = polygon for
    the slanted door panes (x, y, w, h is then its bounding box)."""
    m = c.poly(shape or rounded(x, y, w, h, r), MX['lit'], outline=INK)
    inner = m.filter(ImageFilter.MinFilter(5))
    ix, iy, iw, ih = x + 2, y + 2, w - 4, h - 4
    c.rect(x, y + 2, w, 2 * max(1, round(h * .3 / 2)) - 2, MX['lit_hi'], clip=inner)   # lighter top
    px = x + 2 * max(1, round(w * .3 / 2))
    c.rect(px, y + 2 * round(h * .45 / 2), 2, h - 2 * round(h * .45 / 2) - 2, MX['pole'], clip=inner)
    c.poly([(ix + iw * .55, iy), (ix + iw * .72, iy), (ix + iw * .45, iy + ih), (ix + iw * .28, iy + ih)], SHINE, clip=inner)


def door_pane_shape(x, outer_left):
    """Door pane: flat top, the bottom level with the side windows at the door edge and slanting down towards the
    door's centre line; all corners rounded."""
    y0, yo, yi = DPANE_Y
    w = DPANE_W - EPS
    yl, yr = (yo, yi) if outer_left else (yi, yo)
    pts = [(x, y0), (x + w, y0), (x + w, yr - EPS), (x, yl - EPS)]
    return round_poly(pts, [R['dpane_top'], R['dpane_top'], R['dpane'], R['dpane']])


def door(c, x):
    """Grey double sliding door (metro_car: 100 units, ink middle line, two tall lit panes, darker kick strip),
    rounded top corners."""
    y0, y1 = DOOR_Y
    m = c.poly(rounded(x, y0, DOOR_W, y1 - y0, R['door'], bottom=False), MX['door'], outline=INK)
    c.rect(x + 2, KICK_Y[0], DOOR_W - 4, KICK_Y[1] - KICK_Y[0], MX['door_lo'], clip=m)
    c.rect(x + 20, y0 + 2, 2, y1 - y0 - 2, INK)                             # middle line
    leaves = ((x + 2, True), (x + 22, False))   # leaf inside (after the 2 px door outline / middle line), 18 wide
    for lx, outer_left in leaves:
        assert 2 * DPANE_PAD + DPANE_W == 18, 'door pane padding must be equal on both sides'
        px_ = lx + DPANE_PAD
        lit_pane(c, px_, DPANE_Y[0], DPANE_W, DPANE_Y[2] - DPANE_Y[0], R['dpane'], shape=door_pane_shape(px_, outer_left))


def car(kind):
    """One car: 'cab' (nose left), 'mid', or 'tail' (the cab, mirrored)."""
    c = Canvas2x(CAR, H2)
    nosed = kind in ('cab', 'tail')
    m = c.poly(cab_outline() if nosed else box_outline(), MX['body'])
    c.rect(0, ROOF[0], CAR, ROOF[1] - ROOF[0], MX['roof'], clip=m)
    c.rect(0, HI[0], CAR, HI[1] - HI[0], MX['body_hi'], clip=m)
    b0 = CAB_BAND_END if nosed else 0
    c.rect(b0, BAND[0], CAR - b0, BAND[1] - BAND[0], MX['band'], clip=m)   # dark window band stops before the cab
    c.rect(0, LO[0], CAR, LO[1] - LO[0], MX['body_lo'], clip=m)
    c.rect(0, UNDER[0], CAR, UNDER[1] - UNDER[0], MX['under'], clip=m)
    c.outline_mask(m, INK)
    for x in (0, CAR - 2):   # outline_mask misses edges on the canvas border (the nose foot, the car ends) (Joakim, 29 Nov)
        c.rect(x, 0, 2, H2, INK, clip=m)
    lay = LAYOUT['cab' if nosed else 'mid']
    wins, doors = lay['wins'], lay['doors']
    for wx in wins:   # ART_BRIEF rule 6: windows never behind a door, never overlapping each other
        for dx in doors:
            assert wx + WIN_W + 2 <= dx - 2 or wx - 2 >= dx + DOOR_W + 2, f'{kind}: window {wx} overlaps door {dx}'
    for a, b in zip(wins, wins[1:]):
        assert a + WIN_W + 4 <= b, f'{kind}: windows {a} and {b} overlap'
    if nosed:
        assert CABWIN[0] + CABWIN[1] + 4 <= CAB_BAND_END <= doors[0] - 4, 'cab window / band / first door collide'
    if kind == 'tail':
        c.mirror()
        fx = (lambda x, w: CAR - x - w)
    else:
        fx = (lambda x, w: x)
    for wx in wins:
        lit_pane(c, fx(wx, WIN_W), WIN_Y[0], WIN_W, WIN_Y[1] - WIN_Y[0], R['pane'])
    for dx in doors:
        door(c, fx(dx, DOOR_W))
    if nosed:
        lit_pane(c, fx(CABWIN[0], CABWIN[1]), WIN_Y[0], CABWIN[1], WIN_Y[1] - WIN_Y[0], R['cab'])
    return c


def bogie(c, cx):
    """common.bogie (span 90, frame #2c3036): frame 64 × 10, wheels r 8 at ±18."""
    c.rect(cx - 32, 72, 64, 10, MX['bogie'], outline=INK)
    for wx in (cx - 18, cx + 18):
        c.circle(wx, H2 - 8, 8, MX['tyre'], outline=INK)
        c.circle(wx, H2 - 8, 3, MX['hub'])


def train():
    c = Canvas2x(W2, H2)
    xs = [i * (CAR + GAP) for i in range(3)]
    kinds = ['cab', 'mid', 'tail']
    for x in xs:
        for b in BOGIES:
            bogie(c, x + b)
    for x in xs[:-1]:   # full-width gangway bellows (64–224 units)
        bx = x + CAR - 4
        c.rect(bx, 12, GAP + 8, 64, MX['bellows'], outline=INK)
        for y in (28, 44, 58):
            c.rect(bx + 2, y, GAP + 4, 2, MX['bellows_line'])
    for x, k in zip(xs, kinds):
        c.paste(car(k), x, 0)
    for x, k in zip(xs, kinds):   # roof equipment and the underfloor box, as in metro_car
        for ex in LAYOUT['cab' if k != 'mid' else 'mid']['equip']:
            c.poly(rounded(x + ex, 2, 68, 8, R['equip'], bottom=False), MX['equip'], outline=INK)
        c.rect(x + 108, 76, 144, 6, MX['box'], outline=INK)
    return c


def window_glow(one):
    """Warm glow round every lit pane, found from the lit colours in the 1× sprite (as the tomato soup train's).
    Padded GLOW_PAD, same origin as the 1× sprite + GLOW_PAD; drawn with `screen` right after the train."""
    P = GLOW_PAD
    a = np.array(one).astype(int)
    lit = (a[..., 0] > 225) & (a[..., 1] > 175) & (a[..., 2] < 200) & (a[..., 3] > 200)
    m = np.zeros((one.height + 2 * P, one.width + 2 * P))
    m[P:P + one.height, P:P + one.width] = lit
    mi = Image.fromarray((m * 255).astype(np.uint8))
    out = np.zeros(m.shape + (4,))
    for blur, strength, colour in ((4, .7, (255, 196, 110)), (1.5, .45, (255, 226, 160))):
        g = np.array(mi.filter(ImageFilter.GaussianBlur(blur)), float) / 255
        g = np.clip(g * 1.8, 0, 1) * strength
        out[..., :3] = out[..., :3] * (1 - g[..., None]) + np.array(colour, float) * g[..., None]
        out[..., 3] = out[..., 3] * (1 - g) + g
    img = np.zeros(out.shape[:2] + (4,), np.uint8)
    img[..., :3] = np.clip(np.round(out[..., :3]), 0, 255)
    img[..., 3] = np.clip(np.round(out[..., 3] * 255), 0, 255)
    return Image.fromarray(img, 'RGBA')


def build(out: Path, name='subway-new', glow=True):
    c = train()
    bad = check_grid(c)
    assert bad == 0, f'{bad} mixed 2×2 blocks outside curves'
    one = trim_bottom(reduce(c.img))
    assert check_haze(one) == 0, 'alpha haze'
    out.mkdir(parents=True, exist_ok=True)
    c.img.save(out / f'{name}@2x.png')
    one.save(out / f'{name}.png')
    meta = {'file': f'{name}.png', 'w': one.width, 'h': one.height, 'ppm': 10, 'source': 'subway-new',
            'front': 'right', 'sign': None, 'roof': (H2 - T) // 2}
    gp = out / f'{name}-glow.png'
    if glow:
        G = window_glow(one)
        G.save(gp)
        meta['glow'] = {'file': gp.name, 'cell': list(G.size), 'padding': GLOW_PAD}
    elif gp.exists():
        gp.unlink()
    (out / f'{name}.json').write_text(json.dumps(meta) + '\n')
    print(name, one.size, meta)
    return c, one


# =====================================================================================================
# Vintage subway (`subway-vintage`): two teak cars, TRAIN_PPM 10, from subways.py (`metro_vintage`, VT).
# =====================================================================================================
# Redrawn on the grid, not downscaled. Same scale as subway-new (units / 2.5, y = units / 2.5 − 12.8), so the
# wheel bottoms (262) land on the canvas bottom (92). Front on the LEFT: it arrives from the right at the end of
# Valkyrien, driving left (the body is symmetric, so only the lamp light says which end leads):
# the head lamps light warm white with a short beam ahead, the rear lamps red (ART_BRIEF «Pixel vehicle details»).
# The lamps themselves are never seen from the side (Joakim, 30 Nov): only their housings, one on the roof and one
# under the cab window, at both ends of each car; the light comes out of the end faces on the light layer, only at
# the train's outer ends (the coupled ends stay unlit).
# Every pane is lit warm yellow and glows, like the other subways. Two swappable window layers (Joakim, 30 Nov),
# aligned with the 1× sprite: `-windows-yellow.png` (the panes as in the sprite) and `-windows-green.png` (the
# panes in the ghost sprite's greens), each with its glow: `-glow.png` (warm) and `-glow-green.png` (the ghost's
# glow recipe from tools/sprites/ghost.py: colour (55, 255, 100), alpha min(230, 0.85·blur6 + 0.45·blur2)).
# The destination plate is too small for
# «HOLMENKOLLEN» in the 3 × 5 font, so it carries dots that read as writing.
VT = dict(teak='#a5582c', teak_hi='#c4763f', teak_lo='#7a3e1d', line='#5a2c14', door='#944e27',
          roof='#8a8f96', roof_hi='#aab0b6', roof_lo='#6a6f76', lamp='#55595f', plate='#efe6cc', plate_ink='#2a1e14',
          under='#2e2a27', bogie='#33302d', coupler='#2a2d34')
V_CAR, V_GAP, V_PAD = 316, 10, 4  # 792 units → 316; gap 26 → 10; the lip and lamp housings stick out 4 past the ends
V_W2 = 2 * V_PAD + 2 * V_CAR + V_GAP   # 650 → 325 game px
V_BODY = (18, 78)                 # body top (76 units, under the roof lip) / bottom (226)
V_WIN = (26, 50)                  # pane top / bottom (96 … 158 units), ink outline included
V_WIDE, V_NARROW = 36, 20         # wide end doors (86 units, widened to fit three 8 px panes), middle door (50)
V_DOOR_Y = 24                     # door top: one teak row under the roof lip
# car-local x (left half; the right half is its mirror, x → V_CAR − x − w)
V_DOORS = [(14, V_WIDE)]          # the middle door is centred: (V_CAR − V_NARROW) / 2
V_WINS = [(52, 14), (72, 34), (112, 34)]   # one narrow by the end door, two wide towards the middle
V_POSTS = [68, 108]               # 2 px dividers centred in the 6 px gaps between the panes
V_CAB = 10                        # cab window runs from the corner (no post) to x = 10
V_BOGIES = [60, V_CAR - 60]       # bogie(x + 150), bogie(x + L − 150)
# pane colours: warm yellow (subways.lit_window) and the ghost's greens (tools/sprites/ghost.py)
V_YELLOW = dict(lit=MX['lit'], lit_hi=MX['lit_hi'], pole=MX['pole'], shine=SHINE, bend=mix(MX['lit'], '#ffffff', .22))
V_GREEN = dict(lit='#a4ebc1', lit_hi='#d4ffe3', pole='#498b75', shine=mix('#a4ebc1', '#ffffff', .25),
               bend=mix('#a4ebc1', '#ffffff', .22))


def v_mirror(x, w):
    return V_CAR - x - w


def v_pane(c, x, y, w, h, glass, shine=True, pole=True):
    """Square lit pane (subways.lit_window, rx 2 → square on the grid): warm glass in a 2 px ink frame, a lighter
    top third, a grab pole and one white reflection leaning top-right → bottom-left (the same way on every pane).
    The narrow door panes (4 px of glass) keep only the glass and the lighter top."""
    c.rect(x, y, w, h, glass['lit'], outline=INK)
    c.rect(x + 2, y + 2, w - 4, 6, glass['lit_hi'])
    iw, ih = w - 4, h - 4
    if pole and w >= 14:
        px = x + 2 * max(1, round(w * .3 / 2))
        c.rect(px, y + 2 * round(h * .45 / 2), 2, h - 2 * round(h * .45 / 2) - 2, glass['pole'])
    if shine and w >= 12:
        inner = Image.new('L', (c.w, c.h), 0)
        ImageDraw.Draw(inner).rectangle([x + 2, y + 2, x + w - 3, y + h - 3], fill=255)
        ix, iy = x + 2, y + 2
        c.poly([(ix + iw * .55, iy), (ix + iw * .72, iy), (ix + iw * .45, iy + ih), (ix + iw * .28, iy + ih)], glass['shine'], clip=inner)


def v_door(c, x, w, glass):
    """Teak door from under the roof lip to the sill: wide ones with three narrow panes and two dividers, the middle
    one with a single pane; vertical planks below the panes."""
    y0, y1 = V_DOOR_Y, V_BODY[1]
    c.rect(x, y0, w, y1 - y0, VT['door'], outline=INK)
    if w == V_WIDE:
        panes, pw, planks = [x + 4, x + 14, x + 24], 8, [x + 12, x + 22]
    else:
        panes, pw, planks = [x + 4], 12, [x + 6, x + 12]
    for px in panes:
        v_pane(c, px, V_WIN[0], pw, V_WIN[1] - V_WIN[0], glass, shine=pw >= 12, pole=False)
    for px in planks:
        c.rect(px, 56, 2, 20, VT['line'])


def vintage_car(glass=V_YELLOW):
    """One teak car (symmetric, double-ended), car-local, without the roof (drawn over the whole train)."""
    c = Canvas2x(V_CAR, 92)
    t, b = V_BODY
    c.rect(0, t, V_CAR, b - t, VT['teak'])
    c.rect(0, t, V_CAR, 6, VT['teak_lo'])                          # shadow under the roof
    c.rect(0, 24, V_CAR, 2, VT['teak_hi'])
    c.rect(0, 52, V_CAR, 2, VT['teak_hi'])                         # belt rail under the windows
    c.rect(0, 54, V_CAR, 2, VT['line'])
    x0, x1 = V_DOORS[0][0] + V_WIDE, v_mirror(*V_DOORS[0])
    for y in (60, 66):                                             # boards, only in the two middle parts
        c.rect(x0, y, x1 - x0, 2, VT['line'])
    c.rect(0, 72, V_CAR, b - 72, VT['teak_lo'])                    # sill
    c.frame(0, t, V_CAR, b - t, INK)
    mid = ((V_CAR - V_NARROW) // 2, V_NARROW)
    doors = V_DOORS + [(v_mirror(*V_DOORS[0]), V_WIDE), mid]
    wins = V_WINS + [(v_mirror(x, w), w) for x, w in V_WINS]
    posts = V_POSTS + [V_CAR - p - 2 for p in V_POSTS]
    # ART_BRIEF rule 6: windows never behind a door, never overlapping each other
    for wx, ww in wins + [(0, V_CAB), (V_CAR - V_CAB, V_CAB)]:
        for dx, dw in doors:
            assert wx + ww + 2 <= dx or wx >= dx + dw + 2, f'vintage: window {wx} overlaps door {dx}'
    ws = sorted(wins)
    for (a, aw), (b_, _) in zip(ws, ws[1:]):
        assert a + aw + 4 <= b_, f'vintage: windows {a} and {b_} overlap'
    for p in posts:
        c.rect(p, 24, 2, 48, VT['line'])
    for wx, ww in sorted(wins):
        v_pane(c, wx, V_WIN[0], ww, V_WIN[1] - V_WIN[0], glass)
    for ex in (0, V_CAR - V_CAB):   # short cab windows: the glass runs into the corner, no post (the body outline closes it)
        v_pane(c, ex, V_WIN[0], V_CAB, V_WIN[1] - V_WIN[0], glass, shine=False, pole=False)
        c.rect(2 if ex == 0 else V_CAR - 4, V_WIN[0] + 2, 2, V_WIN[1] - V_WIN[0] - 4, glass['bend'])   # glass bending round
    for x in (0, V_CAR - 2):
        c.rect(x, t, 2, b - t, INK)
    for dx, dw in doors:
        v_door(c, dx, dw, glass)
    return c


def v_bogie(c, cx):
    c.rect(cx - 32, 72, 64, 10, VT['bogie'], outline=INK)
    for wx in (cx - 18, cx + 18):
        c.circle(wx, 84, 8, MX['tyre'], outline=INK)
        c.circle(wx, 84, 3, MX['hub'])


def v_housing(c, x, y, h, col):
    c.rect(x, y, 8, h, col, outline=INK)


def vintage_train(glass=V_YELLOW):
    c = Canvas2x(V_W2, 92)
    xs = [V_PAD, V_PAD + V_CAR + V_GAP]
    for x in xs:   # bogies behind the body
        for bx in V_BOGIES:
            v_bogie(c, x + bx)
    c.rect(xs[0] + V_CAR - 2, 70, V_GAP + 4, 6, VT['coupler'], outline=INK)   # coupler, no gangway
    ends = [xs[0], xs[0] + V_CAR, xs[1], xs[1] + V_CAR]                        # lamp housings at both ends of each car
    for e in ends:
        v_housing(c, e - 4, 2, 10, VT['lamp'])                                 # on the roof (the roof hides its foot)
    for x in xs:
        c.paste(vintage_car(glass), x, 0)
    for e in ends:
        v_housing(c, e - 4, 54, 8, VT['teak_lo'])                              # under the cab window
    for x in xs:
        # grey roof: a raised part with flat sides whose top curves down at both ends, over a low roof band
        c.rect(x, 12, V_CAR, 6, VT['roof_lo'], outline=INK)
        pts = [(x, 14)] + quad((x, 14), (x + 2, 4), (x + 26, 4), 8) + [(x + V_CAR - 26, 4)] \
            + quad((x + V_CAR - 26, 4), (x + V_CAR - 2, 4), (x + V_CAR, 14), 8)
        m = c.poly(pts, VT['roof'])
        c.rect(x, 6, V_CAR, 2, VT['roof_hi'], clip=m)
        c.rect(x, 10, V_CAR, 2, VT['roof_lo'], clip=m)
        c.outline_mask(m, INK)
        c.rect(x, 12, V_CAR, 2, INK)                                           # the raised part's bottom edge
        c.rect(x - 4, 16, V_CAR + 8, 6, VT['roof_lo'], outline=INK)            # thin lip at the bottom
        # destination plate over the middle door, dots for writing
        px = x + V_CAR // 2 - 18
        c.rect(px, 8, 36, 10, VT['plate'], outline=INK)
        for k, on in enumerate('XX.XXX.X.XXX.X'):
            if on == 'X':
                c.rect(px + 4 + 2 * k, 12, 2, 2, VT['plate_ink'])
        c.rect(x + 100, 78, 114, 6, VT['under'], outline=INK)                  # underfloor box
    return c


def vintage_light(one, box):
    """Lamp light on a canvas padded PAD (16) round the 1× sprite: the light comes out of the end faces of the
    housings. Front (left): warm white halos and a short beam ahead from the lower lamp; rear (right): equally
    strong red halos, no beam. Smooth, never dithered."""
    P = 16
    W, Hh = one.width + 2 * P, one.height + 2 * P
    ox, oy = box[0] / 2 - P, box[1] / 2 - P                   # 1× sprite origin in master/2 coordinates, minus padding
    fx, rx = V_PAD / 2 - 2 - ox, (V_W2 - V_PAD) / 2 + 2 - ox   # just outside the housings' end faces (front, rear)
    ys = [(2 + 12) / 4 - oy, (54 + 62) / 4 - oy]              # roof lamp, lower lamp
    k = 4
    out = np.zeros((Hh, W, 4))

    def glow(draw, blur, strength, colour):
        m = Image.new('L', (W * k, Hh * k), 0)
        draw(ImageDraw.Draw(m))
        m = m.resize((W, Hh), Image.BOX).filter(ImageFilter.GaussianBlur(blur))
        a = np.array(m, float) / 255 * strength
        out[..., :3] = out[..., :3] * (1 - a[..., None]) + np.array(colour, float) * a[..., None]
        out[..., 3] = out[..., 3] * (1 - a) + a

    warm, red, hot_f, hot_r = (255, 236, 186), (255, 60, 52), (255, 248, 225), (255, 150, 140)
    cy = ys[1]
    glow(lambda d: d.polygon([(fx * k, (cy - 1.5) * k), (fx * k, (cy + 1.5) * k), (0, (cy + 7) * k), (0, (cy - 5) * k)], fill=255), 2.5, .75, warm)
    fade = np.clip((np.arange(W) - 1) / max(fx - 1, 1), 0, 1) ** .7   # the beam fades out before the edge
    out[..., 3] *= fade[None, :]
    for cx, col, hot in ((fx, warm, hot_f), (rx, red, hot_r)):
        for y in ys:
            glow(lambda d: d.ellipse([(cx - 5) * k, (y - 5) * k, (cx + 5) * k, (y + 5) * k], fill=255), 3, .9, col)
            glow(lambda d: d.ellipse([(cx - 2) * k, (y - 2) * k, (cx + 2) * k, (y + 2) * k], fill=255), 1.2, .85, hot)
    img = np.zeros((Hh, W, 4), np.uint8)
    img[..., :3] = np.clip(np.round(out[..., :3]), 0, 255)
    img[..., 3] = np.clip(np.round(out[..., 3] * 255), 0, 255)
    return Image.fromarray(img, 'RGBA')


def ghost_glow(mask, pad=GLOW_PAD):
    """tools/sprites/ghost.py `glow`, applied to the window mask: green (55, 255, 100),
    alpha min(230, 0.85 · blur 6 + 0.45 · blur 2), padded `pad`."""
    a = np.zeros((mask.shape[0] + 2 * pad, mask.shape[1] + 2 * pad), np.uint8)
    a[pad:pad + mask.shape[0], pad:pad + mask.shape[1]] = mask.astype(np.uint8) * 255
    al = Image.fromarray(a)
    soft = np.array(al.filter(ImageFilter.GaussianBlur(6)), float)
    near = np.array(al.filter(ImageFilter.GaussianBlur(2)), float)
    out = np.zeros(a.shape + (4,), np.uint8)
    out[..., :3] = (55, 255, 100)
    out[..., 3] = np.minimum(230, np.round(soft * .85 + near * .45)).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def build_vintage(out: Path, name='subway-vintage'):
    c = vintage_train()
    bad = check_grid(c)
    assert bad == 0, f'{bad} mixed 2×2 blocks outside curves'
    half = reduce(c.img)
    box = half.getbbox()
    one = half.crop(box)
    assert box[3] == 46, 'wheel bottoms must be on the last row'
    assert check_haze(one) == 0, 'alpha haze'
    out.mkdir(parents=True, exist_ok=True)
    c.img.save(out / f'{name}@2x.png')
    one.save(out / f'{name}.png')
    G = window_glow(one)
    G.save(out / f'{name}-glow.png')
    # window layers: the green train differs from the yellow one only in its panes; those pixels are the layers
    cg = vintage_train(V_GREEN)
    assert check_grid(cg) == 0
    green = reduce(cg.img).crop(box)
    ya, ga = np.array(one), np.array(green)
    win = (ya != ga).any(axis=2)
    for col, arr in (('yellow', ya), ('green', ga)):
        layer = np.zeros_like(arr)
        layer[win] = arr[win]
        Image.fromarray(layer, 'RGBA').save(out / f'{name}-windows-{col}.png')
    GG = ghost_glow(win)
    GG.save(out / f'{name}-glow-green.png')
    Lg = vintage_light(one, (box[0] * 2, box[1] * 2))
    Lg.save(out / f'{name}-light.png')
    sx = (V_PAD + V_CAR // 2 - 18) // 2 - box[0]
    meta = {'file': f'{name}.png', 'w': one.width, 'h': one.height, 'ppm': 10, 'source': 'subway-vintage',
            'front': 'left', 'sign': [sx, 8 // 2 - box[1], 18, 5], 'roof': (92 - 4) // 2,
            'glow': {'file': f'{name}-glow.png', 'cell': list(G.size), 'padding': GLOW_PAD},
            'windows': {'yellow': f'{name}-windows-yellow.png', 'green': f'{name}-windows-green.png'},
            'glow_green': {'file': f'{name}-glow-green.png', 'cell': list(GG.size), 'padding': GLOW_PAD},
            'light': {'file': f'{name}-light.png', 'cell': list(Lg.size), 'padding': 16}}
    (out / f'{name}.json').write_text(json.dumps(meta) + '\n')
    print(name, one.size, meta)
    return c, one


# =====================================================================================================
# Old subway (`subway-old`): the red and blue T-bane, 3 cars, TRAIN_PPM 10, from subways.py (`metro_old_car`,
# `metro_old`, OT).
# =====================================================================================================
# Redrawn on the grid, not downscaled. Same scale as subway-new (x = units / 2.5, y = units / 2.5 − 12.8), so the
# wheel bottoms (262) land on the canvas bottom (92). Front on the RIGHT: in Valkyrien it drives right (drawn at
# nose − w); the cars are symmetric, so only the JSON says so. The panes are drawn in place (never by flipping a
# drawn car), so every reflection leans top-right → bottom-left.
# ART_BRIEF «Old subway»: square ends (no curved roof start or end), black window frames, blue window panels
# running right up to the doors (the single cab-end windows get a panel too), single-carriage units (no gangways,
# bellows or couplers between the cars), every pane lit (door panes included). No lamps or sign in the master, so
# no light layer (Valkyrien draws its own head/tail light at the ends).
# Two swappable window layers like the vintage subway: `-windows-yellow.png` / `-windows-green.png`, aligned with
# the 1× sprite, with `-glow.png` (warm) and `-glow-green.png` (ghost glow).
O_COL = dict(red='#d9362b', red_hi='#ec5f52', red_lo='#a3251d', roof='#c22f25', blue='#2f56b5', blue_lo='#22408a',
             blue_hi='#4a72d1', vent='#a8261d', under='#2c2e34', bogie='#33363d')
O_CAR, O_GAP = 342, 14            # 860 units → 344, gap 28 → 11.2; 342 + 14 keeps the total (2636 → 1054) and lets
O_W2 = 3 * O_CAR + 2 * O_GAP      # every window group centre exactly in its panel (see o_layout) → 527 game px
O_BODY = (10, 78)                 # body top (56 units → 9.6) / bottom (226 → 77.6)
O_ROOF, O_HI, O_LO = (10, 16), (16, 18), (68, 78)   # roof red (top−10 … top+16), light band (top+16, 5), dark band (bot−22)
O_PANEL = (20, 54)                # blue panels (top+28, 84 tall), ink outline included; light strip on top inside
O_WIN = (24, 50)                  # panes, bigger than the master's (Joakim, 30 Nov): fill the panel under its light
                                  # strip, 1 game px of blue below; centred in the panel
O_WIN_W, O_WIN_G = 24, 4          # bigger than 52 units → 20.8 (Joakim, 30 Nov); 24 + 4 keeps every group half-width
                                  # even, so the groups centre exactly
O_DOOR_W, O_DOOR_Y = 34, (18, 76) # door 80 units → 32, +2 so both 14 px leaves are equal round the 2 px centre line
O_DPANE = (22, 50, 10, 2)         # door panes: top, bottom, width (24 units → 9.6), padding to edge and centre line
O_KICK = (70, 74)                 # kick strip (bot−20, 10 tall)
O_END_M, O_DOOR_M = 6, 2          # panel margin to the car end (16 units) and to a door (7 units → 2: right up to it)
O_VENTS = [66, 136, 204, 274]     # roof vents at L·(.2, .4, .6, .8), 24 wide (50 units → 20, widened: Joakim, 30 Nov)
O_VENT = (6, 6, 24)               # vent top, height (down to the roof edge line), width (one game px lower: Joakim, 30 Nov)
O_BOGIES = [60, O_CAR - 60]       # bogie(x + 150), bogie(x + L − 150)
O_R = dict(pane=3.5, dpane=3, vent=3)   # pane corners between 3 (too square) and subway-new's 4 (too round) (Joakim, 30 Nov)
# Layout (Joakim, 30 Nov): all three cars identical and symmetric, W D WW D WW D W (W = window, D = door). The panel
# padding round the windows is the same everywhere (8 px, as round the old rear car's single end window) and the
# windows in a pair are O_WIN_G apart (as in its first pair): end 6 | panel 40 | 2 | door 34 | 2 | panel 68 | 2 |
# door | 2 | panel 68 | 2 | door | 2 | panel 40 | end 6 = 342. The vector master still has the old layout.
O_CAR_LAYOUT = dict(doors=[48, 154, 260], counts=[1, 2, 2, 1])
O_LAYOUT = {k: O_CAR_LAYOUT for k in ('rear', 'mid', 'front')}


def o_sym_pane(c, x, y, w, h, r, fill):
    """Rounded pane with all four corners identical: the polygon fill rounds the top-left corner less than the others
    (Joakim, 30 Nov), so the mask is made symmetric (each corner cut as much as the roundest), then painted, outlined
    in ink and registered as free-form like Canvas2x.poly."""
    from pixel2x import _cover
    m = np.array(_cover(c.w, c.h, lambda d, k: d.polygon([(px * k, py * k) for px, py in rounded(x, y, w, h, r)], fill=255))) > 0
    b = m[y:y + h, x:x + w]
    b = b & b[:, ::-1] & b[::-1, :] & b[::-1, ::-1]
    m[:] = False
    m[y:y + h, x:x + w] = b
    mi = Image.fromarray(m.astype(np.uint8) * 255)
    c._paint_mask(mi, fill, None)
    c._allow_edges(mi)
    c.outline_mask(mi, INK)
    return mi


def o_pane(c, x, y, w, h, r, glass, pole=True):
    """subways.lit_window on the grid (as lit_pane, with swappable glass): lit glass in a 2 px black frame, a lighter
    top third, a grab pole (not in the narrow door panes) and one white reflection leaning top-right → bottom-left."""
    m = o_sym_pane(c, x, y, w, h, r, glass['lit'])
    inner = m.filter(ImageFilter.MinFilter(5))
    ix, iy, iw, ih = x + 2, y + 2, w - 4, h - 4
    c.rect(x, y + 2, w, 2 * max(1, round(h * .3 / 2)) - 2, glass['lit_hi'], clip=inner)
    if pole:
        px = x + 2 * max(1, round(w * .3 / 2))
        c.rect(px, y + 2 * round(h * .45 / 2), 2, h - 2 * round(h * .45 / 2) - 2, glass['pole'], clip=inner)
    c.poly([(ix + iw * .55, iy), (ix + iw * .72, iy), (ix + iw * .45, iy + ih), (ix + iw * .28, iy + ih)], glass['shine'], clip=inner)


def o_door(c, x, glass):
    """Blue double door: ink outline and centre line, a lit pane in each 14 px leaf, a darker kick strip."""
    y0, y1 = O_DOOR_Y
    c.rect(x, y0, O_DOOR_W, y1 - y0, O_COL['blue'], outline=INK)
    c.rect(x + 2, O_KICK[0], O_DOOR_W - 4, O_KICK[1] - O_KICK[0], O_COL['blue_lo'])
    c.rect(x + 16, y0 + 2, 2, y1 - y0 - 2, INK)                                   # centre line
    top, bot, pw, pad = O_DPANE
    assert 2 * pad + pw == 14, 'door pane padding must be equal to the edge and to the centre line'
    for lx in (x + 2, x + 18):
        o_pane(c, lx + pad, top, pw, bot - top, O_R['dpane'], glass, pole=False)


def o_layout(kind):
    """Panels and panes for one car: [(panel x0, x1, [pane x …])]. Asserts the ART_BRIEF rules."""
    lay = O_LAYOUT[kind]
    doors, counts = lay['doors'], lay['counts']
    assert len(counts) == len(doors) + 1
    edges = [0] + [e for d in doors for e in (d, d + O_DOOR_W)] + [O_CAR]
    out = []
    for i, n in enumerate(counts):
        a, b = edges[2 * i], edges[2 * i + 1]
        if n == 0:
            continue
        pa = a + (O_END_M if a == 0 else O_DOOR_M)
        pb = b - (O_END_M if b == O_CAR else O_DOOR_M)
        total = n * O_WIN_W + (n - 1) * O_WIN_G
        assert total + 16 <= pb - pa, f'old subway {kind}: {n} windows do not fit in the panel {pa}–{pb}'
        x0 = (pa + pb - total) // 2
        assert x0 % 2 == 0 and 2 * x0 + total == pa + pb, f'old subway {kind}: windows not centred in {pa}–{pb}'
        out.append((pa, pb, [x0 + k * (O_WIN_W + O_WIN_G) for k in range(n)]))
    wins = sorted(x for _, _, xs in out for x in xs)
    # ART_BRIEF rule 6: windows never sit behind a door and never overlap each other; panels stay clear of doors
    for wx in wins:
        for dx in doors:
            assert wx + O_WIN_W <= dx or wx >= dx + O_DOOR_W, f'old subway {kind}: window {wx} behind door {dx}'
    for a, b in zip(wins, wins[1:]):
        assert a + O_WIN_W + O_WIN_G <= b, f'old subway {kind}: windows {a} and {b} overlap'
    for pa, pb, _ in out:
        for dx in doors:
            assert pb <= dx or pa >= dx + O_DOOR_W, f'old subway {kind}: panel {pa}–{pb} under door {dx}'
    for d0, d1 in zip(doors, doors[1:]):
        assert d0 + O_DOOR_W < d1, f'old subway {kind}: doors {d0} and {d1} overlap'
    return out


def old_car(kind, glass=V_YELLOW):
    """One square-ended red car: roof red, a light band under it, a dark band at the bottom, blue panels with the
    windows centred, blue double doors."""
    c = Canvas2x(O_CAR, H2)
    t, b = O_BODY
    c.rect(0, t, O_CAR, b - t, O_COL['red'])
    c.rect(0, O_ROOF[0], O_CAR, O_ROOF[1] - O_ROOF[0], O_COL['roof'])
    c.rect(0, O_HI[0], O_CAR, O_HI[1] - O_HI[0], O_COL['red_hi'])
    c.rect(0, O_LO[0], O_CAR, O_LO[1] - O_LO[0], O_COL['red_lo'])
    c.frame(0, t, O_CAR, b - t, INK)                                               # square ends
    for pa, pb, xs in o_layout(kind):
        c.rect(pa, O_PANEL[0], pb - pa, O_PANEL[1] - O_PANEL[0], O_COL['blue'], outline=INK)
        c.rect(pa + 2, O_PANEL[0] + 2, pb - pa - 4, 2, O_COL['blue_hi'])
        for wx in xs:
            o_pane(c, wx, O_WIN[0], O_WIN_W, O_WIN[1] - O_WIN[0], O_R['pane'], glass)
    for dx in O_LAYOUT[kind]['doors']:
        o_door(c, dx, glass)
    return c


def o_bogie(c, cx):
    c.rect(cx - 32, 72, 64, 10, O_COL['bogie'], outline=INK)
    for wx in (cx - 18, cx + 18):
        c.circle(wx, H2 - 8, 8, MX['tyre'], outline=INK)
        c.circle(wx, H2 - 8, 3, MX['hub'])


def old_train(glass=V_YELLOW):
    c = Canvas2x(O_W2, H2)
    xs = [i * (O_CAR + O_GAP) for i in range(3)]
    for x in xs:                                     # bogies behind the body
        for bx in O_BOGIES:
            o_bogie(c, x + bx)
    for x, k in zip(xs, ('rear', 'mid', 'front')):   # single-carriage units: nothing in the gaps
        c.paste(old_car(k, glass), x, 0)
        for vx in O_VENTS:                           # roof vents standing on the roof edge
            c.poly(rounded(x + vx, O_VENT[0], O_VENT[2], O_VENT[1], O_R['vent'], bottom=False), O_COL['vent'], outline=INK)
        c.rect(x + 104, 76, 138, 8, O_COL['under'], outline=INK)   # underfloor box (L·.3 … L·.7)
    return c


def build_old(out: Path, name='subway-old'):
    c = old_train()
    bad = check_grid(c)
    assert bad == 0, f'{bad} mixed 2×2 blocks outside curves'
    half = reduce(c.img)
    box = half.getbbox()
    one = half.crop(box)
    assert box[3] == H2 // 2, 'wheel bottoms must be on the last row'
    assert check_haze(one) == 0, 'alpha haze'
    out.mkdir(parents=True, exist_ok=True)
    c.img.save(out / f'{name}@2x.png')
    one.save(out / f'{name}.png')
    G = window_glow(one)
    G.save(out / f'{name}-glow.png')
    # window layers: the green train differs from the yellow one only in its panes; those pixels are the layers
    cg = old_train(V_GREEN)
    assert check_grid(cg) == 0
    green = reduce(cg.img).crop(box)
    ya, ga = np.array(one), np.array(green)
    win = (ya != ga).any(axis=2)
    for col, arr in (('yellow', ya), ('green', ga)):
        layer = np.zeros_like(arr)
        layer[win] = arr[win]
        Image.fromarray(layer, 'RGBA').save(out / f'{name}-windows-{col}.png')
    GG = ghost_glow(win)
    GG.save(out / f'{name}-glow-green.png')
    meta = {'file': f'{name}.png', 'w': one.width, 'h': one.height, 'ppm': 10, 'source': 'subway-old',
            'front': 'right', 'sign': None, 'roof': (H2 - O_BODY[0]) // 2,
            'glow': {'file': f'{name}-glow.png', 'cell': list(G.size), 'padding': GLOW_PAD},
            'windows': {'yellow': f'{name}-windows-yellow.png', 'green': f'{name}-windows-green.png'},
            'glow_green': {'file': f'{name}-glow-green.png', 'cell': list(GG.size), 'padding': GLOW_PAD}}
    (out / f'{name}.json').write_text(json.dumps(meta) + '\n')
    print(name, one.size, meta)
    return c, one


if __name__ == '__main__':
    args = sys.argv[1:]
    out = Path(args[0]) if args and not args[0].startswith('-') else Path(__file__).resolve().parents[2] / 'assets' / 'vehicles' / 'pixel'
    build(out, glow='--no-glow' not in args)
    build_vintage(out)
    build_old(out)
