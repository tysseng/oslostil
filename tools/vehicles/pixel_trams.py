#!/usr/bin/env python3
"""Pixel trams, drawn at 2× on the 2 px grid and reduced 2:1 (see pixel2x.py).

New light-blue tram (`tram-new`): five sections, 305 × 43 game px at TRAM_PPM 10, roof 38 px above the
wheel bottoms. Proportions and colours from tools/vehicles/trams.py, redrawn on the grid.
The tram drives left, so the front (head lamp, «13» sign) is on the left: everything is drawn nose-right
as in trams.py, mirrored, and the sign text is drawn last so it reads the right way round.
Light layer (`tram-new-light.png`, padded 16 px): a strong warm head-lamp glow with a short beam ahead,
an equally strong red tail-lamp glow (no beam). The game draws it with `screen` blending, like the neon cars.

Neon Oslo (`tram-neon`): the same sprite recoloured like neon_tram.py, cyan head lamp, pink tail lamp.

Usage: python3 tools/vehicles/pixel_trams.py [outdir]          → tram-new.* and tram-neon.* in assets/vehicles/pixel/
       python3 tools/vehicles/pixel_trams.py [outdir] --variant B C   (the unused study variants)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from pixel2x import INK, Canvas2x, check_grid, check_haze, mix, quad, reduce, text, text_width, trim_bottom

NT = dict(blue='#3fa3e0', blue_hi='#86c9f1', blue_lo='#2a7fb8', black='#1c2027', glass='#252b34', shine='#5d6c7a',
          door='#2a2f38', rail='#f2c200', roof_box='#2f8ccc', step='#454b56', joint='#2a2d34', bogie='#30343d',
          tyre='#2b2e36', hub='#8b919c', sign='#0e1014', amber='#ffb21a')
LIT = dict(glass='#f2c25a', glass_hi='#ffe39a', glass_lo='#d9a23e', frame='#3a3324')

# 2× master geometry (y down; ground = wheel bottoms = canvas bottom)
W2, H2 = 610, 88
T, B = 12, 80            # body top (roof line: 76 master px = 38 game px above the wheels) and bottom
BAND = (22, 58)          # dark window band
WIN_Y, WIN_H = 24, 30
PLAN = [('cabL', 146), ('short', 60), ('long', 174), ('short', 60), ('cabR', 146)]
GAP = 6
LAYOUT = {   # doors (36 wide) and windows (24 wide), x within the module, nose on the right for cabs
    'long': ([34, 128], [6, 74, 100]),
    'short': ([], [18]),
    'cab': ([10], [52, 84]),
    'cab_sign': ([10], [52]),
}
SIGN = (84, 108, 22, 40)   # front cab, nose-right coordinates: x0, x1, y0, y1 (12 × 9 game px, «13»), hung from the roof
LAMP = (10, 65)            # lamp centre: distance from the nose end, y (master px)
PAD = 16                   # light layer padding (game px)


def cab_shape(L):
    """Nose on the right: rounded roof edge, raked front, rounded bottom corner (from trams.py, /2.5)."""
    xe = L
    pts = [(4, T), (xe - 28, T)]
    pts += quad((xe - 28, T), (xe - 16, T), (xe - 10, T + 12))
    pts += [(xe - 1, B - 20)]
    pts += quad((xe - 1, B - 20), (xe + 1, B - 12), (xe - 2, B - 3))
    pts += quad((xe - 2, B - 3), (xe - 3, B), (xe - 8, B))
    pts += [(0, B), (0, T + 4)]
    pts += quad((0, T + 4), (0, T), (4, T))
    return pts


def box_shape(L, r=4):
    pts = [(r, T), (L - r, T)] + quad((L - r, T), (L, T), (L, T + r)) + [(L, B), (0, B), (0, T + r)]
    return pts + quad((0, T + r), (0, T), (r, T))


def glass(c, x, y, w, h, v, clip, lit=False, flip=False):
    """A window pane: 2 × 2 rounded corners, a diagonal reflection (A, C) or a single streak (B).
    flip mirrors the reflection, for modules that get pasted mirrored, so every pane's shine leans the same way."""
    if lit:
        c.rect(x, y, w, h, LIT['glass'], clip=clip)
        c.rect(x, y, w, 4, LIT['glass_hi'], clip=clip)
        c.rect(x, y + h - 4, w, 4, LIT['glass_lo'], clip=clip)
    else:
        c.rect(x, y, w, h, '#34404e' if v == 'B' else NT['glass'], clip=clip)
    sh = mix(LIT['glass'], '#ffffff', .45) if lit else mix(NT['glass'], NT['shine'], .8)
    sh2 = mix(LIT['glass'], '#ffffff', .25) if lit else mix(NT['glass'], NT['shine'], .45)
    if v == 'B':
        if not lit:
            c.rect(x + 2, y + 2, 2, h - 4, '#56657a', clip=clip)
    else:
        fx = (lambda px: x + w - (px - x)) if flip else (lambda px: px)
        c.poly([(fx(px), py) for px, py in [(x + w * .2, y), (x + w * .45, y), (x + w * .12, y + h), (x, y + h), (x, y + h * .55)]], sh, clip=clip)
        c.poly([(fx(px), py) for px, py in [(x + w * .58, y), (x + w * .68, y), (x + w * .36, y + h), (x + w * .26, y + h)]], sh2, clip=clip)
    bg = NT['black']
    for cx, cy in ((x, y), (x + w - 2, y), (x, y + h - 2), (x + w - 2, y + h - 2)):
        c.rect(cx, cy, 2, 2, bg, clip=clip)


