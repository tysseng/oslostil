#!/usr/bin/env python3
"""Karl Johan street v2 (British Oslo at night): the night masters of the landmarks and the generic Karl Johan
houses, placed in one row at one true scale on a dark green ground band like the old street's.

Layout, left → right (Joakim, 4 Dec):
  Slottet · wide air (30 m) · Nationaltheatret · air · Universitetet · air · corner house · Paleet · salmon house ·
  red-awnings house · ochre house · Grand · air · Stortinget · air (the street tiles, so this air meets Slottet)
The gaps ('air') stay empty for now: black background silhouettes or trees go there later.

Band: the old street's playfield band (oslo-classic-buildings.png): 41 px from y = 109 to the bottom (y = 149),
a teal line on top, dark green plinth, a dark divider at each building's edge and small dim doors under the
buildings (none in the gaps). The buildings stand on the band (their ground at y = 109) and are scaled so
the tallest (Grand's cupola) fits above it.

Tokyoslo (v3): the same street with the Tokyoslo versions (<name>.tokyo.svg from tools/landmarks/tokyoslo_dress.py),
the same size, layout, doors and dividers. Each Tokyo drawing is placed from its British building's visible left
edge in metres, so the two line up exactly even though roofs, pagodas and signs make the Tokyo drawings taller and
wider; anything that sticks out past the left edge of the image is drawn again at the right (the street tiles).

Drawn 1:1 in game pixels, 150 px tall, like the old street. Outputs:
  assets/backgrounds/oslo-classic-v2-buildings.svg   vector master (nests the night SVGs)
  assets/backgrounds/oslo-classic-v2-buildings.png   1 px = 1 game px, transparent sky
  assets/backgrounds/oslo-classic-v2-buildings.json  where each building and gap is, in game px
  assets/backgrounds/tokyoslo-v3-buildings.svg/.png/.json   the same for Tokyoslo
Usage: python3 tools/backgrounds/karljohan_v2.py  (after karljohan_houses.py, landmarks_night.py and tokyoslo_dress.py
in tools/landmarks)
"""
import json
import re
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
HIRES = ROOT / 'assets' / 'landmarks' / 'hires'
OUT = ROOT / 'assets' / 'backgrounds' / 'oslo-classic-v2-buildings'
OUT_TOKYO = ROOT / 'assets' / 'backgrounds' / 'tokyoslo-v3-buildings'

H = 150
BAND_TOP = 109              # teal line; the plinth below it runs to the bottom row
PXM = 2.2                   # game px per metre: Grand's cupola (≈ 47 m) fits above the band
AIR, TIGHT = 18.0, 1.0                  # gaps in metres

WIDE = 30.0                 # Slottet → Nationaltheatret (Joakim, 4 Dec: more space there)
LAYOUT = ['slottet', WIDE, 'nationaltheatret', AIR, 'universitetet', AIR, 'kj-corner', TIGHT, 'kj-paleet', TIGHT,
          'kj-salmon', TIGHT, 'kj-awnings', TIGHT, 'kj-ochre', TIGHT, 'grand', AIR, 'stortinget', AIR]

C = dict(line='#1d4a4e', plinth='#071a1c', divider='#031010', door='#041011', transom='#7a6438')
C_TOKYO = dict(line='#4a1c2a', plinth='#14050c', divider='#0a0206', door='#0a0306', transom='#1e0a10')   # dark doors
DOOR_EVERY = 40             # px


def master(name, style='night'):
    """<name>.<style>.svg of one building, its viewBox (metres) and its visible left/right edge in metres."""
    svg = (HIRES / f'{name}.{style}.svg').read_text(encoding='utf-8')
    vx, vy, vw, vh = map(float, re.search(r'viewBox="([^"]+)"', svg).group(1).split())
    png = Image.open(HIRES / f'{name}.{style}.png')
    l, t, r, _ = png.getchannel('A').getbbox()
    k = png.width / vw                                   # PNG px per metre (20)
    inner = re.sub(r'^<svg[^>]*>|</svg>$', '', svg)
    return dict(inner=inner, vb=(vx, vy, vw, vh), left=vx + l / k, right=vx + r / k, top=-(vy + t / k))


