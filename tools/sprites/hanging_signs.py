#!/usr/bin/env python3
"""Sandvika station: a train sign hanging from the platform roof, «NEXT TRAIN: / OSLO S».

Same family as the departure board (boards.py): dark steel housing, a black dot-matrix screen with
amber text in the 3 × 5 font (unlit matrix dots faintly visible), amber glow in props-light.png.
It hangs on two rods; the rods' top ends are the top row of the sprite, so place the prop with its
`y` raised until the rod tops meet the roof (props are bottom-centred like everything else).
`top` 0: not standable. Drawn into the props sheet by props.py (SIGNS).
"""
try:
    from props import Canvas, RAMP, rgb, mix
except ImportError:
    from props_stub import Canvas, RAMP, rgb, mix

AMBER, AMBER_D = rgb('#ffb000'), rgb('#4a2e06')
SCREEN = rgb('#0a0b10')
FONT = {
    'N': ['1001', '1101', '1011', '1001', '1001'], 'E': ['111', '100', '110', '100', '111'],
    'X': ['101', '101', '010', '101', '101'], 'T': ['111', '010', '010', '010', '010'],
    'R': ['110', '101', '110', '101', '101'], 'A': ['010', '101', '111', '101', '101'],
    'I': ['111', '010', '010', '010', '111'], ':': ['000', '010', '000', '010', '000'],
    'O': ['010', '101', '101', '101', '010'], 'S': ['011', '100', '010', '001', '110'],
    'L': ['100', '100', '100', '100', '111'], ' ': ['000', '000', '000', '000', '000'],
}
ROD = 7


def adv(ch):
    return 2 if ch == ':' else len(FONT[ch][0]) + 1


def width(s):
    return sum(adv(c) for c in s) - 1


def write(cv, s, x, y):
    for ch in s:
        g = FONT[ch]
        cols = range(1, 2) if ch == ':' else range(len(g[0]))
        for j in range(5):
            for k, i in enumerate(cols):
                if g[j][i] == '1':
                    cv.c(x + k, y + j, AMBER, 'steel')
        x += adv(ch)


def sign_next_train(lines=('NEXT TRAIN:', 'OSLO S')):
    tw = max(width(s) for s in lines)
    sw, sh = tw + 6, 5 * len(lines) + 2 * (len(lines) - 1) + 6     # screen incl. a 3 px margin
    W, H = sw + 6, sh + 4 + ROD + 2
    cv = Canvas(W, H)
    x0, y0 = 3, ROD + 1                                             # housing top-left
    x1, y1 = x0 + sw + 1, y0 + sh + 1
    for x in (x0 + 6, x1 - 6):                                      # rods up to the roof
        for y in range(0, y0):
            cv.set(x, y, 'steel', 3 if y % 3 else 2)
        cv.set(x - 1, y0 - 1, 'steel', 2)                           # little brackets
        cv.set(x + 1, y0 - 1, 'steel', 2)
    for y in range(y0, y1 + 1):                                     # housing
        for x in range(x0, x1 + 1):
            t = 3
            if y == y0:
                t = 4
            elif y == y1:
                t = 1
            elif x == x0:
                t = 4
            elif x == x1:
                t = 2
            cv.set(x, y, 'dark', t)
    for y in range(y0 + 1, y1):                                     # screen with faint matrix dots
        for x in range(x0 + 1, x1):
            cv.c(x, y, SCREEN if (x + y) % 2 else mix(SCREEN, AMBER_D, 0.35), 'dark')
    ty = y0 + 4
    for s in lines:
        write(cv, s, x0 + 1 + (sw - width(s)) // 2 + 1, ty)
        ty += 7
    cv.outline()
    cv.soften()
    cv.screen_box = (x0 + 1, y0 + 1, x1 - 1, y1 - 1)
    return [cv]


def sign_light(w, h):
    """amber glow round the screen and a soft spill below it (the cv is rebuilt to get the box)."""
    cv = sign_next_train()[0]
    ax0, ay0, ax1, ay1 = cv.screen_box
    A = [[0.0] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            dx = max(ax0 - x, 0, x - ax1)
            dy = max(ay0 - y, 0, y - ay1)
            d = (dx * dx + dy * dy) ** .5
            inside = dx == 0 and dy == 0
            A[y][x] = 0.12 if inside else max(0.0, 0.32 * (1 - d / 4.5))
    return A, rgb('#ffb347')


SIGNS = [('sign_next_train', sign_next_train, 1, 0, sign_light)]
