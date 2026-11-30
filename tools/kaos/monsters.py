#!/usr/bin/env python3
"""Kaos level (Rampage homage): three giant monsters that climb and smash the background landmarks.

Our own designs, inspired by the arcade game but not copies of its characters:
  kaiju  a teal-green dinosaur kaiju with orange back spikes and a cream belly
  ape    a chimpanzee: dark brown fur, pale face mask, big ears, very long arms
  wolf   a grey wolf standing upright, pale muzzle and chest, bushy tail

Drawn 1:1 on the pixel grid. Bodies are built from shaded capsules and ellipses rasterised directly at game
resolution (no scaling, no smoothing), lit from the top left in 3 tones, with dark internal contours where a near
limb crosses the body, hand-placed faces, and a tinted outer outline.

Cells are 48 × 48, one monster per row, feet on the bottom row, body centred near x = 24, FACING LEFT
(the building they climb or punch is on their left; mirror for the other side).
Columns (see kaos-monsters.json "anims"):
  0 idle0  1 idle1  2–5 walk0–3  6 climb0  7 climb1  8 cpunch0 (wind-up on the wall)  9 cpunch1 (hit: fist at "fist")
  10 punch0  11 punch1 (standing punch)  12 jump  13 roar0  14 roar1  15 fall (hurt / knocked off)

Writes assets/sprites/kaos-monsters.png, kaos-monsters-silhouette.png + kaos-monsters.json
Usage: python3 tools/kaos/monsters.py [--sheet out.png]
"""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from px import Canvas, INK, hexc, mix, dark, light, contact  # noqa: E402
from PIL import Image  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'sprites'
CW = CH = 48
COLS = ['idle0', 'idle1', 'walk0', 'walk1', 'walk2', 'walk3', 'climb0', 'climb1', 'cpunch0', 'cpunch1',
        'punch0', 'punch1', 'jump', 'roar0', 'roar1', 'fall']
LX, LY, LZ = -0.55, -0.65, 0.52


# ------------------------------------------------------------------ rasteriser
class Body:
    """Painter's-order part compositor with per-part shading and internal contour lines."""

    def __init__(self):
        self.c = Canvas(CW, CH)
        self.owner = [[-1] * CW for _ in range(CH)]
        self.n = 0

    def _put(self, pix, tones, contour=True, clip=None):
        """pix: {(x, y): intensity}; tones: [light, mid, dark] (+ optional line colour)."""
        pid = self.n
        self.n += 1
        line = tones[3] if len(tones) > 3 else dark(tones[2], .45)
        for (x, y), I in pix.items():
            if not (0 <= x < CW and 0 <= y < CH):
                continue
            if clip is not None and self.owner[y][x] not in clip:
                continue
            col = tones[0] if I > .5 else (tones[1] if I > -.05 else tones[2])
            self.c.p[x, y] = col
            self.owner[y][x] = pid
        if contour:
            for (x, y) in pix:
                if not (0 <= x < CW and 0 <= y < CH) or self.owner[y][x] != pid:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if (nx, ny) not in pix and 0 <= nx < CW and 0 <= ny < CH and self.c.solid(nx, ny):
                        self.c.p[x, y] = line
                        break
        return pid

    @staticmethod
    def shade(nx, ny):
        l = nx * nx + ny * ny
        nz = math.sqrt(max(0.0, 1 - l))
        return nx * LX + ny * LY + nz * LZ

    def capsule(self, p0, p1, r0, r1, tones, contour=True, fur=0.0, clip=None):
        (x0, y0), (x1, y1) = p0, p1
        dx, dy = x1 - x0, y1 - y0
        L2 = dx * dx + dy * dy or 1e-6
        R = max(r0, r1) + 2
        pix = {}
        for y in range(int(min(y0, y1) - R), int(max(y0, y1) + R) + 1):
            for x in range(int(min(x0, x1) - R), int(max(x0, x1) + R) + 1):
                qx, qy = x + .5, y + .5
                t = max(0, min(1, ((qx - x0) * dx + (qy - y0) * dy) / L2))
                px_, py_ = x0 + t * dx, y0 + t * dy
                r = r0 + (r1 - r0) * t
                if fur:
                    r *= 1 + fur * (((x * 73856093) ^ (y * 19349663)) % 7 - 3) / 3
                d = math.hypot(qx - px_, qy - py_)
                if d <= r:
                    pix[(x, y)] = self.shade((qx - px_) / r, (qy - py_) / r)
        return self._put(pix, tones, contour, clip)

    def ellipse(self, c, rx, ry, tones, contour=True, fur=0.0, clip=None):
        cx, cy = c
        pix = {}
        for y in range(int(cy - ry - 2), int(cy + ry + 2) + 1):
            for x in range(int(cx - rx - 2), int(cx + rx + 2) + 1):
                nx, ny = (x + .5 - cx) / rx, (y + .5 - cy) / ry
                lim = 1.0
                if fur:
                    lim *= 1 + fur * (((x * 73856093) ^ (y * 19349663)) % 7 - 3) / 3
                if nx * nx + ny * ny <= lim * lim:
                    pix[(x, y)] = self.shade(nx, ny)
        return self._put(pix, tones, contour, clip)

    def poly(self, pts, tones, contour=True):
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        pix = {}
        for y in range(int(min(ys)) - 1, int(max(ys)) + 2):
            for x in range(int(min(xs)) - 1, int(max(xs)) + 2):
                qx, qy = x + .5, y + .5
                inside = False
                j = len(pts) - 1
                for i in range(len(pts)):
                    xi, yi = pts[i]
                    xj, yj = pts[j]
                    if (yi > qy) != (yj > qy) and qx < (xj - xi) * (qy - yi) / (yj - yi) + xi:
                        inside = not inside
                    j = i
                if inside:
                    pix[(x, y)] = 0.6 if qx - xs[0] < 0 else 0.0
        return self._put(pix, tones, contour)

    def px(self, x, y, col):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < CW and 0 <= y < CH:
            self.c.p[x, y] = col

    def finish(self):
        self.c.outline_outside(lambda n: mix(n, INK, .7))
        return self.c.im