def door(x, c=C):
    """The old street's door: 7 px wide, rounded top corners, amber transom, standing on the bottom row."""
    return (f'<path d="M{x + 1} 135h5v1h1v14h-7v-14h1z" fill="{c["door"]}"/>'
            f'<rect x="{x + 1}" y="136" width="5" height="2" fill="{c["transom"]}"/>')


def nest(m, left, PXM=PXM):
    vx, vy, vw, vh = m['vb']
    top = BAND_TOP + vy * PXM                            # its ground (y = 0) on the band line
    return (f'<svg x="{left:.2f}" y="{top:.2f}" width="{vw * PXM:.2f}" height="{vh * PXM:.2f}" '
            f'viewBox="{vx} {vy} {vw} {vh}" overflow="visible">{m["inner"]}</svg>')


def build(style='night'):
    """The street in one style ('night' = British v2, 'tokyo' = Tokyoslo v3). Positions always come from the
    British night masters, so both styles line up."""
    c = C if style == 'night' else C_TOKYO
    parts, band, items = [], [], []
    x = 0.0                                              # cursor in game px
    for it in LAYOUT:
        if not isinstance(it, str):
            w = it * PXM
            items.append({'kind': 'gap', 'x': round(x, 1), 'w': round(w, 1)})
            x += w
            continue
        brit = master(it)                                # placement: the British building's edges in metres
        m = brit if style == 'night' else master(it, style)
        w = (brit['right'] - brit['left']) * PXM
        left = x - (brit['left'] - m['vb'][0]) * PXM     # where the nested viewBox starts
        parts.append((left, m))
        x0, x1 = round(x), round(x + w)
        band.append(f'<rect x="{x0}" y="{BAND_TOP + 1}" width="1" height="{H - BAND_TOP - 1}" fill="{c["divider"]}"/>')
        band.append(f'<rect x="{x1 - 1}" y="{BAND_TOP + 1}" width="1" height="{H - BAND_TOP - 1}" fill="{c["divider"]}"/>')
        n = max(1, round((x1 - x0) / DOOR_EVERY))
        for i in range(n):
            band.append(door(round(x0 + (x1 - x0) * (i + .5) / n) - 4, c))
        items.append({'kind': 'building', 'name': it, 'x': x0, 'w': x1 - x0, 'h': round(m['top'] * PXM)})
        x += w
    W = round(x)
    nested = [nest(m, left) for left, m in parts]
    for left, m in parts:                                # the street tiles: what sticks out on one side comes
        if left + (m['left'] - m['vb'][0]) * PXM < 0:    # back in on the other
            nested.append(nest(m, left + W))
        if left + (m['right'] - m['vb'][0]) * PXM > W:
            nested.append(nest(m, left - W))
    title = 'Karl Johan street v2, British Oslo at night' if style == 'night' else 'Karl Johan street v3, Tokyoslo'
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
           f'<title>{title}</title>'
           f'<rect x="0" y="{BAND_TOP}" width="{W}" height="{H - BAND_TOP}" fill="{c["plinth"]}"/>'
           f'<rect x="0" y="{BAND_TOP}" width="{W}" height="1" fill="{c["line"]}"/>'
           f'{"".join(band)}{"".join(nested)}</svg>')
    return svg, W, items


def main():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        br = p.chromium.launch()
        for style, out in (('night', OUT), ('tokyo', OUT_TOKYO)):
            svg, W, items = build(style)
            out.parent.mkdir(parents=True, exist_ok=True)
            out.with_suffix('.svg').write_text(svg, encoding='utf-8')
            pg = br.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
            pg.set_content(f'<html><body style="margin:0;background:transparent">{svg}</body></html>')
            pg.locator('svg').first.screenshot(path=str(out.with_suffix('.png')), omit_background=True)
            pg.close()
            out.with_suffix('.json').write_text(json.dumps({'w': W, 'h': H, 'band_top': BAND_TOP, 'px_per_m': PXM,
                                                            'items': items}, indent=1), encoding='utf-8')
            print('wrote', out.with_suffix('.svg'), '+ .png + .json', f'({W} × {H})')
        br.close()


if __name__ == '__main__':
    main()
