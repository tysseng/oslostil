#!/usr/bin/env python3
"""Pixel buses, drawn at 2× on the 2 px grid and reduced 2:1 (see pixel2x.py and ART_BRIEF rule 4).

Red city bus, two drawn versions (the vector masters are tools/vehicles/road.py `city_bus`):
  bus-red       the door side, front on the RIGHT, waiting at the intro terminal, BUS_PPM 13.2 (158 × 48)
  bus-red-left  the other side (no doors), front on the LEFT, the bus that drives through the intro,
                drawn for 0.8 × BUS_PPM = 10.56 (127 × 38; its own drawing, not a scaled copy).
                Light layer `bus-red-left-light.png` (padded PAD px): a warm head-lamp glow with a light cone
                ahead, down onto the road, and a red tail-lamp glow as strong as the front (no beam).

Green regional bus (`city_bus(pal=GB, three_axle=True)`, 15 m, three axles):
  bus-green     door side, front on the RIGHT, waiting at the intro terminal, BUS_PPM 13.2 (198 × 48)

Look (Joakim, 29 Nov: variant A of b01, the same for both buses): continuous dark glazing with the vector's slanted
reflections, amber pixel-font destination signs, roof pods and doors (frame and panes) with rounded top corners.

Scale: SVG 50 units per metre → 2× master px = units × ppm / 25. x: units × s; y: measured up from the wheel
bottoms (SVG y 262 = canvas bottom). Straight edges are rounded to even numbers; curves keep exact points.
The left version is drawn nose-right like road.py and mirrored; its reflections are pre-flipped so they lean
the same way as on every other vehicle.

Usage: python3 tools/vehicles/pixel_buses.py [outdir]     → bus-red.*, bus-red-left.* (+ -light.png), bus-green.*
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from pixel2x import INK, Canvas2x, check_grid, check_haze, mix, quad, reduce, text, text_width, trim_bottom

RB = dict(red='#e0262d', red_hi='#f0525a', red_lo='#a8161c', glass='#1a1d24', shine='#4a5560', roof='#c8202a',
          skirt='#2a2c32', pod='#b81c24', arch='#1a1c22', tyre='#24262c', rim='#8b919c', hub='#5b616d')
# lime-green regional bus: road.py GB, same build; keys keep the red bus's names
GB = dict(RB, red='#8cc63f', red_hi='#b6e26a', red_lo='#5f9425', roof='#7ab32f', pod='#6fa52a')
BUS_PPM = 13.2
GROUND_U = 262                           # wheel-bottom y (units)
TOP_U, BOT_U = 98, 244                   # body top / bottom
# per model, from road.py city_bus: length, axles, doors (84 units wide, door side only), roof pods (180 wide)
MODELS = {
    'red': dict(L=600, axles=[150, 435], doors=[250, 490], pods=[80, 330], sign=[338, 122, 148, 32],
                route='130 SKØYEN', pal=RB),
    'green': dict(L=750, axles=[150, 212, 585], doors=[360, 640], pods=[90, 430], sign=[450, 122, 148, 32],
                  route='230 ILA', pal=GB),
}
POD_R = 6                                # roof pods: rounded top corners (2× px)
DOOR_R = (8, 6)                          # doors: rounded top corners of the frame and of each pane (2× px)
PAD = 40                                 # light layer padding (game px): room for the long cone ahead


def ev(v):
    return int(round(v / 2)) * 2


class Geo:
    """Unit → 2× master px for one ppm."""
    def __init__(self, ppm, model):
        self.s = ppm / 25
        self.m = MODELS[model]
        self.L_U = self.m['L']
        self.H2 = ev((GROUND_U - 82) * self.s)        # roof pods (y 82) at the top
        self.W2 = ev(self.L_U * self.s)

    def x(self, u):
        return ev(u * self.s)

    def y(self, u):
        return self.H2 - ev((GROUND_U - u) * self.s)

    def fx(self, u):          # exact, for curves
        return u * self.s

    def fy(self, u):
        return self.H2 - (GROUND_U - u) * self.s


def body_shape(g):
    """Nose on the right: big rounded front roof corner, small rear one, small bottom corners."""
    L, T, B = g.W2, g.y(TOP_U), g.y(BOT_U)
    rf, rr, rb = max(6, ev(34 * g.s)), max(4, ev(18 * g.s)), 4
    pts = [(rr, T), (L - rf, T)] + quad((L - rf, T), (L, T), (L, T + rf)) + [(L, B - rb)]
    pts += quad((L, B - rb), (L, B), (L - rb, B)) + [(rb, B)] + quad((rb, B), (0, B), (0, B - rb))
    pts += [(0, T + rr)] + quad((0, T + rr), (0, T), (rr, T))
    return pts


def pane(c, x, y, w, h, clip, flip, RB=RB):
    """A door pane: dark glass with the tram's two diagonal reflections (leaning '/' in the final view)."""
    c.rect(x, y, w, h, RB['glass'], clip=clip)
    sh, sh2 = mix(RB['glass'], RB['shine'], .8), mix(RB['glass'], RB['shine'], .45)
    f = (lambda px: x + w - (px - x)) if flip else (lambda px: px)
    c.poly([(f(px), py) for px, py in [(x + w * .2, y), (x + w * .45, y), (x + w * .12, y + h), (x, y + h), (x, y + h * .55)]], sh, clip=clip)
    c.poly([(f(px), py) for px, py in [(x + w * .58, y), (x + w * .68, y), (x + w * .36, y + h), (x + w * .26, y + h)]], sh2, clip=clip)


