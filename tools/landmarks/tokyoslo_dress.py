#!/usr/bin/env python3
"""Tokyoslo versions of the Karl Johan street buildings (red sky, after the colour change at 1:42).

Every building keeps exactly the shape, position and window map of its British night version
(karljohan_houses.night / landmarks_night.py): the same B geometry recoloured with the TOKYO palette by
night_copy(). TOKYO's 'lit', 'shop' and 'off' lists have the same lengths as NIGHT's, so the seeded lit/unlit
pattern is identical; only the colours change. On top come three new layers with the Asian touch, in the style of
assets/backgrounds/tokyoslo-v2-buildings.png:
  <g id="tk">    curved black tile roofs with upturned ends and a gold eave line over every roof line, pagoda tiers
                 with a spire in place of towers, domes and pediments, lantern strings, sign backs, billboard posts
  <g id="glow">  the neon and the lanterns again, blurred (feGaussianBlur), under ...
  <g id="neon">  vertical neon signs with invented glyphs (no real words), red paper lanterns, and the TOKYOSLO
                 billboard on Paleet's roof (pink 5×7 pixel letters, cyan frame, a row of yellow glyphs)
Everything stays dark and low in contrast. Grand's top stays at 48 m so the street still fits in 150 px.

The dressing is placed in final metres (after b.k, so Stortinget's 1.15× is already in the numbers below).
Outputs in assets/landmarks/hires/: <name>.tokyo.svg/.png and <name>.tokyo.json ({'name', 'lit'}, like .night.json).
The window maps (<name>.windows.json/.png) are shared with the British versions and not rewritten.
Usage: python3 tools/landmarks/tokyoslo_dress.py [name ...]
"""
import json
import random
import sys
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import landmarks as L  # noqa: E402
import karljohan_houses as H  # noqa: E402
import landmarks_night as LN  # noqa: E402

TOKYO = dict(out='#0a0206', wall=('#1a0810', '#38142a'), shade=('#0e040a', '#241020'),
             trim=('#3e1624', '#6a2c40'), copper=('#24101a', '#4a2034'), detail=('#200a14', '#52243a'), mull='#14060c',
             off=('#120408', '#16060b', '#1a080e'),
             lit=('#e0a050', '#c8883e', '#b07438', '#905a2e', '#7a4a28'),
             shop=('#b07438', '#905a2e', '#7a4a28'))
for _k in ('lit', 'shop', 'off'):                       # same lengths → same seeded lit/unlit pattern as NIGHT
    assert len(TOKYO[_k]) == len(H.NIGHT[_k]), _k
ARCH_GOLD = TOKYO['lit'][0]                             # Stortinget's always-lit arch windows

C = dict(tile='#10060c', tile_hi='#1e0c16', eave='#9a6a2e', body='#2a0e1c', body_lo='#1e0a14', body_trim='#4a1c2c',
         lattice='#38121f', spire='#6a4a24', spire_hi='#8a6230', string='#2a0c14', sign_bg='#0e0408',
         lantern='#9e2030', lantern_hi='#c8483c', lantern_cap='#10060c',
         pink='#e0388f', cyan='#38c8d8', yellow='#e0c040', green='#58d080', purple='#b860e0')
PX = 1 / 2.2                                            # one game pixel in metres (street scale)


