#!/usr/bin/env python3
"""Generic Karl Johan houses as flat hi-res elevations, for the street between the landmarks in
British Oslo and Tokyoslo (Slottet · Nationaltheatret · Universitetet · Grand · Stortinget).

Same pipeline and contract as landmarks.py (it reuses B, render and write_windows): metres, y up,
ground at 0, 10 SVG px/m, PNG 20 px/m, layers base/shade/trim/win/detail, daytime colours.
Every visible pane is recorded with b.light(), so each house also gets <name>.windows.json +
<name>.windows.png for lit windows. Tags: '<name>' for the upper floors and dormers,
'<name>-shop' for the shopfronts at street level (they can be kept dark or lit separately).
Where an awning covers the top of a pane, only the part below the awning is in the window map.

References: inspiration/landmarks/karl johan/kj1–kj5.JPG (kj4 and kj5 are the same corner house).
  kj-paleet   kj1  long cream facade, awnings over every window, shopfronts, corner risalit
  kj-salmon   kj2  salmon-pink block, white window surrounds, grey mansard roof
  kj-ochre    kj2  ochre house, rusticated ground floor with gateway, pointed hoods, balconies
  kj-awnings  kj3  narrow white house, red awnings over the windows, striped shop awning
  kj-corner   kj4/kj5  ornate white corner house: corner bay with gable and dome, gabled dormers

Usage: python3 tools/landmarks/karljohan_houses.py [name ...]  → assets/landmarks/hires/kj-*.svg/.png/.windows.*
"""
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from landmarks import B, render, write_windows  # noqa: E402

GLASS, GLASS_HI = '#2b3038', '#4b5462'


# ---------------------------------------------------------------- helpers