# ------------------------------------------------------------------ poses (facing left, ground y = 47)
def A(*v):
    return tuple(v)


BASE = dict(hip=A(25, 31), chest=A(23, 20), head=A(19, 12),
            En=A(18, 27), Hn=A(17, 33), Ef=A(28, 26), Hf=A(27, 32),
            Kn=A(22, 39), Fn=A(20, 46), Kf=A(28, 39), Ff=A(29, 46), mouth=0, tail='down')


def pose(name):
    p = dict(BASE)
    s = lambda **kw: p.update({k: A(*v) if isinstance(v, tuple) else v for k, v in kw.items()})
    if name == 'idle1':
        s(chest=(23, 21), head=(19, 13), En=(18, 28), Hn=(17, 34), Ef=(28, 27), Hf=(27, 33))
    elif name == 'walk0':
        s(Kn=(19, 39), Fn=(16, 46), Kf=(29, 39), Ff=(32, 46), En=(23, 27), Hn=(25, 32), Ef=(24, 26), Hf=(20, 31))
    elif name == 'walk1':
        s(hip=(25, 30), chest=(23, 19), head=(19, 11), Kn=(23, 38), Fn=(23, 46), Kf=(26, 37), Ff=(29, 43),
          En=(20, 26), Hn=(19, 32), Ef=(28, 25), Hf=(27, 31))
    elif name == 'walk2':
        s(Kn=(27, 39), Fn=(31, 46), Kf=(21, 39), Ff=(17, 46), En=(18, 26), Hn=(14, 30), Ef=(29, 27), Hf=(31, 31))
    elif name == 'walk3':
        s(hip=(25, 30), chest=(23, 19), head=(19, 11), Kn=(26, 37), Fn=(29, 43), Kf=(23, 38), Ff=(23, 46),
          En=(20, 26), Hn=(19, 32), Ef=(28, 25), Hf=(27, 31))
    elif name in ('climb0', 'climb1', 'cpunch0', 'cpunch1'):
        s(hip=(22, 30), chest=(20, 19), head=(16, 12), tail='hang')
        hi, lo = ((14, 13), (12, 6)), ((17, 23), (13, 21))
        if name == 'climb0':
            s(En=hi[0], Hn=hi[1], Ef=lo[0], Hf=lo[1], Kn=(17, 37), Fn=(13, 41), Kf=(25, 39), Ff=(18, 45))
        elif name == 'climb1':
            s(hip=(22, 28), chest=(20, 17), head=(16, 10),
              En=(16, 22), Hn=(13, 19), Ef=(17, 10), Hf=(14, 4), Kn=(18, 39), Fn=(14, 45), Kf=(24, 35), Ff=(18, 39))
        elif name == 'cpunch0':
            s(En=(24, 26), Hn=(27, 20), Ef=(17, 12), Hf=(14, 6), Kn=(17, 37), Fn=(13, 41), Kf=(25, 39), Ff=(18, 45))
        else:
            s(chest=(19, 19), head=(15, 12), En=(13, 20), Hn=(6, 19), Ef=(17, 12), Hf=(14, 6),
              Kn=(17, 37), Fn=(13, 41), Kf=(25, 39), Ff=(18, 45), mouth=1)
    elif name == 'punch0':
        s(chest=(24, 20), head=(20, 12), En=(26, 26), Hn=(30, 21), Ef=(22, 24), Hf=(18, 21),
          Kn=(20, 39), Fn=(16, 46), Kf=(29, 39), Ff=(31, 46))
    elif name == 'punch1':
        s(hip=(24, 31), chest=(20, 20), head=(16, 13), En=(14, 21), Hn=(7, 20), Ef=(26, 26), Hf=(27, 31),
          Kn=(19, 39), Fn=(15, 46), Kf=(29, 39), Ff=(32, 46), mouth=1)
    elif name == 'jump':
        s(hip=(24, 30), chest=(22, 19), head=(18, 11), En=(17, 13), Hn=(14, 7), Ef=(28, 13), Hf=(28, 7),
          Kn=(19, 35), Fn=(21, 42), Kf=(27, 36), Ff=(29, 43), tail='hang')
    elif name == 'roar0':
        s(chest=(24, 19), head=(20, 10), En=(16, 17), Hn=(12, 11), Ef=(31, 16), Hf=(34, 10),
          Kn=(20, 39), Fn=(17, 46), Kf=(29, 39), Ff=(31, 46), mouth=2)
    elif name == 'roar1':
        s(chest=(24, 18), head=(20, 9), En=(16, 15), Hn=(13, 8), Ef=(31, 14), Hf=(33, 7),
          Kn=(20, 39), Fn=(17, 46), Kf=(29, 39), Ff=(31, 46), mouth=2)
    elif name == 'fall':
        s(hip=(25, 32), chest=(28, 22), head=(32, 15), En=(23, 15), Hn=(19, 9), Ef=(33, 20), Hf=(37, 15),
          Kn=(20, 38), Fn=(14, 41), Kf=(26, 40), Ff=(24, 46), mouth=1, tail='hang')
    return p