def lamp(c, cx, cy, front, clip, neon=False):
    """Oval lamp (taller than wide) low on the nose (as on the photos): dark bezel, warm white head lamp at the front,
    red tail lamp at the rear, with a 2 × 2 glint."""
    if neon:   # Neon Oslo: cyan head lamp, pink tail lamp
        core, glint = (NEON_LAMP['front'], '#ffffff') if front else (NEON_LAMP['rear'], '#ff9ae8')
    else:
        core, glint = ('#ffe9a8', '#ffffff') if front else ('#e0262f', '#ff8a8a')
    c.ellipse(cx, cy, 5, 7, INK, clip=clip)
    c.ellipse(cx, cy, 3, 5, core, clip=clip)
    c.rect(cx - 2, cy - 5, 2, 2, glint, clip=clip)


def door(c, x, v, clip, lit, flip=False):
    c.rect(x, BAND[0], 36, B - BAND[0], NT['door'], outline=INK, clip=clip)
    if v == 'B':   # plain leaves, the two yellow rails carry it
        c.rect(x + 16, BAND[0] + 2, 4, B - BAND[0] - 4, INK, clip=clip)
        for lx in (x + 4, x + 22):
            glass(c, lx, 26, 10, 40, v, clip, lit, flip)
    else:
        for lx in (x + 4, x + 20):
            glass(c, lx, 26, 12, 40, v, clip, lit, flip)
    for rx in (x + 12, x + 24):
        c.rect(rx, 28, 2, 36, '#a8740c' if lit else NT['rail'], clip=clip)   # handrails stay visible on lit glass
    c.rect(x + 2, 70, 32, 2, NT['step'], clip=clip)


def module(kind, L, v, lit, neon=False):
    c = Canvas2x(L, H2)
    cab = kind.startswith('cab')
    m = c.poly(cab_shape(L) if cab else box_shape(L), NT['blue'])
    c.rect(0, 18, L, 2, NT['blue_hi'], clip=m)
    if v == 'B':
        c.rect(0, 14, L, 4, NT['blue'], clip=m)
    else:
        c.rect(0, 14, L, 2, mix(NT['blue'], NT['blue_hi'], .35), clip=m)   # top-lit roof edge
    c.rect(0, BAND[0], L, BAND[1] - BAND[0], NT['black'], clip=m)
    c.rect(0, 72, L, 6, NT['blue_lo'], clip=m)
    if v != 'B':
        c.rect(0, 58, L, 2, mix(NT['blue'], NT['blue_hi'], .25), clip=m)   # light catching under the band
    lay = 'cab_sign' if kind == 'cabR' else 'cab' if cab else kind
    doors, wins = LAYOUT[lay]
    for dx in doors:
        assert all(wx + 24 <= dx - 2 or wx >= dx + 38 for wx in wins), f'{kind}: window overlaps door'
    for wx in wins:
        glass(c, wx, WIN_Y, 24, WIN_H, v, m, lit, flip=(kind == 'cabL'))   # cabL is pasted mirrored
    for dx in doors:
        door(c, dx, v, m, lit, flip=(kind == 'cabL'))
    if cab:   # raked windscreen seen from the side (always dark: the cab is unlit)
        xe = L
        ws = [(120, 14), (xe - 12, 14), (xe + 1, 56), (120, 56)]
        c.poly(ws, NT['glass'], clip=m)
        if v != 'B':
            c.poly([(xe - 22, 16), (xe - 17, 16), (xe - 8, 52), (xe - 13, 52)], mix(NT['glass'], NT['shine'], .7), clip=m)
        lamp(c, xe - LAMP[0], LAMP[1], front=(kind == 'cabR'), clip=m, neon=neon)
    if kind == 'cabR':
        x0, x1, y0, y1 = SIGN
        c.rect(x0, y0, x1 - x0, y1 - y0, NT['sign'])
    c.outline_mask(m, INK)
    return c


def sign_box():
    """The sign in final (mirrored, nose-left) master coordinates."""
    x0, x1, y0, y1 = SIGN
    return PLAN[-1][1] - x1, y0, x1 - x0, y1 - y0   # front cab = last module, mirrored to the left end