class Dress:
    """Draws on the extra layers of a TOKYO copy, in final metres (divides by the copy's b.k)."""

    def __init__(self, n):
        self.n, self.s = n, 1 / n.k
        self.rnd = random.Random(zlib.crc32(n.name.encode()))
        for k in ('tk', 'glow', 'neon'):
            n.g[k] = []

    def P(self, pts):
        return [(x * self.s, y * self.s) for x, y in pts]

    def poly(self, pts, fill, layer='tk', extra=''):
        self.n.poly(self.P(pts), fill, layer, extra)

    def rect(self, x, y, w, h, fill, layer='tk', extra=''):
        self.poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], fill, layer, extra)

    def pline(self, pts, col, w, layer='tk', extra=''):
        self.n.pline(self.P(pts), col, w * self.s, layer, extra)

    def line(self, x1, y1, x2, y2, col, w, layer='tk', extra=''):
        (a, b), (c, d) = self.P([(x1, y1), (x2, y2)])
        self.n.line(a, b, c, d, col, w * self.s, layer, extra)

    def ellipse(self, cx, cy, rx, ry, fill, layer='neon'):
        (a, b), = self.P([(cx, cy)])
        self.n.ellipse(a, b, rx * self.s, ry * self.s, fill, layer)

    def finish(self):
        """Blur the glow layer (one filter per building; ids are unique inside the street SVG too)."""
        fid = f'{self.n.name}-glow'.replace('.', '-')
        sd = 0.55 * self.s
        self.n.defs.append(f'<filter id="{fid}" x="-0.2" y="-0.2" width="1.4" height="1.4">'
                           f'<feGaussianBlur stdDeviation="{L.f(sd)}"/></filter>')
        if self.n.g['glow']:
            self.n.g['glow'] = [f'<g filter="url(#{fid})" opacity="0.6">{"".join(self.n.g["glow"])}</g>']


# ---------------------------------------------------------------- pieces

def roof(d, x0, x1, y, h=1.8, over=0.9, lift=None):
    """Curved black tile roof over the roof line x0..x1 at height y: the eave (gold line) runs from x0 - over to
    x1 + over and turns up at both ends, the tiles sweep up concavely to a ridge at y + h. Returns the ridge height."""
    lift = h * .55 if lift is None else lift
    Lx, Rx = x0 - over, x1 + over
    zone = min(3.0, (Rx - Lx) * .25)
    inset = min(h * 1.6, (Rx - Lx) * .2)
    N = 24
    bot = []
    for i in range(N + 1):
        x = Lx + (Rx - Lx) * i / N
        e = min(x - Lx, Rx - x)
        bot.append((x, y + lift * max(0.0, 1 - e / zone) ** 2))
    tip_y = y + lift + .12
    top_r = [(Rx - inset * t, tip_y + (y + h - tip_y) * t * t) for t in (i / 8 for i in range(9))]
    top_l = [(Lx + inset * t, tip_y + (y + h - tip_y) * t * t) for t in (i / 8 for i in range(8, -1, -1))]
    d.poly(bot + top_r + top_l, C['tile'])
    for f in (.45, .75):                                                # faint tile courses
        yy = y + lift * .3 + (h - lift * .3) * f
        w = (Rx - Lx) / 2 - inset * f ** .5 - .4
        if w > .5:
            d.line((Lx + Rx) / 2 - w, yy, (Lx + Rx) / 2 + w, yy, C['tile_hi'], .14)
    d.pline(bot, C['eave'], .35)                                        # gold eave line
    rl, rr = Lx + inset, Rx - inset                                     # ridge with small upturned ends
    d.rect(rl - .1, y + h - .05, rr - rl + .2, .3, C['tile'])
    for x, s in ((rl, -1), (rr, 1)):
        d.poly([(x, y + h - .05), (x + s * .7, y + h + .55), (x + s * .35, y + h + .25)], C['tile'])
    return y + h


def body(d, cx, y, hw, h):
    """A pagoda tier's wall: dark plum, shaded sides, a trim band under the next roof, a dim lattice."""
    d.rect(cx - hw, y, 2 * hw, h, C['body'])
    d.rect(cx - hw, y, .35, h, C['body_lo'])
    d.rect(cx + hw - .35, y, .35, h, C['body_lo'])
    d.rect(cx - hw, y + h - .35, 2 * hw, .35, C['body_trim'])
    n = max(1, int(2 * hw / 1.1))
    for i in range(1, n):
        x = cx - hw + 2 * hw * i / n
        d.line(x, y + .2, x, y + h - .45, C['lattice'], .12)
    return y + h


def pagoda(d, cx, y, tiers, spire):
    """Pagoda over a tower, dome or pediment: tiers bottom-up, ('roof', half width incl. eaves, h) or
    ('body', half width, h), then a spire of the given height with rings and a finial."""
    for kind, hw, h in tiers:
        if kind == 'roof':
            y = roof(d, cx - hw + .8, cx + hw - .8, y, h, over=.8)
        else:
            y = body(d, cx, y - .3, hw, h + .3)
    d.rect(cx - .55, y - .2, 1.1, .6, C['tile'])
    d.rect(cx - .15, y, .3, spire - .3, C['spire'])
    for i, w in enumerate((.9, .75, .6, .45)):
        d.rect(cx - w / 2, y + .7 + i * (spire - 1.4) / 4, w, .18, C['spire_hi'])
    d.ellipse(cx, y + spire - .2, .28, .28, C['spire_hi'], 'tk')
    return y + spire + .08