# ------------------------------------------------------------------ monsters
def tones(*hx):
    return [hexc(h) for h in hx]


def farify(t):
    return [mix(c, INK, .22) for c in t[:3]] + t[3:]


def unit(dx, dy):
    l = math.hypot(dx, dy) or 1
    return dx / l, dy / l


def limb(b, a, j, e, r1, r2, t, fur=0.0):
    b.capsule(a, j, r1, r2, t, fur=fur)
    b.capsule(j, e, r2, r2 * .9, t, fur=fur, contour=False)


class Monster:
    name = ''
    fur = 0.0
    arm = 1.0           # arm length factor (around the shoulder)

    def scale_arm(self, s, e, h):
        k = self.arm
        e2 = (s[0] + (e[0] - s[0]) * k, s[1] + (e[1] - s[1]) * k)
        h2 = (e2[0] + (h[0] - e[0]) * k, e2[1] + (h[1] - e[1]) * k)
        return e2, h2

    def draw(self, name):
        p = pose(name)
        b = Body()
        hip, chest = p['hip'], p['chest']
        Sn, Sf = (chest[0] - 2, chest[1] + 1), (chest[0] + 3, chest[1])
        Hpn, Hpf = (hip[0] - 1, hip[1] + 1), (hip[0] + 2, hip[1])
        Efa, Hfa = self.scale_arm(Sf, p['Ef'], p['Hf'])
        Ena, Hna = self.scale_arm(Sn, p['En'], p['Hn'])
        fm, fs = farify(self.FUR), farify(self.SKIN)
        # far side
        self.leg(b, Hpf, p['Kf'], p['Ff'], fm, fs, far=True)
        self.arm_(b, Sf, Efa, Hfa, fm, fs, far=True)
        self.tail(b, p, hip)
        self.torso(b, hip, chest, p)
        self.head(b, p['head'], p, chest)
        self.leg(b, Hpn, p['Kn'], p['Fn'], self.FUR, self.SKIN)
        self.arm_(b, Sn, Ena, Hna, self.FUR, self.SKIN)
        img = b.finish()
        return img, Hna

    def tail(self, b, p, hip):
        pass


