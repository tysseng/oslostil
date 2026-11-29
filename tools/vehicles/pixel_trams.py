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


if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else \
        Path(__file__).resolve().parents[2] / 'assets' / 'vehicles' / 'pixel'
    vs = sys.argv[sys.argv.index('--variant') + 1:] if '--variant' in sys.argv else ['A']
    for v in vs:
        build(v, out)
    if '--variant' not in sys.argv:
        build('A', out, neon=True)   # Neon Oslo recolour
