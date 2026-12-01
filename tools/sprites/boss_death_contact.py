#!/usr/bin/env python3
"""Contact sheet for the boss death set (×4, light background, girl for scale) → previews/kaostrikken-death-contact.png"""
import json
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

R = Path(__file__).resolve().parents[2]
SP = R / 'assets' / 'sprites'
m = json.loads((SP / 'kaostrikken-death.json').read_text())
km = json.loads((SP / 'kaostrikken.json').read_text())
boss = Image.open(SP / 'kaostrikken.png').convert('RGBA')
parts = Image.open(SP / 'kaostrikken-parts.png').convert('RGBA')
boom, booml = Image.open(SP / 'kaostrikken-boom.png'), Image.open(SP / 'kaostrikken-boom-light.png')
pops, popsl = Image.open(SP / 'kaostrikken-pops.png'), Image.open(SP / 'kaostrikken-pops-light.png')
girl = Image.open(SP / 'victoria.png').convert('RGBA').crop((0, 0, 24, 32))
BG = (236, 233, 226, 255)
CW, CH = m['boss_cell']; PC = m['parts']['cell']
P = m['parts']['list']


def frame(i): return boss.crop((i * CW, 0, i * CW + CW, CH))
def piece(e, turn=0): return parts.crop((turn * PC, e['row'] * PC, turn * PC + PC, e['row'] * PC + PC))


def assembled(dt=0.0):
    im = Image.new('RGBA', (CW + 160, CH + 40), (0, 0, 0, 0))
    ox, oy = 80, 40
    for e in sorted([e for e in P if 'z' in e], key=lambda e: e['z']):
        x = e['cx'] + e['vx'] * dt; y = e['cy'] + e['vy'] * dt + .5 * m['parts']['gravity'] * dt * dt
        turn = round(e['spin'] * dt) % 4
        im.alpha_composite(piece(e, turn), (round(ox + x - PC / 2), round(oy + y - PC / 2)))
    return im


def screen(dst, light, pos):
    reg = dst.crop((pos[0], pos[1], pos[0] + light.width, pos[1] + light.height))
    l = Image.new('RGBA', light.size, (0, 0, 0, 255)); l.alpha_composite(light)
    s = ImageChops.screen(reg.convert('RGB'), l.convert('RGB')).convert('RGBA')
    dst.paste(s, pos)


W = 900
c = Image.new('RGBA', (W, 520), BG)
d = ImageDraw.Draw(c)
y = 4
# row 1: idle | parts assembled | exploded 0.12 s | 0.25 s   (each with a girl)
for k, im in enumerate([frame(km['anims']['idle']['start']), assembled(0)]):
    x = 4 + k * 150
    c.alpha_composite(im if k == 0 else im.crop((80, 40, 80 + CW, 40 + CH)), (x, y))
    c.alpha_composite(girl, (x + 20, y + CH - 32))
for k, dt in enumerate((0.12, 0.28)):
    im = assembled(dt); x = 300 + k * 300
    c.alpha_composite(im, (x, y - 40 + 4)); c.alpha_composite(girl, (x + 80 + 20, y + CH - 32))
y += CH + 6
# row 2: die frames
for k in range(4):
    c.alpha_composite(frame(km['anims']['die']['start'] + k), (4 + k * 146, y))
c.alpha_composite(girl, (600, y + CH - 32))
y += CH + 6
# row 3: boom frames 1,3,..11 with light, then pops
for k, f in enumerate(range(1, 12, 2)):
    x = 4 + k * 130
    c.alpha_composite(boom.crop((f * 128, 0, f * 128 + 128, 128)), (x, y))
    screen(c, booml.crop((f * 128, 0, f * 128 + 128, 128)), (x, y))
c.alpha_composite(girl, (790, y + 96))
y += 132
for r in range(3):
    for f in range(7):
        x = 4 + f * 42 + r * 300
        c.alpha_composite(pops.crop((f * 40, r * 40, f * 40 + 40, r * 40 + 40)), (x, y))
        screen(c, popsl.crop((f * 40, r * 40, f * 40 + 40, r * 40 + 40)), (x, y))
y += 44
# parts row: every part at turn 0, plus head's 4 turns
x = 4
for e in P:
    im = piece(e).crop(piece(e).getbbox())
    if x + im.width > W - 4:
        x = 4; y += 60
    c.alpha_composite(im, (x, y)); x += im.width + 4
c = c.crop((0, 0, W, y + 64))
c = c.resize((c.width * 4, c.height * 4), Image.NEAREST)
out = R / 'previews' / 'kaostrikken-death-contact.png'
c.save(out); print(out, c.size)