class Ape(Monster):
    name = 'ape'
    FUR = tones('#82593f', '#5c3c2b', '#3c261d', '#24160f')
    SKIN = tones('#efc49a', '#c9936c', '#93624a', '#4a2a1e')
    fur = .14
    arm = 1.12

    def torso(self, b, hip, chest, p):
        b.capsule(hip, chest, 6.2, 7.2, self.FUR, fur=self.fur)
        # pale chest skin
        b.ellipse((chest[0] - 2.5, chest[1] + 4), 3, 4, self.SKIN, contour=False, clip={b.n - 1})

    def head(self, b, h, p, chest):
        x, y = h
        b.capsule(chest, (x + 1, y + 2), 3.5, 3.5, self.FUR, fur=self.fur, contour=False)     # neck/shoulder hump
        b.ellipse((x + 3.6, y + .2), 2.4, 2.8, self.SKIN)                       # big ear
        b.px(x + 3.6, y + .4, self.SKIN[2])
        b.ellipse((x, y), 5.4, 5.2, self.FUR, fur=self.fur * .5)
        b.ellipse((x - 1.6, y + 1), 4, 4.2, self.SKIN, contour=False, clip={b.n - 1})   # pale face mask
        b.ellipse((x - 4, y + 3), 3.2, 2.5, self.SKIN)                          # muzzle
        # brow ridge + eyes
        for dx in (-5, -4, -3, -2, -1, 0):
            b.px(x + dx, y - 1.8, self.SKIN[2] if dx > -5 else self.SKIN[3])
        for ex in (-4, -1):
            b.px(x + ex, y - .7, hexc('#ffffff'))
            b.px(x + ex + 1, y - .7, INK)
        b.px(x - 6, y + 2, self.SKIN[3]); b.px(x - 5, y + 2, self.SKIN[3])       # nostrils
        m = p['mouth']
        if m == 0:
            for dx in range(-7, -2):
                b.px(x + dx, y + 4, self.SKIN[3])
        else:
            h_ = 2 if m == 1 else 3
            for yy in range(h_):
                for dx in range(-7, -2):
                    b.px(x + dx, y + 4 + yy, hexc('#8a1e22') if 0 < yy < h_ else hexc('#f4f0e2'))

    def leg(self, b, a, k, f, fm, fs, far=False):
        limb(b, a, k, (f[0], f[1] - 1.5), 3.6, 2.8, fm, fur=self.fur)
        b.ellipse((f[0] - 1.2, f[1] - .8), 3.2, 1.6, fs)

    def arm_(self, b, s, e, h, fm, fs, far=False):
        limb(b, s, e, h, 2.9, 2.6, fm, fur=self.fur)
        b.ellipse(h, 2.4, 2.2, fs)


