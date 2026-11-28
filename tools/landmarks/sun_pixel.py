#!/usr/bin/env python3
"""Pixel synthwave sun for Neon Oslo (and a redder boss variant). 1 image px = 1 game px.

  sun.png            the disc: posterised pink gradient, outrun slats cut out (transparent gaps),
                     hand-placed AA tones on the outline mixed toward the sky (solid pixels only)
  sun-light.png      the glow, padded GLOW_PAD px on every side, drawn BEHIND the disc at (x - 16, y - 16)
  sun-boss*.png      same, boss palette (#ff3366 family) and boss sky
  sun.json           file contract

Joakim, 28 Nov: the sun stays strong neon pink (no yellow/orange top) with a pronounced glow.
Deterministic (no randomness); seed kept for the contract.

Run from the repo root:  python3 tools/landmarks/sun_pixel.py           (writes the assets)
                         python3 tools/landmarks/sun_pixel.py --sheet   (variant contact sheet only)
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = ROOT / 'assets' / 'backgrounds'
SEED = 7                      # unused (the sun is fully deterministic); kept so the generator is «seeded»
SS = 8                        # supersampling for the circle coverage
GROUND = 150
GLOW_PAD = 16


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


# Palettes, top -> bottom, posterised (one clean tone per band of rows). Strong neon pink, no yellow/orange.
PAL = {
    'neon': ['#ff8cf0', '#ff4fd8', '#ff2bc8', '#e8169f', '#b80c8a'],
    'boss': ['#ff8a70', '#ff4a4a', '#f0203a', '#c8102e', '#8e0a24'],     # red, for the boss level only
}
SKY = {'neon': ('#12002b', '#5b0f6e'), 'boss': ('#160012', '#5a0d2d')}
FLOOR = {'neon': '#ff4fd8', 'boss': '#ff3366'}


def sky_at(name, y):
    a, b = hexc(SKY[name][0]), hexc(SKY[name][1])
    t = min(max(y / GROUND, 0), 1)
    return a * (1 - t) + b * t


# Stripes (Joakim, 28 Nov): five transparent gaps, starting above the centre, getting thicker going down; the
# bands between them get thinner. The lowest stripe runs to the bottom of the disc (the sun 'sets' into the sky). Laid out for 60 px and scaled for other sizes.
GAPS60 = (1, 2, 3, 4, 5)
BANDS60 = (6, 5, 4, 3)
START60 = 24


def gap_rows(n, pattern='5'):
    k = n / 60
    y, rows = round(START60 * k), set()
    for i, g in enumerate(GAPS60):
        g = max(1, round(g * k))
        last = i == len(GAPS60) - 1
        rows.update(range(y, n if last else min(n, y + g)))      # the lowest stripe runs all the way down
        y += g + (0 if last else max(1, round(BANDS60[i] * k)))
    return rows


def coverage(n):
    yy, xx = np.mgrid[0:n * SS, 0:n * SS]
    c = (n * SS - 1) / 2
    m = ((xx - c) ** 2 + (yy - c) ** 2 <= (n * SS / 2) ** 2).astype(np.float32)
    return m.reshape(n, SS, n, SS).mean((1, 3))


def tone(name, j, n):
    """smooth vertical gradient (Joakim, 28 Nov: not banded), one colour per row"""
    pal = [hexc(c) for c in PAL[name]]
    t = j / (n - 1) * (len(pal) - 1)
    k = min(len(pal) - 2, int(t)); f = t - k
    return np.round(pal[k] * (1 - f) + pal[k + 1] * f)


def _disc_raw(n, pattern, name, cy):
    """Hard disc: n = diameter in px; cy = game y of the disc centre (for the AA sky tone)."""
    cov = coverage(n)
    gaps = gap_rows(n, pattern)
    a = np.zeros((n, n, 4), np.uint8)
    top = cy - n / 2
    for j in range(n):
        if j in gaps:
            continue
        col = tone(name, j, n)
        sky = sky_at(name, top + j)
        for i in range(n):
            v = cov[j, i]
            if v >= 0.7:
                a[j, i, :3] = col
            elif v >= 0.25:                                    # hand-placed AA tone, solid pixel
                a[j, i, :3] = np.round(col * 0.9 + sky * 0.1)     # glow sits behind: lean only lightly to the sky
            else:
                continue
            a[j, i, 3] = 255
    return Image.fromarray(a, 'RGBA')


# smooth glow strength by distance (px) to the nearest disc pixel; strong right at the edge so the rim melts into it
GLOW_D = [0, 1, 2, 3.5, 5, 7, 9.5, 12.5, 15.5]
GLOW_A = [240, 228, 200, 165, 132, 96, 60, 28, 0]
RIM = 3.0          # px inside the edge over which the disc blends toward the glow's first ring
RIM_MIX = 0.40     # how far the outermost disc pixels lean toward that ring colour


def disc(n, pattern, name, cy):
    """The sun as drawn (Joakim, 28 Nov: softer edge in front of the glow). The hard disc, with its outer RIM px
    blended toward the colour the glow has just outside the edge (glow over sky), so the rim fades into the halo
    instead of stopping hard. Solid pixels only; the stripe edges stay crisp."""
    a = np.array(_disc_raw(n, pattern, name, cy)).astype(np.float32)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    c = (n - 1) / 2
    inner = n / 2 - np.hypot(xx - c, yy - c)                    # px from pixel centre to the edge, >0 inside
    al = GLOW_A[1] / 255
    for j in range(n):
        sky = sky_at(name, cy - n / 2 + j)
        ring = tone(name, j, n) * al + sky * (1 - al)            # glow 1 px outside the edge, over the sky
        t = np.clip(1 - inner[j] / RIM, 0, 1) ** 1.6 * RIM_MIX
        m = a[j, :, 3] > 0
        a[j, m, :3] = a[j, m, :3] * (1 - t[m, None]) + ring * t[m, None]
    return Image.fromarray(a.round().astype(np.uint8), 'RGBA')


def _dist_inside(n):
    """signed distance (px) from the circle edge for the padded light canvas: >0 outside, <0 inside."""
    N = n + 2 * GLOW_PAD
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    c = (N - 1) / 2
    return np.hypot(xx - c, yy - c) - n / 2, yy - GLOW_PAD


def glow_rings(n, pattern, name, cy):
    """Window-glow style (SKYLINES.md) scaled up for the sun: stepped rings, no blur. Each ring pixel takes the
    colour of the nearest disc row's tone (posterised, like the disc), alpha stepping down with the distance from
    the circle edge (radial, so the flat top rows don't throw spikes). Inside the circle (the stripe gaps) a low
    even fill so the slats still read."""
    RINGS = ((1.0, 200), (2.5, 160), (4.5, 120), (7.0, 85), (9.5, 55), (12.5, 30), (15.5, 12))
    sd, yy = _dist_inside(n)
    N = n + 2 * GLOW_PAD
    j = np.clip(np.round(yy), 0, n - 1).astype(int)
    rows = np.stack([tone(name, r, n) for r in range(n)])           # same smooth gradient as the disc
    col = rows[j]
    a = np.zeros((N, N), np.float32)
    for lim, al in reversed(RINGS):
        a[(sd >= 0) & (sd <= lim)] = al
    a[sd < 0] = 46
    return Image.fromarray(np.dstack([col, a]).round().astype(np.uint8), 'RGBA')


def glow_halo(n, pattern, name, cy):
    """Soft halo (how the other light sheets are done): smooth radial falloff from the edge, colour following the
    sun's vertical gradient (smoothly blended), no dither. Inside the circle a low, even fill so the gaps glow
    faintly but the slats still read."""
    N = n + 2 * GLOW_PAD
    sd, yy = _dist_inside(n)
    pal = [hexc(c) for c in PAL[name]]
    t = np.clip(yy / (n - 1), 0, 1) * (len(pal) - 1)
    k = np.minimum(t.astype(int), len(pal) - 2); f = (t - k)[..., None]
    P = np.stack(pal)
    col = P[k] * (1 - f) + P[k + 1] * f
    out_a = np.where(sd >= 0, 0.92 * np.exp(-sd / 4.2) + 0.25 * np.exp(-sd / 11.0), 0.18)
    fade = np.clip((GLOW_PAD - 0.5 - np.maximum(sd, 0)) / 3.0, 0, 1)   # reach 0 before the padding edge
    a = np.clip(out_a * fade, 0, 1)
    return Image.fromarray(np.dstack([col, a * 255]).round().astype(np.uint8), 'RGBA')


def glow_smooth(n, pattern, name, cy):
    """Final glow (Joakim, 28 Nov): smooth, no rings, no dither, with the intensity of the stepped rings. Alpha falls
    off smoothly with the distance to the nearest VISIBLE disc pixel; colour follows the disc's smooth gradient.
    Nothing inside the circle, so the sky gradient shows through the stripes untouched."""
    N = n + 2 * GLOW_PAD
    src = np.array(_disc_raw(n, pattern, name, cy))
    lit = np.zeros((N, N), bool)
    lit[GLOW_PAD:GLOW_PAD + n, GLOW_PAD:GLOW_PAD + n] = src[..., 3] > 0
    D = np.full((N, N), 99.0, np.float32)
    R = GLOW_PAD
    for dy in range(-R, R + 1):
        for dx in range(-R, R + 1):
            d = math.hypot(dx, dy)
            if d > R:
                continue
            sh = np.zeros_like(lit)
            ys, yd = (slice(dy, N), slice(0, N - dy)) if dy >= 0 else (slice(0, N + dy), slice(-dy, N))
            xs, xd = (slice(dx, N), slice(0, N - dx)) if dx >= 0 else (slice(0, N + dx), slice(-dx, N))
            sh[yd, xd] = lit[ys, xs]
            D[sh] = np.minimum(D[sh], d)
    # same strength as the stepped rings, interpolated smoothly and eased to 0 before the padding edge
    a = np.interp(D, GLOW_D, GLOW_A)
    sd, yy = _dist_inside(n)
    a[sd < 0] = 0                                               # stripes: clear sky, no tint
    a[lit] = 0
    rows = np.stack([tone(name, r, n) for r in range(n)])
    col = rows[np.clip(np.round(yy), 0, n - 1).astype(int)]
    return Image.fromarray(np.dstack([col, a]).round().astype(np.uint8), 'RGBA')


GLOWS = {'rings': glow_rings, 'halo': glow_halo, 'smooth': glow_smooth}


# ------------------------------------------------------------------ preview / contact sheet
BG = OUT


def _ld(f):
    return Image.open(BG / f).convert('RGBA')


def scene(name, n, pattern, glow, cx=160, cy=62, x0=50, w=220):
    """Game screen 320 x 180 with the sun, fillers and landmark skylines; returns a crop [x0, x0+w)."""
    W, H = 320, 180
    sky = np.zeros((H, W, 3), np.float32)
    for y in range(H):
        sky[y] = sky_at(name, y) if y < GROUND else hexc('#0a0014')
    im = Image.fromarray(sky.round().astype(np.uint8), 'RGB').convert('RGBA')
    sx, sy = cx - n // 2, round(cy - n / 2)
    im.alpha_composite(GLOWS[glow](n, pattern, name, cy), (sx - GLOW_PAD, sy - GLOW_PAD))
    im.alpha_composite(disc(n, pattern, name, cy), (sx, sy))
    for f, x in (('filler-skyline-3.png', 30), ('filler-skyline-2.png', 0), ('filler-skyline-1.png', 150)):
        s = _ld(f); im.alpha_composite(s, (x, GROUND - s.height))
    for base, x in (('radhuset', 62), ('plaza', 166), ('postgiro', 188), ('barcode', 236)):
        s = _ld(f'{base}-skyline.png'); y = GROUND - s.height
        im.alpha_composite(s, (x, y))
        im.alpha_composite(_ld(f'{base}-skyline-windows-light.png'), (x - 16, y - 16))
        im.alpha_composite(_ld(f'{base}-skyline-windows.png'), (x, y))
        if base == 'postgiro':
            pu = _ld('postgiro-skyline-pupil.png')
            for ex, ey in ((35, 6), (48, 6)):
                im.alpha_composite(pu, (x + ex - pu.width // 2, y + ey - pu.height // 2))
    fl = Image.new('RGBA', (1, H - GROUND), FLOOR[name])
    for gx in range(0, W, 32):
        im.alpha_composite(fl, (gx, GROUND))
    return im.crop((x0, 0, x0 + w, H))


def sheet(path):
    from PIL import ImageDraw
    S = 3
    cells = [
        [('neon', 70, '5', 'smooth'), ('boss', 70, '5', 'smooth')],
    ]
    cw, ch, lab = 220 * S, 180 * S, 26
    out = Image.new('RGB', (len(cells[0]) * (cw + 8) + 8, len(cells) * (ch + lab + 8) + 8), '#050008')
    d = ImageDraw.Draw(out)
    for r, row in enumerate(cells):
        for c, (name, n, pat, glow) in enumerate(row):
            x, y = 8 + c * (cw + 8), 8 + r * (ch + lab + 8)
            d.text((x + 4, y + 6), f'{name}  {n} px  stripes {pat}  glow: {glow}', fill='#ffffff')
            out.paste(scene(name, n, pat, glow).resize((cw, ch), Image.NEAREST), (x, y + lab))
    out.save(path)
    return path


def write_assets(n=70, pattern='5', glow='smooth', centre=(160, 62), boss=True):
    OUT.mkdir(parents=True, exist_ok=True)
    meta = {}
    for name, stem in (('neon', 'sun'), ('boss', 'sun-boss')):
        if name == 'boss' and not boss:
            continue
        disc(n, pattern, name, centre[1]).save(OUT / f'{stem}.png')
        GLOWS[glow](n, pattern, name, centre[1]).save(OUT / f'{stem}-light.png')
        meta[name] = {'file': f'{stem}.png', 'light': f'{stem}-light.png'}
    j = {'file': 'sun.png', 'w': n, 'h': n,
         'light': {'file': 'sun-light.png', 'padding': GLOW_PAD, 'layer': 'behind the sun'},
         'centre': list(centre),
         'boss': {'file': 'sun-boss.png', 'light': {'file': 'sun-boss-light.png', 'padding': GLOW_PAD,
                                                     'layer': 'behind the sun'}} if boss else None,
         'stripes': pattern, 'glow': glow,
         'source': 'tools/landmarks/sun_pixel.py'}
    (OUT / 'sun.json').write_text(json.dumps(j, indent=2) + '\n')


if __name__ == '__main__':
    if '--sheet' in sys.argv:
        print(sheet(sys.argv[sys.argv.index('--sheet') + 1] if len(sys.argv) > sys.argv.index('--sheet') + 1
                    else str(ROOT / 'Claude outputs' / 'sun-contact.png')))
    else:
        write_assets()
