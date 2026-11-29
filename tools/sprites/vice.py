#!/usr/bin/env python3
"""Miami-Vice street enemies: white suits, pastel tees, pushed-up sleeves, loafers with no socks,
aviators. Facing LEFT, drawn on the people/ninja skeleton (the girls' height, 30 px).

1) vice_scooter  blond mullet, teal mirror shades, teal tee; rides a black e-scooter with pink neon
   tubes (stem, deck strip, hubs). 4 ride frames (wheels spin, slight bob, jacket and hair flutter).
   Cells 112 × 40 (the deck lifts him 6 px; wide for the headlight cone), scooter centred on x = 56, wheels on the bottom row.
   → assets/sprites/vice-scooter.png + vice-scooter-light.png (cells padded by 16 px on every
     side, draw at (x − 16, y − 16); pink neon glow,
     underglow pool, a cyan headlight cone onto the road ahead, draw in front with `screen`)

2) vice_thrower  slicked dark hair, black aviators, stubble, pink tee, gold chain; carries a cyan
   hard-shell suitcase in his left (near, in front) hand, swinging it as he walks, and throws it
   overhead with the same hand.
   Cells 40 × 32 like the thugs: body centred on x = 20, feet on the bottom row.
     0 idle0  1 idle1  2–5 walk0…walk3 (with the case)  6 throw0 (wind-up, case overhead)
     7 throw1 (release)  8 throw2 (follow-through, empty-handed)  9–12 walkEmpty0…3
   JSON `release`: where the flying case's centre is in the throw1 frame, relative to the feet
   (x = 0 at the body centre, y up from the feet) — spawn the projectile there on throw1 → throw2.
   → assets/sprites/vice-thrower.png

3) suitcase_fly  the thrown cyan case, 8 frames of one full turn (45° steps, counter-clockwise as
   it flies left), 16 × 16 cells, centred. Shading follows the screen (lit from the top left)
   so it reads as spinning rather than as a rotating picture.
   → assets/sprites/suitcase-fly.png

All three share assets/sprites/vice.json.
Usage: python3 tools/sprites/vice.py
"""
import json
import math
import sys
from pathlib import Path
from PIL import Image, ImageFilter, ImageChops

sys.path.insert(0, str(Path(__file__).resolve().parent))
from props import Canvas, RAMP, rgb, mix  # noqa: E402
import people  # noqa: E402,F401  (registers the shared people ramps: boot, gold …)
from ninjas import pose as ninja_pose  # noqa: E402

R = lambda *c: [rgb(x) for x in c]
RAMP.update({
    'slack':   R('#383c50', '#767c94', '#9ca2b8', '#c2c6d6', '#dcdee8', '#f4f5fa'),
    'suit':    R('#3c4258', '#8e94ac', '#bcc0d0', '#e2e4ee', '#f4f5fa', '#ffffff'),
    'tan':     R('#4a2614', '#8a4e30', '#bc7a52', '#dc9c70', '#f0bc90', '#ffdcb8'),
    'teeP':    R('#5a1838', '#b0447a', '#e07aa8', '#ff9cc6', '#ffc4de', '#ffe8f2'),
    'teeT':    R('#0a3a3a', '#1c7a76', '#36aaa2', '#5cd2c4', '#9ceee0', '#dcfff8'),
    'loafer':  R('#2a1608', '#5a3418', '#8a5428', '#b0743a', '#d09858', '#f0c088'),
    'hairD':   R('#06060a', '#121218', '#1e1e28', '#2c2c3a', '#40405a', '#5c5c80'),
    'hairB':   R('#4a3008', '#8a6414', '#c09428', '#e8bc48', '#fcd878', '#fff2c0'),
    'shade':   R('#040408', '#0c0c14', '#181824', '#242438', '#3a3a5a', '#ffffff'),
    'case':    R('#063440', '#0a5e70', '#1098aa', '#2cd2e4', '#7cf0ff', '#e4ffff'),
    'scdark':  R('#050408', '#0e0b16', '#191424', '#241d34', '#342a4a', '#4c406a'),
    'tire':    R('#020204', '#08080c', '#121218', '#1c1c24', '#2a2a36', '#40404e'),
    'neonP':   R('#4a0030', '#a0105e', '#e02a8a', '#ff4fb0', '#ff9ad6', '#ffe4f4'),
    'neonC':   R('#003a44', '#007a8a', '#10c0d0', '#2bf0ff', '#9af8ff', '#ffffff'),
})


