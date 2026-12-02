#!/usr/bin/env python3
"""DeLorean-style gullwing car: PIXEL version from the vector master (tools/sprites/delorean.py).

Pipeline: each layer is rendered from the vector at 16 x game scale, then reduced to a
4 x master (4 x 4 blocks) and from that to the 1 x game sprite (4 x 4 blocks). Every
reduction keeps only the design's own colours (nearest palette colour, majority vote per
block, hard alpha); dark line colours (outline, frames, moldings) win a block when they
cover at least a quarter of it, so the 1 px outline and the window frames survive.

Scale: 1.5 x girl scale = 28.5 game px per metre (delorean.CAR_SCALE): ≈ 120 x 33 px.

Output (assets/sprites/delorean/):
  delorean.png        1 x sheet, cells 128 x 64, tyre bottoms on the bottom row, car centred
  delorean@4x.png     the same sheet at 4 x (the master the 1 x is reduced from)
  delorean.json       rows/frames/fps/anims, see LAYOUT below
Rows: 0 car, door opening (7 frames)   1 car, wheels folding (5 frames)
      2 layer: body closed + body open (2)   3 layer: door alone (7)   4 layer: wheels (5)
      5 layer: wheel wells (1)
Usage: python3 tools/sprites/delorean_pixel.py [outdir]
"""
import json, math, re, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
import delorean as D

CW, CH = 128, 64                       # 1 x cell
K1 = D.GAME_PPM / D.PPM                # ru -> 1 x px
VW, VH = CW / K1, CH / K1              # cell in ru
VX = (56 + 841) / 2 - VW / 2           # car centred
VY = D.GROUND - VH                     # tyre bottoms on the bottom row
VIEWC = (VX, VY, VW, VH)
STROKE_K = 1.25                        # outlines ≈ 1 game px at this scale
STROKE_MIN = 3.6

def hexrgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

PAL = sorted({hexrgb(v) for v in D.C.values()} | {hexrgb(D.INK), hexrgb('#4f575f')})
PAL_A = np.array(PAL, dtype=np.int32)
DARK = {hexrgb(c) for c in (D.INK, D.C['frame'], D.C['molding'], D.C['groove'])}
DARK_IDX = [i for i, c in enumerate(PAL) if c in DARK]

def thicken(svgtext):
    def f(m):
        return f'stroke-width="{max(float(m.group(1)) * STROKE_K, STROKE_MIN):.2f}"'
    return re.sub(r'stroke-width="([\d.]+)"', f, svgtext)

def render16(svgtext):
    with tempfile.TemporaryDirectory() as t:
        fs, fo = Path(t) / 'a.svg', Path(t) / 'a.png'
        fs.write_text(thicken(svgtext))
        subprocess.run(['rsvg-convert', '-w', str(CW * 16), '-h', str(CH * 16), '-o', str(fo), str(fs)], check=True)
        return np.array(Image.open(fo).convert('RGBA'))

def to_index(rgba):
    """palette index per pixel (-1 = transparent)."""
    rgb = rgba[..., :3].astype(np.int32)
    d = ((rgb[..., None, :] - PAL_A[None, None]) ** 2).sum(-1)
    idx = d.argmin(-1)
    idx[rgba[..., 3] < 128] = -1
    return idx

