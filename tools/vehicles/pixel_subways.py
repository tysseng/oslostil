#!/usr/bin/env python3
"""Pixel subways, drawn at 2× on the 2 px grid and reduced 2:1 (see pixel2x.py and ART_BRIEF rule 4).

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
from PIL import Image, ImageFilter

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


if __name__ == '__main__':
    args = sys.argv[1:]
    out = Path(args[0]) if args and not args[0].startswith('-') else Path(__file__).resolve().parents[2] / 'assets' / 'vehicles' / 'pixel'
    build(out, glow='--no-glow' not in args)