def lamps(g):
    """Lamp centres in nose-right master px: (front, rear)."""
    return (g.W2 - 5, g.fy(BOT_U - 26)), (5, g.fy(BOT_U - 40))


def pod_shape(x, w, y0, y1, r=POD_R):
    """Roof pod: rounded top corners, square bottom (it sits on the roof)."""
    return ([(x, y1), (x, y0 + r)] + quad((x, y0 + r), (x, y0), (x + r, y0)) + [(x + w - r, y0)]
            + quad((x + w - r, y0), (x + w, y0), (x + w, y0 + r)) + [(x + w, y1)])


def bus(ppm, left, model='red'):
    g = Geo(ppm, model)
    RB, L_U, AXLES_U, DOORS_U = g.m['pal'], g.L_U, g.m['axles'], g.m['doors']
    c = Canvas2x(g.W2, g.H2)
    L, T = g.W2, g.y(TOP_U)
    flip = left                                   # drawn nose-right, mirrored at the end
    d = -1 if flip else 1                         # reflections pre-flipped for the mirror
    m = c.poly(body_shape(g), RB['red'])
    # bands (road.py: roof 98–110, highlight 110–116, glazing 118–192, low line 192–196, skirt 230–244)
    gl0, gl1 = g.y(118), g.y(192)
    c.rect(0, 0, L, g.y(110), RB['roof'], clip=m)
    c.rect(0, g.y(110), L, max(2, gl0 - g.y(110)), RB['red_hi'], clip=m)
    c.rect(0, gl0, L, gl1 - gl0, RB['glass'], clip=m)
    c.rect(0, gl1, L, max(2, g.y(196) - gl1), RB['red_lo'], clip=m)
    c.rect(0, g.y(230), L, g.H2 - g.y(230), RB['skirt'], clip=m)
    # continuous glazing with the vector's slanted reflections every 90 units
    sh = mix(RB['glass'], RB['shine'], .55)
    for k in range(int(L_U / 90) + 1):
        px = 40 + k * 90
        pts = [(px, 120), (px + 26 * d, 120), (px + 6 * d, 190), (px - 20 * d, 190)]
        c.poly([(g.fx(a), g.fy(b)) for a, b in pts], sh, clip=m)
    # dark wheel arches cut into the body
    for a in AXLES_U:
        r = (27 + 9) * g.s
        cx, cy = g.fx(a), g.fy(GROUND_U - 27)
        c.poly([(cx - r, g.H2 + 2), (cx - r, cy)] + [(cx - r * math.cos(t * math.pi / 16), cy - r * math.sin(t * math.pi / 16)) for t in range(1, 16)]
               + [(cx + r, cy), (cx + r, g.H2 + 2)], RB['arch'], clip=m)
    # deep windscreen seen from the side, with its reflection
    ws = [(g.fx(L_U - 30), g.fy(TOP_U + 4)), (L + 4, g.fy(TOP_U + 4)), (L + 4, g.fy(BOT_U - 40)), (g.fx(L_U - 18), g.fy(BOT_U - 40))]
    c.poly(ws, RB['glass'], clip=m)
    cxw = g.fx(L_U - 13)
    c.poly([(cxw - 1 * g.s * d, g.fy(TOP_U + 24)), (cxw + 9 * g.s * d, g.fy(TOP_U + 24)), (cxw + 1 * g.s * d, g.fy(BOT_U - 60)), (cxw - 9 * g.s * d, g.fy(BOT_U - 60))],
           mix(RB['glass'], RB['shine'], .7), clip=m)
    c.outline_mask(m, INK)
    sign_x_u, sign_y_u, sign_w_u, sign_h_u = g.m['sign']
    if left:
        # This bus is smaller, so widen the sign to keep the route legible at the same pixel size.
        sign_x_u -= 16
        sign_w_u += 32
    sx, sy = g.x(sign_x_u), g.y(sign_y_u)
    sw, sh = g.x(sign_x_u + sign_w_u) - sx, g.y(sign_y_u + sign_h_u) - sy
    route = g.m['route']
    assert sw >= text_width(route) * 2 + 4, 'destination text does not fit the sign'
    c.rect(sx, sy, sw, sh, '#14161a', outline=INK, clip=m)
    # doors (door side only): body-coloured frame and two glazed leaves, all with rounded top corners
    # (DOOR_R: frame, panes; Joakim, 29 Nov), and a dark step
    if not left:
        dw = g.x(84)
        for du in DOORS_U:
            assert all(g.x(du) + dw <= g.fx(a) - 36 * g.s or g.x(du) >= g.fx(a) + 36 * g.s for a in AXLES_U), 'door on an arch'
            x, y0, y1 = g.x(du), g.y(TOP_U + 14), g.y(BOT_U - 6)
            fm = c.poly(pod_shape(x, dw, y0, y1, DOOR_R[0]), RB['red_lo'])
            c.outline_mask(fm, INK)
            lw = (dw - 10) // 2 // 2 * 2
            ph = g.y(BOT_U - 26) - y0
            mid = x + 4 + lw + 2                              # where the two leaves meet
            c.rect(mid - DOOR_R[1], y0, 2 * DOOR_R[1], DOOR_R[1] + 2, INK, clip=fm)   # no frame notch between the round tops
            for lx in (x + 4, x + dw - 4 - lw):
                pm = c.poly(pod_shape(lx - 2, lw + 4, y0 + 2, y0 + 2 + ph, DOOR_R[1]), RB['glass'])
                pane(c, lx, y0 + 4, lw, ph - 4, pm, flip, RB)
                c.outline_mask(pm, INK)
            c.rect(x + 2, y1 - 6, dw - 4, 2 if g.s < .5 else 4, RB['skirt'])
    # roof pods
    for pu in g.m['pods']:
        pm = c.poly(pod_shape(g.x(pu), g.x(180), 0, T + 2), RB['pod'])
        c.rect(g.x(pu), 2, g.x(180), 2, mix(RB['pod'], RB['red_hi'], .5), clip=pm)   # top-lit edge
        c.outline_mask(pm, INK)
    # wheels in front of the arches
    r = round(27 * g.s)
    for a in AXLES_U:
        cx, cy = g.fx(a), g.H2 - r
        c.circle(cx, cy, r, RB['tyre'], outline=INK)
        c.circle(cx, cy, r * .58, RB['rim'], outline=INK if r >= 13 else None)
        c.circle(cx, cy, r * .28, RB['hub'])
    # lamps: oval, taller than wide, low on the ends (front warm white, rear red)
    (fx_, fy_), (rx_, ry_) = lamps(g)
    c.ellipse(fx_, fy_, 4, 5, INK); c.ellipse(fx_, fy_, 2, 3, '#ffe9a8')
    c.ellipse(rx_, ry_, 4, 6, INK); c.ellipse(rx_, ry_, 2, 4, '#e0262f')
    if left:
        c.mirror()
        sx = g.W2 - sx - sw
    tw = text_width(route) * 2
    text_x = sx + (sw - tw) // 4 * 2
    text_y = sy + (sh - 10) // 4 * 2
    text(c, text_x, text_y, route, '#ffb21a')
    return c, g


