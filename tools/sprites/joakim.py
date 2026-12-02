#!/usr/bin/env python3
"""Joakim (the driver of the gullwing car): pixel sprite frames, drawn by hand in ASCII parts
like the girls (tools/sprites/girls.py), with the same selective outline.

Look (inspiration/joakim/ bitmoji): bald, brown beard, dark blue down jacket over a pink
polo shirt, lighter blue chinos, white shoes. An adult, so a little bigger than the girls
(standing ≈ 34 px vs 30).

The frames are placed in the car's 128 x 64 cells (same grid as assets/sprites/delorean/
delorean.png), so the game stacks: wells, wheels, body (open), PERSON, door. While he is in
the car, every part of him that is inside the cabin is clipped to the door opening, so he
only shows through the open door; with the door closed the door layer hides him.

Animations (facing left = the car's direction, except the front-facing ones):
  sit       1   sitting in the driver's seat
  exit      6   near leg lifts out over the sill and down to the ground, leans out,
                second leg out (crouched), rises, stands
  turn      2   turns from profile to the camera (3/4, front)
  wave      6   front, waving with his right hand in a wide arc (loop)

Usage: python3 tools/sprites/joakim.py [outdir]   (default assets/sprites/delorean)
"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw
sys.path.insert(0, str(Path(__file__).parent))

CW, CH = 128, 64

def P(s):
    rows = s.strip('\n').split('\n')
    w = max(len(r) for r in rows)
    return [r.ljust(w, '.') for r in rows]

PAL = {
    'S': '#f5bd9b', 's': '#d99474', 'o': '#ffe1c9',          # skin, shade, scalp shine
    'B': '#7a4a32', 'b': '#4e2d1e', 'l': '#9c6446',          # beard
    'e': '#1d1a2e', 'm': '#c8616b',
    'J': '#2c3a5f', 'j': '#1b2442', 'K': '#4a5e92',          # down jacket
    'P': '#e44c7b', 'p': '#b02f5a',                           # polo
    'C': '#86a2cf', 'c': '#5d77a6',                           # chinos
    'W': '#f6f7f9', 'w': '#c5cad4', 'x': '#8e95a3',          # shoes
}

# ---------------- parts (facing LEFT) ----------------
HEAD_L = P("""
...ooSSS...
..oSSSSSSs.
.SSSSSSSSSs
.SSSSSSSSSs
SbbSbbSSSss
SeSSeSSSsSs
SeSSeSSSssS
BSSSSSBBsSs
BBmmmBBBBBs
.BBBBBBBBb.
..BBBBBbb..
""")
HEAD_3Q = P("""
...ooSSS...
..oSSSSSSs.
.SSSSSSSSSs
.SSSSSSSSSs
sSbbSSbbSss
sSeSSSeSSSs
sSeSSSeSSsS
sBSSSSSBBBs
sBBBmmmBBBb
.BBBBBBBBb.
..bBBBBBb..
""")
HEAD_F = P("""
...ooSSSS...
..oSSSSSSSs.
.SSSSSSSSSSs
.SSSSSSSSSSs
sSSbbSSbbSSs
SsSeSSSSeSsS
SsSeSSSSeSsS
.BBSSSSSSBB.
.BBBBmmBBBBb
.bBBBBBBBBb.
..bBBBBBBb..
...bbBBbb...
""")
TORSO_L = P("""
.PPJJJJJJj.
PPpJJKJJJJj
jPJJKJJJJJj
jPJJJJJJJJj
jjjjjjjjjjj
jPJJKJJJJJj
jPJJJJJJJJj
jjjjjjjjjjj
jPJJJJJJJJj
.PPJJJJJJj.
""")
TORSO_3Q = P("""
.jJPPPJJJJj.
jJJPpPJKJJJj
jJKJPJJKJJJj
jJJJPJJJJJJj
jjjjPjjjjjjj
jJKJPJJKJJJj
jJJJPJJJJJJj
jjjjPjjjjjjj
jJJJPPJJJJJj
.jjjPPJJJjj.
""")
TORSO_F = P("""
.jJJJPPJJJj.
jJJJPppPJJJj
jJKJJPPJJKJj
jJJJJPPJJJJj
jjjjjPPjjjjj
jJKJJPPJJKJj
jJJJJPPJJJJj
jjjjjPPjjjjj
jJJJJPPJJJJj
.jjJJPPJJjj.
""")
ARM_L_DOWN = P("""
.JJj
JKJj
JJJj
jjjj
JJJj
JJJj
jjjj
JJj.
SSs.
Ss..
""")
ARM_SIDE_DOWN = P("""
JJj
KJj
JJj
jjj
JJj
JJj
jjj
JJj
SS.
Ss.
""")
ARM_FWD = P("""
.JJJj
JJJJj
jjjjj
""")         # seated arm reaching forward to the wheel (drawn left of the torso)
HAND_FWD = P("""
Ss
""")
_SLEEVE = ["JJ.....", "JJj....", ".JJj...", "..JJj..", "...JJj.", "....JJj"]
_HANDS = [["S.S..", ".SSS.", "SSSs.", ".Ss.."],     # tilted out
          [".S.S.", "SSSS.", "SSSs.", ".Ss.."],     # upright
          ["..S.S", ".SSSS", ".SSSs", "..Ss."]]     # tilted in
WAVE = [P("\n".join(_HANDS[h] + [" " + r for r in _SLEEVE]).replace(" ", "."))
        for h in (0, 1, 2, 1)]
LEGS_STAND_L = P("""
.CCCCCCc.
.CCCCCCc.
.CCCCcCc.
.CCCc.Cc.
.CCCc.Cc.
.CCCc.Cc.
.CCCc.Cc.
.CCCc.Cc.
.CCCc.Cc.
.CCCc.Cc.
WWWWw.Ww.
xxxxx.xx.
""")
LEGS_STAND_3Q = P("""
.CCCCCCCc.
.CCCCCCCc.
.CCCc.CCc.
.CCCc.CCc.
.CCCc.CCc.
.CCCc.CCc.
.CCCc.CCc.
.CCCc.CCc.
.CCCc.CCc.
.CCCc.CCc.
WWWw.WWWw.
xxxx.xxxx.
""")
LEGS_STAND_F = P("""
.CCCCCCCCc.
.CCCCCCCCc.
.CCCc.CCCc.
.CCCc.CCCc.
.CCCc.CCCc.
.CCCc.CCCc.
.CCCc.CCCc.
.CCCc.CCCc.
.CCCc.CCCc.
.CCCc.CCCc.
.WWWw.WWWw.
.xxxx.xxxx.
""")
THIGH_SIT = P("""
CCCCCCCc
CCCCCCCc
cccccccc
""")      # thigh going forward (left) from the hip
SHIN_DOWN = P("""
CCc
CCc
CCc
CCc
CCc
Wwx
""")
LEG_OUT_UP = P("""
.....CCCCCc
...CCCCCCcc
.CCCCCcc...
WCCc.......
Ww.........
""")      # knee raised, lower leg reaching out
LEG_OUT_DOWN = P("""
..CCCCCCc
.CCCCCcc.
.CCCc....
.CCc.....
.CCc.....
.CCc.....
.CCc.....
.CCc.....
.CCc.....
.CCc.....
.CCc.....
WWWw.....
xxxx.....
""")      # thigh out and down, foot on the ground

# ---------------- composition ----------------
FRAME_W, FRAME_H = 32, 42

def blank():
    return [['.'] * FRAME_W for _ in range(FRAME_H)]

def stamp(g, part, x, y, tag=None, tags=None):
    for j, row in enumerate(part):
        for i, ch in enumerate(row):
            if ch != '.' and 0 <= y + j < FRAME_H and 0 <= x + i < FRAME_W:
                g[y + j][x + i] = ch
                if tags is not None:
                    tags[y + j][x + i] = tag

# local frame coordinates: feet on row 41 when standing; the standing figure's centre x = 16
FOOT = 41

CROUCH_LEGS = P("""
......CCCCCc
....CCCCCCcc
..CCCCCCcc..
.CCCCcc.....
.CCCc.......
.CCCcCc.....
.CCCcCc.....
.CCCcCc.....
.CCCcCc.....
WWWWwWw.....
xxxxxxx.....
""")      # both feet out, knees bent, hip up to the right (still on the sill)
HALF_LEGS = P("""
...CCCCCc
..CCCCCcc
..CCCCcCc
.CCCCc.Cc
.CCCc..Cc
.CCCc..Cc
.CCCc..Cc
.CCCc.Cc.
.CCCc.Cc.
.CCCc.Cc.
WWWWwWWw.
xxxxxxxx.
""")      # knees still a little bent

def stamp_lean(g, part, x, y, lean):
    """stamp with the upper rows shifted left by up to `lean` px (a forward lean)."""
    n = len(part)
    for j, row in enumerate(part):
        dx = round(lean * (n - 1 - j) / max(n - 1, 1))
        stamp(g, [row], x - dx, y + j)

def rising(stage):
    """1: second leg out, crouched and leaning forward; 2: nearly up."""
    g = blank()
    if stage == 1:
        hip, lx, tx, lean, hx_ = FOOT - 10, 15, 17, 3, 12
        stamp(g, CROUCH_LEGS, lx, hip)
    else:
        hip, lx, tx, lean, hx_ = FOOT - 11, 12, 12, 1, 10
        stamp(g, HALF_LEGS, lx, hip)
    ttop = hip - 10
    stamp_lean(g, TORSO_L, tx, ttop, lean)
    stamp(g, ARM_SIDE_DOWN, tx + 5 - lean, ttop + 1)
    stamp(g, HEAD_L, hx_ - (lean + 1 if lean > 1 else lean), ttop - 10 + (1 if stage == 1 else 0))
    return g

# waving: the forearm swings round the elbow in a wide arc (Joakim: «more pronounced»)
WAVE_ELBOW = (6, 8)                     # relative to (0, head top); shoulder at (10, 11)
# wrist positions: forearm ≈ 5 px round the elbow, swinging out → in → out (arm as long as the hanging one)
WAVE_HANDS = [(2, 6), (3, 4), (5, 2), (7, 3), (5, 2), (3, 4)]
WAVE_TILT = [-1, 0, 0, 1, 0, 0]

def line_pts(a, b):
    (x0, y0), (x1, y1) = a, b
    n = max(abs(x1 - x0), abs(y1 - y0), 1)
    return [(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)) for i in range(n + 1)]

def wave_arm(g, top, i):
    sh, el = (10, top + 11), (WAVE_ELBOW[0], top + WAVE_ELBOW[1])
    wr = (WAVE_HANDS[i][0], top + WAVE_HANDS[i][1])
    for a, b in ((sh, el), (el, wr)):
        for x, y in line_pts(a, b):
            stamp(g, ["JJ", "jj"], x, y)
    hx, hy = wr[0] - 1, wr[1] - 4
    t = WAVE_TILT[i]
    hand = {-1: ["S.S..", ".SS.S", "SSSSS", ".SSs.", "..Ss."],
            0: [".S.S.", "SSSS.", "SSSSs", ".SSs.", "..Ss."],
            1: ["..S.S", "S.SS.", "SSSSs", ".SSs.", ".Ss.."]}[t]
    stamp(g, hand, hx, hy)

def standing(view, arm='down', wave=0):
    g, t = blank(), [[0] * FRAME_W for _ in range(FRAME_H)]
    top = FOOT - 31          # head top row (torso rows top+10..top+19, legs from FOOT-11)
    if view == 'L':
        stamp(g, LEGS_STAND_L, 11, FOOT - 11)
        stamp(g, TORSO_L, 10, top + 10)
        stamp(g, ARM_SIDE_DOWN, 15, top + 11)
        stamp(g, HEAD_L, 9, top)
    elif view == '3Q':
        stamp(g, LEGS_STAND_3Q, 11, FOOT - 11)
        stamp(g, ARM_SIDE_DOWN, 20, top + 11)
        stamp(g, TORSO_3Q, 10, top + 10)
        stamp(g, ARM_L_DOWN, 8, top + 11)
        stamp(g, HEAD_3Q, 10, top)
    else:
        stamp(g, LEGS_STAND_F, 11, FOOT - 11)
        stamp(g, TORSO_F, 10, top + 10)
        stamp(g, ARM_SIDE_DOWN, 21, top + 11)      # his left arm (viewer's right)
        if arm == 'wave':
            wave_arm(g, top, wave)
        else:
            stamp(g, ARM_L_DOWN, 7, top + 11)
        stamp(g, HEAD_F, 10, top)
    return g, t

def seated(stage):
    """stage 0 sit, 1 leg lifting out, 2 foot down outside, 3 leaning out / rising.
    tags: 1 = inside the cabin (clipped to the door opening), 0 = outside."""
    g, t = blank(), [[0] * FRAME_W for _ in range(FRAME_H)]
    hip = 29 if stage < 3 else 32          # hip row
    hx = 16 if stage < 3 else 13           # hip x (back of the seat cushion)
    top = hip - 20
    # far leg (in the footwell, inside)
    stamp(g, THIGH_SIT, hx - 8, hip, 1, t)
    stamp(g, SHIN_DOWN, hx - 9, hip + 3, 1, t)
    # torso + head
    lean = {0: 0, 1: 0, 2: -1, 3: -3}[stage]
    stamp(g, TORSO_L, hx - 5 + lean, top + 10, 1, t)
    stamp(g, HEAD_L, hx - 6 + lean, top, 1, t)
    # near arm: on the wheel while seated, down at the side when getting out
    if stage <= 1:
        stamp(g, ARM_FWD, hx - 9, top + 12, 1, t)
        stamp(g, HAND_FWD, hx - 11, top + 12, 1, t)
    else:
        stamp(g, ARM_SIDE_DOWN, hx + lean - 1, top + 11, 1, t)
    # near leg
    if stage == 0:
        stamp(g, THIGH_SIT, hx - 8, hip, 1, t)
        stamp(g, SHIN_DOWN, hx - 9, hip + 3, 1, t)
    elif stage == 1:
        stamp(g, LEG_OUT_UP, hx - 12, hip - 2, 0, t)
    else:
        stamp(g, LEG_OUT_DOWN, hx - 9, FOOT - 12, 0, t)
    if stage == 3:   # leaning out: upper body comes out of the door too
        for y in range(hip + 1):
            for x in range(FRAME_W):
                t[y][x] = 0
    return g, t

def hexrgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def to_img(g):
    img = Image.new('RGBA', (FRAME_W, FRAME_H), (0, 0, 0, 0))
    for y in range(FRAME_H):
        for x in range(FRAME_W):
            if g[y][x] != '.':
                img.putpixel((x, y), hexrgb(PAL[g[y][x]]) + (255,))
    out = img.copy()            # selective outline, as for the girls
    for y in range(FRAME_H):
        for x in range(FRAME_W):
            if img.getpixel((x, y))[3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < FRAME_W and 0 <= ny < FRAME_H and img.getpixel((nx, ny))[3]:
                    r, gg, b, _ = img.getpixel((nx, ny))
                    out.putpixel((x, y), (int(r * .28) + 8, int(gg * .22) + 6, int(b * .3) + 14, 255))
                    break
    return out

# where the local frame goes in the car cell (top-left), per pose
SEAT_AT = (55, 22)      # seated: hip lands on the seat cushion
STAND_AT = (39, 22)     # standing in front of the door, feet on the ground row

def opening_mask():
    import delorean as D
    import delorean_pixel as DP
    poly = D.door_outline()
    m = Image.new('L', (CW, CH), 0)
    k = DP.K1
    pts = [((x - DP.VX) * k, (y - DP.VY) * k) for x, y in poly.exterior.coords]
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return m

ANIMS = [
    ('sit', [('seat', 0)], 0),
    ('exit', [('seat', 1), ('seat', 2), ('seat', 3), ('rise', 1), ('rise', 2), ('stand', 'L')], 6),
    ('turn', [('stand', '3Q'), ('stand', 'F')], 6),
    ('wave', [('wave', i) for i in range(6)], 10),
]

def build():
    mask = opening_mask()
    frames, meta, col = [], {}, 0
    for name, poses, fps in ANIMS:
        cols = []
        for kind, arg in poses:
            cell = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
            if kind == 'seat':
                g, t = seated(arg)
                img = to_img(g)
                ox, oy = SEAT_AT
                # stage 3: hip moves to the sill; keep the frame anchored to the ground
                inside = Image.new('L', (FRAME_W, FRAME_H), 0)
                for y in range(FRAME_H):
                    for x in range(FRAME_W):
                        if t[y][x]:
                            inside.putpixel((x, y), 255)
                # outline pixels take the tag of the nearest drawn pixel: grow inside by 1
                # outline pixels (added later, 1 px round the drawing) follow the part they border:
                # grow the inside tag by 1 px, but never over pixels drawn as outside
                from PIL import ImageFilter
                drawn_out = Image.new('L', (FRAME_W, FRAME_H), 0)
                for y in range(FRAME_H):
                    for x in range(FRAME_W):
                        if g[y][x] != '.' and not t[y][x]:
                            drawn_out.putpixel((x, y), 255)
                grown = inside.filter(ImageFilter.MaxFilter(3))
                from PIL import ImageChops as IC
                inside = IC.multiply(grown, IC.invert(drawn_out))
                layer = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
                layer.alpha_composite(img, (ox, oy))
                ins = Image.new('L', (CW, CH), 0); ins.paste(inside, (ox, oy))
                # inside parts only where the door opening is
                from PIL import ImageChops
                keep = ImageChops.lighter(ImageChops.multiply(ins, mask), ImageChops.invert(ins))
                a = ImageChops.multiply(layer.getchannel('A'), keep)
                layer.putalpha(a)
                cell.alpha_composite(layer)
            else:
                if kind == 'rise':
                    g = rising(arg)
                else:
                    g, _ = standing('F', 'wave', arg) if kind == 'wave' else standing(arg)
                cell.alpha_composite(to_img(g), STAND_AT)
            frames.append(cell)
            cols.append(col); col += 1
        meta[name] = {'cols': cols, 'frames': len(cols), 'fps': fps}
    sheet = Image.new('RGBA', (CW * len(frames), CH), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.alpha_composite(f, (i * CW, 0))
    return sheet, meta

if __name__ == '__main__':
    out = Path(sys.argv[1] if len(sys.argv) > 1 else 'assets/sprites/delorean')
    out.mkdir(parents=True, exist_ok=True)
    sheet, meta = build()
    sheet.save(out / 'joakim.png')
    (out / 'joakim.json').write_text(json.dumps({
        'cell': [CW, CH], 'row': 0, 'anims': meta,
        'note': 'same cell grid as delorean.png; draw after the body layer and before the door layer',
        'stand_feet': [STAND_AT[0] + 16, STAND_AT[1] + FOOT]}, indent=1))
    print('wrote', out / 'joakim.png', sheet.size)
