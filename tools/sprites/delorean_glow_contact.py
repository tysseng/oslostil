#!/usr/bin/env python3
"""Contact sheet for the hub glow: wheel-fold frames x4, light background (sprite only) and a
dark night strip with delorean-light.png composited with screen. Victoria for scale.
Usage: python3 tools/sprites/delorean_glow_contact.py OUT.png [dir]"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

def screen(base, light):
    b = np.asarray(base.convert('RGB'), dtype=np.float32) / 255
    l = np.asarray(light, dtype=np.float32) / 255
    a = l[..., 3:4]
    out = 1 - (1 - b) * (1 - l[..., :3] * a)
    return Image.fromarray((out * 255).round().astype(np.uint8), 'RGB').convert('RGBA')

def main(out, d='assets/sprites/delorean'):
    d = Path(d); m = json.loads((d / 'delorean.json').read_text())
    sh = Image.open(d / 'delorean.png').convert('RGBA'); li = Image.open(d / 'delorean-light.png').convert('RGBA')
    CW, CH = m['cell']; P = m['light']['pad']; row = m['sprites']['car_wheels']['row']; n = m['sprites']['car_wheels']['frames']
    vic = Image.open('assets/sprites/victoria.png').convert('RGBA').crop((0, 0, 24, 32))
    S, LW, LH = 4, CW + 2 * P, CH + 2 * P
    strips = []
    for bg in ((233, 238, 242, 255), (22, 20, 40, 255)):
        strip = Image.new('RGBA', (n * LW + 30, LH), bg)
        strip.alpha_composite(vic, (2, P + CH - 32))
        for c in range(n):
            x = 30 + c * LW
            strip.alpha_composite(sh.crop((c * CW, row * CH, (c + 1) * CW, (row + 1) * CH)), (x + P, P))
            if bg[0] < 100:
                region = strip.crop((x, 0, x + LW, LH))
                strip.paste(screen(region, li.crop((c * LW, row * LH, (c + 1) * LW, (row + 1) * LH))), (x, 0))
        strips.append(strip)
    W, H = strips[0].width, sum(s.height for s in strips)
    outimg = Image.new('RGBA', (W, H))
    y = 0
    for s in strips:
        outimg.alpha_composite(s, (0, y)); y += s.height
    outimg.resize((W * S, H * S), Image.NEAREST).convert('RGB').save(out)
    print('wrote', out)

if __name__ == '__main__':
    main(*sys.argv[1:])
