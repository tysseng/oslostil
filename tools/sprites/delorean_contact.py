#!/usr/bin/env python3
"""Contact sheet for the DeLorean vector master: ×4 at the car's game scale (D.GAME_PPM), girls for scale.
The first row compares car sizes (1.5, 1.75, 2 × girl scale).
Usage: python3 tools/sprites/delorean_contact.py OUT.png [vectordir]"""
import subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageDraw
sys.path.insert(0, str(Path(__file__).parent))
import delorean as D

S = 4                       # contact-sheet zoom
K = D.GAME_PPM * S / D.PPM  # ru -> sheet px
BG, GROUNDC, TXT = (233, 238, 242), (150, 160, 170), (60, 70, 80)

def car(svgtext):
    with tempfile.TemporaryDirectory() as t:
        f = Path(t) / 'c.svg'; f.write_text(svgtext)
        o = Path(t) / 'c.png'
        D.render(f, o, K)
        return Image.open(o).convert('RGBA')

def girl(name, col=0):
    sheet = Image.open(f'assets/sprites/{name}.png').convert('RGBA')
    fr = sheet.crop((col * 24, 0, col * 24 + 24, 32))
    return fr.resize((24 * S, 32 * S), Image.NEAREST)

def main(out):
    vx, vy, vw, vh = D.VIEW
    gy = (D.GROUND - vy) * K        # ground line inside a car image
    cw, ch = round(vw * K), round(vh * K)
    pad, lab = 16, 14
    cells = [('closed', D.svg(0, 0), None), ('doors open (friend at the door)', D.svg(D.DOOR_FRAMES[-1]), 'friend'),
             ('hover (wheels folded)', D.svg(0, 90), None)]
    rows = [cells]
    compare = [(m, f'size {m}x girl scale ({round(4.21 * 19 * m)} game px long)') for m in (1.5, 1.75, 2.0)]
    rows += [[(f'door {th}°', D.svg(th), None) for th in D.DOOR_FRAMES[i:i + 4]] for i in (0, 4)]
    rows += [[(f'wheels {ph}°', D.svg(0, ph), None) for ph in D.WHEEL_FRAMES[i:i + 4]] for i in (0, 4)]
    gw = 24 * S
    W = pad + 4 * (gw * 0 + cw + pad) + gw + pad
    H = pad + len(rows) * (ch + lab + pad)
    sheet = Image.new('RGBA', (W, H), BG)
    d = ImageDraw.Draw(sheet)
    y = pad
    for r, row in enumerate(rows):
        x = pad
        base = y + lab + gy
        d.line([(pad, base), (W - pad, base)], fill=GROUNDC, width=2)
        if True:    # a girl at the start of every row
            g = girl('victoria'); sheet.alpha_composite(g, (x, round(base - g.height))); x += gw + 4
        for name, svgtext, gname in row:
            im = car(svgtext)
            d.text((x + 4, y), name, fill=TXT)
            sheet.alpha_composite(im, (x, y + lab))
            if gname:
                g = girl(gname)
                gx = x + round((450 - vx) * K) - gw // 2     # in front of the door opening
                sheet.alpha_composite(g, (gx, round(base - g.height)))
            x += cw + pad
        y += ch + lab + pad
    # size comparison strip under the rows
    strip_h = round(vh * 19 * 2.0 * S / D.PPM) + lab + pad
    big = Image.new('RGBA', (W, H + strip_h + pad), BG)
    big.alpha_composite(sheet)
    d = ImageDraw.Draw(big)
    y = H
    x = pad
    base = y + lab + round((D.GROUND - vy) * 19 * 2.0 * S / D.PPM)
    d.line([(pad, base), (W - pad, base)], fill=GROUNDC, width=2)
    for m, label in compare:
        k = 19 * m * S / D.PPM
        with tempfile.TemporaryDirectory() as t:
            f = Path(t) / 'c.svg'; f.write_text(D.svg(0, 0)); o = Path(t) / 'c.png'
            D.render(f, o, k); im = Image.open(o).convert('RGBA')
        g = girl('victoria')
        big.alpha_composite(g, (x, base - g.height)); x += gw + 2
        top = base - round((D.GROUND - vy) * k)
        d.text((x + 4, y), label, fill=TXT)
        big.alpha_composite(im, (x, top))
        x += im.width + pad
    sheet = big
    sheet.convert('RGB').save(out)
    print('wrote', out, sheet.size)

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'assets/sprites/delorean/preview-vector.png')