GLYPH_SEGS = [((c, r), (c + 1, r)) for r in range(3) for c in range(2)] + \
             [((c, r), (c, r + 1)) for r in range(2) for c in range(3)]


def glyph(rnd):
    """An invented glyph: 3–5 strokes on a 3×3 grid of nodes (never a real letter on purpose)."""
    while True:
        segs = rnd.sample(GLYPH_SEGS, rnd.randint(3, 5))
        nodes = {p for s in segs for p in s}
        if len(nodes) >= 4:
            return segs


def draw_glyph(d, segs, x, y, size, col, w):
    for (a, b) in segs:
        pts = [(x + a[0] * size / 2, y + size - a[1] * size / 2), (x + b[0] * size / 2, y + size - b[1] * size / 2)]
        d.pline(pts, col, w, 'neon', ' stroke-linecap="square"')
        d.pline(pts, col, w * 2.4, 'glow')


def sign(d, cx, y0, y1, col, w=2.4):
    """Vertical neon sign: dark board, neon frame, a column of invented glyphs, glow behind."""
    x0 = cx - w / 2
    d.rect(x0, y0, w, y1 - y0, C['sign_bg'])
    fr = [(x0 + .2, y0 + .2), (x0 + w - .2, y0 + .2), (x0 + w - .2, y1 - .2), (x0 + .2, y1 - .2), (x0 + .2, y0 + .2)]
    d.pline(fr, col, .28, 'neon')
    d.pline(fr, col, .7, 'glow')
    g = w - 1.0
    n = int((y1 - y0 - .8) // (g + .45))
    top = y1 - .6 - (y1 - y0 - .8 - n * (g + .45) + .45) / 2
    for i in range(n):
        draw_glyph(d, glyph(d.rnd), cx - g / 2, top - (i + 1) * g - i * .45, g, col, .26)
    d.rect(cx - .1, y1, .2, .5, C['string'])                           # bracket


def lanterns(d, x0, x1, y, sag=.4, step=2.3):
    """A string of red paper lanterns hanging from y (the string sags by `sag` in the middle)."""
    n = max(2, round((x1 - x0) / step))
    sy = lambda x: y - sag * (1 - ((2 * (x - x0) / (x1 - x0)) - 1) ** 2)
    d.pline([(x0 + (x1 - x0) * i / 24, sy(x0 + (x1 - x0) * i / 24)) for i in range(25)], C['string'], .1)
    for i in range(n):
        x = x0 + (x1 - x0) * (i + .5) / n
        cy = sy(x) - .75
        d.rect(x - .25, cy + .5, .5, .16, C['lantern_cap'], 'neon')
        d.rect(x - .22, cy - .66, .44, .14, C['lantern_cap'], 'neon')
        d.ellipse(x, cy, .44, .56, C['lantern'])
        d.ellipse(x, cy, .16, .5, C['lantern_hi'])
        d.ellipse(x, cy, .8, .8, C['lantern_hi'], 'glow')


FONT = {  # 5 × 7 pixel letters
    'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
    'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
    'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
    'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
    'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
    'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
}
SMALL = [  # invented 3 × 3 glyphs for the billboard's yellow row
    ['111', '010', '101'], ['101', '111', '001'], ['011', '110', '011'], ['110', '011', '110'],
    ['010', '111', '101'], ['111', '101', '100'], ['101', '010', '111'], ['001', '111', '100'],
]


def billboard(d, cx, y, posts):
    """The TOKYOSLO billboard: one cell = one game pixel; pink letters in a cyan frame, yellow glyphs below."""
    word = 'TOKYOSLO'
    cw = len(word) * 6 - 1 + 4                                          # letters + 1-cell frame + 1-cell padding
    ch = 1 + 1 + 7 + 1 + 3 + 1 + 1
    x0 = cx - cw * PX / 2
    for px in posts:
        d.rect(px - .2, y - 1.6, .4, 1.7, C['tile'])
    d.rect(x0, y, cw * PX, ch * PX, C['sign_bg'])
    cell = lambda c, r, col, layer='neon': d.rect(x0 + c * PX, y + (ch - 1 - r) * PX, PX, PX, col, layer)
    for c in range(cw):
        for r in (0, ch - 1):
            cell(c, r, C['cyan'])
    for r in range(1, ch - 1):
        cell(0, r, C['cyan'])
        cell(cw - 1, r, C['cyan'])
    for i, ch_ in enumerate(word):
        for r, row in enumerate(FONT[ch_]):
            for c, v in enumerate(row):
                if v == '1':
                    cell(2 + i * 6 + c, 2 + r, C['pink'])
    n = len(SMALL)
    for i, g in enumerate(SMALL):
        c0 = 2 + round(i * (cw - 4 - 3) / (n - 1))
        for r, row in enumerate(g):
            for c, v in enumerate(row):
                if v == '1':
                    cell(c0 + c, 10 + r, C['yellow'])
    d.rect(x0, y, cw * PX, ch * PX, C['pink'], 'glow', ' opacity="0.35"')


# ---------------------------------------------------------------- per building (final metres, y up)

def slottet(d):
    roof(d, -55.8, -38.5, 25.9, 1.9)
    roof(d, 38.5, 55.8, 25.9, 1.9)
    roof(d, -38.2, -15.8, 25.1, 1.5, over=.4)
    roof(d, 15.8, 38.2, 25.1, 1.5, over=.4)
    pagoda(d, 0, 25.0, [('roof', 17, 2.4), ('body', 10.2, 3.0), ('roof', 11.5, 2.2), ('body', 6.2, 2.0),
                        ('roof', 7.5, 2.0)], 4.5)
    lanterns(d, -54, -17, 9.9)
    lanterns(d, 17, 54, 9.9)


def nationaltheatret(d):
    roof(d, -28.0, -16.8, 20.9, 1.7, over=.6)
    roof(d, 16.8, 28.0, 20.9, 1.7, over=.6)
    pagoda(d, 0, 25.0, [('roof', 17.8, 2.3), ('body', 9.8, 3.0), ('roof', 11, 2.1), ('body', 5.5, 1.9),
                        ('roof', 7, 1.9)], 4.0)
    lanterns(d, -27, -17, 10.6)
    lanterns(d, 17, 27, 10.6)


def universitetet(d):
    roof(d, -41.6, -14.6, 17.5, 2.0, over=.6)
    roof(d, 14.6, 41.6, 17.5, 2.0, over=.6)
    pagoda(d, 0, 17.9, [('roof', 15.5, 2.3), ('body', 9.4, 3.4), ('roof', 11, 2.3), ('body', 5.6, 1.9),
                        ('roof', 7, 1.9)], 4.0)
    lanterns(d, -41, -15.5, 9.5, sag=.3)
    lanterns(d, 15.5, 41, 9.5, sag=.3)


def kj_corner(d):
    roof(d, 9.6, 39.6, 27.4, 1.6, over=1.0)                            # also covers the dormer peaks
    pagoda(d, 4.2, 28.2, [('roof', 3.9, 1.6), ('body', 2.1, 1.5), ('roof', 3.0, 1.4), ('body', 1.3, 1.2),
                          ('roof', 2.1, 1.2), ('body', .8, 1.0), ('roof', 1.5, 1.0)], 1.8)
    sign(d, 8.6, 9.0, 20.0, C['cyan'])
    lanterns(d, 9.8, 40.5, 6.3, sag=.35)


def kj_paleet(d):
    roof(d, -0.6, 62.6, 22.5, 1.7, over=.8)
    billboard(d, 31, 25.4, (23, 31, 39))
    sign(d, -0.2, 7.0, 17.5, C['yellow'])
    lanterns(d, 1.0, 61.5, 5.6, sag=.3)


def kj_salmon(d):
    roof(d, 1.0, 28.8, 24.8, 1.6, over=1.6)
    sign(d, 0.0, 6.5, 17.5, C['pink'])
    lanterns(d, 1.5, 29.5, 5.5, sag=.25)


def kj_awnings(d):
    roof(d, 0.8, 15.6, 26.8, 1.5, over=1.4)
    sign(d, -0.4, 7.0, 19.0, C['green'], w=2.2)


def kj_ochre(d):
    roof(d, 2.0, 23.8, 22.5, 1.5, over=1.6)
    sign(d, -0.3, 6.5, 15.5, C['purple'])
    lanterns(d, 0.5, 25.5, 6.0, sag=.3)


def grand(d):
    for x in (14.6, 24.1, 33.7, 53.0, 62.6):                           # dormers
        roof(d, x - 1.2, x + 1.2, 26.4, 1.4, over=.6)
    roof(d, 2.4, 37.9, 30.3, 1.5, over=1.2)                            # mansard tops, left and right of the tower
    roof(d, 51.3, 68.4, 30.3, 1.5, over=1.2)
    roof(d, 71.6, 93.5, 25.2, 1.5, over=1.0)                           # annex
    pagoda(d, 3.9, 25.0, [('roof', 3.4, 1.3), ('body', 2.2, 1.6), ('roof', 2.8, 1.2)], 1.5)   # corner dome
    top = pagoda(d, 44.6, 37.0, [('roof', 7.0, 1.9), ('body', 4.4, 1.8), ('roof', 5.6, 1.6), ('body', 2.7, 1.1),
                                 ('roof', 3.6, 1.2), ('body', 1.0, 1.0), ('roof', 2.2, 1.0)], 1.4)   # clock tower
    assert top <= 48.1, top                                            # must fit in the 150 px street
    sign(d, 0.0, 6.0, 17.0, C['cyan'])
    sign(d, 71.2, 6.0, 18.0, C['yellow'])
    lanterns(d, 1.0, 70.0, 5.9, sag=.35)


def stortinget(d):
    roof(d, -23.3, -15.9, 15.4, 2.3, over=.3)                          # links
    roof(d, 15.9, 23.3, 15.4, 2.3, over=.3)
    roof(d, -42.8, -23.6, 18.8, 3.4, over=1.0)                         # side pavilions
    roof(d, 23.6, 42.8, 18.8, 3.4, over=1.0)
    pagoda(d, 0, 22.8, [('roof', 17.2, 2.3), ('body', 9.0, 2.6), ('roof', 11, 2.1), ('body', 5.6, 1.9),
                        ('roof', 7, 1.9)], 4.0)
    lanterns(d, -42.5, -24, 9.6, sag=.35)
    lanterns(d, 24, 42.5, 9.6, sag=.35)


DRESS = {'slottet': slottet, 'nationaltheatret': nationaltheatret, 'universitetet': universitetet,
         'kj-corner': kj_corner, 'kj-paleet': kj_paleet, 'kj-salmon': kj_salmon, 'kj-awnings': kj_awnings,
         'kj-ochre': kj_ochre, 'grand': grand, 'stortinget': stortinget}


def tokyo(b, win_map=None, fixed=None):
    n, lit = H.night_copy(b, win_map, fixed, TOKYO, 'tokyo')
    d = Dress(n)
    DRESS[b.name](d)
    d.finish()
    return n.svg(), lit


def main():
    only = set(sys.argv[1:])
    files, lits = {}, {}
    for b in (fn() for fn in H.HOUSES):
        if not only or b.name in only:
            files[b.name + '.tokyo'], lits[b.name] = tokyo(b)
    for b in (fn() for fn in LN.LANDMARKS):
        if only and b.name not in only:
            continue
        LN.check_v1(b)
        wm, fixed = LN.derive_windows(b)
        files[b.name + '.tokyo'], lits[b.name] = tokyo(b, wm, {k: ARCH_GOLD for k in fixed})
    L.render(files)
    for name, lit in lits.items():
        (L.OUT / f'{name}.tokyo.json').write_text(
            json.dumps({'name': name, 'lit': {str(k): v for k, v in lit.items()}}, separators=(',', ':')),
            encoding='utf-8')


if __name__ == '__main__':
    main()
