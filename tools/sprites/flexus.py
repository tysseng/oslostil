#!/usr/bin/env python3
"""The Flexus card reader's logo as a spinning pickup, and a tombstone to put under it.

  flexus        the round logo from the old Flexus card reader (ring blue over green, green arrow up,
                blue dot, red arrow up), on a white coin with a silver rim. Logo allowed by Joakim
                (reference: his photo of a Flexus reader, 1 Dec). Pickup size like the food power-ups
                (20 × 20 incl. outline); 8 frames of a half turn at 12 fps, the logo is mirror-symmetric
                so a half turn loops. Drawn into powerups.png / powerups.json by powerups.py (hearts 0).
  tomb_flexus   a grey granite headstone with a curved top and «FLEXUS» cut in the 3 × 5 font, on a
                small plinth; prop (props.png via props.py), top = its height (stand on the crown).

The logo is traced per pixel from an analytic drawing with 4 × 4 majority sampling (hard edges, only
the logo's own colours), then outlined and softened like the other props.
"""
import math
try:
    from props import Canvas, RAMP, rgb, mix
except ImportError:                      # cloud test copy
    from props_stub import Canvas, RAMP, rgb, mix

R = lambda *c: [rgb(x) for x in c]
RAMP.update({
    'fxwhite': R('#4a5262', '#b4bcc8', '#d6dce4', '#eef1f5', '#fafbfd', '#ffffff'),
    'fxblue':  R('#0a1a52', '#1230a0', '#1a48d0', '#2a62f0', '#5a8cff', '#a8c4ff'),
    'fxgreen': R('#063a1e', '#0c6a34', '#14904a', '#1eac5a', '#4cc87e', '#a0e8bc'),
    'fxred':   R('#4a0608', '#a00e12', '#d81c1c', '#f02a22', '#ff6450', '#ffb0a0'),
    'fxrim':   R('#2a303e', '#5a6272', '#8a92a2', '#b2b9c6', '#d4d9e2', '#f4f6fa'),
    'granite': R('#1c1e26', '#3a3e4a', '#555a68', '#717787', '#9096a6', '#b4bac8'),
    'moss':    R('#0e2012', '#1c3a1e', '#2c5a2a', '#3e7a36', '#5c9a48', '#8cc070'),
})

# The face, hand-drawn on the grid (18 × 18; the outline adds 1 px all round).
# r rim, B blue, G green, R red, _ white
FACE = [
    "......rrrrrr......",
    "....rrBBBBBBrr....",
    "...rBBBBBBBBBBr...",
    "..rBBB__GG__BBBr..",
    ".rBB___GGGG___BBr.",
    ".rBB__GGGGGG__BBr.",
    "rBB__GGGGGGGG__BBr",
    "rBB_____GG_____BBr",
    "rGG_____BB_____GGr",
    "rGG____BBBB____GGr",
    "rGG_____BB_____GGr",
    "rGG_____RR_____GGr",
    ".rGG___RRRR___GGr.",
    ".rGG__RRRRRR__GGr.",
    "..rGGG__RR__GGGr..",
    "...rGGGGRRGGGGr...",
    "....rrGGGGGGrr....",
    "......rrrrrr......",
]
FW = 18


def face_px(i, j):
    """material + tone for face pixel (i, j), shaded from the top left."""
    ch = FACE[j][i]
    if ch == '.':
        return None
    left = i < FW / 2
    if ch == 'r':
        return ('fxrim', 4 if i + j < 15 else (3 if i + j < 21 else 2))
    if ch == 'B':
        inner = 3 <= i <= 14 and 7 <= j <= 10
        return ('fxblue', 4 if (inner and left) or (not inner and j <= 3 and i < 7) else 3)
    if ch == 'G':
        if 3 <= j <= 7 and 4 <= i <= 13:
            return ('fxgreen', 4 if left else 3)
        return ('fxgreen', 2 if i + j > 24 else 3)
    if ch == 'R':
        return ('fxred', 4 if left else 3)
    return ('fxwhite', 5 if i + j < 9 else (4 if i + j < 15 else 3))


FRAMES_COIN = 8


