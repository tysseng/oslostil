#!/usr/bin/env python3
"""Entur «Tavla» departure screen for the Sandvika platform (Joakim, 1 Dec; ref: his Tavla screenshot).

A big TV on two legs, front view, girl scale. On the screen, reduced from the real Tavla:
  header   «TAVLA» in Entur coral-red (3 × 5 font) on the left, a white clock «08:32» on the right
  panel    dark grey, four departures with thin row lines; each row: a coloured line box (blue or
           pink, no writing), then three clearly separate columns of pretend letters:
           destination (left), track (one glyph), departure time (right-aligned)
The Entur name is allowed (Joakim's company); no other text. The white station heading and the
wide black gap of the real board are left out, so the board is narrow.

Drawn into the props sheet by props.py (TAVLA); standable on the TV's top (one jump);
soft screen light in props-light.png.
"""
import random
try:
    from props import Canvas, RAMP, rgb, mix
except ImportError:
    from props_stub import Canvas, RAMP, rgb, mix

BLACK = rgb('#050608')
PANEL = rgb('#16181d')
LINE = rgb('#2c3038')
RED = rgb('#ff5a5a')              # Entur coral
WHITE = rgb('#f2f4f8')
TXT = rgb('#d8dce4')              # pretend letters
TXT2 = rgb('#a8aeba')
BLUE, BLUE_D = rgb('#6aa6e8'), rgb('#3c74b8')
PINK, PINK_D = rgb('#ff6fb4'), rgb('#c03a80')

FONT = {
    'T': ['111', '010', '010', '010', '010'], 'A': ['010', '101', '111', '101', '101'],
    'V': ['101', '101', '101', '101', '010'], 'L': ['100', '100', '100', '100', '111'],
    '0': ['111', '101', '101', '101', '111'], '8': ['111', '101', '111', '101', '111'],
    '3': ['111', '001', '111', '001', '111'], '2': ['111', '001', '111', '100', '111'],
    ':': ['0', '1', '0', '1', '0'],
}

SW, SH = 54, 30                   # screen (inside the bezel)
BEZ = 2
LEGS = 9


def write(cv, s, x, y, col):
    for ch in s:
        g = FONT[ch]
        for j in range(5):
            for i, b in enumerate(g[j]):
                if b == '1':
                    cv.c(x + i, y + j, col, 'dark')
        x += len(g[0]) + 1
    return x


def text_w(s):
    return sum(len(FONT[c][0]) + 1 for c in s) - 1


def pretend(cv, x, y, n, rnd, col, right=False):
    """n pretend letters, 3 px tall (with an occasional ascender), 1–3 px wide, 1 px apart."""
    ws = [rnd.choice((2, 2, 3, 1, 2)) for _ in range(n)]
    total = sum(ws) + n - 1
    if right:
        x -= total - 1
    for k, w in enumerate(ws):
        tall = k == 0 or rnd.random() < 0.2               # capital / ascender
        for i in range(w):
            for j in range(3):
                if rnd.random() < 0.82 or j == 2:
                    cv.c(x + i, y + j, col, 'dark')
            if tall and i == 0:
                cv.c(x, y - 1, col, 'dark')
        x += w + 1
    return x


def tavla():
    W = SW + 2 * BEZ + 2
    H = SH + 2 * BEZ + LEGS + 1
    cv = Canvas(W, H)
    x0, y0 = 1, 1                                         # bezel top-left
    x1, y1 = x0 + SW + 2 * BEZ - 1, y0 + SH + 2 * BEZ - 1
    # legs with little feet
    for lx in (x0 + 9, x1 - 10):
        for y in range(y1 + 1, H - 1):
            cv.set(lx, y, 'steel', 4)
            cv.set(lx + 1, y, 'steel', 2)
        cv.hline(lx - 2, lx + 3, H - 2, 'steel', 3)
        cv.set(lx - 2, H - 2, 'steel', 4)
    # bezel (dark, lit from the top left)
    cv.rect(x0, y0, x1, y1, 'dark', 2)
    cv.hline(x0, x1, y0, 'dark', 4)
    cv.vline(x0, y0, y1, 'dark', 3)
    cv.hline(x0, x1, y1, 'dark', 1)
    cv.vline(x1, y0, y1, 'dark', 1)
    cv.set(x1 - 3, y1, 'steel', 4)                        # power led
    # screen
    sx, sy = x0 + BEZ, y0 + BEZ
    for y in range(sy, sy + SH):
        for x in range(sx, sx + SW):
            cv.c(x, y, BLACK)
    write(cv, 'TAVLA', sx + 2, sy + 1, RED)
    write(cv, '08:32', sx + SW - 2 - text_w('08:32'), sy + 1, WHITE)
    # panel with rounded corners
    px0, py0, px1, py1 = sx + 1, sy + 7, sx + SW - 2, sy + SH - 1
    for y in range(py0, py1 + 1):
        for x in range(px0, px1 + 1):
            if (x in (px0, px1)) and (y in (py0, py1)):
                continue
            cv.c(x, y, PANEL)
    rnd = random.Random(1201)
    col_dest, col_track, col_time = px0 + 9, px1 - 17, px1 - 2   # three columns
    boxes = [(BLUE, BLUE_D), (BLUE, BLUE_D), (PINK, PINK_D), (BLUE, BLUE_D)]
    for i in range(4):
        ry = py0 + 1 + i * 6
        c, cd = boxes[i]
        for y in range(ry, ry + 4):                       # line box, no writing
            for x in range(px0 + 1, px0 + 8):
                cv.c(x, y, cd if y == ry + 3 else c)
        cv.c(px0 + 2, ry + 1, mix(c, WHITE, .55))         # a pale icon hint
        cv.c(px0 + 3, ry + 1, mix(c, WHITE, .55))
        pretend(cv, col_dest, ry + 1, rnd.choice((4, 5, 6, 3)), rnd, TXT)
        pretend(cv, col_track, ry + 1, 1, rnd, TXT)
        pretend(cv, col_time, ry + 1, rnd.choice((2, 3)), rnd, TXT, right=True)
        if i < 3:
            for x in range(px0 + 1, px1):
                cv.c(x, ry + 5, LINE)
    cv.outline()
    cv.soften()
    cv.screen_box = (sx, sy, sx + SW - 1, sy + SH - 1)
    return [cv]


def tavla_light(w, h):
    cv = tavla()[0]
    ax0, ay0, ax1, ay1 = cv.screen_box
    A = [[0.0] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            dx = max(ax0 - x, 0, x - ax1)
            dy = max(ay0 - y, 0, y - ay1)
            d = (dx * dx + dy * dy) ** .5
            A[y][x] = 0.06 if d == 0 else max(0.0, 0.22 * (1 - d / 5))
    return A, rgb('#9cc4ff')


TAVLA = [('tavla', tavla, 1, None, tavla_light)]
