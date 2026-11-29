#!/usr/bin/env python3
"""Pixel trains, drawn at 2× on the 2 px grid and reduced 2:1 (see pixel2x.py and ART_BRIEF rule 4).

Green local train (`local-train-green`): Vy-style Stadler FLIRT, 3 cars, TRAIN_PPM 10, 608 × 51 game px.
Proportions and colours from tools/vehicles/trains.py (`flirt_car`, `flirt_cab_window`), redrawn on the grid.
The full recipe (every number and why) is in assets/vehicles/hires/local-train-green-pixel.md, next to the vector master.

The train drives left (scenes.ts: passing(..., -210)), and the vector master already has its cab (front) on the
left, so it is drawn as it stands. The tail car is the cab car mirrored; its panes and doors are drawn after the
flip so every reflection leans the same way. Head lamp on the left nose, red tail lamp on the right nose.

Variants (same body):
  A  lamps painted on the noses, no light layer
  B  as A, plus `local-train-green-light.png` (warm head-lamp glow with a short beam ahead, an equally strong
     red tail glow; padded 16 px, drawn with `screen`, like the tram). B is the approved one, in the game (29 Nov).

Usage: python3 tools/vehicles/pixel_trains.py [outdir]                 → local-train-green.* + -light.png (variant B)
       python3 tools/vehicles/pixel_trains.py [outdir] --no-light       → variant A as local-train-green.* (no light)
       python3 tools/vehicles/pixel_trains.py [outdir] --variant A B   → local-train-green.* (A) and -B.* (study)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from pixel2x import INK, Canvas2x, check_grid, check_haze, mix, quad, reduce, trim_bottom

# colours: trains.py FL, plus the window / mask colours used in flirt_car, flirt_cab_window and common.window
FL = dict(green='#0f6153', green_hi='#1f7d6b', green_lo='#0a4339', roof='#c6cbd0', roof_lo='#9aa1a8',
          door='#17725f', door_frame='#2b3a3e', skirt='#1f2a2e', win_frame='#24363a', glass='#1d2a33',
          shine='#4b6b78', mask='#2b3237', ac='#9aa1a8', ac_slot='#7d848c', box='#3a3f48', bogie='#30343d',
          tyre='#2b2e36', hub='#8b919c', bellows='#2a2d34', bellows_line='#4a4e58', button='#d8f3ea')
LINE = mix(FL['green'], '#5fa898', .7)          # the thin light line along the side (opacity .7 in the SVG)


# --- scale -------------------------------------------------------------------------------------------------
# SVG: 50 units per metre. Game: TRAIN_PPM = 10 game px per metre → 2× master: 20 px per metre = units / 2.5.
# x: car-local units / 2.5. y: units / 2.5 − 2.4, which puts the body top (y 26) on 8 and the body bottom
# (226) on 88; the wheel bottoms (262) land on 102.4 → 102 = canvas bottom. Straight edges are rounded to even
# numbers (the .md lists every value).
def ux(u):
    return u / 2.5


def uy(u):
    return u / 2.5 - 2.4


def ev(v):
    """Nearest even integer (for straight edges)."""
    return int(round(v / 2)) * 2


H2 = 102                 # canvas height (2×): roof units at 0, wheel bottoms at 102
CAR, GAP = 400, 8        # 1000 units → 400; the 18-unit gap → 7.2 → 8
W2 = 3 * CAR + 2 * GAP   # 1216 → 608 game px
T, B = 8, 88             # body top / bottom
ROOF_LO, GREEN_HI, LINE_Y, LOW = 22, 24, 60, 80   # roof shadow 22–24, light edge 24–28, light line 60–62, dark lower edge 80–88
WIN = (26, 56)           # side-window frame band; the glass (with its ink outline) is 28–54
MASK = (24, 58)          # cab mask band: one step outside the frame band, so a grey gap shows round the cab pane
DOOR_TOP, LEAF_TOP, DOOR_BOT = 20, 24, 86
LAMP = (12, 74)          # lamp centre: distance from the nose end, y
PAD = 16                 # light layer padding (game px)
WIN_W, DOOR_W = 32, 42

# layout per car (2× px, car-local): window x (glass left edge, 32 wide), door surround x (42 wide), roof AC
# units, underfloor boxes, skirt, cab-door panel line. From flirt_car's fractions of L, /2.5, made even.
# The tail car is the cab mirrored (its windows/doors/line); only its roof and underfloor items keep trains.py's own x.
LAYOUT = {
    'cab': dict(wins=[176, 312, 356], doors=[244], ac=[200], boxes=[160], skirt=(24, 388), line=104),
    'mid': dict(wins=[20, 148, 192, 236, 344], doors=[84, 284], ac=[120, 248], boxes=[140, 220], skirt=(12, 388)),
    'tail': dict(ac=[128], boxes=[160], skirt=(12, 376)),
}


# --- shapes ------------------------------------------------------------------------------------------------
NOSE = [(14, 144), (52, 48), (170, 26)]   # flirt_car's nose curve (units from the nose end)


def nose_outline():
    """flirt_car's cab path, nose on the left, in 2× px."""
    p0, c, p1 = [(ux(x), uy(y)) for x, y in NOSE]
    L = CAR
    pts = [(ux(170), T), (L - 6, T)] + quad((L - 6, T), (L, T), (L, T + 6)) + [(L, B), (ux(34), B)]
    pts += quad((ux(34), B), (ux(2), B), (ux(4), uy(196)), 8)
    pts += [p0] + quad(p0, c, p1, 24)
    return pts