def light_layer(w, h, front, rear):
    """Smooth glow (no dither) on a canvas padded PAD px; front/rear = lamp centres in 1× sprite px.
    Head lamp: a warm halo, a hot core and a light cone fanning ahead, tilted slightly down onto the road (it
    fades before the canvas edge). Tail lamp: an equally strong red halo and core, no beam. Everything is clipped
    at road level (the wheel bottoms)."""
    W, Hh = w + 2 * PAD, h + 2 * PAD
    fx, fy = front[0] + PAD, front[1] + PAD
    rx, ry = rear[0] + PAD, rear[1] + PAD
    ground = h + PAD                     # road level (wheel bottoms)
    ahead = -1 if fx < W / 2 else 1      # the cone points away from the body
    k = 4
    out = np.zeros((Hh, W, 4))

    def glow(draw, blur, strength, colour):
        m = Image.new('L', (W * k, Hh * k), 0)
        draw(ImageDraw.Draw(m))
        m = m.resize((W, Hh), Image.BOX).filter(ImageFilter.GaussianBlur(blur))
        a = np.array(m, float) / 255 * strength
        out[..., :3] = out[..., :3] * (1 - a[..., None]) + np.array(colour, float) * a[..., None]
        out[..., 3] = out[..., 3] * (1 - a) + a

    warm, hot_f = (255, 236, 186), (255, 248, 225)
    red, hot_r = (255, 60, 52), (255, 150, 140)
    # cone: from the lamp, widening ahead and tilted down (Joakim, 29 Nov): the upper edge drops to just above the
    # road at the far end, the lower edge meets the road early and runs on below it (clipped at the road below)
    tip = fx + ahead * (PAD - 2)
    cone = [(fx, fy - 1.5), (fx, fy + 1.5), (tip, ground + 16), (tip, ground - 2)]   # steeper: the far end lies on the road
    glow(lambda dr: dr.polygon([(x * k, y * k) for x, y in cone], fill=255), 1.6, .95, warm)
    xs = np.arange(W) + .5
    fade = np.where((xs - fx) * ahead > 0, np.clip(1 - np.abs(xs - fx) / (PAD - 1), 0, 1) ** .45, 1)
    out[..., 3] *= fade[None, :]
    glow(lambda dr: dr.ellipse([(fx - 6) * k, (fy - 7) * k, (fx + 6) * k, (fy + 7) * k], fill=255), 3.5, .95, warm)
    glow(lambda dr: dr.ellipse([(fx - 2.5) * k, (fy - 3.5) * k, (fx + 2.5) * k, (fy + 3.5) * k], fill=255), 1.2, .9, hot_f)
    glow(lambda dr: dr.ellipse([(rx - 6) * k, (ry - 7) * k, (rx + 6) * k, (ry + 7) * k], fill=255), 3.5, .95, red)
    glow(lambda dr: dr.ellipse([(rx - 2.5) * k, (ry - 3.5) * k, (rx + 2.5) * k, (ry + 3.5) * k], fill=255), 1.2, .9, hot_r)
    out[ground:, :, 3] = 0               # clip at road level: no light below the wheel bottoms
    img = np.zeros((Hh, W, 4), np.uint8)
    img[..., :3] = np.clip(np.round(out[..., :3]), 0, 255)
    img[..., 3] = np.clip(np.round(out[..., 3] * 255), 0, 255)
    return Image.fromarray(img, 'RGBA')


