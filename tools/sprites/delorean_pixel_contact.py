#!/usr/bin/env python3
"""Contact sheet for the pixel DeLorean: the 1 x sheet at x4 (nearest), Victoria for scale,
plus the 4 x master at its own size. Usage: python3 tools/sprites/delorean_pixel_contact.py OUT.png [dir]"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw

S, BG, GR, TXT = 4, (233, 238, 242, 255), (150, 160, 170), (60, 70, 80)

def main(out, d):
    d = Path(d)
    s1 = Image.open(d / 'delorean.png').convert('RGBA')
    s4 = Image.open(d / 'delorean@4x.png').convert('RGBA')
    meta = json.loads((d / 'delorean.json').read_text())
    CW, CH = meta['cell']
    g = Image.open('assets/sprites/victoria.png').convert('RGBA').crop((0, 0, 24, 32)).resize((24 * S, 32 * S), Image.NEAREST)
    rows = []
    for name in ('car_door', 'car_wheels'):
        sp = meta['sprites'][name]
        rows.append((name, [s1.crop((c * CW, sp['row'] * CH, (c + 1) * CW, (sp['row'] + 1) * CH)) for c in range(sp['frames'])]))
    per = 4
    cw, ch = CW * S, CH * S
    lines = []
    for name, fr in rows:
        for i in range(0, len(fr), per):
            lines.append((f'{name} {i}-{min(i + per, len(fr)) - 1} (1x shown x4)', fr[i:i + per]))
    W = 16 + g.width + 8 + per * (cw + 8) + 8
    master = s4.crop((0, 0, CW * 4, CH * 4))
    H = 16 + len(lines) * (ch + 22) + ch + 40
    sh = Image.new('RGBA', (W, H), BG)
    dr = ImageDraw.Draw(sh)
    y = 12
    def row(label, ims, y):
        dr.text((16, y), label, fill=TXT)
        base = y + 16 + ch
        dr.line([(8, base), (W - 8, base)], fill=GR, width=2)
        sh.alpha_composite(g, (16, base - g.height))
        x = 16 + g.width + 8
        for im in ims:
            sh.alpha_composite(im.resize((im.width * S if im.width < 200 else im.width, im.height * S if im.width < 200 else im.height), Image.NEAREST), (x, base - ch))
            x += cw + 8
    for label, fr in lines:
        row(label, fr, y); y += ch + 22
    row('4x master (native) | 1x x4 | 1x actual size', [master], y)
    # actual size and x4 next to the master
    x = 16 + g.width + 8 + cw + 8
    base = y + 16 + ch
    one = s1.crop((0, 0, CW, CH))
    sh.alpha_composite(one.resize((cw, ch), Image.NEAREST), (x, base - ch))
    sh.alpha_composite(one, (x + cw + 16, base - CH))
    sh.alpha_composite(Image.open('assets/sprites/victoria.png').convert('RGBA').crop((0, 0, 24, 32)), (x + cw + 16 + CW + 4, base - 32))
    sh.convert('RGB').save(out)
    print('wrote', out, sh.size)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'assets/sprites/delorean')