def box_outline(L=CAR, r=6):
    """Middle car: rounded roof corners (14 units → 6), square bottom corners, as in flirt_car."""
    pts = [(r, T), (L - r, T)] + quad((L - r, T), (L, T), (L, T + r)) + [(L, B), (0, B), (0, T + r)]
    pts += quad((0, T + r), (0, T), (r, T))
    return pts


def cab_mask():
    """trains.py flirt_cab_window, nose on the left: the dark grey area keeps 36 units from the nose outline
    (measured at right angles), flat top and bottom, 12-unit rounded corners on the nose side; the cab pane starts
    where the curve ends (top corner), is 60 % of 82 units wide, and the mask ends 8 units behind it.
    Returns (polygon in 2× px, pane x0, pane x1)."""
    top_u, bot_u, inset, rc = 69, 145, 36, 12
    p0, c, p1 = NOSE
    pts = [(4 + 10 * k / 20, 196 - 52 * k / 20) for k in range(20)]
    pts += [tuple((1 - t) ** 2 * p0[i] + 2 * (1 - t) * t * c[i] + t * t * p1[i] for i in (0, 1)) for t in (k / 400 for k in range(401))]
    pts += [(170 + 4 * k, 26) for k in range(1, 40)]
    off = []
    for i in range(1, len(pts) - 1):
        (xa, ya), (xb, yb) = pts[i - 1], pts[i + 1]
        dx, dy = xb - xa, yb - ya
        n = (dx * dx + dy * dy) ** .5
        if n:
            off.append((pts[i][0] - dy / n * inset, pts[i][1] + dx / n * inset))

    def x_at(y):
        for (xa, ya), (xb, yb) in zip(off, off[1:]):
            if (ya - y) * (yb - y) <= 0 and ya != yb:
                return xa + (xb - xa) * (y - ya) / (yb - ya)
        raise ValueError(y)

    xt, xb_ = x_at(top_u), x_at(bot_u)
    wx0_u = round(xt + rc)
    wx1_u = wx0_u + round(.6 * 82)
    wx0, wx1, back = ev(ux(wx0_u)), ev(ux(wx1_u)), ev(ux(wx1_u + 8)) + 2   # +2: room for the mask's own outline
    top, bot = MASK
    r = ux(rc)
    edge = sorted([(ux(x), uy(y)) for x, y in off if top_u + rc < y < bot_u - rc], key=lambda p: -p[1])
    poly = [(ux(xb_) + r, bot)] + quad((ux(xb_) + r, bot), (ux(xb_), bot), edge[0], 4) + edge[1::4]
    poly += quad(edge[-1], (ux(xt), top), (ux(xt) + r, top), 4)
    poly += [(back - 2, top), (back, top + 2), (back, bot - 2), (back - 2, bot)]
    return poly, wx0, wx1, back


# --- details -----------------------------------------------------------------------------------------------
def glass(c, x, y, w, h, ref_w=None):
    """A pane: 2 px ink outline, dark glass, two reflections leaning like common.window (top-right to
    bottom-left), laid out for a ref_w-wide pane so a narrow pane keeps the side windows' angle."""
    c.rect(x, y, w, h, FL['glass'], outline=INK)
    W_, ix, iy, iw, ih = (ref_w or w) - 4, x + 2, y + 2, w - 4, h - 4   # proportions of the pane's inside
    inner = Image.new('L', (c.w, c.h), 0)
    ImageDraw.Draw(inner).rectangle([ix, iy, ix + iw - 1, iy + ih - 1], fill=255)
    s1, s2 = mix(FL['glass'], FL['shine'], .75), mix(FL['glass'], FL['shine'], .45)
    c.poly([(ix + W_ * .18, iy), (ix + W_ * .42, iy), (ix + W_ * .12, iy + ih), (ix, iy + ih), (ix, iy + ih * .55)], s1, clip=inner)
    c.poly([(ix + W_ * .55, iy), (ix + W_ * .64, iy), (ix + W_ * .34, iy + ih), (ix + W_ * .25, iy + ih)], s2, clip=inner)


def side_window(c, x):
    """Side window: dark teal frame (2 px, cut corners) round a 32 × 26 pane."""
    fy0, fy1 = WIN
    c.rect(x - 2, fy0, WIN_W + 4, fy1 - fy0, FL['win_frame'])
    glass(c, x, fy0 + 2, WIN_W, fy1 - fy0 - 4)
    for cx, cy, col in ((x - 2, fy0, FL['green_hi']), (x + WIN_W, fy0, FL['green_hi']),
                        (x - 2, fy1 - 2, FL['green']), (x + WIN_W, fy1 - 2, FL['green'])):
        c.rect(cx, cy, 2, 2, col)                                        # rounded frame corners