def build(name, ppm, left, out, light=False, model='red'):
    c, g = bus(ppm, left, model)
    bad = check_grid(c)
    assert bad == 0, f'{name}: {bad} mixed 2×2 blocks outside curves'
    full = reduce(c.img)
    bb = full.getbbox()
    one = trim_bottom(full)
    assert check_haze(one) == 0, 'alpha haze'
    out.mkdir(parents=True, exist_ok=True)
    c.img.save(out / f'{name}@2x.png')
    one.save(out / f'{name}.png')
    sign_x_u, sign_y_u, sign_w_u, sign_h_u = g.m['sign']
    if left:
        sign_x_u -= 16
        sign_w_u += 32
    sx, sy = g.x(sign_x_u), g.y(sign_y_u)
    sw, sh = g.x(sign_x_u + sign_w_u) - sx, g.y(sign_y_u + sign_h_u) - sy
    if left:
        sx = g.W2 - sx - sw
    meta = {'file': f'{name}.png', 'w': one.width, 'h': one.height, 'ppm': ppm, 'source': f'bus-{model}' + ('-left' if left else ''),
            'front': 'left' if left else 'right', 'roof': one.height - (g.y(TOP_U) // 2 - bb[1]),
            'sign': [sx // 2 - bb[0], sy // 2 - bb[1], sw // 2, sh // 2], 'light': None}
    if light:
        to1 = lambda p: ((g.W2 - p[0] if left else p[0]) / 2 - bb[0], p[1] / 2 - bb[1])
        f, r = (to1(p) for p in lamps(g))
        lt = light_layer(one.width, one.height, f, r)
        lt.save(out / f'{name}-light.png')
        meta['light'] = {'file': f'{name}-light.png', 'cell': list(lt.size), 'padding': PAD}
    (out / f'{name}.json').write_text(json.dumps(meta) + '\n')
    print(name, one.size, meta)
    return one


if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / 'assets' / 'vehicles' / 'pixel'
    build('bus-red', BUS_PPM, False, out)
    build('bus-red-left', round(BUS_PPM * .8, 2), True, out, light=True)
    build('bus-green', BUS_PPM, False, out, model='green')