class C(Canvas):
    def dot(self, x, y, mat, tone, w=1):
        for dx in range(w):
            for dy in range(w):
                self.set(round(x) + dx - w // 2, round(y) + dy - w // 2, mat, tone)

    def seg(self, a, b, mat, tone, w=2):
        n = max(1, round(max(abs(b[0] - a[0]), abs(b[1] - a[1]))))
        for i in range(n + 1):
            x = a[0] + (b[0] - a[0]) * i / n
            y = a[1] + (b[1] - a[1]) * i / n
            for dx in range(w):
                for dy in range(w):
                    self.set(round(x) - w // 2 + dx, round(y) - w // 2 + dy, mat, tone)


# ----------------------------------------------------------------------------- the suitcase
CASE_L, CASE_H = 11, 7          # hard shell, long side horizontal when carried


def case_pixels(angle):
    """{(dx, dy): (part, u, v)} for the case rotated by `angle` (radians, counter-clockwise on
    screen), centred on (0, 0). part: 'shell' | 'handle'; u, v = local coords (v up = handle side)."""
    out = {}
    ca, sa = math.cos(angle), math.sin(angle)
    hl, hh = CASE_L / 2, CASE_H / 2
    for dy in range(-9, 10):
        for dx in range(-9, 10):
            # screen → local (screen y down; rotate back by +angle)
            x, y = dx + 0.5 - 0.5, dy + 0.5 - 0.5
            u = x * ca - y * sa
            v = -(x * sa + y * ca)          # v points up
            if abs(u) <= hl and abs(v) <= hh:
                if abs(u) > hl - 1.2 and abs(v) > hh - 1.2:     # rounded corners
                    continue
                out[(dx, dy)] = ('shell', u, v)
            elif hh < v <= hh + 2.2 and abs(u) <= 2.6:          # handle arch on top
                if not (v <= hh + 1.2 and abs(u) <= 1.4):       # hole under the grip
                    out[(dx, dy)] = ('handle', u, v)
    return out


def draw_case(cv, cx, cy, angle):
    """Cyan hard-shell case on canvas cv, centre (cx, cy). Light from the top left in screen space."""
    px = case_pixels(angle)
    ix, iy = round(cx), round(cy)
    for (dx, dy), (part, u, v) in px.items():
        x, y = ix + dx, iy + dy
        if part == 'handle':
            cv.set(x, y, 'case', 1)
            continue
        tone = 3
        if abs(v) < 0.6:                                    # the seam round the middle
            tone = 1
        elif abs(abs(v) - 2.4) < 0.5 and abs(u) < CASE_L / 2 - 1.5:   # hard-shell ridges
            tone = 4
        up = (dx, dy - 1) not in px or px[(dx, dy - 1)][0] != 'shell'
        left = (dx - 1, dy) not in px or px[(dx - 1, dy)][0] != 'shell'
        down = (dx, dy + 1) not in px or px[(dx, dy + 1)][0] != 'shell'
        right = (dx + 1, dy) not in px or px[(dx + 1, dy)][0] != 'shell'
        if up or left:
            tone = 5 if (up and left) else 4 if tone != 1 else 2
        elif down or right:
            tone = 2 if tone != 1 else 1
        cv.set(x, y, 'case', tone)
    # latches: two steel dots on the seam, a third of the way in from each end
    for su in (-CASE_L / 4, CASE_L / 4):
        x = su * math.cos(angle)
        y = -su * math.sin(angle)
        cv.set(ix + round(x), iy + round(y), 'suit', 4)


# ----------------------------------------------------------------------------- the figure
def figure(cv, CX, GY, S, P):
    """A white-suited man on canvas cv, feet on row GY, body centred on CX. Returns the hand
    positions (front, back)."""
    X = lambda dx: CX + dx
    Y = lambda y: GY - 30 + y
    oy = P['bob'] + P['squat']
    lx = P['lean']
    hipY = Y(21 + P['squat'])
    sh = Y(13) + oy
    tw0, tw1 = -5, 3

    def leg(pts, back):
        knee, foot = pts
        hip = (X(1 if back else -1) + lx * 0.3, hipY + 1)
        k = (X(knee[0]), Y(knee[1] + P['squat'] * 0.4))
        f = (X(foot[0]), min(GY, Y(foot[1])))
        fx, fy = round(f[0]), round(f[1])
        t = 2 if back else 3
        cv.seg(hip, k, 'slack', t, 3)
        cv.seg(k, (fx, fy - 2), 'slack', t - (1 if back else 0), 2)
        cv.set(fx - 1, fy - 2, 'slack', t - 1)                 # trouser crease shadow at the hem
        # loafer, no socks: a sliver of tanned ankle
        cv.rect(fx - 2, fy, fx + 1, fy, 'loafer', 2 if back else 3)
        cv.rect(fx - 2, fy - 1, fx - 1, fy - 1, 'loafer', 2 if back else 4)
        cv.rect(fx, fy - 1, fx + 1, fy - 1, 'tan', 2 if back else 3)
        cv.set(fx - 2, fy, 'loafer', 1 if back else 5)

    def arm(pts, back):
        el, hand = pts
        sx = X(tw0 + 2 if not back else tw1) + lx
        a = (sx, sh + 2)
        e = (X(el[0]) + lx, Y(el[1]) + oy)
        h = (X(hand[0]) + lx, Y(hand[1]) + oy)
        cv.seg(a, e, 'suit', 2 if back else 4, 2)
        cuff = (e[0] + (h[0] - e[0]) * 0.7, e[1] + (h[1] - e[1]) * 0.7)
        cv.seg(e, cuff, 'suit', 1 if back else 3, 2)          # sleeve pushed up to here
        cv.seg(cuff, h, 'tan', 2 if back else 3, 2)           # bare forearm
        cv.dot(h[0], h[1], 'tan', 2 if back else 4, 2)
        return h

    def torso():
        x0, x1 = X(tw0) + lx, X(tw1) + lx
        y0, y1 = round(sh), round(hipY)
        hem = y1 + 2
        flap = P.get('flap', 0)
        cv.rect(x0, y0, x1, hem, 'suit', 3)
        cv.vline(x0, y0, hem, 'suit', 4); cv.vline(x1, y0, hem, 'suit', 2)
        cv.hline(x0, x1, y0, 'suit', 4)
        cv.set(x0, y0, 'suit', 5); cv.set(x1, y0, 'suit', 4)            # shoulder pads
        tee = S['tee']
        cv.rect(x0 + 1, y0, x0 + 2, y0 + 3, tee, 3)                     # open front, pastel tee
        cv.set(x0 + 1, y0 + 4, tee, 2); cv.set(x0 + 1, y0, tee, 4)
        cv.set(x0 + 2, y0 + 1, 'gold', 4)                               # gold chain
        for i in range(5):                                              # lapel
            cv.set(x0 + 3 - (i // 3), y0 + i, 'suit', 2 if i < 3 else 1)
        cv.set(x0 + 2, y1 - 1, 'suit', 1)                               # one button
        cv.hline(x1 - 3, x1 - 1, y1, 'suit', 2)                         # pocket flap
        cv.hline(x0, x1, hem, 'suit', 2)
        cv.hline(x0 + 1, x1 - 1, hem + 1, 'slack', 1)                  # shadow under the hem
        if flap:                                                        # jacket tail flutters back
            cv.set(x1 + 1, hem - 1, 'suit', 2); cv.set(x1 + 1, hem, 'suit', 1)
            if flap > 1:
                cv.set(x1 + 2, hem, 'suit', 1)

    hb = arm(P['armB'], True)
    if S.get('backprop'):
        S['backprop'](cv, hb, P)
    leg(P['legB'], True)
    torso()
    leg(P['legF'], False)
    S['head'](cv, X(-1) + lx, sh, P)
    hf = arm(P['armF'], False)
    return hf, hb


def face(cv, x0, x1, y0, y1):
    cv.rect(x0, y0, x1, y1, 'tan', 3)
    cv.vline(x1, y0, y1, 'tan', 2)
    cv.set(x0, y1, 'tan', 2)


def aviators(cv, x0, y, lens, glint):
    cv.hline(x0, x0 + 4, y, lens, 1)
    cv.hline(x0, x0 + 1, y + 1, lens, 0); cv.hline(x0 + 3, x0 + 4, y + 1, lens, 0)
    cv.set(x0 + 1, y, glint[0], glint[1])
    cv.set(x0 + 4, y, glint[0], max(glint[1] - 1, 2))
    cv.hline(x0 + 5, x0 + 7, y, 'gold', 2)                   # temple arm


def head_dark(cv, cx, sh, P):
    """Slicked-back black hair with volume, black aviators, light stubble. A tan forehead row and
    the ear separate the hair from the shades (a solid dark band read as a mask)."""
    x0, x1, y0, y1 = cx - 4, cx + 4, round(sh) - 9, round(sh) - 1
    face(cv, x0, x1, y0 + 1, y1)
    cv.rect(x0 + 1, y0, x1, y0 + 1, 'hairD', 3)                  # slicked back from the hairline
    cv.hline(x0 + 1, x1, y0 - 1, 'hairD', 4)
    cv.set(x0, y0, 'hairD', 4); cv.set(x0, y0 - 1, 'hairD', 4)   # quiff swept up at the front
    cv.set(x0 + 2, y0 - 1, 'hairD', 5); cv.set(x0 + 3, y0, 'hairD', 5)
    cv.rect(x1 - 1, y0 + 2, x1 + 1, y0 + 4, 'hairD', 3)          # back of the head, above the ear
    cv.vline(x1 + 1, y0, y0 + 5, 'hairD', 2)                     # nape
    cv.set(x1 - 2, y0 + 2, 'hairD', 2)
    cv.hline(x0 + 1, x0 + 3, y0 + 3, 'tan', 2)                   # brow shadow over the shades
    # aviators: two dark lenses with a thin gold bridge and arm running back to the ear
    cv.hline(x0, x0 + 1, y0 + 4, 'shade', 1); cv.hline(x0 + 3, x0 + 4, y0 + 4, 'shade', 1)
    cv.set(x0, y0 + 5, 'shade', 0); cv.set(x0 + 3, y0 + 5, 'shade', 0); cv.set(x0 + 4, y0 + 5, 'shade', 0)
    cv.set(x0 + 2, y0 + 4, 'gold', 3)
    cv.set(x0 + 1, y0 + 4, 'teeP', 4); cv.set(x0 + 4, y0 + 4, 'teeP', 3)   # pink glint
    cv.hline(x0 + 5, x1 - 3, y0 + 4, 'gold', 2)
    cv.set(x1 - 2, y0 + 5, 'tan', 4); cv.set(x1 - 2, y0 + 6, 'tan', 2)     # ear
    cv.hline(x0 + 1, x0 + 3, y1, 'tan', 2)                       # light stubble on the jaw
    cv.set(x0, y1 - 2, 'tan', 1)                                 # smirk


def head_blond(cv, cx, sh, P):
    """Blond swept-back mullet, teal mirror shades."""
    x0, x1, y0, y1 = cx - 4, cx + 4, round(sh) - 9, round(sh) - 1
    face(cv, x0, x1, y0 + 1, y1)
    cv.rect(x0, y0, x1, y0 + 1, 'hairB', 3)
    cv.rect(x1 - 3, y0 + 2, x1, y0 + 3, 'hairB', 3)
    cv.hline(x0 + 1, x1 - 1, y0 - 1, 'hairB', 4)
    cv.set(x0 + 2, y0 - 1, 'hairB', 5); cv.set(x0 + 1, y0, 'hairB', 5)
    cv.rect(x1 - 1, y0 + 2, x1 + 1, y1 + 1, 'hairB', 3)          # mullet down over the collar
    cv.vline(x1 + 1, y0 + 1, y1 + 1, 'hairB', 2)
    fl = P.get('flap', 0)
    if fl:                                                      # flutters in the wind
        cv.set(x1 + 2, y1 - 1 + (fl % 2), 'hairB', 3)
        cv.set(x1 + 2, y1 + (fl % 2), 'hairB', 2)
    cv.set(x0, y0 + 3, 'hairB', 3)
    aviators(cv, x0, y0 + 4, 'teeT', ('neonC', 5))
    cv.set(x0 + 2, y0 + 4, 'teeT', 3)
    cv.set(x0, y1 - 1, 'tan', 1)                                 # grin
    cv.hline(x0 + 1, x0 + 2, y1 - 1, 'suit', 5)
    cv.set(x1 - 3, y0 + 5, 'tan', 4)


# ----------------------------------------------------------------------------- poses
def walk_legs(step):
    a = 2 * math.pi * step / 4

    def leg(ph):
        fx = -4 * math.cos(ph)
        fl = max(0.0, 1.8 * math.sin(ph))
        return ((fx * 0.4 - 0.5, 26 - fl * 0.5), (fx, 30 - fl))
    return leg(a), leg(a + math.pi)


def thrower_pose(col):
    P = ninja_pose('idle0')
    P.update(lean=0, bob=0, squat=0)
    P['case'] = None
    if col in ('idle0', 'idle1'):
        b = 1 if col == 'idle1' else 0
        P.update(bob=b, legF=((-3, 26), (-4, 30)), legB=((3, 26), (3, 30)),
                 armF=((-3, 17 + b), (-3, 20 + b)), armB=((4, 17 + b), (5, 20 + b)))
        P['case'] = ('hang', 0.0)
    elif col.startswith('walk'):
        empty = col.startswith('walkE')
        step = int(col[-1])
        lf, lb = walk_legs(step)
        sw = 3 * math.cos(2 * math.pi * step / 4)
        P.update(bob=0 if step % 2 else 1, legF=lf, legB=lb,
                 armB=((3 - sw * 0.5, 18), (3 - sw, 21)))
        if empty:
            P.update(armF=((-3 + sw * 0.5, 18), (-4 + sw, 21)))
        else:
            # the left (near) hand carries the case and swings it back and forth with the stride
            cs = math.cos(2 * math.pi * step / 4)
            hx = -2 + 4 * cs
            P.update(armF=((-2 + 2 * cs, 18), (hx, 20)))
            P['case'] = ('hang', -0.18 * cs)            # the case trails the swing a little
    elif col == 'throw0':        # wind-up: case swung up behind the head
        P.update(lean=1, legF=((-4, 26), (-6, 30)), legB=((3, 26), (4, 30)),
                 armF=((2, 12), (5, 9)), armB=((-4, 17), (-7, 18)))
        P['case'] = ('held', (5, 0), math.radians(100))
    elif col == 'throw1':        # release: arm whips forward over the top
        P.update(lean=-2, legF=((-6, 26), (-8, 30)), legB=((3, 26), (5, 30)),
                 armF=((-6, 12), (-10, 10)), armB=((3, 17), (6, 19)))
        P['case'] = ('held', (-6, -2), math.radians(-35))
    elif col == 'throw2':        # follow-through, empty hand
        P.update(lean=-2, legF=((-6, 26), (-8, 30)), legB=((3, 26), (5, 30)),
                 armF=((-7, 17), (-10, 21)), armB=((3, 17), (6, 19)))
    return P


THROWER = dict(tee='teeP', head=head_dark)
SCOOTER = dict(tee='teeT', head=head_blond)

T_COLS = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'throw0', 'throw1', 'throw2',
          'walkE0', 'walkE1', 'walkE2', 'walkE3']
T_ANIMS = {'idle': [0, 1], 'walk': [2, 3, 4, 5], 'throw': [6, 7, 8], 'walkEmpty': [9, 10, 11, 12]}
T_FPS = {'idle': 3, 'walk': 7, 'throw': 8, 'walkEmpty': 7}
T_W, T_H = 40, 32


def thrower_frame(col):
    cv = C(T_W, T_H)
    P = thrower_pose(col)
    GY = T_H - 2
    c = P['case']
    S = dict(THROWER)
    hf, hb = figure(cv, T_W // 2, GY, S, P)
    rel = None
    if c and c[0] == 'hang':           # hanging by the handle from the left (near) hand, in front
        a = c[1]
        d = 2 + CASE_H / 2             # handle top → case centre
        draw_case(cv, hf[0] - math.sin(a) * d, hf[1] + math.cos(a) * d, a)
        cv.dot(hf[0], hf[1], 'tan', 4, 2)
    elif c and c[0] == 'held':
        cx, cy = hf[0] + c[1][0], hf[1] + c[1][1]
        draw_case(cv, cx, cy, c[2])
        cv.dot(hf[0], hf[1], 'tan', 4, 2)
        rel = (round(cx) - T_W // 2, GY - round(cy))
    cv.outline()
    cv.soften()
    return cv.image(), rel


# ----------------------------------------------------------------------------- the scooter
S_W, S_H = 112, 40       # wide so the headlight cone fits in front
S_CX = S_W // 2
WF, WB = S_CX - 10, S_CX + 10         # wheel centres x
WR = 3
S_GY = S_H - 2
WY = S_GY - WR                        # wheel centre y
DECK = S_GY - 4                       # deck top row


def wheel(cv, cx, cy, f, neon):
    for dy in range(-WR, WR + 1):
        for dx in range(-WR, WR + 1):
            d = math.hypot(dx, dy)
            if d <= WR + 0.3:
                tone = 3 if d > WR - 0.7 else 1
                if d > WR - 0.7 and (dy < 0 and dx <= 0):
                    tone = 4
                cv.set(cx + dx, cy + dy, 'tire', tone)
    # pink neon hub with two spokes that turn (counter-clockwise: it rolls left)
    a = -f * math.pi / 4
    for r in (1, 2):
        for k in (0, math.pi):
            x = round(math.cos(a + k) * r); y = round(math.sin(a + k) * r)
            cv.set(cx + x, cy + y, 'neonP', 3)
            neon.add((cx + x, cy + y))
    cv.set(cx, cy, 'neonP', 5); neon.add((cx, cy))


def scooter_frame(f):
    cv = C(S_W, S_H)
    neon = set()
    bob = (0, 1, 0, 0)[f]
    # rear wheel + fender
    wheel(cv, WB, WY, f, neon)
    for dx in range(-WR, WR + 2):
        y = WY - WR - 1 + (1 if abs(dx) >= WR else 0)
        cv.set(WB + dx, y, 'scdark', 3 if dx < 0 else 2)
    cv.set(WB + WR + 1, WY - WR + 1, 'neonP', 3); neon.add((WB + WR + 1, WY - WR + 1))   # tail light
    # deck: black, pink neon strip along its side
    cv.rect(WF + 1, DECK, WB - 1, DECK + 1, 'scdark', 2)
    cv.hline(WF + 2, WB - 2, DECK, 'scdark', 4)
    cv.hline(WF + 3, WB - 3, DECK + 1, 'neonP', 4)
    for x in range(WF + 3, WB - 2):
        neon.add((x, DECK + 1))
    # rider (standing on the deck, leaning into the wind)
    P = ninja_pose('idle0')
    P.update(bob=bob, squat=1, lean=-1, flap=1 + (f % 2) if f != 2 else 0,
             legF=((-6, 26), (-5, 30)), legB=((2, 26), (4, 30)),
             armF=((-7, 17), (-12, 16)), armB=((-4, 18), (-10, 17)))
    hf, hb = figure(cv, S_CX + 3, DECK - 1, SCOOTER, P)
    # stem: from the front axle up and slightly back to the bar, a neon tube
    top = (WF + 2, DECK - 20 + 2)
    cv.seg((WF, WY), top, 'scdark', 3, 2)
    cv.seg((WF, WY - 2), (top[0], top[1] + 1), 'neonP', 4, 1)
    for i in range(20):
        t = i / 19
        neon.add((round(WF + (top[0] - WF) * t), round(WY - 2 + (top[1] + 1 - WY + 2) * t)))
    cv.set(top[0] - 1, top[1] + 4 + (f % 2) * 0, 'neonC', 5)        # headlight on the stem
    cv.set(top[0] - 1, top[1] + 5, 'neonC', 3)
    # handlebar seen end-on, grip under the hand
    cv.rect(top[0] - 1, top[1] - 1, top[0] + 1, top[1], 'scdark', 4)
    cv.set(top[0] - 1, top[1] - 1, 'neonP', 5); neon.add((top[0] - 1, top[1] - 1))
    wheel(cv, WF, WY, f, neon)
    cv.dot(hf[0], hf[1], 'tan', 4, 2)                               # hand on the grip
    cv.outline()
    cv.soften()
    im = cv.image()
    head = (top[0] - 1, top[1] + 4)
    return im, light(im, neon, head, f)


CONE_TILT = math.radians(24)     # below horizontal
CONE_HALF = math.radians(15)
CONE_LEN = 46
LPAD = 16                         # light sheet padding (as the neon props)


def light(im, neon, headlight, f):
    """Separate glow sheet: pink around the neon tubes, a pink pool under the deck, a cyan
    headlight cone. Smooth gradients (Gaussian blur), no dither. Padded by LPAD on every side so
    the falloff is never cut: the light cell is (S_W + 2·LPAD) × (S_H + 2·LPAD), drawn at
    (x − LPAD, y − LPAD)."""
    W, H = im.size[0] + 2 * LPAD, im.size[1] + 2 * LPAD
    neon = {(x + LPAD, y + LPAD) for (x, y) in neon}
    headlight = (headlight[0] + LPAD, headlight[1] + LPAD)
    S_CX, S_GY = globals()['S_CX'] + LPAD, globals()['S_GY'] + LPAD
    pink = (255, 79, 176)
    lay = Image.new('L', (W, H), 0)
    for (x, y) in neon:
        if 0 <= x < W and 0 <= y < H:
            lay.putpixel((x, y), 255)
    g1 = lay.filter(ImageFilter.GaussianBlur(2.2)).point(lambda v: min(255, int(v * 3.2)))
    pool = Image.new('L', (W, H), 0)
    pc = pool.load()
    flick = (1.0, 0.92, 1.0, 0.96)[f]
    for y in range(H):
        for x in range(W):
            dx = (x - S_CX) / 15.0
            dy = (y - (S_GY + 0.5)) / 3.2
            d = dx * dx + dy * dy
            if d < 1:
                pc[x, y] = int(150 * (1 - d) ** 1.5 * flick)
    pool = pool.filter(ImageFilter.GaussianBlur(1.2))
    a_pink = ImageChops.lighter(g1, pool).point(lambda v: int(v * 0.8))
    cyan = Image.new('L', (W, H), 0)
    hx, hy = headlight
    cp = cyan.load()
    for y in range(H):
        for x in range(W):
            d = math.hypot(x - hx, (y - hy) * 1.3)
            v = max(0.0, 1 - d / 7.0) ** 2 * 200 if x <= hx + 1 else 0.0
            # light cone forward (left), tilted down onto the road, fading with distance
            ux, uy = hx - x, y - hy                     # along = forward, positive down
            if ux > 0:
                ang = math.atan2(uy, ux) - CONE_TILT
                dist = math.hypot(ux, uy)
                edge = max(0.0, 1 - abs(ang) / CONE_HALF)
                fall = max(0.0, 1 - dist / CONE_LEN)
                v = max(v, 200 * edge ** 0.6 * fall ** 1.3 * min(1.0, dist / 3))
            # bright spot where the cone meets the ground
            gx = hx - (S_GY - hy) / math.tan(CONE_TILT)
            gd = ((x - gx) / 14.0) ** 2 + ((y - S_GY) / 2.5) ** 2
            if gd < 1:
                v = max(v, 110 * (1 - gd))
            cp[x, y] = int(min(255, v))
    cyan = cyan.filter(ImageFilter.GaussianBlur(1.4))
    out = Image.new('RGBA', (W, H), pink + (0,))
    out.putalpha(a_pink)
    cl = Image.new('RGBA', (W, H), (154, 248, 255, 0))
    cl.putalpha(cyan)
    out.alpha_composite(cl)
    return out


# ----------------------------------------------------------------------------- flying case
F_CELL = 16


def fly_frame(i):
    cv = C(F_CELL, F_CELL)
    draw_case(cv, F_CELL // 2, F_CELL // 2, i * math.pi / 4)
    cv.outline()
    cv.soften()
    return cv.image()


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[2] / 'assets' / 'sprites'
    # thrower
    sheet = Image.new('RGBA', (T_W * len(T_COLS), T_H), (0, 0, 0, 0))
    release = None
    walks = []
    for c, col in enumerate(T_COLS):
        im, rel = thrower_frame(col)
        sheet.alpha_composite(im, (c * T_W, 0))
        if col == 'throw1':
            release = rel
        if col.startswith('walk') and not col.startswith('walkE'):
            walks.append(im)
    sheet.save(root / 'vice-thrower.png')
    tops = min(im.getbbox()[1] for im in walks)
    # scooter
    ssheet = Image.new('RGBA', (S_W * 4, S_H), (0, 0, 0, 0))
    LW, LH = S_W + 2 * LPAD, S_H + 2 * LPAD
    lsheet = Image.new('RGBA', (LW * 4, LH), (0, 0, 0, 0))
    boxes = []
    for f in range(4):
        im, li = scooter_frame(f)
        ssheet.alpha_composite(im, (f * S_W, 0))
        lsheet.alpha_composite(li, (f * LW, 0))
        a = li.getchannel('A')
        assert max(a.crop((0, 0, LW, 1)).getextrema()[1], a.crop((0, LH - 1, LW, LH)).getextrema()[1],
                   a.crop((0, 0, 1, LH)).getextrema()[1], a.crop((LW - 1, 0, LW, LH)).getextrema()[1]) == 0, 'light cut off'
        boxes.append(im.getbbox())
    ssheet.save(root / 'vice-scooter.png')
    lsheet.save(root / 'vice-scooter-light.png')
    # flying case
    fsheet = Image.new('RGBA', (F_CELL * 8, F_CELL), (0, 0, 0, 0))
    fb = []
    for i in range(8):
        im = fly_frame(i)
        fsheet.alpha_composite(im, (i * F_CELL, 0))
        fb.append(im.getbbox())
    fsheet.save(root / 'suitcase-fly.png')
    sx0 = min(b[0] for b in boxes); sx1 = max(b[2] for b in boxes); sy0 = min(b[1] for b in boxes)
    meta = {
        'vice_thrower': {'file': 'vice-thrower.png', 'cell': [T_W, T_H], 'anims': T_ANIMS, 'fps': T_FPS,
                         'w': 18, 'h': T_H - tops, 'release': list(release), 'releaseCol': 7},
        'vice_scooter': {'file': 'vice-scooter.png', 'light': 'vice-scooter-light.png', 'cell': [S_W, S_H],
                         'lightCell': [LW, LH], 'lightPad': LPAD,
                         'anims': {'ride': [0, 1, 2, 3]}, 'fps': {'ride': 12},
                         'w': sx1 - sx0, 'h': S_H - sy0},
        'suitcase_fly': {'file': 'suitcase-fly.png', 'cell': [F_CELL, F_CELL], 'frames': 8, 'fps': 16,
                         'w': 11, 'h': 11},
    }
    (root / 'vice.json').write_text(json.dumps(meta, indent=1) + '\n')
    print('wrote vice sheets', json.dumps(meta))