def round_top(x, y, w, h, r, rb=0):
    """Outline of a rect with rounded top corners (radius r) and square bottom corners (or rounded with radius rb),
    for Canvas2x.poly: the curves cut 2 × 2 blocks and come out antialiased after the reduction (Joakim, 29 Nov)."""
    pts = [(x, y + r)] + quad((x, y + r), (x, y), (x + r, y), 6) + [(x + w - r, y)] + quad((x + w - r, y), (x + w, y), (x + w, y + r), 6)
    if rb:
        pts += [(x + w, y + h - rb)] + quad((x + w, y + h - rb), (x + w, y + h), (x + w - rb, y + h), 6)
        pts += [(x + rb, y + h)] + quad((x + rb, y + h), (x, y + h), (x, y + h - rb), 6)
    else:
        pts += [(x + w, y + h), (x, y + h)]
    return pts


DOOR_R = dict(surround=6, leaf=5, pane=4)   # top-corner radii (2× px) of the dark surround, the leaves and the panes


def door(c, x):
    """Double-leaf door in a dark surround (trains.py: surround 104 units, leaves 41 + 41, panes 27 × 74), all three
    with rounded top corners; the panes are rounded at the bottom too."""
    c.poly(round_top(x, DOOR_TOP, DOOR_W, DOOR_BOT - DOOR_TOP, DOOR_R['surround']), FL['door_frame'])
    for lx in (x + 4, x + 20):
        c.poly(round_top(lx, LEAF_TOP, 18, DOOR_BOT - LEAF_TOP, DOOR_R['leaf']), FL['door'], outline=INK)
    for lx in (x + 4, x + 20):   # panes after both leaves, so the second leaf can't cover the first one's pane
        p = c.poly(round_top(lx + 4, 30, 10, 28, DOOR_R['pane'], DOOR_R['pane']), FL['glass'])   # door pane: a narrow dark slot, rounded top and bottom ...
        c.rect(lx + 6, 32, 2, 24, mix(FL['glass'], FL['shine'], .6), clip=p)               # ... with one streak on its left
    c.rect(x + 16, 66, 10, 4, FL['button'])                          # door-button strip across the leaves


def lamp(c, cx, cy, front, clip):
    """Oval lamp, taller than wide, low on the nose (the Vy photos; same size as the tram's)."""
    core, glint = ('#ffe9a8', '#ffffff') if front else ('#e0262f', '#ff8a8a')
    c.ellipse(cx, cy, 5, 7, INK, clip=clip)
    c.ellipse(cx, cy, 3, 5, core, clip=clip)
    c.rect(cx - 2, cy - 4, 2, 2, glint, clip=clip)


def car(kind):
    """One car on its own canvas: 'cab' (nose left), 'mid', or 'tail' (the cab, mirrored)."""
    c = Canvas2x(CAR, H2)
    nosed = kind in ('cab', 'tail')
    m = c.poly(nose_outline() if nosed else box_outline(), FL['green'])
    c.rect(0, T, CAR, ROOF_LO - T, FL['roof'], clip=m)
    c.rect(0, ROOF_LO, CAR, 2, FL['roof_lo'], clip=m)
    c.rect(0, GREEN_HI, CAR, 4, FL['green_hi'], clip=m)
    c.rect(0, LOW, CAR, B - LOW, FL['green_lo'], clip=m)
    c.rect(0, LINE_Y, CAR, 2, LINE, clip=m)
    lay = LAYOUT['cab' if nosed else 'mid']
    wins, doors = lay['wins'], lay['doors']
    for wx in wins:   # ART_BRIEF rule 6: windows never behind a door, never overlapping each other
        for dx in doors:
            assert wx + WIN_W + 2 <= dx - 2 or wx - 2 >= dx + DOOR_W + 2, f'{kind}: window {wx} overlaps door {dx}'
    for a, b in zip(wins, wins[1:]):
        assert a + WIN_W + 4 <= b, f'{kind}: windows {a} and {b} overlap'
    pane = None
    if nosed:
        poly, wx0, wx1, back = cab_mask()
        assert back + 2 <= lay['line'] and lay['line'] + 2 <= wins[0] - 2, 'cab mask / panel line / first window collide'
        c.rect(lay['line'], GREEN_HI, 2, DOOR_BOT - GREEN_HI, FL['green_lo'], clip=m)   # cab-door panel line
        c.poly(poly, FL['mask'], outline=INK, clip=m)
        lamp(c, LAMP[0], LAMP[1], front=(kind == 'cab'), clip=m)
        pane = (wx0, wx1)
    c.outline_mask(m, INK)
    fx = (lambda x, w: x)
    if kind == 'tail':
        c.mirror()
        fx = (lambda x, w: CAR - x - w)
    # panes and doors after any mirroring, so reflections and door streaks match along the whole train
    for wx in wins:
        side_window(c, fx(wx, WIN_W))
    for dx in doors:
        door(c, fx(dx, DOOR_W))
    if pane:
        x0 = fx(pane[0], pane[1] - pane[0])
        glass(c, x0, WIN[0] + 2, pane[1] - pane[0], WIN[1] - WIN[0] - 4, ref_w=WIN_W)
    return c