def flexus_coin(f):
    """Frame f of 8 across a half turn: 0 face on, 4 edge on. The logo is mirror-symmetric, so the
    back looks the same and a half turn loops."""
    cv = Canvas(22, 22)
    ox, oy = 2, 2
    ang = f * math.pi / FRAMES_COIN
    w = max(2, 2 * round(FW * abs(math.cos(ang)) / 2))          # even widths keep it centred
    edge = {0: 0, 1: 1, 2: 1, 3: 2, 4: 0, 5: 2, 6: 1, 7: 1}[f]   # coin thickness seen
    side = 1 if f < 4 else -1
    x0 = ox + (FW - w) // 2
    if f == 4:                                                  # edge on: a thin silver bar
        for j in range(1, FW - 1):
            cv.set(x0, oy + j, 'fxrim', 4)
            cv.set(x0 + 1, oy + j, 'fxrim', 2)
    else:
        for j in range(FW):
            row = [face_px(min(FW - 1, int((x + .5) / w * FW)), j) for x in range(w)]
            xs = [x for x in range(w) if row[x]]
            if not xs:
                continue
            for x in xs:
                cv.set(x0 + x, oy + j, *row[x])
            for e in range(1, edge + 1):                        # the rim's thickness behind the face
                xe = x0 + (xs[-1] + e if side > 0 else xs[0] - e)
                cv.set(xe, oy + j, 'fxrim', 2 if 3 < j < 14 else 1)
    cv.outline()
    cv.soften()
    gl = {0: (6, 6), 1: (7, 6), 7: (12, 7)}.get(f)               # a glint sweeping over the face
    if gl and cv.mat[gl[1]][gl[0]] == 'fxwhite':
        cv.c(gl[0], gl[1], rgb('#ffffff'), 'fxwhite')
    return cv


# --------------------------------------------------------------------------- tombstone
FONT = {
    'F': ['111', '100', '110', '100', '100'], 'L': ['100', '100', '100', '100', '111'],
    'E': ['111', '100', '110', '100', '111'], 'X': ['101', '101', '010', '101', '101'],
    'U': ['101', '101', '101', '101', '111'], 'S': ['011', '100', '010', '001', '110'],
}


def tomb_flexus():
    W, H = 37, 33
    cv = Canvas(W, H)
    cx = W / 2
    sw = 29                        # stone width (inside the outline)
    x0 = round(cx - sw / 2)
    x1 = x0 + sw - 1
    top, bot = 2, H - 6            # stone from the crown to the plinth
    crown = 9                      # height of the rounded top
    for y in range(top, bot + 1):
        if y < top + crown:        # semi-ellipse crown
            dy = (top + crown - y - .5) / crown
            half = sw / 2 * math.sqrt(max(0, 1 - dy * dy))
            xa, xb = round(cx - half), round(cx + half) - 1
        else:
            xa, xb = x0, x1
        for x in range(xa, xb + 1):
            k = (x - x0) / (sw - 1)
            t = 4 if k < .12 else (3 if k < .7 else 2)
            if y < top + 2 and k < .6:
                t = 5 if k < .4 else 4
            cv.set(x, y, 'granite', t)
    # bevelled face: a lighter inset panel edge
    for y in range(top + 4, bot - 1):
        cv.set(x1 - 1, y, 'granite', 2)
    # speckles in the granite
    import random
    r = random.Random(7)
    for _ in range(26):
        x, y = r.randint(x0 + 1, x1 - 1), r.randint(top + 3, bot - 1)
        if cv.mat[y][x] == 'granite':
            cv.set(x, y, 'granite', r.choice((2, 4)))
    # «FLEXUS» cut into the stone: dark groove with a light lower-right lip
    tx, ty = round(cx - 23 / 2), top + 12
    for ch in 'FLEXUS':
        g = FONT[ch]
        for j in range(5):
            for i in range(3):
                if g[j][i] == '1':
                    cv.set(tx + i, ty + j, 'granite', 0)
        for j in range(5):
            for i in range(3):
                if g[j][i] == '1':
                    for dx, dy in ((1, 0), (0, 1)):
                        X, Y = tx + i + dx, ty + j + dy
                        if cv.mat[Y][X] == 'granite' and cv.px[Y][X] != RAMP['granite'][0]:
                            cv.set(X, Y, 'granite', 5)
        tx += 4
    # a small cross above and a line of «dates» below
    for y in range(top + 3, top + 9):
        cv.set(round(cx) - 1, y, 'granite', 1)
    cv.set(round(cx) - 2, top + 5, 'granite', 1)
    cv.set(round(cx), top + 5, 'granite', 1)
    for x in range(round(cx) - 9, round(cx) + 8):
        if x % 4 != 1:
            cv.set(x, ty + 8, 'granite', 1)
    # plinth
    for y in range(bot + 1, H - 1):
        for x in range(x0 - 3, x1 + 4):
            cv.set(x, y, 'granite', 4 if y == bot + 1 else 2)
    # moss / grass tufts at the foot
    for x in (x0 - 3, x0 - 2, x0 + 2, x1 - 3, x1 + 2, x1 + 3):
        cv.set(x, bot, 'moss', 3)
    cv.set(x0 - 2, bot - 1, 'moss', 4)
    cv.set(x1 + 3, bot - 1, 'moss', 4)
    cv.outline()
    cv.soften()
    return [cv]


# props.py: (name, frames(), fps, top, light) — top None = visible height (the crown)
TOMB = [('tomb_flexus', tomb_flexus, 1, None, None)]

if __name__ == '__main__':
    print('flexus.py is a module: run powerups.py (coin) and props.py (tombstone)')