class Kaiju(Monster):
    name = 'kaiju'
    FUR = tones('#74c47a', '#3f9a5a', '#28683e', '#163a24')
    SKIN = tones('#f0e2a2', '#cdb96c', '#94823e', '#4c3e1a')      # belly / claws
    SPK = tones('#ffb04a', '#f06a2a', '#a43a18', '#4a1a0c')
    arm = .82

    def tail(self, b, p, hip):
        if p['tail'] == 'hang':
            pts = [(hip[0] + 3, hip[1] + 2), (hip[0] + 6, hip[1] + 9), (hip[0] + 6, hip[1] + 15)]
        else:
            pts = [(hip[0] + 3, hip[1] + 2), (hip[0] + 11, hip[1] + 9), (hip[0] + 19, hip[1] + 14)]
        pts = [(x, min(y, 46.2)) for x, y in pts]
        b.capsule(pts[0], pts[1], 4.6, 3.2, farify(self.FUR))
        b.capsule(pts[1], pts[2], 3.2, 1.2, farify(self.FUR))
        # spikes on the tail
        for (ax, ay), (bx, by) in ((pts[0], pts[1]), (pts[1], pts[2])):
            ux, uy = unit(bx - ax, by - ay)
            nx, ny = uy, -ux        # left normal = up/back
            if ny > 0:
                nx, ny = -nx, -ny
            for t, hgt in ((.35, 3), (.8, 2.4)):
                cx, cy = ax + (bx - ax) * t, ay + (by - ay) * t
                rr = 3.6 if (ax, ay) == pts[0] else 2.4
                bx0, by0 = cx + nx * (rr - .8), cy + ny * (rr - .8)
                b.poly([(bx0 - ux * 1.6, by0 - uy * 1.6), (bx0 + nx * hgt, by0 + ny * hgt), (bx0 + ux * 1.6, by0 + uy * 1.6)], farify(self.SPK))

    def torso(self, b, hip, chest, p):
        # back spikes first (behind the body)
        ux, uy = unit(chest[0] - hip[0], chest[1] - hip[1])
        nx, ny = -uy, ux          # right normal = the back (facing left)
        if nx < 0:
            nx, ny = -nx, -ny
        for t, hgt in ((.05, 4), (.4, 5), (.75, 5), (1.05, 4)):
            cx, cy = hip[0] + (chest[0] - hip[0]) * t, hip[1] + (chest[1] - hip[1]) * t
            r = 6.5
            bx0, by0 = cx + nx * (r - 1.5), cy + ny * (r - 1.5)
            b.poly([(bx0 + ux * 2, by0 + uy * 2), (bx0 + nx * hgt - ux * .5, by0 + ny * hgt - uy * .5), (bx0 - ux * 2, by0 - uy * 2)], self.SPK)
        tid = b.capsule(hip, chest, 7.2, 6.8, self.FUR)
        b.capsule((hip[0] - 3.5, hip[1] - 1), (chest[0] - 3.5, chest[1] + 2), 3.6, 3.2, self.SKIN, contour=False, clip={tid})
        # belly bands
        for yy in range(int(chest[1]) + 2, int(hip[1]) + 4, 3):
            for xx in range(0, CW):
                if b.owner[yy][xx] == b.n - 1:
                    b.c.p[xx, yy] = self.SKIN[2]

    def head(self, b, h, p, chest):
        x, y = h
        b.capsule(chest, (x + 1, y + 2), 4.2, 3.8, self.FUR, contour=False)     # thick neck
        # head spikes
        for dx, hgt in ((4, 3), (2, 2.5)):
            b.poly([(x + dx - 1.5, y - 2), (x + dx + 1.2, y - 2 - hgt), (x + dx + 1.5, y - .5)], self.SPK)
        m = p['mouth']
        jaw = {0: 0, 1: 1.5, 2: 3}[m]
        hid = b.ellipse((x, y), 4.8, 4, self.FUR)
        b.capsule((x - 1, y + 1.5 + jaw * .4), (x - 7, y + 2 + jaw), 2.4, 1.6, self.SKIN)    # lower jaw (belly colour)
        b.capsule((x - 1, y - .2), (x - 7.4, y + .6), 3.2, 2.4, self.FUR)                     # snout
        # brow ridge + eye
        b.px(x - 2, y - 2, self.FUR[3]); b.px(x - 3, y - 2.2, self.FUR[3]); b.px(x - 1, y - 2, self.FUR[2])
        b.px(x - 2, y - 1, hexc('#ffe14a')); b.px(x - 1, y - 1, hexc('#d02020'))
        b.px(x - 8.6, y + .2, self.FUR[3])          # nostril
        # teeth along the jaw line
        top = y + 2.6
        for dx in (-8, -6, -4):
            b.px(x + dx, top, hexc('#fbf6e6'))
        if m:
            for dx in range(-8, -2):
                for yy in range(1, int(jaw) + 1):
                    b.px(x + dx, top + yy, hexc('#a01e26') if yy < jaw else hexc('#fbf6e6') if dx % 2 else hexc('#a01e26'))

    def leg(self, b, a, k, f, fm, fs, far=False):
        limb(b, a, k, (f[0], f[1] - 1.5), 4.4, 3.3, fm)
        b.ellipse((f[0] - 1.2, f[1] - .9), 3.4, 1.7, fm)
        b.px(f[0] - 4.6, f[1], fs[1]); b.px(f[0] - 2.8, f[1], fs[1])        # claws

    def arm_(self, b, s, e, h, fm, fs, far=False):
        limb(b, s, e, h, 2.5, 2.1, fm)
        b.ellipse(h, 2.1, 2.0, fm)
        b.px(h[0] - 2, h[1] + 1, fs[0]); b.px(h[0] - 1, h[1] + 2, fs[0])