def bogie(c, cx):
    """trains.py bogie: frame 164 × 26 units, wheels r 21 at ±48 → frame 64 × 10, wheels r 8 at ±20."""
    c.rect(cx - 32, 84, 64, 10, FL['bogie'], outline=INK)
    for wx in (cx - 20, cx + 20):
        c.circle(wx, H2 - 8, 8, FL['tyre'], outline=INK)
        c.circle(wx, H2 - 8, 3, FL['hub'])


def train():
    c = Canvas2x(W2, H2)
    xs = [i * (CAR + GAP) for i in range(3)]
    kinds = ['cab', 'mid', 'tail']
    # bogies behind the body: end bogies 240 units in from the noses, shared (Jacobs) bogies under the joints
    for cx in [xs[0] + 96] + [x + CAR + GAP // 2 for x in xs[:-1]] + [xs[-1] + CAR - 96]:
        bogie(c, cx)
    for x in xs[:-1]:   # bellows between the cars
        bx = x + CAR - 2
        c.rect(bx, 14, GAP + 4, B - 2 - 14, FL['bellows'], outline=INK)
        for y in (32, 50, 68):
            c.rect(bx + 2, y, GAP, 2, FL['bellows_line'])
    for x, k in zip(xs, kinds):
        c.paste(car(k), x, 0)
    for x, k in zip(xs, kinds):   # in front of the body: roof AC units, skirt, underfloor boxes
        lay = LAYOUT[k]
        for ax in lay['ac']:
            c.rect(x + ax, 0, 60, 10, FL['ac'], outline=INK)
            for sx in (6, 36):
                c.rect(x + ax + sx, 4, 18, 2, FL['ac_slot'])
        s0, s1 = lay['skirt']
        c.rect(x + s0, 86, s1 - s0, 6, FL['skirt'], outline=INK)
        for bx in lay['boxes']:
            c.rect(x + bx, 90, 44, 8, FL['box'], outline=INK)
    return c


# --- light layer (variant B) -------------------------------------------------------------------------------
def light_layer(w, h):
    """Smooth glow (no dither) on a canvas padded PAD px, same origin as the 1× sprite + PAD: head lamp on the
    left nose (halo + short beam ahead, fading before the edge), an equally strong red tail glow on the right."""
    W, Hh = w + 2 * PAD, h + 2 * PAD
    cy = PAD + LAMP[1] / 2 - (H2 // 2 - h)
    fx, rx = PAD + LAMP[0] / 2, PAD + (W2 - LAMP[0]) / 2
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
    glow(lambda d: d.polygon([(fx * k, (cy - 2) * k), (fx * k, (cy + 2) * k), (0, (cy + 9) * k), (0, (cy - 6) * k)], fill=255), 3, .8, warm)
    out[..., 3] *= (np.clip((np.arange(W) - 1) / (fx - 1), 0, 1) ** .7)[None, :]
    glow(lambda d: d.ellipse([(fx - 7) * k, (cy - 8) * k, (fx + 7) * k, (cy + 8) * k], fill=255), 4, .95, warm)
    glow(lambda d: d.ellipse([(fx - 3) * k, (cy - 4) * k, (fx + 3) * k, (cy + 4) * k], fill=255), 1.5, .9, hot_f)
    glow(lambda d: d.ellipse([(rx - 7) * k, (cy - 8) * k, (rx + 7) * k, (cy + 8) * k], fill=255), 4, .95, red)
    glow(lambda d: d.ellipse([(rx - 3) * k, (cy - 4) * k, (rx + 3) * k, (cy + 4) * k], fill=255), 1.5, .9, hot_r)
    img = np.zeros((Hh, W, 4), np.uint8)
    img[..., :3] = np.clip(np.round(out[..., :3]), 0, 255)
    img[..., 3] = np.clip(np.round(out[..., 3] * 255), 0, 255)
    return Image.fromarray(img, 'RGBA')


def build(out: Path, name='local-train-green', light=False):
    c = train()
    bad = check_grid(c)
    assert bad == 0, f'{bad} mixed 2×2 blocks outside curves'
    one = trim_bottom(reduce(c.img))
    assert check_haze(one) == 0, 'alpha haze'
    out.mkdir(parents=True, exist_ok=True)
    c.img.save(out / f'{name}@2x.png')
    one.save(out / f'{name}.png')
    meta = {'file': f'{name}.png', 'w': one.width, 'h': one.height, 'ppm': 10, 'source': 'local-train-green',
            'front': 'left', 'sign': None, 'roof': (H2 - T) // 2}
    lp = out / f'{name}-light.png'
    if light:
        L = light_layer(one.width, one.height)
        L.save(lp)
        meta['light'] = {'file': lp.name, 'cell': list(L.size), 'padding': PAD}
    elif lp.exists():
        lp.unlink()
    (out / f'{name}.json').write_text(json.dumps(meta) + '\n')
    print(name, one.size, meta)
    return c, one



# =============================================================================================================
# Tomato soup local train (`local-train-tomato-soup`): NSB type 69, 3 cars, TRAIN_PPM 10, 550 × 49 game px.
# From trains.py (`t69_car`, `t69_outline`, `t69_cab_window`, T69_*), redrawn on the grid (Joakim, 29 Nov).
# It arrives from the LEFT and drives RIGHT (scenes.ts: stoppingTrain), so its front is the RIGHT end. Both ends
# are the same cab, so the body is symmetric; only the light layer tells front (warm) from rear (red). The tail
# car is the cab car mirrored, with panes drawn after the flip so every reflection leans the same way.
# =============================================================================================================
TS = dict(red='#e2392b', red_lo='#b52a20', red_hi='#f0604e', grey='#b8bdc2', grey_lo='#8e959c', roof='#d3d6d9',
          door='#f47b29', door_lo='#c95e18', glass='#262b33', shine='#59656f', win_frame='#9da3a9',
          vent='#9aa1a8', box='#3a3f48', bogie='#3b3f47', tyre='#2b2e36', hub='#8b919c',
          bellows='#2a2d34', bellows_line='#4a4e58', lit='#ffd27a', lit_hi='#ffe7ae')
TS['stripe'] = mix(TS['red'], '#e9e6e2', .85)


def ts_y(u):
    """SVG y → 2× px: units / 2.5 − 6.8 puts the wheel bottoms (262) on 98, the canvas bottom."""
    return u / 2.5 - 6.8


TS_H2 = 98                       # canvas height: roof vents at 0, wheel bottoms at 98 → 49 game px
TS_CAR, TS_GAP = 360, 10         # 900 units → 360; the 26-unit gap → 10.4 → 10
TS_W2 = 3 * TS_CAR + 2 * TS_GAP  # 1100 → 550 game px
TS_T, TS_B = 6, 84               # body top / bottom (30 / 226 units)
TS_BANDS = dict(roof=(6, 14), red_top=(14, 20), grey=(20, 58), grey_lo=(20, 22), red_hi=(56, 58),
                stripes=(66, 72), red_lo=(78, 84))
TS_WIN = (22, 48)                # side-window frame band; glass (with ink outline) 24–46
TS_WIN_W, TS_DOOR_W = 28, 34     # glass width; door width (two 14 px leaves round a 2 px middle line)
TS_DOOR_Y = (14, 84)
TS_PANE_Y = (24, 50)
# Layout on the grid (car-local glass / door left edges). Middle car: symmetric doors, six windows with 12 px gaps
# everywhere (door–window too). Cab car: the rear door as on the middle car, four windows between the doors with
# the same 12 px gap, and one window centred between the small cab windows and the front door.
TS_LAYOUT = {
    'mid': dict(doors=[20, 306], wins=[66, 106, 146, 186, 226, 266]),
    'cab': dict(doors=[100, 306], wins=[56, 146, 186, 226, 266]),
}
TS_VENTS = [90, 154, 220, 284]   # roof ventilators (L × .25 + .18 i), 18 wide
TS_BOXES = [116, 188]            # underfloor boxes, 52 wide
TS_BOGIES = [60, 300]            # bogie centres per car (150 units from each end)
# nose (units from the nose end → px): vertical lower front at 4, slant from y 130 up to (18, 76), roof curve to x 100
TS_NOSE = dict(foot=2, slant_y=ts_y(130), curve=(ux(18), ts_y(76)), ctrl=(ux(26), TS_T), roof_x=40)
TS_CABWIN = [(9, 14, False), (27, 14, True)]   # small cab windows: (bottom-left x, width, rear edge vertical)
TS_CABWIN_Y = (22, 44)
TS_CABWIN_LEAN = 6               # how far the top leans towards the nose (the front's slope over the window height)
TS_LAMP = (4, 24, 8, 20)         # lamp box x0, x1 (visible part from the nose end), y0, y1 — bottom on the red band's bottom


def ts_round_poly(pts, r, n=6):
    """Closed polygon with every corner rounded (quadratic, size r): for the slanted cab panes."""
    out = []
    for i in range(len(pts)):
        (xa, ya), (xb, yb), (xc, yc) = pts[i - 1], pts[i], pts[(i + 1) % len(pts)]

        def toward(x1, y1):
            dx, dy = x1 - xb, y1 - yb
            l = (dx * dx + dy * dy) ** .5
            return xb + dx * min(r, l / 2) / l, yb + dy * min(r, l / 2) / l
        p, q = toward(xa, ya), toward(xc, yc)
        out += [p] + quad(p, (xb, yb), q, n)
    return out


TS_R = dict(pane=5, cab_pane=4, door=5, door_pane=5, vent=3)   # corner radii (2× px): window panes, door panes, roof vents
TS_EPS = 1 / 8   # PIL fills polygons a hair past their right/bottom edges; pulling those in keeps the bottom-right corner round


def ts_nose_outline():
    """Cab car, nose on the left (trains.py t69_outline)."""
    n, L, T, B = TS_NOSE, TS_CAR, TS_T, TS_B
    pts = [(n['roof_x'], T), (L - 4, T)] + quad((L - 4, T), (L, T), (L, T + 4)) + [(L, B), (6, B)]
    pts += quad((6, B), (n['foot'], B), (n['foot'], B - 4), 4)
    pts += [(n['foot'], n['slant_y']), n['curve']] + quad(n['curve'], n['ctrl'], (n['roof_x'], T), 20)
    return pts


def ts_box_outline():
    L, T, B, r = TS_CAR, TS_T, TS_B, 4
    pts = [(r, T), (L - r, T)] + quad((L - r, T), (L, T), (L, T + r)) + [(L, B), (0, B), (0, T + r)]
    return pts + quad((0, T + r), (0, T), (r, T))


def ts_glass(c, x, y, w, h, lit=False, ref_w=None, shape=None):
    """Pane: 2 px ink outline, dark glass (or warm lit glass), two reflections leaning top-right to bottom-left,
    proportioned for a ref_w-wide pane. shape = polygon for slanted panes (outline drawn by the mask)."""
    gcol, scol = (TS['lit'], TS['lit_hi']) if lit else (TS['glass'], TS['shine'])
    if shape is None:                                                       # every pane has rounded corners (Joakim, 29 Nov)
        shape = round_top(x, y, w - TS_EPS, h - TS_EPS, TS_R['pane'], TS_R['pane'])
    m = c.poly(shape, gcol, outline=INK)
    inner = m.filter(ImageFilter.MinFilter(5))
    W_, ix, iy, ih = (ref_w or w) - 4, x + 2, y + 2, h - 4
    s1, s2 = mix(gcol, scol, .75), mix(gcol, scol, .45)
    c.poly([(ix + W_ * .18, iy), (ix + W_ * .42, iy), (ix + W_ * .12, iy + ih), (ix - 4, iy + ih), (ix - 4, iy + ih * .55)], s1, clip=inner)
    c.poly([(ix + W_ * .55, iy), (ix + W_ * .64, iy), (ix + W_ * .34, iy + ih), (ix + W_ * .25, iy + ih)], s2, clip=inner)


def ts_side_window(c, x, lit=False):
    fy0, fy1 = TS_WIN                                                       # no grey frame: the pane fills the whole band (Joakim, 29 Nov)
    ts_glass(c, x - 2, fy0, TS_WIN_W + 4, fy1 - fy0, lit)


def ts_door(c, x, lit=False):
    """Orange double door (trains.py: 84 units, ink middle line, darker kick strip, two 25 × 66 panes)."""
    y0, y1 = TS_DOOR_Y
    c.poly(round_top(x, y0, TS_DOOR_W - TS_EPS, y1 - y0, TS_R['door']), TS['door'], outline=INK)
    c.rect(x + 2, 76, TS_DOOR_W - 4, 6, TS['door_lo'])                     # kick strip
    c.rect(x + 16, y0 + 2, 2, y1 - y0 - 2, INK)                             # middle line
    p0, p1 = TS_PANE_Y
    gcol, scol = (TS['lit'], TS['lit_hi']) if lit else (TS['glass'], TS['shine'])
    for px_ in (x + 4, x + 20):                                             # narrow pane with one streak, like the green train's
        pm = c.poly(round_top(px_, p0, 10 - TS_EPS, p1 - p0 - TS_EPS, TS_R['door_pane'], TS_R['door_pane']), gcol, outline=INK)
        c.rect(px_ + 2, p0 + 2, 2, p1 - p0 - 4, mix(gcol, scol, .6), clip=pm.filter(ImageFilter.MinFilter(5)))


def ts_cab_window_shape(bx, w, upright, flip):
    """Small slanted cab window (nose-left coordinates, or mirrored for the tail): the top leans towards the nose;
    the rear one has an upright rear edge."""
    y0, y1 = TS_CABWIN_Y
    lean = TS_CABWIN_LEAN
    xr = bx + w + lean / 2
    pts = [(bx + lean, y0), (xr if upright else bx + w + lean, y0), (xr if upright else bx + w, y1), (bx, y1)]
    if flip:
        pts = [(TS_CAR - x, y) for x, y in pts][::-1]
    pts = [(x - TS_EPS * (x > cx), y - TS_EPS * (y > cy)) for cx, cy in [(sum(p[0] for p in pts) / 4, sum(p[1] for p in pts) / 4)] for x, y in pts]
    return ts_round_poly(pts, TS_R['cab_pane'])


def ts_car(kind, lit=False):
    c = Canvas2x(TS_CAR, TS_H2)
    nosed = kind in ('cab', 'tail')
    if nosed:                                                                # lamp box behind the body
        x0, x1, y0, y1 = TS_LAMP
        c.poly(round_top(x0, y0, x1 + 20 - x0, y1 - y0, 3, 3), TS['roof'], outline=INK)
    m = c.poly(ts_nose_outline() if nosed else ts_box_outline(), TS['red'])
    bd = TS_BANDS
    c.rect(0, bd['roof'][0], TS_CAR, bd['roof'][1] - bd['roof'][0], TS['roof'], clip=m)
    c.rect(0, bd['grey'][0], TS_CAR, bd['grey'][1] - bd['grey'][0], TS['grey'], clip=m)
    c.rect(0, bd['grey_lo'][0], TS_CAR, 2, TS['grey_lo'], clip=m)
    c.rect(0, bd['red_hi'][0], TS_CAR, 2, TS['red_hi'], clip=m)
    for y in bd['stripes']:
        c.rect(0, y, TS_CAR, 2, TS['stripe'], clip=m)
    c.rect(0, bd['red_lo'][0], TS_CAR, bd['red_lo'][1] - bd['red_lo'][0], TS['red_lo'], clip=m)
    c.outline_mask(m, INK)
    lay = TS_LAYOUT['cab' if nosed else 'mid']
    wins, doors = lay['wins'], lay['doors']
    for wx in wins:   # ART_BRIEF rule 6
        for dx in doors:
            assert wx + TS_WIN_W + 2 <= dx - 2 or wx - 2 >= dx + TS_DOOR_W + 2, f'tomato {kind}: window {wx} overlaps door {dx}'
    for p, q in zip(wins, wins[1:]):
        assert p + TS_WIN_W + 4 <= q, f'tomato {kind}: windows {p} and {q} overlap'
    if nosed:
        bx, w, _ = TS_CABWIN[-1]
        assert bx + w + TS_CABWIN_LEAN / 2 + 2 + 2 <= wins[0] - 2, 'tomato: cab windows crowd the first side window'
    flip = kind == 'tail'
    if flip:
        c.mirror()
    fx = (lambda x, w: TS_CAR - x - w) if flip else (lambda x, w: x)
    for wx in wins:
        ts_side_window(c, fx(wx, TS_WIN_W), lit)
    for dx in doors:
        ts_door(c, fx(dx, TS_DOOR_W), lit)
    if nosed:
        for bx, w, up in TS_CABWIN:
            shape = ts_cab_window_shape(bx, w, up, flip)
            xs = [p[0] for p in shape]
            ts_glass(c, min(xs), TS_CABWIN_Y[0], max(xs) - min(xs), TS_CABWIN_Y[1] - TS_CABWIN_Y[0], False,   # cab stays dark
                     ref_w=TS_WIN_W + 4, shape=shape)
    return c


def ts_bogie(c, cx):
    """trains.py bogie (span 86, frame #3b3f47): frame 62 × 10, wheels r 8 at ±17."""
    c.rect(cx - 30, 78, 60, 10, TS['bogie'], outline=INK)
    for wx in (cx - 17, cx + 17):
        c.circle(wx, TS_H2 - 8, 8, TS['tyre'], outline=INK)
        c.circle(wx, TS_H2 - 8, 3, TS['hub'])


def ts_train(lit=False):
    c = Canvas2x(TS_W2, TS_H2)
    xs = [i * (TS_CAR + TS_GAP) for i in range(3)]
    for x in xs:
        for b in TS_BOGIES:
            ts_bogie(c, x + b)
    for x in xs[:-1]:   # bellows (60–222 units)
        bx = x + TS_CAR - 2
        c.rect(bx, 18, TS_GAP + 4, 64, TS['bellows'], outline=INK)
        for y in (34, 50, 66):
            c.rect(bx + 2, y, TS_GAP, 2, TS['bellows_line'])
    for x, k in zip(xs, ['cab', 'mid', 'tail']):
        c.paste(ts_car(k, lit), x, 0)
    for x in xs:        # in front of the body: roof vents, underfloor boxes
        for vx in TS_VENTS:
            c.poly(round_top(x + vx, 2, 18 - TS_EPS, 6, TS_R['vent']), TS['vent'], outline=INK)   # 2 px below the canvas top, so its top outline shows   # rounded top (Joakim, 29 Nov)
        for bx in TS_BOXES:
            c.rect(x + bx, 84, 52, 8, TS['box'], outline=INK)
    return c


TS_PAD = 64                      # light/glow padding (game px): room for the long head-light beams
TS_LOW_LAMP_Y = 58               # 2× y of the second front light: where the grey band meets the red (glow only, no lamp drawn)
TS_BEAM = 56                     # beam length ahead of the nose (game px)
TS_SPREAD = 11                   # half-height of each cone at its far end (game px); 1.5 at the nose


def ts_light_layer(w, h):
    """Head and tail light. The train drives right: two warm lights on the RIGHT end (out of the lamp box's front
    face, and a glow-only light low on the nose where the grey band meets the red), each with a long horizontal
    beam; an equally strong red glow low on the LEFT nose only (the rear lamp box stays dark). Padded TS_PAD, same origin as the 1× sprite + TS_PAD,
    drawn with `screen`."""
    P = TS_PAD
    W, Hh = w + 2 * P, h + 2 * P
    x0, x1, y0, y1 = TS_LAMP
    top = TS_H2 // 2 - h                                # rows trimmed off the top of the 1× sprite
    cy = P + (y0 + y1) / 4 - top                        # lamp box centre
    cl = P + TS_LOW_LAMP_Y / 2 - top                    # low front light
    fx, rx = P + w, P                                   # the noses (sprite ends)
    k = 4
    out = np.zeros((Hh, W, 4))

    def glow(draw, blur, strength, colour, fade=None):
        mm = Image.new('L', (W * k, Hh * k), 0)
        draw(ImageDraw.Draw(mm))
        mm = mm.resize((W, Hh), Image.BOX).filter(ImageFilter.GaussianBlur(blur))
        a = np.array(mm, float) / 255 * strength
        if fade is not None:
            a *= fade
        out[..., :3] = out[..., :3] * (1 - a[..., None]) + np.array(colour, float) * a[..., None]
        out[..., 3] = out[..., 3] * (1 - a) + a

    warm, red, hot_f, hot_r = (255, 236, 186), (255, 60, 52), (255, 248, 225), (255, 150, 140)
    ahead = (np.clip(1 - (np.arange(W) - fx) / TS_BEAM, 0, 1) ** 1.3)[None, :]        # beams fade out over TS_BEAM
    for y, s_ in ((cy, 1), (cl, 1)):
        glow(lambda d: d.polygon([(fx * k, (y - 1.5) * k), ((fx + TS_BEAM) * k, (y - TS_SPREAD) * k),   # cone widens with distance
                                  ((fx + TS_BEAM) * k, (y + TS_SPREAD) * k), (fx * k, (y + 1.5) * k)], fill=255), 2, .75 * s_, warm, ahead)
        glow(lambda d: d.ellipse([(fx - 6) * k, (y - 6) * k, (fx + 6) * k, (y + 6) * k], fill=255), 3.5, .9, warm)
        glow(lambda d: d.ellipse([(fx - 2) * k, (y - 2.5) * k, (fx + 2.5) * k, (y + 2.5) * k], fill=255), 1.5, .9, hot_f)
    glow(lambda d: d.ellipse([(rx - 7) * k, (cl - 7) * k, (rx + 7) * k, (cl + 7) * k], fill=255), 4, .95, red)
    glow(lambda d: d.ellipse([(rx - 3) * k, (cl - 3) * k, (rx + 2) * k, (cl + 3) * k], fill=255), 1.5, .9, hot_r)
    return _ts_rgba(out)


def ts_window_glow(one):
    """Warm glow round the lit windows (side and door panes; the cab panes are dark), found from the lit colours in
    the 1× sprite. Same padding/origin as the light layer; the game draws it with `screen` right after the train,
    so it brightens the train body round the windows but stays behind the girls and props."""
    P = TS_PAD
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
    return _ts_rgba(out)


def _ts_rgba(out):
    img = np.zeros(out.shape[:2] + (4,), np.uint8)
    img[..., :3] = np.clip(np.round(out[..., :3]), 0, 255)
    img[..., 3] = np.clip(np.round(out[..., 3] * 255), 0, 255)
    return Image.fromarray(img, 'RGBA')


def build_tomato(out: Path, name='local-train-tomato-soup', light=False, lit=False):
    c = ts_train(lit)
    bad = check_grid(c)
    assert bad == 0, f'{bad} mixed 2×2 blocks outside curves'
    one = trim_bottom(reduce(c.img))
    assert check_haze(one) == 0, 'alpha haze'
    out.mkdir(parents=True, exist_ok=True)
    c.img.save(out / f'{name}@2x.png')
    one.save(out / f'{name}.png')
    meta = {'file': f'{name}.png', 'w': one.width, 'h': one.height, 'ppm': 10, 'source': 'local-train-tomato-soup',
            'front': 'right', 'sign': None, 'roof': (TS_H2 - TS_T) // 2}
    lp, gp = out / f'{name}-light.png', out / f'{name}-glow.png'
    if light:
        L = ts_light_layer(one.width, one.height)
        L.save(lp)
        meta['light'] = {'file': lp.name, 'cell': list(L.size), 'padding': TS_PAD}
    elif lp.exists():
        lp.unlink()
    if lit:
        G = ts_window_glow(one)
        G.save(gp)
        meta['glow'] = {'file': gp.name, 'cell': list(G.size), 'padding': TS_PAD}
    elif gp.exists():
        gp.unlink()
    (out / f'{name}.json').write_text(json.dumps(meta) + '\n')
    print(name, one.size, meta)
    return c, one

if __name__ == '__main__':
    args = sys.argv[1:]
    out = Path(args[0]) if args and not args[0].startswith('-') else Path(__file__).resolve().parents[2] / 'assets' / 'vehicles' / 'pixel'
    if '--tomato' in args:
        # A: no light · B: light from the lamp boxes · C: B plus warm lit windows (cab windows dark) — C chosen (Joakim, 29 Nov)
        vs = args[args.index('--variant') + 1:] if '--variant' in args else ['C']
        for v in vs:
            build_tomato(out, 'local-train-tomato-soup' if len(vs) == 1 else f'local-train-tomato-soup-{v}',
                         light=v in 'BC', lit=v == 'C')
    elif '--variant' in args:
        for v in args[args.index('--variant') + 1:]:
            build(out, 'local-train-green' if v == 'A' else f'local-train-green-{v}', light=(v == 'B'))
    else:
        build(out, light='--no-light' not in args)