def sign_text(c):
    x, y, w, h = sign_box()
    tw = text_width('13') * 2
    text(c, x + (w - tw) // 4 * 2, y + (h - 10) // 4 * 2, '13', NT['amber'])


def bogie(c, cx, v):
    c.rect(cx - 24, 72, 48, 10, NT['bogie'], outline=INK)
    for wx in (cx - 14, cx + 14):
        c.circle(wx, H2 - 7, 7, NT['tyre'], outline=INK)
        if v != 'B':
            c.circle(wx, H2 - 7, 3, NT['hub'])


def tram_new(v='A', neon=False):
    lit = v == 'C'
    c = Canvas2x(W2, H2)
    xs, x = [], 0
    for _, L in PLAN:
        xs.append(x); x += L + GAP
    assert x - GAP == W2, x - GAP
    for (k, L), x0 in zip(PLAN, xs):   # bogies behind the body
        cx = {'short': x0 + L // 2, 'cabL': x0 + 48, 'cabR': x0 + L - 48}.get(k)
        if cx:
            bogie(c, cx, v)
    for x0 in xs[1:]:   # articulation joints (bellows)
        c.rect(x0 - GAP - 2, 22, GAP + 4, 56, NT['joint'], outline=INK)
        if v != 'B':
            for y in (34, 46, 58):
                c.rect(x0 - GAP, y, GAP, 2, '#4a4e58')
    for (k, L), x0 in zip(PLAN, xs):
        m = module(k, L, v, lit, neon)
        c.paste(m, x0, 0, mirror=(k == 'cabL'))
    for (k, L), x0 in zip(PLAN, xs):   # roof equipment boxes
        if k == 'short':
            bx, bw = x0 + 4, L - 8
        elif k == 'cabL':
            bx, bw = x0 + 36, 64
        elif k == 'cabR':
            bx, bw = x0 + L - 36 - 64, 64
        else:
            bx, bw = x0 + (L - 74) // 2, 74
        c.rect(bx, 4, bw, 10, '#2f8ccc', outline=INK)
        c.rect(bx + 2, 6, bw - 4, 2, mix('#2f8ccc', NT['blue_hi'], .45))
        if v == 'B':
            c.rect(bx + 2, 6, bw - 4, 2, '#2f8ccc')
    c.mirror()          # it drives left: nose and head lamp lead
    sign_text(c)
    if neon:
        neon_recolor(c)
    return c


def light_layer(w, h, neon=False):
    """Smooth glow (no dither) on a canvas padded PAD px, same origin as the 1× sprite + PAD.
    Head lamp at the left nose: bright warm halo and a beam fanning forward. Tail lamp: an equally strong red halo."""
    W, Hh = w + 2 * PAD, h + 2 * PAD
    cy = PAD + LAMP[1] / 2 - (H2 // 2 - h)
    fx, rx = PAD + LAMP[0] / 2, PAD + (W2 - LAMP[0]) / 2
    k = 4   # draw the masks at 4× for smooth shapes, then blur
    out = np.zeros((Hh, W, 4))

    def glow(draw, blur, strength, colour):
        m = Image.new('L', (W * k, Hh * k), 0)
        draw(ImageDraw.Draw(m))
        m = m.resize((W, Hh), Image.BOX).filter(ImageFilter.GaussianBlur(blur))
        a = np.array(m, float) / 255 * strength
        rgb = np.array(colour, float)
        # 'over' accumulation in premultiplied space
        out[..., :3] = out[..., :3] * (1 - a[..., None]) + rgb * a[..., None]
        out[..., 3] = out[..., 3] * (1 - a) + a

    warm, red = ((90, 244, 255), (255, 43, 214)) if neon else ((255, 236, 186), (255, 60, 52))
    hot_f, hot_r = ((225, 255, 255), (255, 170, 238)) if neon else ((255, 248, 225), (255, 150, 140))
    # head lamp: beam ahead (fades towards the canvas edge) + wide halo + hot core
    beam = lambda d: d.polygon([(fx * k, (cy - 2) * k), (fx * k, (cy + 2) * k), (0, (cy + 9) * k), (0, (cy - 6) * k)], fill=255)
    glow(beam, 3, .8, warm)
    fade = np.clip((np.arange(W) - 1) / (fx - 1), 0, 1) ** .7   # beam and halo fade out before the edge
    out[..., 3] *= fade[None, :]
    glow(lambda d: d.ellipse([(fx - 7) * k, (cy - 8) * k, (fx + 7) * k, (cy + 8) * k], fill=255), 4, .95, warm)
    glow(lambda d: d.ellipse([(fx - 3) * k, (cy - 4) * k, (fx + 3) * k, (cy + 4) * k], fill=255), 1.5, .9, hot_f)
    # tail lamp: as strong as the head lamp (halo + hot core), red, no beam
    glow(lambda d: d.ellipse([(rx - 7) * k, (cy - 8) * k, (rx + 7) * k, (cy + 8) * k], fill=255), 4, .95, red)
    glow(lambda d: d.ellipse([(rx - 3) * k, (cy - 4) * k, (rx + 3) * k, (cy + 4) * k], fill=255), 1.5, .9, hot_r)
    img = np.zeros((Hh, W, 4), np.uint8)
    img[..., :3] = np.clip(np.round(out[..., :3]), 0, 255)
    img[..., 3] = np.clip(np.round(out[..., 3] * 255), 0, 255)
    return Image.fromarray(img, 'RGBA')


NEON_LAMP = dict(front='#8ff7ff', rear='#ff2bd6')


def neon_recolor(c):
    """Neon Oslo version, the same rule as tools/vehicles/neon_tram.py for the vector tram: the blues become
    cyan (#2bf0ff scaled by their blue), the yellow/amber accents (door rails, sign text) become pink (#ff2bd6).
    Done on the 2× master before the reduction, so the in-between tones come from the new colours.
    The lamps keep their own neon colours."""
    a = np.array(c.img).astype(np.int32)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    keep = np.zeros(r.shape, bool)
    for col in list(NEON_LAMP.values()) + ['#ffffff', '#ff9ae8']:
        cr, cg, cb = (int(col[i:i + 2], 16) for i in (1, 3, 5))
        keep |= (r == cr) & (g == cg) & (b == cb)
    blue = (al > 0) & ~keep & (b > g) & (g > r) & (b - r > .35 * b) & (g - r > .25 * (b - r))
    yel = (al > 0) & ~keep & ~blue & (r > 20) & (g > 15) & (r > g * 1.08) & (g > b * 1.5)
    out = a.copy()
    for mask, ref, base in ((blue, b, (43, 240, 255)), (yel, r, (255, 43, 214))):
        for i, ch in enumerate(base):
            out[..., i] = np.where(mask, np.minimum(255, np.round(ref * ch / (224 if base[0] == 43 else 242))), out[..., i])
    c.img = Image.fromarray(out.astype(np.uint8), 'RGBA')
    c.d = ImageDraw.Draw(c.img)


def build(v, out: Path, neon=False):
    c = tram_new(v, neon)
    bad = check_grid(c)
    assert bad == 0, f'{bad} mixed 2×2 blocks outside curves'
    one = trim_bottom(reduce(c.img))
    assert check_haze(one) == 0, 'alpha haze'
    out.mkdir(parents=True, exist_ok=True)
    name = 'tram-neon' if neon else 'tram-new' if v == 'A' else f'tram-new-{v}'
    c.img.save(out / f'{name}@2x.png')
    one.save(out / f'{name}.png')
    light = light_layer(one.width, one.height, neon)
    light.save(out / f'{name}-light.png')
    sx, sy, sw, sh = sign_box()
    meta = {'file': f'{name}.png', 'w': one.width, 'h': one.height, 'ppm': 10, 'source': 'tram-neon (recoloured tram-new)' if neon else 'tram-new',
            'front': 'left', 'roof': (H2 - T) // 2,
            'sign': [sx // 2, sy // 2 - (H2 // 2 - one.height), sw // 2, sh // 2],
            'light': {'file': f'{name}-light.png', 'cell': list(light.size), 'padding': PAD}}
    (out / f'{name}.json').write_text(json.dumps(meta) + '\n')
    print(name, one.size, meta)
    return c, one



# ============================================================================================================
# Tokyoslo tram (`tram-tokyo`): two identical green-and-cream cars on a coupler (trams.py `tokyo_tram` / `jcar`),
# 304 × 42 game px at TRAM_PPM 10, roof 38 px, like tram-new, so the tram physics fit unchanged.
# Joakim (29 Nov): every window glows warm (a `-glow.png` layer, `screen`, like subway-new); windows have all
# corners rounded, doors (frame) rounded top corners and their panes rounded all round.
# Approved look (29 Nov, variant C): body toned down for night (`night` .3), lamp light layer like tram-new,
# **no destination signs**, door frames a little softer than INK, windows and door panes 13 game px tall. Drawn nose-left directly (the cars are symmetric).
# Head lamp warm white (front, left), tail lamp red (rear, right); the lamps at the coupled ends are unlit.
# ============================================================================================================
from pixel2x import _cover   # noqa: E402

JT = dict(green='#2f7a45', green_hi='#4a9a5e', green_lo='#1f5a32', cream='#efe0b0', cream_lo='#d4c08a',
          roof='#2c5e3a', roof_hi='#3c7a4c', glass='#f2c25a', glass_hi='#ffe39a', shine='#ffeab0', skirt='#1c2a22',
          handle='#c8c0a0', door_frame=mix(INK, '#2f7a45', .4), sign='#14161a', amber='#ffb21a', box2='#5a6a5e', coupler='#2a2d34',
          tyre='#2b2e36', hub='#8b919c', pole='#c98d2b')
JX = dict(CAR=300, GAP=8, T=12, B=80,        # 750 units → 300; coupler gap 16 → 8 (2 × 300 + 8 = 608 → 304 game px)
          ROOF=(12, 20), CREAM=(20, 54), CREAM_LO=(52, 56), SPLIT=56, GREEN_LO=(56, 58), GREEN_HI=(60, 62),
          SKIRT=(74, 80), WIN=(26, 52), WIN_W=22, DOOR_W=20, DOOR_Y=(24, 78), DPANE=(28, 54), DPANE_X=(4, 12),
          SIGN=(12, 14, 80, 14), LAMP=(8, 62), R=6, R_WIN=4, R_DOOR=4, R_DPANE=3)
# per car: windows (22 wide) and doors (20 wide), from jcar (wins 16, 194 … 498, L−72; doors 120, L−170), / 2.5, even
J_WINS = [6, 78, 108, 138, 168, 198, 272]
J_DOORS = [48, 232]
J_BOGIES = [60, 240]          # bogie(x0 + 150) and bogie(x0 + L − 150)
J_EPS = 1 / 8
JGLOW_PAD = 16


def _rounded(x, y, w, h, r, top=True, bottom=True):
    w, h = w - J_EPS, h - J_EPS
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


def j_pane(c, x, y, w, h, r, panes):
    """Warm lit pane in a 2 px ink outline, rounded all round: a lighter top band, a grab pole and one pale
    reflection leaning top-right → bottom-left (the same on every pane). Its polygon goes into `panes` for the glow."""
    pts = _rounded(x, y, w, h, r)
    if BURN['on']:   # burning: glass gone, a dark ember-lit interior (the animated flames are a separate layer)
        m = c.poly(pts, BURN['inside'], outline=INK)
        inner = m.filter(ImageFilter.MinFilter(5))
        c.rect(x, y + h - 8, w, 6, BURN['inside_lo'], clip=inner)
        if len(panes) % 3 == 1:   # a shard of glass left in a top corner
            c.poly([(x + 2, y + 2), (x + 6, y + 2), (x + 2, y + 7)], BURN['shard'], clip=inner)
        panes.append(pts)
        return
    m = c.poly(pts, JT['glass'], outline=INK)
    inner = m.filter(ImageFilter.MinFilter(5))
    c.rect(x, y + 2, w, 4, JT['glass_hi'], clip=inner)
    ix, iy, iw, ih = x + 2, y + 2, w - 4, h - 4
    c.poly([(ix + iw * .5, iy), (ix + iw * .74, iy), (ix + iw * .42, iy + ih), (ix + iw * .18, iy + ih)], JT['shine'], clip=inner)
    panes.append(pts)


def j_door(c, x, panes):
    """Single door split cream/green like the body, frame with rounded top corners, one tall rounded pane, handle."""
    y0, y1 = JX['DOOR_Y']
    dw = JX['DOOR_W']
    m = c.poly(_rounded(x, y0, dw, y1 - y0, JX['R_DOOR'], bottom=False), JT['cream'])
    c.rect(x, JX['SPLIT'], dw, y1 - JX['SPLIT'], JT['green'], clip=m)
    c.rect(x, JX['GREEN_LO'][0], dw, 2, JT['green_lo'], clip=m)
    c.outline_mask(m, JT['door_frame'])   # a little softer than INK (Joakim, 29 Nov)
    px, pw = JX['DPANE_X']
    j_pane(c, x + px, JX['DPANE'][0], pw, JX['DPANE'][1] - JX['DPANE'][0], JX['R_DPANE'], panes)
    c.rect(x + dw - 6, 64, 2, 8, JT['handle'])


def j_lamp(c, cx, cy, kind, clip):
    """Oval lamp (taller than wide) low on the end wall: warm white head lamp, red tail lamp, unlit at the coupler."""
    core, glint = {'front': ('#fff6d0', '#ffffff'), 'rear': ('#e0262f', '#ff8a8a'), 'off': ('#8f8a74', '#b8b29a')}[kind]
    c.ellipse(cx, cy, 5, 7, INK, clip=clip)
    c.ellipse(cx, cy, 3, 5, core, clip=clip)
    c.rect(cx - 2, cy - 4, 2, 2, glint, clip=clip)


def j_car(lamps, panes):
    """One car (vertical end walls, small rounded corners): roof band, cream window band, green below, dark skirt."""
    L, T, B = JX['CAR'], JX['T'], JX['B']
    c = Canvas2x(L, H2)
    m = c.poly(_rounded(0, T, L, B - T, JX['R']), JT['green'])
    c.rect(0, JX['ROOF'][0], L, JX['ROOF'][1] - JX['ROOF'][0], JT['roof'], clip=m)
    c.rect(0, JX['ROOF'][0] + 2, L, 2, JT['roof_hi'], clip=m)                     # top-lit roof edge
    c.rect(0, JX['CREAM'][0], L, JX['CREAM'][1] - JX['CREAM'][0], JT['cream'], clip=m)
    c.rect(0, JX['CREAM_LO'][0], L, JX['CREAM_LO'][1] - JX['CREAM_LO'][0], JT['cream_lo'], clip=m)
    c.rect(0, JX['GREEN_LO'][0], L, 2, JT['green_lo'], clip=m)
    c.rect(0, JX['GREEN_HI'][0], L, 2, JT['green_hi'], clip=m)
    c.rect(0, JX['SKIRT'][0], L, JX['SKIRT'][1] - JX['SKIRT'][0], JT['skirt'], clip=m)
    ww, dw = JX['WIN_W'], JX['DOOR_W']
    for dx in J_DOORS:   # ART_BRIEF rule 6
        assert all(wx + ww <= dx or wx >= dx + dw for wx in J_WINS), 'window overlaps door'
    assert all(a + ww < b for a, b in zip(J_WINS, J_WINS[1:])), 'windows overlap'
    if BURN['on']:   # soot: rounded smudges rising from every window and door pane, and a sooty roof band
        for wx, sw in [(x, ww) for x in J_WINS] + [(d + JX['DPANE_X'][0], JX['DPANE_X'][1]) for d in J_DOORS]:
            cx, y0 = wx + sw / 2, JX['WIN'][0] + 4
            c.ellipse(cx, y0, sw / 2 + 5, 14, BURN['soot_lo'], clip=m)
            c.ellipse(cx + 1, y0 - 2, sw / 2 + 2, 11, BURN['soot'], clip=m)
        c.rect(0, JX['ROOF'][0], L, JX['ROOF'][1] - JX['ROOF'][0], BURN['soot_dark'], clip=m)
    for wx in J_WINS:
        j_pane(c, wx, JX['WIN'][0], ww, JX['WIN'][1] - JX['WIN'][0], JX['R_WIN'], panes)
    for dx in J_DOORS:
        j_door(c, dx, panes)
    lx, ly = JX['LAMP']
    j_lamp(c, lx, ly, lamps[0], m)
    j_lamp(c, L - lx, ly, lamps[1], m)
    c.outline_mask(m, INK)
    return c


def j_bogie(c, cx):
    """common.bogie(span=90): frame mostly hidden by the body, wheels r 21 units → 8, hub and axle dot."""
    c.rect(cx - 32, 68, 64, 10, '#30343d', outline=INK)
    for wx in (cx - 18, cx + 18):
        c.circle(wx, H2 - 8, 8, JT['tyre'], outline=INK)
        c.circle(wx, H2 - 8, 4, JT['hub'])
        c.circle(wx, H2 - 8, 1.5, INK)


JT_DAY = dict(JT)
BURN = dict(on=False, inside='#3a110d', inside_lo='#6e2412', shard='#8a7a66', soot='#3a3830', soot_lo='#5e5a4c', soot_dark='#22231d')
NIGHT_KEYS = ('green', 'green_hi', 'green_lo', 'cream', 'cream_lo', 'roof', 'roof_hi', 'skirt', 'handle', 'box2', 'coupler',
              'door_frame')


def set_night(k):
    """Tokyoslo is at night: tone the body (not the lit glass, lamps or sign) down by mixing towards a dark blue-violet."""
    JT.update(JT_DAY)
    if k:
        for key in NIGHT_KEYS:
            JT[key] = mix(JT_DAY[key], '#1a1830', k)


def tram_tokyo(signs=False):
    """Returns the 2× canvas and the pane polygons (2× coordinates) for the window glow."""
    L, G = JX['CAR'], JX['GAP']
    W = 2 * L + G
    c = Canvas2x(W, H2)
    xs = [0, L + G]
    for x0 in xs:
        for b in J_BOGIES:
            j_bogie(c, x0 + b)
    c.rect(L - 4, 68, G + 8, 6, JT['coupler'], outline=INK)       # coupler, behind the bodies
    panes = []
    for x0, lamps in zip(xs, (('front', 'off'), ('off', 'rear'))):
        car_panes = []
        car = j_car(lamps, car_panes)
        c.paste(car, x0, 0)
        panes += [[(px + x0, py) for px, py in p] for p in car_panes]
        if BURN['on']:   # charred roof boxes
            c.rect(x0 + 104, 4, 48, 10, BURN['soot_dark'], outline=INK)
            c.rect(x0 + 168, 6, 28, 8, BURN['soot'], outline=INK)
        else:
            c.rect(x0 + 104, 4, 48, 10, JT['roof'], outline=INK)       # roof boxes (no pantograph)
            c.rect(x0 + 106, 6, 44, 2, JT['roof_hi'])
            c.rect(x0 + 168, 6, 28, 8, JT['box2'], outline=INK)
    if signs:   # dropped (Joakim, 29 Nov); kept as an option
        for x, y, w, h in jsign_boxes(W):
            c.rect(x, y, w, h, JT['sign'])
            tw = text_width('1 TOKYOSLO') * 2
            text(c, x + (w - tw) // 4 * 2, y + 2, '1 TOKYOSLO', JT['amber'])
    return c, panes


def jsign_boxes(W):
    x, y, w, h = JX['SIGN']
    return [(x, y, w, h), (W - x - w, y, w, h)]


def window_glow(size, panes, pad=JGLOW_PAD, dy=0):
    """Warm glow round every lit pane (like subway-new-glow): the pane shapes rasterised at 1×, blurred twice.
    Padded `pad`, same origin as the 1× sprite + pad."""
    w, h = size
    k = 8
    m = _cover(w + 2 * pad, h + 2 * pad,
               lambda d, k: [d.polygon([((px / 2 + pad) * k, (py / 2 + pad + dy) * k) for px, py in p], fill=255) for p in panes], k)
    out = np.zeros((h + 2 * pad, w + 2 * pad, 4))
    for blur, strength, colour in ((4, .7, (255, 196, 110)), (1.5, .45, (255, 226, 160))):
        g = np.array(m.filter(ImageFilter.GaussianBlur(blur)), float) / 255
        g = np.clip(g * 1.8, 0, 1) * strength
        out[..., :3] = out[..., :3] * (1 - g[..., None]) + np.array(colour, float) * g[..., None]
        out[..., 3] = out[..., 3] * (1 - g) + g
    img = np.zeros(out.shape[:2] + (4,), np.uint8)
    img[..., :3] = np.clip(np.round(out[..., :3]), 0, 255)
    img[..., 3] = np.clip(np.round(out[..., 3] * 255), 0, 255)
    return Image.fromarray(img, 'RGBA')


def tokyo_lamp_light(w, h):
    """Lamp light like tram-new's (warm head lamp with a short beam ahead, equally strong red tail glow)."""
    W, Hh = w + 2 * PAD, h + 2 * PAD
    cy = PAD + JX['LAMP'][1] / 2 - (H2 // 2 - h)
    fx, rx = PAD + JX['LAMP'][0] / 2, PAD + w - JX['LAMP'][0] / 2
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


def build_tokyo(out: Path, name='tram-tokyo', lamp_light=True, night=.3, signs=False):
    set_night(night)
    c, panes = tram_tokyo(signs)
    bad = check_grid(c)
    assert bad == 0, f'{bad} mixed 2×2 blocks outside curves'
    full = reduce(c.img)
    box = full.getbbox()
    one = full.crop(box)
    assert box[0] == 0 and box[3] == H2 // 2, box
    assert check_haze(one) == 0, 'alpha haze'
    out.mkdir(parents=True, exist_ok=True)
    c.img.save(out / f'{name}@2x.png')
    one.save(out / f'{name}.png')
    G = window_glow(one.size, panes, dy=-box[1])
    G.save(out / f'{name}-glow.png')
    sb = [[x // 2, y // 2 - box[1], w // 2, h // 2] for x, y, w, h in jsign_boxes(c.w)] if signs else None
    meta = {'file': f'{name}.png', 'w': one.width, 'h': one.height, 'ppm': 10, 'source': 'tram-tokyo',
            'front': 'left', 'roof': (H2 - JX['T']) // 2, 'sign': sb[0] if sb else None,
            'glow': {'file': f'{name}-glow.png', 'cell': list(G.size), 'padding': JGLOW_PAD}}
    lp = out / f'{name}-light.png'
    if lamp_light:
        Lg = tokyo_lamp_light(one.width, one.height)
        Lg.save(lp)
        meta['light'] = {'file': lp.name, 'cell': list(Lg.size), 'padding': PAD}
    elif lp.exists():
        lp.unlink()
    (out / f'{name}.json').write_text(json.dumps(meta) + '\n')
    print(name, one.size, meta)
    return c, one



# ============================================================================================================
# Burning Tokyoslo tram (`tram-tokyo-burning`): the pixel Tokyoslo tram, glass gone, soot over the windows and roof,
# charred roof boxes, and an animated flame layer: fire inside every pane, tongues licking out of some windows up
# over the roof, and big flames on the roof. 1:1 game px flames in the palette of tools/sprites/fire.py.
#   tram-tokyo-burning.png          304 × 42, the static body (same geometry, physics and roof as tram-tokyo)
#   tram-tokyo-burning-flames.png   FRAMES cells stacked vertically, each 304 × (42 + FTOP): the sprite's origin is
#                                   (0, FTOP) in a cell; drawn normally over the body
#   tram-tokyo-burning-glow.png     FRAMES cells stacked vertically, each padded JGLOW_PAD round a flame cell; `screen`
# ============================================================================================================
FIRE = [(0xff, 0xf6, 0xc8), (0xff, 0xd8, 0x4a), (0xff, 0x8a, 0x1a), (0xe2, 0x40, 0x1a), (0x8a, 0x18, 0x10)]
FRAMES, FPS, FTOP = 8, 12, 26
ESCAPE = {2, 5, 9, 13, 16}                 # pane indices (in drawing order) whose flames lick out and up over the roof
ROOF_FIRES = [(64, 18, 24), (128, 12, 15), (176, 16, 20), (234, 20, 26), (286, 12, 16)]   # x, w, h (game px)


def _heat_col(heat):
    return FIRE[0] if heat > .72 else FIRE[1] if heat > .5 else FIRE[2] if heat > .3 else FIRE[3] if heat > .14 else FIRE[4]


def flame_px(img, cx, base, w, h, f, seed, clip=None, cap=False):
    """A flickering teardrop flame (fire.py's recipe, any size), base row `base`, centred on cx, loops over FRAMES."""
    import math, random
    r = random.Random(seed * 1000 + f)
    ph = f / FRAMES * 2 * math.pi
    px = img.load()
    W, Hh = img.size
    h = h * (0.9 + 0.1 * math.sin(ph * 2 + seed))
    for y in range(int(h)):
        t = y / max(h - 1, 1)
        half = w / 2 * (1 - t ** 1.2) * (0.85 + 0.15 * math.sin(ph * 2 + t * 6 + seed)) + 0.6
        cxx = cx + math.sin(ph + t * 4.5 + seed) * 2.0 * t + math.sin(ph * 3 + t * 9) * 0.7 * t
        yy = base - y
        for x in range(int(cxx - half - 1), int(cxx + half + 2)):
            d = abs(x + .5 - cxx) / max(half, .6)
            if d > 1 or not (0 <= x < W and 0 <= yy < Hh) or (clip is not None and not clip(x, yy)):
                continue
            heat = (1 - d) * (1 - t * .85) + r.uniform(-.08, .08)
            px[x, yy] = _heat_col(heat) + (255,)
    if cap:   # rounded, ragged underside (no flat base): the bottom of a teardrop, its rim flickering
        cap = max(2, w * .22) if cap is True else cap
        half0 = w / 2 * (0.85 + 0.15 * math.sin(ph * 2 + seed)) + 0.6
        for x in range(int(cx - half0 - 1), int(cx + half0 + 2)):
            u = (x + .5 - cx) / half0
            if abs(u) > 1:
                continue
            depth = cap * math.sqrt(1 - u * u) * (0.75 + 0.25 * math.sin(ph * 3 + x * 1.7 + seed)) + r.uniform(-.6, .6)
            for k in range(1, int(round(depth)) + 1):
                yy = base + k
                if 0 <= x < W and 0 <= yy < Hh and (clip is None or clip(x, yy)):
                    heat = (1 - abs(u)) * (1 - k / (depth + 1)) * .9 + r.uniform(-.08, .08)
                    px[x, yy] = _heat_col(heat) + (255,)
    for _ in range(2):   # loose tongues above the tip
        tx = int(cx + math.sin(ph + r.random() * 6) * w / 4)
        ty = int(base - h - r.randint(0, 3))
        for k in range(r.randint(1, 3)):
            if 0 <= tx < W and 0 <= ty - k < Hh and (clip is None or clip(tx, ty - k)):
                px[tx, ty - k] = FIRE[2 + (k > 0)] + (255,)


def pane_fire(img, box, f, seed):
    """Fire filling a pane from the bottom: a ragged, flickering bank of flame clipped to the pane's inside."""
    import math, random
    x0, y0, x1, y1 = box   # inside of the pane, 1× px, inclusive-exclusive
    r = random.Random(seed * 77 + f)
    ph = f / FRAMES * 2 * math.pi
    px = img.load()
    ih = y1 - y0
    for x in range(x0, x1):
        u = (x - x0) / max(x1 - x0 - 1, 1)
        top = ih * (.55 + .25 * math.sin(ph + u * 5 + seed) + .15 * math.sin(ph * 2 - u * 9 + seed * 2)) + r.uniform(-1, 1)
        for k in range(int(max(top, 2))):
            y = y1 - 1 - k
            if y < y0:
                break
            heat = (1 - k / max(top, 1)) * .9 + .1 * (1 - abs(u - .5) * 2) + r.uniform(-.08, .08)
            px[x, y] = _heat_col(heat) + (255,)


def flames_frame(f, panes, box):
    """One cell of the flame layer: 304 × (42 + FTOP), sprite origin at (0, FTOP)."""
    W, Hc = 304, 42 + FTOP
    img = Image.new('RGBA', (W, Hc), (0, 0, 0, 0))
    dy = FTOP - box[1]             # master → cell rows: y/2 - box top + FTOP
    roof = FTOP + JX['T'] // 2 - box[1]   # body top row in the cell
    for i, p in enumerate(panes):
        xs = [q[0] for q in p]; ys = [q[1] for q in p]
        x0, x1 = int(min(xs)) // 2 + 1, int(round(max(xs))) // 2
        y0, y1 = int(min(ys)) // 2 + 1 + dy, int(round(max(ys))) // 2 + dy
        pane_fire(img, (x0, y0, x1, y1), f, i + 1)
        if i in ESCAPE:   # a tongue out of the top of the window, up the side and over the roof
            inside = lambda x, y, a=x0, b=x1, c0=y0: not (y >= c0 - 1 and (x < a or x >= b))
            flame_px(img, (x0 + x1) / 2, y0 + 3, x1 - x0 - 2, (y0 - roof) + 12 + (i % 3) * 3, f, 40 + i, clip=inside, cap=True)   # narrower than the pane (no cut edge on the body), rounded underside
    for j, (x, w, h) in enumerate(ROOF_FIRES):
        flame_px(img, x, roof, w, h, f, 90 + j * 13, cap=True)   # rounded, ragged underside (Joakim, 29 Nov)
    return img


def burning_glow(cell, pad=JGLOW_PAD, f=0):
    """Flickering orange firelight round the flames (screen)."""
    import math
    a = np.array(cell)[..., 3] > 0
    m = np.zeros((cell.height + 2 * pad, cell.width + 2 * pad))
    m[pad:pad + cell.height, pad:pad + cell.width] = a
    mi = Image.fromarray((m * 255).astype(np.uint8))
    k = .85 + .15 * math.sin(f / FRAMES * 2 * math.pi * 2)
    out = np.zeros(m.shape + (4,))
    for blur, strength, colour in ((7, .75 * k, (255, 110, 30)), (2.5, .5 * k, (255, 190, 90))):
        g = np.array(mi.filter(ImageFilter.GaussianBlur(blur)), float) / 255
        g = np.clip(g * 1.6, 0, 1) * strength
        out[..., :3] = out[..., :3] * (1 - g[..., None]) + np.array(colour, float) * g[..., None]
        out[..., 3] = out[..., 3] * (1 - g) + g
    img = np.zeros(out.shape[:2] + (4,), np.uint8)
    img[..., :3] = np.clip(np.round(out[..., :3]), 0, 255)
    img[..., 3] = np.clip(np.round(out[..., 3] * 255), 0, 255)
    return Image.fromarray(img, 'RGBA')


def build_tokyo_burning(out: Path, name='tram-tokyo-burning', night=.45):
    set_night(night)
    BURN['on'] = True
    try:
        c, panes = tram_tokyo()
    finally:
        BURN['on'] = False
    bad = check_grid(c)
    assert bad == 0, f'{bad} mixed 2×2 blocks outside curves'
    full = reduce(c.img)
    box = full.getbbox()
    one = full.crop(box)
    assert box[0] == 0 and box[3] == H2 // 2, box
    assert check_haze(one) == 0, 'alpha haze'
    out.mkdir(parents=True, exist_ok=True)
    c.img.save(out / f'{name}@2x.png')
    one.save(out / f'{name}.png')
    cells = [flames_frame(f, panes, box) for f in range(FRAMES)]
    cw, ch = cells[0].size
    sheet = Image.new('RGBA', (cw, ch * FRAMES))
    for f, cell in enumerate(cells):
        sheet.paste(cell, (0, f * ch))
    sheet.save(out / f'{name}-flames.png')
    glows = [burning_glow(cell, f=f) for f, cell in enumerate(cells)]
    gw, gh = glows[0].size
    gs = Image.new('RGBA', (gw, gh * FRAMES))
    for f, g in enumerate(glows):
        gs.paste(g, (0, f * gh))
    gs.save(out / f'{name}-glow.png')
    meta = {'file': f'{name}.png', 'w': one.width, 'h': one.height, 'ppm': 10, 'source': 'tram-tokyo (burning)',
            'front': 'left', 'roof': (H2 - JX['T']) // 2, 'sign': None,
            'flames': {'file': f'{name}-flames.png', 'frames': FRAMES, 'fps': FPS, 'cell': [cw, ch], 'top': FTOP},
            'glow': {'file': f'{name}-glow.png', 'frames': FRAMES, 'fps': FPS, 'cell': [gw, gh], 'padding': JGLOW_PAD, 'top': FTOP},
            'smoke': [[x, (JX['T'] // 2 - box[1]) - h] for x, w, h in ROOF_FIRES]}
    (out / f'{name}.json').write_text(json.dumps(meta) + '\n')
    print(name, one.size, meta)
    return c, one, cells, glows

if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else \
        Path(__file__).resolve().parents[2] / 'assets' / 'vehicles' / 'pixel'
    vs = sys.argv[sys.argv.index('--variant') + 1:] if '--variant' in sys.argv else ['A']
    for v in vs:
        build(v, out)
    if '--variant' not in sys.argv:
        build('A', out, neon=True)   # Neon Oslo recolour
        build_tokyo(out)   # night-toned body, window glow, lamp light, no signs (Joakim, 29 Nov)
        build_tokyo_burning(out)