class Wolf(Monster):
    name = 'wolf'
    FUR = tones('#9aa6b8', '#6a768c', '#454e64', '#262c3a')
    SKIN = tones('#f2f2ee', '#c6c8cc', '#8e929c', '#4a4e58')        # pale muzzle / chest / paws
    fur = .12

    def tail(self, b, p, hip):
        if p['tail'] == 'hang':
            a, m, e = (hip[0] + 3, hip[1] + 1), (hip[0] + 7, hip[1] + 6), (hip[0] + 7, hip[1] + 13)
        else:
            a, m, e = (hip[0] + 3, hip[1]), (hip[0] + 9, hip[1] + 3), (hip[0] + 14, hip[1] + 9)
        b.capsule(a, m, 2.2, 3.2, farify(self.FUR), fur=self.fur)
        b.capsule(m, e, 3.2, 1.6, farify(self.FUR), fur=self.fur)
        b.ellipse(e, 1.6, 1.6, farify(self.SKIN))

    def torso(self, b, hip, chest, p):
        tid = b.capsule(hip, chest, 5.4, 6.8, self.FUR, fur=self.fur)
        b.ellipse((chest[0] - 3, chest[1] + 3), 3, 4.6, self.SKIN, contour=False, clip={tid})

    def head(self, b, h, p, chest):
        x, y = h
        b.capsule(chest, (x + 1, y + 2), 4, 3.4, self.FUR, fur=self.fur, contour=False)       # scruff
        # ears
        b.poly([(x - 1, y - 2), (x + .5, y - 7.5), (x + 2.5, y - 2)], self.FUR)
        b.poly([(x + 2, y - 2), (x + 4, y - 7), (x + 5, y - 1)], farify(self.FUR))
        b.px(x + .5, y - 4, self.SKIN[2])
        b.ellipse((x, y), 4.2, 3.8, self.FUR, fur=self.fur * .5)
        m = p['mouth']
        jaw = {0: 0, 1: 1.5, 2: 2.6}[m]
        b.capsule((x - 1, y + 2 + jaw * .3), (x - 6.5, y + 2.6 + jaw), 1.8, 1.2, self.SKIN)     # lower jaw
        b.capsule((x - 1, y + .4), (x - 8, y + 1.2), 2.6, 1.6, self.FUR)                         # snout
        b.capsule((x - 3, y + 1.6), (x - 7.8, y + 2), 1.2, .9, self.SKIN, contour=False)        # pale lip
        b.px(x - 9, y + .6, INK); b.px(x - 9, y + 1.4, INK)    # nose
        # eye: yellow, angry brow
        b.px(x - 3, y - .8, hexc('#ffd23a')); b.px(x - 2, y - .8, hexc('#ffd23a')); b.px(x - 1, y - .8, INK)
        b.px(x - 3, y - 2.2, self.FUR[3]); b.px(x - 2, y - 2, self.FUR[3]); b.px(x - 1, y - 1.9, self.FUR[3])
        if m:
            for dx in range(-8, -2):
                for yy in range(1, int(jaw) + 1):
                    b.px(x + dx, y + 2 + yy, hexc('#a01e26'))
            for dx in (-7, -4):
                b.px(x + dx, y + 3, hexc('#fbf6e6'))

    def leg(self, b, a, k, f, fm, fs, far=False):
        # digitigrade: thigh, shin back to a raised heel, then the paw
        heel = ((k[0] + f[0]) / 2 + 2, (k[1] + f[1]) / 2 + 1)
        b.capsule(a, k, 4, 2.8, fm, fur=self.fur)
        b.capsule(k, heel, 2.6, 2, fm, fur=self.fur, contour=False)
        b.capsule(heel, (f[0], f[1] - 1), 2, 1.6, fm, contour=False)
        b.ellipse((f[0] - 1, f[1] - .8), 2.6, 1.4, fs)

    def arm_(self, b, s, e, h, fm, fs, far=False):
        limb(b, s, e, h, 2.6, 2.2, fm, fur=self.fur)
        b.ellipse(h, 2.2, 2.0, fs)
        b.px(h[0] - 2.2, h[1] + 1, INK)