def reduce(idx, f=4):
    h, w = idx.shape
    b = idx.reshape(h // f, f, w // f, f).transpose(0, 2, 1, 3).reshape(h // f, w // f, f * f)
    out = np.full((h // f, w // f), -1, dtype=np.int64)
    n = f * f
    for y in range(h // f):
        for x in range(w // f):
            v = b[y, x]
            solid = v[v >= 0]
            if len(solid) * 2 < n:            # mostly transparent
                continue
            dark = np.isin(solid, DARK_IDX)
            if dark.sum() * 4 >= n:
                vals, cnt = np.unique(solid[dark], return_counts=True)
            else:
                vals, cnt = np.unique(solid[~dark] if (~dark).any() else solid, return_counts=True)
            out[y, x] = vals[cnt.argmax()]
    return out

def to_img(idx):
    h, w = idx.shape
    a = np.zeros((h, w, 4), np.uint8)
    m = idx >= 0
    a[m, :3] = PAL_A[idx[m]]
    a[m, 3] = 255
    return Image.fromarray(a, 'RGBA')

def frame(svgtext):
    i16 = to_index(render16(svgtext))
    i4 = reduce(i16, 4)
    i1 = reduce(i4, 4)
    return to_img(i4), to_img(i1)

ROWS = [
    ('car_door', [D.svg(th, 0, view=VIEWC) for th in D.DOOR_FRAMES], 8),
    ('car_wheels', [D.svg(0, ph, view=VIEWC) for ph in D.WHEEL_FRAMES], 8),
    ('layer_body', [D.svg(0, 0, ('body',), view=VIEWC), D.svg(1, 0, ('body',), view=VIEWC)], 0),
    ('layer_door', [D.svg(th, 0, ('door',), view=VIEWC) for th in D.DOOR_FRAMES], 8),
    ('layer_wheels', [D.svg(0, ph, ('wheels',), view=VIEWC) for ph in D.WHEEL_FRAMES], 8),
    ('layer_wells', [D.svg(0, 0, ('wells',), view=VIEWC)], 0),
]

def bbox(img):
    b = img.getbbox()
    return b

LIGHT_PAD = 16

def light(out):
    """soft white glow from the hubs (smooth, no dither), stronger the more they point down."""
    from PIL import ImageDraw, ImageFilter
    P = LIGHT_PAD
    LW, LH = CW + 2 * P, CH + 2 * P
    ncol = max(len(r[1]) for r in ROWS)
    sheet = Image.new('RGBA', (LW * ncol, LH * len(ROWS)), (0, 0, 0, 0))
    ss = 4                                   # draw supersampled, then blur
    for r, (name, svgs, _) in enumerate(ROWS):
        if name not in ('car_wheels', 'layer_wheels'):
            continue
        for c, phi in enumerate(D.WHEEL_FRAMES):
            g = D.hub_glow(phi)
            if g < 0.05:
                continue
            a = Image.new('L', (LW * ss, LH * ss), 0)
            dr = ImageDraw.Draw(a)
            t = math.radians(phi)
            for wx, wy in (D.FRONT_WHEEL, D.REAR_WHEEL):
                x = ((wx - VX) * K1 + P) * ss
                y = ((wy - VY) * K1 + P) * ss
                rx = D.RIM_R * K1 * ss * 1.25
                ry = max(D.RIM_R * K1 * ss * math.cos(t) * 1.25, 1.5 * ss)
                dr.ellipse((x - rx, y - ry, x + rx, y + ry), fill=255)            # the hub itself
                gy = (CH + P) * ss                                                  # pool on the ground
                dr.ellipse((x - rx * 1.4, gy - 2.5 * ss, x + rx * 1.4, gy + 2.5 * ss), fill=150)
                dr.polygon([(x - rx, y), (x + rx, y), (x + rx * 1.4, gy), (x - rx * 1.4, gy)], fill=90)  # light down
            a = a.resize((LW, LH), Image.LANCZOS).filter(ImageFilter.GaussianBlur(2.6))
            a = a.point(lambda v: int(min(255, v * 1.5 * g)))
            cell = Image.new('RGBA', (LW, LH), (232, 246, 255, 0))
            cell.putalpha(a)
            sheet.alpha_composite(cell, (c * LW, r * LH))
    sheet.save(out / 'delorean-light.png')

def main(out):
    out.mkdir(parents=True, exist_ok=True)
    ncol = max(len(r[1]) for r in ROWS)
    s1 = Image.new('RGBA', (CW * ncol, CH * len(ROWS)), (0, 0, 0, 0))
    s4 = Image.new('RGBA', (CW * 4 * ncol, CH * 4 * len(ROWS)), (0, 0, 0, 0))
    meta = {'cell': [CW, CH], 'ppm': D.GAME_PPM, 'scale_vs_girls': D.CAR_SCALE,
            'note': 'nose left; tyre bottoms on the bottom row of each cell; layers stack in the order wells, wheels, body, (person), door',
            'sprites': {}}
    for r, (name, svgs, fps) in enumerate(ROWS):
        boxes = []
        for c, sv in enumerate(svgs):
            im4, im1 = frame(sv)
            s4.alpha_composite(im4, (c * CW * 4, r * CH * 4))
            s1.alpha_composite(im1, (c * CW, r * CH))
            boxes.append(im1.getbbox())
        x0 = min(b[0] for b in boxes if b); x1 = max(b[2] for b in boxes if b)
        y0 = min(b[1] for b in boxes if b)
        meta['sprites'][name] = {'row': r, 'frames': len(svgs), 'fps': fps, 'w': x1 - x0, 'h': CH - y0,
                                 'x': x0}
    # the closed body: size and roof for standing
    body = s1.crop((0, 2 * CH, CW, 3 * CH))
    bb = body.getbbox()
    meta['car'] = {'w': bb[2] - bb[0], 'h': CH - bb[1], 'x': bb[0],
                   'door_angles': D.DOOR_FRAMES, 'wheel_angles': D.WHEEL_FRAMES}
    meta['light'] = {'file': 'delorean-light.png', 'pad': LIGHT_PAD, 'blend': 'screen',
                     'rows': ['car_wheels', 'layer_wheels'],
                     'note': 'hub glow, same rows/cols as the sheet; cell (128+2*pad) x (64+2*pad), '
                             'draw at (x - pad, y - pad) right after the wheels/car with screen'}
    light(out)
    s1.save(out / 'delorean.png'); s4.save(out / 'delorean@4x.png')
    (out / 'delorean.json').write_text(json.dumps(meta, indent=1))
    print('wrote', out, meta['car'])

if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else 'assets/sprites/delorean'))