def pane(b, x, y, w, h, tag, frame=None, fw=0.22, mull=True, arch=False, lit_top=None, glass=GLASS):
    """One window: glass on 'win', optional frame on 'trim', mullions on 'detail'. Records the lit area
    (up to lit_top, when an awning covers the top)."""
    if frame:
        if arch:
            b.arch(x - fw, y - fw, w + 2 * fw, h + 2 * fw, frame, 'trim')
        else:
            b.rect(x - fw, y - fw, w + 2 * fw, h + 2 * fw, frame, 'trim')
    pts = b.arch_pts(x, y, w, h) if arch else [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
    b.poly(pts, glass, 'win')
    if lit_top is None:
        b.light(pts, tag)
    elif lit_top > y + .2:
        b.light([(x, y), (x + w, y), (x + w, lit_top), (x, lit_top)], tag)
    if mull:
        top = y + h - (w / 2 if arch else 0)
        b.line(x + w / 2, y, x + w / 2, y + h - (0.05 if not arch else 0), GLASS_HI, 0.1)
        b.line(x, y + (top - y) * .66, x + w, y + (top - y) * .66, GLASS_HI, 0.1)


def pediment(b, cx, y, w, h, col, lo=None, layer='trim'):
    b.poly([(cx - w / 2, y), (cx + w / 2, y), (cx, y + h)], col, layer)
    if lo:
        b.poly([(cx, y), (cx + w / 2, y), (cx, y + h)], lo, 'shade')


def seg_hood(b, cx, y, w, h, col, n=10):
    """Segmental (arched) hood over a window: flat bottom at y, rising h in the middle."""
    pts = [(cx - w / 2, y)] + [(cx - w / 2 * math.cos(math.pi * i / n), y + h * math.sin(math.pi * i / n))
                               for i in range(n + 1)] + [(cx + w / 2, y)]
    b.poly(pts, col, 'trim')


def cornice(b, x0, x1, y, col, lo, dk, h=0.9, over=0.4, dentil=True):
    b.rect(x0, y - .5, x1 - x0, .5, lo, 'shade')                        # frieze in shadow
    b.rect(x0 - over, y, x1 - x0 + 2 * over, h, col, 'trim')
    b.rect(x0 - over, y, x1 - x0 + 2 * over, .22, dk, 'shade')          # underside
    if dentil:
        x = x0 + .2
        while x < x1 - .3:
            b.rect(x, y - .35, .3, .3, dk, 'detail')
            x += .7


def quoins(b, x, y0, y1, w, col, step=0.7):
    y, k = y0, 0
    while y < y1 - .1:
        ww = w if k % 2 == 0 else w * .7
        b.rect(x, y, ww, min(step - .12, y1 - y), col, 'trim')
        y += step
        k += 1


def mansard(b, x0, x1, y, h, inset, col, lo):
    b.poly([(x0, y), (x1, y), (x1 - inset, y + h), (x0 + inset, y + h)], col)
    b.poly([(x1, y), (x1 - inset, y + h), (x1 - inset - .9, y + h), (x1 - .8, y)], lo, 'shade')


def chimney(b, x, y, h, col, cap):
    b.rect(x, y, 1.0, h, col)
    b.rect(x - .15, y + h, 1.3, .3, cap, 'trim')


def awning(b, x, w, top, depth, col, lo):
    """Canvas awning seen from the front: covers the top `depth` of an opening ending at `top`."""
    bot = top - depth
    b.poly([(x - .25, bot), (x + w + .25, bot), (x + w + .05, top + .3), (x - .05, top + .3)], col, 'detail')
    b.rect(x - .25, bot, w + .5, .28, lo, 'detail')
    return bot


# ---------------------------------------------------------------- houses

def paleet():
    """kj1: Paleet. Long cream facade, five window rows' worth of rhythm reduced to four upper floors,
    pale awnings half down over every window, shopfronts with a dark (blank) sign band, a corner risalit
    with quoins on the left."""
    b = B('kj-paleet', 'Karl Johan: Paleet')
    C = dict(w='#ece3cf', w_lo='#dacdb2', w_dk='#c2b393', st='#8e8a83', st_lo='#77736d', fascia='#3b3d41',
             awn='#f4f0e6', awn_lo='#d6cebf')
    W = 62.0
    cols = [2.6 + i * 3.4 for i in range(18)]
    b.rect(0, 0, W, 21.4, C['w'])
    # ground floor: stone, paired-bay shopfronts, blank sign band
    b.rect(0, 0, W, 5.0, C['st'])
    b.rect(0, 3.7, W, .9, C['fascia'], 'trim')
    for i in range(0, 18, 2):
        x = cols[i] - .6
        pane(b, x, .25, 4.6, 3.25, 'kj-paleet-shop', mull=False)
        for k in (1, 2):
            b.line(x + k * 4.6 / 3, .25, x + k * 4.6 / 3, 3.5, GLASS_HI, 0.12)
        b.rect(x - .5, 0, .35, 3.7, C['st_lo'], 'trim')
    b.rect(0, 5.0, W, .45, C['w_dk'], 'trim')
    # upper floors
    for r in range(4):
        y = 6.2 + r * 3.7
        b.rect(0, y - .55, W, .2, C['w_lo'], 'trim')
        for x in cols:
            top = y + 2.4
            lt = awning(b, x - .75, 1.5, top, .85, C['awn'], C['awn_lo'])
            pane(b, x - .75, y, 1.5, 2.4, 'kj-paleet', C['w_lo'], lit_top=lt)
            b.rect(x - 1.0, y - .3, 2.0, .2, C['w_dk'], 'trim')            # sill
            if r < 3:
                b.rect(x - 1.05, top + .42, 2.1, .32, C['w_dk'], 'trim')
    # left corner risalit: quoins, deeper shade on its edge
    b.rect(8.1, 5.4, .5, 15.5, C['w_lo'], 'shade')
    for x in (0, 7.4):
        quoins(b, x, 5.4, 20.4, .7, C['w_lo'])
    quoins(b, W - .7, 5.4, 20.4, .7, C['w_lo'])
    cornice(b, 0, W, 20.5, C['w_lo'], C['w_lo'], C['w_dk'])
    b.rect(0, 21.4, W, .6, C['w'])                                          # parapet
    b.rect(0, 21.4, 8.6, 1.4, C['w'])                                       # risalit attic
    b.rect(-.2, 22.8, 9.0, .3, C['w_lo'], 'trim')
    return b


def salmon():
    """kj2 left: plain salmon-pink block, white window surrounds, four upper floors over shops,
    grey slate mansard roof with small dormers and a chimney."""
    b = B('kj-salmon', 'Karl Johan: salmon house')
    C = dict(f='#e2a28c', f_lo='#cc8c76', f_dk='#b27661', sur='#efe6da', sur_lo='#d4c9b9',
             roof='#5b6169', roof_lo='#4a4f57', roof_hi='#6c737c')
    W = 30.0
    cols = [2.4 + i * 3.6 for i in range(8)]
    b.rect(0, 0, W, 19.6, C['f'])
    # shops
    b.rect(0, 0, W, 4.6, C['f_lo'])
    for x in cols:
        pane(b, x - 1.3, .2, 2.6, 3.4, 'kj-salmon-shop', C['sur'], fw=.25)
    b.rect(0, 4.0, W, .6, C['sur_lo'], 'trim')
    b.rect(0, 4.6, W, .45, C['sur'], 'trim')
    for r in range(4):
        y = 5.9 + r * 3.4
        b.rect(0, y - .4, W, .18, C['f_dk'], 'trim')
        for x in cols:
            pane(b, x - .7, y, 1.4, 2.3, 'kj-salmon', C['sur'], fw=.28)
            b.rect(x - .95, y - .45, 1.9, .2, C['sur_lo'], 'trim')
            if r == 0:
                b.rect(x - 1.05, y + 2.65, 2.1, .3, C['sur'], 'trim')
                b.rect(x - 1.05, y + 2.65, 2.1, .1, C['sur_lo'], 'shade')
    b.rect(W - .9, 4.6, .9, 15.0, C['f_lo'], 'shade')
    cornice(b, 0, W, 19.6, C['sur'], C['f_lo'], C['sur_lo'], h=.8)
    mansard(b, -.3, W + .3, 20.4, 4.2, 1.6, C['roof'], C['roof_lo'])
    b.rect(1.4, 24.6, W - 2.8, .2, C['roof_hi'], 'trim')
    for x in cols[1::2]:
        b.rect(x - .7, 21.1, 1.4, 1.5, C['roof_hi'], 'trim')
        pane(b, x - .5, 21.25, 1.0, 1.15, 'kj-salmon', mull=False)
    chimney(b, 5.5, 24.6, 1.6, C['f_dk'], C['roof_lo'])
    chimney(b, 23.0, 24.6, 1.6, C['f_dk'], C['roof_lo'])
    return b


def ochre():
    """kj2 right: ochre house. Rusticated stone ground floor with an arched gateway and arched shop
    windows, three tall upper floors with pointed hoods, iron balconies, low brown roof with skylights."""
    b = B('kj-ochre', 'Karl Johan: ochre house')
    C = dict(o='#d6a246', o_lo='#c08b35', o_dk='#9e7128', st='#c7b38c', st_lo='#ad9973', sur='#ead9ad',
             sur_lo='#d2bf8f', roof='#7a6a5d', roof_lo='#64574b', roof_hi='#8d7d70', iron='#3c3f44', gate='#2a2b2e')
    W = 26.0
    cols = [2.6 + i * 3.45 for i in range(7)]
    b.rect(0, 0, W, 18.0, C['o'])
    # rusticated ground floor
    b.rect(0, 0, W, 5.3, C['st'])
    y = .7
    while y < 5.2:
        b.line(0, y, W, y, C['st_lo'], .1, 'shade')
        y += .75
    for i, x in enumerate(cols):
        if i == 1:
            b.arch(x - 1.6, 0, 3.2, 4.7, C['st_lo'], 'trim')             # gateway (no glass, never lit)
            b.arch(x - 1.35, 0, 2.7, 4.45, C['gate'], 'trim')
            continue
        pane(b, x - 1.1, .3, 2.2, 3.9, 'kj-ochre-shop', C['st_lo'], fw=.25, arch=True)
    b.rect(0, 5.3, W, .5, C['sur'], 'trim')
    # upper floors
    for r in range(3):
        y = 6.7 + r * 3.9
        b.rect(0, y - .45, W, .2, C['o_lo'], 'trim')
        for i, x in enumerate(cols):
            top = y + 2.7
            pane(b, x - .75, y, 1.5, 2.7, 'kj-ochre', C['sur'], fw=.25)
            if r < 2:
                pediment(b, x, top + .3, 2.4, .9, C['sur'], C['sur_lo'])
            else:
                b.rect(x - 1.05, top + .3, 2.1, .3, C['sur'], 'trim')
            if r < 2 and i in (3, 5, 6):
                yb = y - .3
                b.rect(x - 1.4, yb, 2.8, .3, C['iron'], 'trim')
                b.line(x - 1.4, yb + 1.0, x + 1.4, yb + 1.0, C['iron'], .1)
                for dx in (-1.35, -.7, 0, .7, 1.35):
                    b.line(x + dx, yb + .3, x + dx, yb + 1.0, C['iron'], .07)
    for x in (0, W - .7):
        quoins(b, x, 5.8, 17.6, .7, C['o_lo'])
    b.rect(W - 1.0, 5.8, .3, 11.8, C['o_dk'], 'shade')
    cornice(b, 0, W, 18.0, C['sur'], C['o_lo'], C['sur_lo'], h=1.0)
    b.poly([(-.3, 19.0), (W + .3, 19.0), (W - 3.0, 22.4), (3.0, 22.4)], C['roof'])
    b.poly([(W + .3, 19.0), (W - 3.0, 22.4), (W - 4.0, 22.4), (W - .8, 19.0)], C['roof_lo'], 'shade')
    for x in (cols[1], cols[4]):
        b.rect(x - .8, 19.9, 1.6, 1.2, C['roof_hi'], 'trim')
        pane(b, x - .6, 20.05, 1.2, .9, 'kj-ochre', mull=False)
    chimney(b, 10.0, 22.4, 1.5, C['o_dk'], C['roof_lo'])
    return b


def awnings():
    """kj3: narrow, tall white house with red awnings half down over every window, pilasters between the
    bays, heavy cornice on consoles, slate attic with two dormers; a red-and-white striped shop awning."""
    b = B('kj-awnings', 'Karl Johan: house with red awnings')
    C = dict(w='#efeae2', w_lo='#d8d1c4', w_dk='#bcb3a3', red='#b52e36', red_lo='#8a2129', red_hi='#cf474d',
             stripe='#f1ebe2', roof='#4c525a', roof_lo='#3c4148', roof_hi='#5e656e', shop='#3a3a3e')
    W = 16.4
    cols = [2.5 + i * 3.8 for i in range(4)]
    b.rect(0, 0, W, 23.0, C['w'])
    # shop floor with the striped awning
    b.rect(0, 0, W, 4.9, C['w_lo'])
    for x0, x1 in ((.6, 7.6), (8.8, 15.8)):
        top = 3.9
        b.rect(x0 - .2, 0, x1 - x0 + .4, top + .3, C['shop'], 'trim')
        bot = top - 1.1
        pane(b, x0, .2, x1 - x0, top - .2, 'kj-awnings-shop', mull=False, lit_top=bot)
        n = 10
        sw = (x1 - x0 + .8) / n
        for k in range(n):
            col = C['red'] if k % 2 == 0 else C['stripe']
            xa = x0 - .4 + k * sw
            b.poly([(xa, bot), (xa + sw, bot), (xa + sw, top + .6), (xa, top + .6)], col, 'detail')
            b.poly([(xa, bot), (xa + sw, bot), (xa + sw / 2, bot - .35)], col, 'detail')   # scalloped valance
        b.rect(x0 - .4, top + .6, x1 - x0 + .8, .2, C['red_lo'], 'detail')
    b.rect(0, 4.9, W, .45, C['w_dk'], 'trim')
    # pilasters between the bays
    for x in [0.3] + [c + 1.9 for c in cols[:-1]] + [W - .9]:
        b.rect(x - .3, 5.35, .9, 17.2, C['w_lo'], 'trim')
    for r in range(5):
        y = 6.1 + r * 3.3
        b.rect(0, y - .5, W, .2, C['w_lo'], 'trim')
        for x in cols:
            top = y + 2.3
            pane(b, x - .7, y, 1.4, 2.3, 'kj-awnings', C['w_dk'], fw=.2,
                 lit_top=awning(b, x - .7, 1.4, top, .95, C['red'], C['red_lo']))
            b.rect(x - .95, y - .32, 1.9, .2, C['w_dk'], 'trim')
    # consoles and cornice
    for x in [c - 1.9 for c in cols] + [cols[-1] + 1.9]:
        b.rect(x - .25, 22.0, .5, .8, C['w_dk'], 'trim')
    cornice(b, 0, W, 22.8, C['w'], C['w_lo'], C['w_dk'], h=1.0, over=.6)
    mansard(b, -.2, W + .2, 23.8, 3.0, 1.0, C['roof'], C['roof_lo'])
    for x in (cols[1], cols[2]):
        b.rect(x - .8, 24.1, 1.6, 1.9, C['w'], 'trim')
        seg_hood(b, x, 26.0, 1.9, .5, C['w_lo'])
        pane(b, x - .5, 24.35, 1.0, 1.4, 'kj-awnings', mull=False)
    chimney(b, 13.0, 26.8, 1.4, C['w_dk'], C['roof_lo'])
    return b


def corner():
    """kj4/kj5: the ornate white corner house. Elevation of the long facade with the rounded corner bay on
    the left: arched windows, a balcony, a tall gable with a small dome and lantern. Rusticated ground
    floor with arched shopfronts, richly hooded windows, slate mansard with three stone-gabled dormers."""
    b = B('kj-corner', 'Karl Johan: corner house')
    C = dict(s='#ede6d8', s_lo='#d9cfbd', s_dk='#bdb19b', roof='#5e6672', roof_lo='#4b525d', roof_hi='#747d8a',
             iron='#3c3f44', gold='#b39a5a')
    W = 41.0
    BAY = 8.6                                   # corner bay x 0..BAY
    cols = [BAY + 2.6 + i * 3.4 for i in range(9)]
    CORN = 21.2
    b.rect(0, 0, W, CORN, C['s'])
    # rusticated ground floor with arched shopfronts
    b.rect(0, 0, W, 5.6, C['s_lo'])
    y = .75
    while y < 5.5:
        b.line(0, y, W, y, C['s_dk'], .1, 'shade')
        y += .75
    for x in cols:
        pane(b, x - 1.15, .25, 2.3, 4.3, 'kj-corner-shop', C['s_dk'], fw=.25, arch=True)
    pane(b, BAY / 2 - 1.6, .25, 3.2, 4.4, 'kj-corner-shop', C['s_dk'], fw=.25, arch=True)
    b.rect(0, 5.6, W, .5, C['s_dk'], 'trim')
    # facade windows: segmental, triangular, straight, plain hoods from the bottom up
    for r in range(4):
        y = 6.8 + r * 3.6
        b.rect(BAY, y - .5, W - BAY, .2, C['s_lo'], 'trim')
        for x in cols:
            top = y + 2.5
            pane(b, x - .75, y, 1.5, 2.5, 'kj-corner', C['s_lo'], fw=.25)
            b.rect(x - 1.0, y - .35, 2.0, .22, C['s_dk'], 'trim')
            if r == 0:
                seg_hood(b, x, top + .3, 2.3, .6, C['s_dk'])
            elif r == 1:
                pediment(b, x, top + .3, 2.4, .75, C['s_lo'], C['s_dk'])
                b.rect(x - 1.2, top + .3, 2.4, .12, C['s_dk'], 'shade')
            elif r == 2:
                b.rect(x - 1.05, top + .3, 2.1, .3, C['s_dk'], 'trim')
    # corner bay: rounded, so shaded at both edges; one wide window per floor, arched at the top
    b.rect(0, 6.1, .9, CORN - 6.1, C['s_lo'], 'shade')
    b.rect(BAY - .9, 6.1, .9, CORN - 6.1, C['s_dk'], 'shade')
    cx = BAY / 2
    for r in range(4):
        y = 6.8 + r * 3.6
        b.rect(.9, y - .5, BAY - 1.8, .2, C['s_lo'], 'trim')
        pane(b, cx - 1.3, y, 2.6, 2.6 if r < 3 else 2.9, 'kj-corner', C['s_lo'], fw=.3, arch=(r == 3))
        if r == 1:                                                              # balcony
            yb = y - .35
            b.rect(cx - 2.2, yb - .25, 4.4, .45, C['s_dk'], 'trim')
            b.rect(cx - 2.1, yb + 1.0, 4.2, .25, C['s_dk'], 'detail')
            xx = cx - 2.0
            while xx < cx + 2.0:
                b.rect(xx, yb + .2, .22, .8, C['s_dk'], 'detail')
                xx += .45
        if r == 2:
            pediment(b, cx, y + 2.95, 3.4, 1.0, C['s_lo'], C['s_dk'])
    for x in (BAY, W - .8):
        quoins(b, x, 6.1, CORN - .4, .8, C['s_lo'])
    cornice(b, 0, W, CORN, C['s_lo'], C['s_lo'], C['s_dk'], h=1.0)
    RT = CORN + 1.0
    mansard(b, BAY, W + .3, RT, 5.0, 1.8, C['roof'], C['roof_lo'])
    b.rect(BAY + 1.0, RT + 4.8, W - BAY - 2.8, .25, C['roof_hi'], 'trim')
    # small slate dormers between the stone gables
    for i in (0, 2, 3, 5, 6, 8):
        x = cols[i]
        b.rect(x - .7, RT + .9, 1.4, 1.6, C['roof_hi'], 'trim')
        seg_hood(b, x, RT + 2.5, 1.6, .45, C['roof_hi'])
        pane(b, x - .45, RT + 1.05, .9, 1.2, 'kj-corner', mull=False)
    # three stone gables with pediments and finials
    for i in (1, 4, 7):
        x = cols[i]
        b.rect(x - 1.7, RT, 3.4, 4.0, C['s'])
        b.rect(x + 1.2, RT, .5, 4.0, C['s_lo'], 'shade')
        pane(b, x - .65, RT + .7, 1.3, 2.4, 'kj-corner', C['s_lo'], fw=.2, arch=True)
        b.rect(x - 2.0, RT + 4.0, 4.0, .35, C['s_lo'], 'trim')
        pediment(b, x, RT + 4.35, 4.0, 1.6, C['s'], C['s_lo'], 'base')
        b.circle(x, RT + 6.2, .3, C['s_lo'], 'trim')
        b.rect(x - .06, RT + 6.4, .12, .8, C['iron'], 'detail')
    # corner gable with shoulders, then drum, dome, lantern, finial
    g0, g1, gt = .4, BAY - .4, RT + 5.6
    sh = [(g0, RT), (g1, RT), (g1, RT + 2.2)]
    for k in range(1, 9):                                    # concave shoulder curving in to the upper gable
        a = math.pi / 2 * k / 8
        sh.append((g1 - 1.4 * (1 - math.cos(a)), RT + 2.2 + 2.0 * math.sin(a)))
    sh += [(g1 - 1.4, gt)]
    sh += [(BAY - p[0], p[1]) for p in reversed(sh[2:])] + [(g0, RT)]
    b.poly(sh, C['s'])
    b.rect(g1 - 1.2, RT, .8, 2.2, C['s_lo'], 'shade')
    pane(b, cx - .9, RT + .6, 1.8, 3.6, 'kj-corner', C['s_lo'], fw=.25, arch=True)
    b.rect(g0 + 1.1, gt, g1 - g0 - 2.2, .35, C['s_lo'], 'trim')
    pediment(b, cx, gt + .35, g1 - g0 - 2.2, 1.3, C['s'], C['s_lo'], 'base')
    dy = gt + 1.0
    b.rect(cx - 1.4, dy, 2.8, 1.4, C['s'])
    for dx in (-.75, .75):
        b.arch(cx + dx - .25, dy + .2, .5, 1.0, GLASS)
        b.light(b.arch_pts(cx + dx - .25, dy + .2, .5, 1.0), 'kj-corner')
    dome = [(cx + 1.7 * math.cos(a), dy + 1.4 + 2.2 * math.sin(a) ** 1.2) for a in [math.pi * i / 16 for i in range(17)]]
    b.poly(dome, C['roof'])
    b.poly([(cx + .4, dy + 1.4)] + dome[:8], C['roof_lo'], 'shade')
    for dx in (-.9, 0, .9):
        b.line(cx + dx * .9, dy + 1.45, cx + dx * .3, dy + 3.4, C['gold'], .08)
    b.rect(cx - .4, dy + 3.55, .8, .9, C['roof_hi'])
    b.poly([(cx - .55, dy + 4.45), (cx + .55, dy + 4.45), (cx, dy + 5.3)], C['roof'])
    b.rect(cx - .05, dy + 5.3, .1, 1.0, C['gold'], 'detail')
    b.circle(cx, dy + 5.9, .14, C['gold'], 'detail')
    chimney(b, 20.0, RT + 5.05, 1.5, C['s_dk'], C['roof_lo'])
    chimney(b, 33.0, RT + 5.05, 1.5, C['s_dk'], C['roof_lo'])
    return b


HOUSES = [paleet, salmon, ochre, awnings, corner]


# ---------------------------------------------------------------- night (British Oslo, teal sky)
# Derived from the day master, layer by layer, in the palette of oslo-classic-buildings.png:
# dark teal walls (a hint of each house's own hue kept), trim LIGHTER than the wall so cornices, bands,
# surrounds and hoods read as clear lines, shade darker, a dark outline round the silhouette.
# Windows: a seeded mix of unlit panes and lit ones in several yellows; shopfronts fewer and dimmer
# (the street band stays quiet). The choice is also written to <name>.night.json for the code.

NIGHT = dict(out='#03100f', wall=('#081f22', '#14383b'), shade=('#041012', '#0b2627'),
             trim=('#18444a', '#3c7a7a'), copper=('#0f352f', '#317a66'), detail=('#0b2427', '#2f5e60'), mull='#0d1a1a',
             off=('#061416', '#081a1c', '#0b2022'),
             lit=('#e0c068', '#c8a452', '#a88848', '#8e7240', '#76603a'),
             shop=('#a88848', '#8e7240', '#76603a'))
P_LIT, P_SHOP = 0.5, 0.3


def _rgb(c):
    c = c.lstrip('#')
    return [int(c[i:i + 2], 16) for i in (0, 2, 4)]


def _hex(v):
    return '#' + ''.join(f'{max(0, min(255, round(x))):02x}' for x in v)


def _mix(a, b, t):
    return [x + (y - x) * t for x, y in zip(a, b)]


def night_colour(c, layer, pal=NIGHT):
    if c.lower() == GLASS_HI:
        return pal['mull']
    if c.lower() == GLASS:
        return pal['off'][0]
    v = _rgb(c)
    L = (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255
    import colorsys
    h, sv, _ = colorsys.rgb_to_hsv(*[x / 255 for x in v])
    if .3 < h < .55 and sv > .2:                                        # verdigris copper keeps its green
        lo, hi = _rgb(pal['copper'][0]), _rgb(pal['copper'][1])
        return _hex(_mix(lo, hi, min(1, L * (1.25 if layer == 'trim' else 1) * (.6 if layer == 'shade' else 1))))
    if L < .3 and layer in ('trim', 'detail'):                          # iron, gateways, sign bands stay dark
        layer = 'shade'
    lo, hi = (_rgb(x) for x in pal[layer if layer in ('wall', 'shade', 'trim', 'detail') else 'wall'])
    n = _mix(lo, hi, L)
    mx, mn = max(v), min(v)
    sat = (mx - mn) / mx if mx else 0
    keep = (0.34 if layer == 'wall' else 0.22) + (0.45 if layer == 'detail' and sat > .45 else 0)  # own hue; red awnings stay red
    return _hex(_mix(n, [x * .42 for x in v], keep * min(1, sat * 2.2)))


def night(b, win_map=None, fixed=None):
    """A British night copy of a built house or landmark (same geometry): returns (svg, {window id: colour or None}).
    win_map[i] is the window id of the i-th polygon on the 'win' layer, or None for glass that is never lit
    (default: one window per polygon, in order)."""
    n, lit = night_copy(b, win_map, fixed)
    return n.svg(), lit


def night_copy(b, win_map=None, fixed=None, pal=NIGHT, suffix='night'):
    """Recoloured copy of a built house or landmark in the palette `pal` (NIGHT, or TOKYO in tokyoslo_dress.py):
    returns (the B copy, {window id: colour or None}). Same geometry and window map as `b`; more layers can be
    added to the copy before calling its .svg(). The lit/unlit pattern is seeded with crc32 of the name, so it is
    the same for every palette whose 'lit', 'shop' and 'off' lists have the same lengths."""
    import copy
    import random
    import zlib
    rnd = random.Random(zlib.crc32(b.name.encode()))
    n = copy.copy(b)
    n.name, n.title = f'{b.name}.{suffix}', f'{b.title} ({suffix})'
    n.xs, n.ys, n.defs = list(b.xs), list(b.ys), list(b.defs)      # the copy may grow without touching b
    NIGHT = pal                                                     # noqa: N806 (the body below reads NIGHT)
    lay = {'base': 'wall', 'shade': 'shade', 'trim': 'trim', 'win': 'win', 'detail': 'detail'}
    recol = lambda s, layer: re.sub(r'(fill|stroke)="(#[0-9a-fA-F]{6})"',
                                    lambda m: f'{m.group(1)}="{night_colour(m.group(2), layer, pal)}"', s)
    g = {'outline': [re.sub(r'fill="#[0-9a-fA-F]{6}"', f'fill="{NIGHT["out"]}" stroke="{NIGHT["out"]}" '
                            f'stroke-width="0.5" stroke-linejoin="round"', e) for e in b.g['base']]}
    for k, items in b.g.items():
        g[k] = [recol(e, lay[k]) for e in items] if k != 'win' else list(items)
    if win_map is None:
        assert len(g['win']) == len(b.lit), (b.name, len(g['win']), len(b.lit))
        win_map = list(range(len(b.lit)))
    lit, cols = {}, {}
    for i, (tag, _) in enumerate(b.lit):
        shop = tag.endswith(('-shop', '-street'))                       # street level: fewer and dimmer
        if rnd.random() < (P_SHOP if shop else P_LIT):
            cols[i] = lit[i] = rnd.choice(NIGHT['shop'] if shop else NIGHT['lit'])
        else:
            cols[i], lit[i] = rnd.choice(NIGHT['off']), None
    for wid, col in (fixed or {}).items():                              # windows always lit in a given colour
        cols[wid] = lit[wid] = col
    for e, wid in enumerate(win_map):
        col = cols[wid] if wid is not None else NIGHT['off'][0]
        g['win'][e] = re.sub(r'fill="#[0-9a-fA-F]{6}"', f'fill="{col}"', g['win'][e])
    n.g = g
    return n, lit


if __name__ == '__main__':
    import json
    only = set(sys.argv[1:])
    bs = [b for b in (fn() for fn in HOUSES) if not only or b.name in only]
    files, lits = {}, {}
    for b in bs:
        files[b.name] = b.svg()
        files[b.name + '.night'], lits[b.name] = night(b)
    render(files)
    for b in bs:
        write_windows(b)
        out = Path(__file__).resolve().parents[2] / 'assets' / 'landmarks' / 'hires' / f'{b.name}.night.json'
        out.write_text(json.dumps({'name': b.name, 'lit': {str(k): v for k, v in lits[b.name].items()}},
                                  separators=(',', ':')), encoding='utf-8')