MONSTERS = [Kaiju(), Ape(), Wolf()]


def visible_box(im):
    bb = im.getbbox()
    return bb


def build():
    sheet = Image.new('RGBA', (CW * len(COLS), CH * len(MONSTERS)), (0, 0, 0, 0))
    meta = {'cell': [CW, CH], 'facing': 'left', 'columns': COLS,
            'anims': {'idle': [0, 1], 'walk': [2, 3, 4, 5], 'climb': [6, 7], 'climb_punch': [8, 9],
                      'punch': [10, 11], 'jump': [12], 'roar': [13, 14], 'fall': [15]},
            'fps': {'idle': 3, 'walk': 8, 'climb': 6, 'climb_punch': 8, 'punch': 8, 'roar': 6, 'jump': 1, 'fall': 1},
            'monsters': {}}
    for row, m in enumerate(MONSTERS):
        boxes, fists = [], {}
        for col, nm in enumerate(COLS):
            img, hand = m.draw(nm)
            sheet.alpha_composite(img, (col * CW, row * CH))
            boxes.append(img.getbbox())
            if nm in ('cpunch1', 'punch1'):
                fists[nm] = [int(hand[0] - 2), int(hand[1])]
        idle = boxes[0]
        meta['monsters'][m.name] = dict(row=row, w=idle[2] - idle[0], h=CH - idle[1],
                                        fist=fists, grip_x=11,
                                        label={'kaiju': 'KAIJU', 'ape': 'APE', 'wolf': 'WOLF'}[m.name])
    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / 'kaos-monsters.png')
    silhouette = Image.new('RGBA', sheet.size, (255, 255, 255, 0))
    silhouette.putalpha(sheet.getchannel('A'))
    silhouette.save(OUT / 'kaos-monsters-silhouette.png')
    (OUT / 'kaos-monsters.json').write_text(json.dumps(meta, separators=(',', ':')))
    return sheet, meta


if __name__ == '__main__':
    sheet, meta = build()
    for k, v in meta['monsters'].items():
        print(k, v)
    if '--sheet' in sys.argv:
        out = sys.argv[sys.argv.index('--sheet') + 1]
        girl = Image.open(ROOT / 'assets/sprites/victoria.png').crop((0, 0, 24, 32))
        bg = Image.new('RGBA', (sheet.width + 40, sheet.height + 8), (236, 232, 224, 255))
        bg.alpha_composite(sheet, (4, 4))
        bg.alpha_composite(girl, (sheet.width + 12, sheet.height + 4 - 32))
        bg.resize((bg.width * 3, bg.height * 3), Image.NEAREST).save(out)
