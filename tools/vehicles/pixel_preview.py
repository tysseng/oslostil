#!/usr/bin/env python3
"""Contact sheet for pixel vehicles: each 1× sprite on its scene at 3× nearest-neighbour (a girl on the roof
and one in front for scale), the hi-res master drawn smoothly at the same size for comparison, and the
2× masters at 2× to show the grid.

Usage: python3 pixel_preview.py <scene.png (1280×720 game snap)> <out.png> <hires.png> <ppm> <name>:<1x.png>:<2x.png>[:note] …
       [--ground N] [--y0 N] [--y1 N] [--roof N] [--xat X[,X…]] [--cover N] [--girl-ground N]
Options (defaults fit the tram): --ground = game y of the sprite's bottom row (150); --y0/--y1 = the scene rows
shown (72/166); --roof = height of the roof girl's feet above the sprite bottom (38); --xat = left edge(s) of the
sprite in game px, one row per value (14), e.g. 14,-302 to show the front and the rear of a 608 px train;
--cover = game y from which the scene is pasted back over the sprite (the platform strip that hides train
wheels in the game; off by default); --girl-ground = game y the front girl stands on (defaults to --ground).
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
GROUND, Y0, Y1, X_AT = 150, 72, 166, 14
GIRL_GROUND = None   # where the front girl stands (defaults to GROUND)
FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 18)
SMALL = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 14)


def scene(snap):
    im = Image.open(snap).convert('RGBA')
    return im.resize((320, 180), Image.NEAREST)


def girl(name, col=0):
    return Image.open(ROOT / 'assets/sprites' / name).crop((col * 24, 0, col * 24 + 24, 32))


def screen(base, light, xy):
    """Screen-blend a light layer onto base (as the game does)."""
    import numpy as np
    b = np.array(base, float) / 255
    L = Image.new('RGBA', base.size, (0, 0, 0, 0))
    comp(L, light, xy)
    l = np.array(L, float) / 255
    src = l[..., :3] * l[..., 3:4]
    b[..., :3] = 1 - (1 - b[..., :3]) * (1 - src)
    return Image.fromarray((b * 255).round().astype('uint8'), 'RGBA')


def comp(dst, src, xy):
    """alpha_composite that also takes negative or overhanging positions (long trains)."""
    x, y = xy
    l, t = max(0, -x), max(0, -y)
    r, b = min(src.width, dst.width - x), min(src.height, dst.height - y)
    if r > l and b > t:
        dst.alpha_composite(src.crop((l, t, r, b)), (x + l, y + t))


def on_scene(bg, spr, roof, smooth_big=None, light=None, x_at=None, cover=None):
    """Scene crop at 3×. spr is the 1× sprite (wheel bottoms on its last row); smooth_big draws a hi-res image
    smoothly at 3× instead (how the game draws the masters now)."""
    X_AT = globals()['X_AT'] if x_at is None else x_at
    g = bg.copy()
    h = spr.height if spr else smooth_big.height // 3
    w = spr.width if spr else smooth_big.width // 3
    if spr:
        comp(g, spr, (X_AT, GROUND - h))
        if light is not None:
            pad = (light.width - spr.width) // 2
            g = screen(g, light, (X_AT - pad, GROUND - h - pad))
    if cover is not None and spr:
        g.paste(bg.crop((0, cover, 320, 180)), (0, cover))
    big = g.crop((0, Y0, 320, Y1)).resize((960, (Y1 - Y0) * 3), Image.NEAREST)
    if smooth_big:
        comp(big, smooth_big, (X_AT * 3, (GROUND - Y0) * 3 - smooth_big.height))
        if cover is not None:
            big.paste(bg.crop((0, cover, 320, Y1)).resize((960, (Y1 - cover) * 3), Image.NEAREST), (0, (cover - Y0) * 3))
    # girls for scale: one riding the roof, one in front on the ground
    for im, gx, gy in ((girl('victoria.png'), 150, GROUND - roof), (girl('friend.png', 2), 236, GIRL_GROUND)):
        big.alpha_composite(im.resize((72, 96), Image.NEAREST), (gx * 3, (gy - Y0) * 3 - 96))
    return big


def main():
    global GROUND, Y0, Y1, GIRL_GROUND
    argv, opt = [], {}
    it_ = iter(sys.argv[1:])
    for a in it_:
        if a.startswith('--'):
            opt[a[2:]] = next(it_)
        else:
            argv.append(a)
    GROUND, Y0, Y1 = int(opt.get('ground', GROUND)), int(opt.get('y0', Y0)), int(opt.get('y1', Y1))
    roof = int(opt.get('roof', 38))
    GIRL_GROUND = int(opt.get('girl-ground', GROUND))
    xats = [int(v) for v in opt.get('xat', str(X_AT)).split(',')]
    cover = int(opt['cover']) if 'cover' in opt else None
    snap, out, hires, ppm = argv[0], argv[1], argv[2], float(argv[3])
    items = [a.split(':', 3) for a in argv[4:]]
    bg = scene(snap)
    hi = Image.open(hires).convert('RGBA')
    hi = hi.crop(hi.getbbox())
    first = Image.open(items[0][1])
    hi3 = hi.resize((first.width * 3, round(hi.height * first.width * 3 / hi.width)), Image.LANCZOS)
    rows = [('now: hi-res master, drawn smoothly' + (f' (x = {xa})' if len(xats) > 1 else ''),
             on_scene(bg, None, roof, hi3, x_at=xa, cover=cover), '') for xa in xats]
    for it in items:
        lp = Path(it[1]).with_name(Path(it[1]).stem + '-light.png')
        light = Image.open(lp).convert('RGBA') if lp.exists() else None
        for k, xa in enumerate(xats):
            rows.append((f'{it[0]}: 1× sprite on the scene, 3×' + (' (light layer on)' if light else '') + (f' (x = {xa})' if len(xats) > 1 else ''),
                         on_scene(bg, Image.open(it[1]).convert('RGBA'), roof, light=light, x_at=xa, cover=cover),
                         (it[3] if len(it) > 3 else '') if k == 0 else ''))
    masters = [(f'{it[0]}: 2× master at 2×', Image.open(it[2]).convert('RGBA')) for it in items]
    Wd = max(1260, max(m.width * 2 for _, m in masters) + 40)
    Hh = sum(r[1].height + 34 for r in rows) + sum(m.height * 2 + 34 for _, m in masters) + 20
    sheet = Image.new('RGBA', (Wd, Hh), (236, 236, 232, 255))
    d = ImageDraw.Draw(sheet)
    y = 10
    for label, im, note in rows:
        d.text((20, y), label, font=FONT, fill=(30, 30, 30))
        sheet.alpha_composite(im, (20, y + 26))
        if note:
            d.multiline_text((1000, y + 40), note, font=SMALL, fill=(40, 40, 40), spacing=4)
        y += im.height + 34
    for label, m in masters:
        d.text((20, y), label, font=FONT, fill=(30, 30, 30))
        bgm = Image.new('RGBA', (m.width * 2, m.height * 2), (200, 205, 210, 255))
        bgm.alpha_composite(m.resize((m.width * 2, m.height * 2), Image.NEAREST))
        sheet.alpha_composite(bgm, (20, y + 26))
        y += m.height * 2 + 34
    sheet.convert('RGB').save(out)
    print('wrote', out, sheet.size)


if __name__ == '__main__':
    main()
