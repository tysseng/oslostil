#!/usr/bin/env python3
"""Trains: Vy-style green local train (FLIRT), the «tomatsuppe» (NSB type 69) and the airport express.

Usage: python3 tools/vehicles/trains.py  → assets/vehicles/hires/*.svg + .png
"""
from common import *  # noqa: F401,F403
from common import HIRES, H, INK, SW, Svg, bellows, bogie, check_clear, rect, render, window

# =====================================================================================
# Vy «grønt lokaltog» – Stadler FLIRT (type 75), dark green with grey roof
# =====================================================================================
FL = dict(green='#0f6153', green_hi='#1f7d6b', green_lo='#0a4339', roof='#c6cbd0', roof_lo='#9aa1a8',
          door='#17725f', door_frame='#2b3a3e', skirt='#1f2a2e')


def flirt_cab_window(svg, xn, sgn):
    """Cab: a dark grey mask that follows the nose at a constant perpendicular distance, with flat top and
    bottom and rounded corners on the nose side, and the single cab window sitting on top of it.
    xn = the car's nose end (x0 for the cab, xe for the tail); sgn = +1 nose left, -1 nose right."""
    top, bot = 69, 145                 # the side windows' frame band (glass 74–140)
    inset, rc = 36, 12                 # perpendicular distance to the nose outline (3× the old ~12), nose-side corner radius

    # nose outline relative to the nose end, bottom → top: straight lower part, then the quadratic curve
    p0, c, p1 = (14, 144), (52, 48), (170, 26)
    pts = [(4 + 10 * k / 20, 196 - 52 * k / 20) for k in range(20)]
    pts += [tuple((1 - t) ** 2 * p0[i] + 2 * (1 - t) * t * c[i] + t * t * p1[i] for i in (0, 1))
            for t in (k / 400 for k in range(401))]
    pts += [(170 + 4 * k, 26) for k in range(1, 40)]     # then the flat roof
    off = []                                              # offset inwards along the normal
    for i in range(1, len(pts) - 1):
        (xa, ya), (xb, yb) = pts[i - 1], pts[i + 1]
        dx, dy = xb - xa, yb - ya
        n = (dx * dx + dy * dy) ** .5
        if n == 0:
            continue
        off.append((pts[i][0] - dy / n * inset, pts[i][1] + dx / n * inset))   # (−dy, dx) points into the body

    def x_at(y):
        for (xa, ya), (xb, yb) in zip(off, off[1:]):
            if (ya - y) * (yb - y) <= 0 and ya != yb:
                return xa + (xb - xa) * (y - ya) / (ya - yb) * -1
        raise ValueError(y)

    edge = [(x, y) for x, y in off if top + rc < y < bot - rc]
    edge = [(x_at(bot - rc), bot - rc)] + edge[::-1][::-1] + [(x_at(top + rc), top + rc)]
    edge.sort(key=lambda p: -p[1])                        # bottom → top
    xb_, xt_ = x_at(bot), x_at(top)
    wx0 = round(xt_ + rc)                                 # window starts where the curve ends (top corner)
    wx1 = wx0 + round(.6 * 82)                           # 60 % of the earlier 82-unit width
    back = wx1 + 8                                        # the mask runs on 8 units behind the window
    X = lambda u: xn + sgn * u
    d = ' '.join([f'M{X(xb_ + rc):.1f},{bot}', f'Q{X(xb_):.1f},{bot} {X(edge[0][0]):.1f},{edge[0][1]:.1f}']
                 + [f'L{X(x):.1f},{y:.1f}' for x, y in edge[1::6]] + [f'L{X(edge[-1][0]):.1f},{edge[-1][1]:.1f}',
                 f'Q{X(xt_):.1f},{top} {X(xt_ + rc):.1f},{top}', f'L{X(back - 6)},{top}', f'Q{X(back)},{top} {X(back)},{top + 6}',
                 f'L{X(back)},{bot - 6}', f'Q{X(back)},{bot} {X(back - 6)},{bot}', 'Z'])
    l, r = (X(wx0), X(wx1)) if sgn > 0 else (X(wx1), X(wx0))
    return (f'<path d="{d}" fill="#2b3237" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
            + window_fixed_shine(svg, l, 74, r - l, 66))


def window_fixed_shine(svg, x, y, w, h, ref_w=78, glass='#1d2a33', shine='#4b6b78', rx=7):
    """Like common.window, but the reflections are laid out for a ref_w-wide side window and clipped, so a
    narrower window keeps the same reflection angle as the side windows."""
    k, r = 1.5, rx - 1.5                                  # clip to the glass inside the rounded frame
    cid = svg.clip(f'M{x + k + r},{y + k} H{x + w - k - r} A{r},{r} 0 0 1 {x + w - k},{y + k + r} V{y + h - k - r} '
                   f'A{r},{r} 0 0 1 {x + w - k - r},{y + h - k} H{x + k + r} A{r},{r} 0 0 1 {x + k},{y + h - k - r} '
                   f'V{y + k + r} A{r},{r} 0 0 1 {x + k + r},{y + k} Z')
    W = ref_w
    return (rect(x, y, w, h, glass, rx, sw=3) + f'<g clip-path="url(#{cid})">'
            f'<path d="M{x + W * .18:.1f},{y + 3} L{x + W * .42:.1f},{y + 3} L{x + W * .12:.1f},{y + h - 3} L{x + 3:.1f},{y + h - 3} L{x + 3:.1f},{y + h * .55:.1f} Z" fill="{shine}" opacity=".75"/>'
            f'<path d="M{x + W * .55:.1f},{y + 3} L{x + W * .64:.1f},{y + 3} L{x + W * .34:.1f},{y + h - 3} L{x + W * .25:.1f},{y + h - 3} Z" fill="{shine}" opacity=".45"/></g>')


def flirt_car(svg, x0, L, kind):
    """kind: 'cab' (nose on the left), 'mid', or 'tail' (nose on the right)."""
    top, bot = 26, 226
    nose = 170
    if kind == 'cab':
        d = (f'M{x0 + nose},{top} L{x0 + L - 14},{top} Q{x0 + L},{top} {x0 + L},{top + 14} L{x0 + L},{bot} '
             f'L{x0 + 34},{bot} Q{x0 + 2},{bot} {x0 + 4},{bot - 30} L{x0 + 14},{bot - 82} '
             f'Q{x0 + 52},{top + 22} {x0 + nose},{top} Z')
    elif kind == 'tail':
        xe = x0 + L
        d = (f'M{xe - nose},{top} L{x0 + 14},{top} Q{x0},{top} {x0},{top + 14} L{x0},{bot} '
             f'L{xe - 34},{bot} Q{xe - 2},{bot} {xe - 4},{bot - 30} L{xe - 14},{bot - 82} '
             f'Q{xe - 52},{top + 22} {xe - nose},{top} Z')
    else:
        d = f'M{x0 + 14},{top} L{x0 + L - 14},{top} Q{x0 + L},{top} {x0 + L},{top + 14} L{x0 + L},{bot} L{x0},{bot} L{x0},{top + 14} Q{x0},{top} {x0 + 14},{top} Z'
    cid = svg.clip(d)
    g = [f'<path d="{d}" fill="{FL["green"]}"/>', f'<g clip-path="url(#{cid})">']
    g.append(rect(x0 - 20, top - 10, L + 40, 50, FL['roof'], stroke=False))           # grey roof
    g.append(rect(x0 - 20, top + 34, L + 40, 6, FL['roof_lo'], stroke=False))
    g.append(rect(x0 - 20, top + 40, L + 40, 10, FL['green_hi'], stroke=False))       # light edge under the roof
    g.append(rect(x0 - 20, bot - 22, L + 40, 30, FL['green_lo'], stroke=False))       # darker lower edge
    g.append(rect(x0 - 20, 158, L + 40, 4, '#5fa898', stroke=False, extra=' opacity=".7"'))  # thin light line
    # windows and doors
    if kind == 'mid':
        doors, wins = [L * .22, L * .72], [L * .05, L * .37, L * .48, L * .59, L * .86]
    elif kind == 'cab':
        doors, wins = [L * .62], [L * .44, L * .78, L * .89]
    else:
        doors, wins = [L * .30], [L * .05, L * .16, L * .48]
    check_clear('flirt ' + kind, L, [d - 10 for d in doors], 104, wins, 78)
    for wx in wins:
        g.append(window(x0 + wx, 74, 78, 66, frame='#24363a'))
    for dx in doors:
        x = x0 + dx
        g.append(rect(x - 10, top + 30, 104, bot - top - 26, FL['door_frame'], 6, stroke=False))   # dark surround
        g.append(rect(x, top + 42, 41, bot - top - 46, FL['door'], 5, sw=3))
        g.append(rect(x + 43, top + 42, 41, bot - top - 46, FL['door'], 5, sw=3))
        g.append(window(x + 7, 80, 27, 74, rx=5))
        g.append(window(x + 50, 80, 27, 74, rx=5))
        g.append(rect(x + 30, 170, 24, 8, '#d8f3ea', 3, sw=2))                       # door button strip
    # cab: side window along the sloping nose
    if kind in ('cab', 'tail'):
        if kind == 'cab':
            g.append(flirt_cab_window(svg, x0, 1))
            g.append(f'<line x1="{x0 + 262}" y1="{top + 40}" x2="{x0 + 262}" y2="{bot - 6}" stroke="{FL["green_lo"]}" stroke-width="4"/>')
        else:
            xe = x0 + L
            g.append(flirt_cab_window(svg, xe, -1))
            g.append(f'<line x1="{xe - 262}" y1="{top + 40}" x2="{xe - 262}" y2="{bot - 6}" stroke="{FL["green_lo"]}" stroke-width="4"/>')
    g.append('</g>')
    g.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{SW + 1}" stroke-linejoin="round"/>')
    # roof equipment (AC units)
    for k, rx_ in enumerate([L * .3, L * .62] if kind == 'mid' else ([L * .5] if kind == 'cab' else [L * .32])):
        g.append(rect(x0 + rx_, top - 18, 150, 20, FL['roof_lo'], 6, sw=3))
        g.append(rect(x0 + rx_ + 14, top - 14, 40, 8, '#7d848c', 3, stroke=False))
        g.append(rect(x0 + rx_ + 90, top - 14, 40, 8, '#7d848c', 3, stroke=False))
    # skirt + underfloor boxes
    nx = x0 + (60 if kind == 'cab' else 30)
    g.append(rect(nx, bot - 2, L - 90 if kind != 'mid' else L - 60, 14, FL['skirt'], 4, sw=3))
    for bx in ([L * .35, L * .55] if kind == 'mid' else [L * .4]):
        g.append(rect(x0 + bx, bot + 8, 110, 16, '#3a3f48', 4, sw=3))
    svg.add(''.join(g))


def flirt_train(cars=3):
    svg = Svg()
    L, gap = 1000, 18
    kinds = ['cab'] + ['mid'] * (cars - 2) + ['tail']
    xs = [i * (L + gap) for i in range(cars)]
    # bogies: end bogies under the cabs, shared (Jacobs) bogies at the joints
    under = [bogie(xs[0] + 240)] + [bogie(x + L + gap / 2) for x in xs[:-1]] + [bogie(xs[-1] + L - 240)]
    svg.add(''.join(under))  # behind the body
    for x in xs[:-1]:
        svg.add(bellows(x + L - 6, gap + 12, 44, 222))
    for x, k in zip(xs, kinds):
        flirt_car(svg, x, L, k)
    w = cars * L + (cars - 1) * gap
    return svg.doc(w, H, 'Vy local train (FLIRT, green)'), w


# =====================================================================================
# NSB type 69 «tomatsuppe» – red/orange lower body, grey window band, orange doors
# =====================================================================================
TS = dict(red='#e2392b', red_lo='#b52a20', red_hi='#f0604e', grey='#b8bdc2', grey_lo='#8e959c', roof='#d3d6d9',
          door='#f47b29', door_lo='#c95e18', stripe='#e9e6e2')


# Cab nose (Joakim, 29 Nov, from the type 69 side-view drawing), in units from the nose end:
# a vertical lower front, a short slant back to the roof curve, a big rounded roof corner,
# two small slanted cab-side windows, and a square lamp box at the top of the front.
T69_NOSE = dict(foot=4, slant_y=130, curve_x=18, curve_y=76, roof_x=100, seam=108)
T69_CABWIN = [(22, 26, False), (58, 28, True)]   # (bottom-left x, width, rear edge vertical) of the two small cab windows
T69_CABWIN_Y = (76, 124)                   # their top / bottom


def t69_front_x(y):
    """x of the front outline (units from the nose end) on the slanted part."""
    n = T69_NOSE
    return n['foot'] + (n['curve_x'] - n['foot']) * (n['slant_y'] - y) / (n['slant_y'] - n['curve_y'])


def rounded_poly(pts, r):
    """Closed path through pts with each corner rounded by a quadratic of size r."""
    out, n = [], len(pts)
    for i in range(n):
        (xa, ya), (xb, yb), (xc, yc) = pts[i - 1], pts[i], pts[(i + 1) % n]
        def toward(x0_, y0_, x1, y1):
            dx, dy = x1 - x0_, y1 - y0_
            l = (dx * dx + dy * dy) ** .5
            k = min(r, l / 2) / l
            return x0_ + dx * k, y0_ + dy * k
        p, q = toward(xb, yb, xa, ya), toward(xb, yb, xc, yc)
        out.append(f'{"M" if i == 0 else "L"}{p[0]:.1f},{p[1]:.1f} Q{xb:.1f},{yb:.1f} {q[0]:.1f},{q[1]:.1f}')
    return ' '.join(out) + ' Z'


def t69_cab_window(svg, xn, sgn, bx, w, upright_rear=False, glass='#262b33', shine='#59656f', frame='#9da3a9'):
    """A small cab-side window leaning like the front. xn = nose end, sgn = +1 nose left, -1 nose right.
    The reflections always lean the same way as on the side windows, whichever end the cab is at."""
    y0, y1 = T69_CABWIN_Y
    k = (T69_NOSE['curve_x'] - T69_NOSE['foot']) / (T69_NOSE['slant_y'] - T69_NOSE['curve_y'])
    lean = k * (y1 - y0)
    X = lambda u: xn + sgn * u
    xr = bx + w + lean / 2                  # a vertical rear edge sits where the slanted one crosses mid-height
    pts = [(X(bx + lean), y0), (X(xr if upright_rear else bx + w + lean), y0), (X(xr if upright_rear else bx + w), y1), (X(bx), y1)]
    d = rounded_poly(pts, 6)
    cid = svg.clip(d)
    xl = min(p[0] for p in pts)
    W, h = 74, y1 - y0                      # reflections laid out like on a 74-unit side window
    s = f'<path d="{d}" fill="none" stroke="{frame}" stroke-width="10" stroke-linejoin="round"/>'
    s += f'<path d="{d}" fill="{glass}" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
    x, y = xl, y0
    s += (f'<g clip-path="url(#{cid})">'
          f'<path d="M{x + W * .18:.1f},{y + 3} L{x + W * .42:.1f},{y + 3} L{x + W * .12:.1f},{y + h - 3} L{x - 4:.1f},{y + h - 3} L{x - 4:.1f},{y + h * .55:.1f} Z" fill="{shine}" opacity=".75"/>'
          f'<path d="M{x + W * .55:.1f},{y + 3} L{x + W * .64:.1f},{y + 3} L{x + W * .34:.1f},{y + h - 3} L{x + W * .25:.1f},{y + h - 3} Z" fill="{shine}" opacity=".45"/></g>')
    return s


def t69_outline(x0, L, kind, top, bot):
    if kind == 'mid':
        return f'M{x0 + 12},{top} L{x0 + L - 12},{top} Q{x0 + L},{top} {x0 + L},{top + 12} L{x0 + L},{bot} L{x0},{bot} L{x0},{top + 12} Q{x0},{top} {x0 + 12},{top} Z'
    n = T69_NOSE
    xn, sgn = (x0, 1) if kind == 'cab' else (x0 + L, -1)
    xf = x0 + L if kind == 'cab' else x0                   # the flat (coupled) end
    X = lambda u: xn + sgn * u
    F = lambda u: xf - sgn * u
    return (f'M{X(n["roof_x"])},{top} L{F(12)},{top} Q{xf},{top} {xf},{top + 12} L{xf},{bot} '
            f'L{X(14)},{bot} Q{X(n["foot"])},{bot} {X(n["foot"])},{bot - 10} L{X(n["foot"])},{n["slant_y"]} '
            f'L{X(n["curve_x"])},{n["curve_y"]} Q{X(n["curve_x"] + 8)},{top} {X(n["roof_x"])},{top} Z')


def t69_car(svg, x0, L, kind):
    top, bot = 30, 226
    d = t69_outline(x0, L, kind, top, bot)
    cid = svg.clip(d)
    lamp = []
    if kind != 'mid':                                   # square lamp box behind the body (no lens: the light layer shines from it)
        xn, sgn = (x0, 1) if kind == 'cab' else (x0 + L, -1)
        lx0, lx1 = xn + sgn * 10, xn + sgn * 60
        lx, lw = min(lx0, lx1), abs(lx1 - lx0)
        lamp.append(rect(lx, 38, lw, 26, TS['roof'], 4, sw=4))   # bottom on the red band's bottom (y 64)
    g = lamp + [f'<path d="{d}" fill="{TS["red"]}"/>', f'<g clip-path="url(#{cid})">']
    g.append(rect(x0 - 20, top - 10, L + 40, 30, TS['roof'], stroke=False))          # light grey roof edge
    g.append(rect(x0 - 20, top + 20, L + 40, 14, TS['red'], stroke=False))           # red band under the roof
    g.append(rect(x0 - 20, top + 34, L + 40, 98, TS['grey'], stroke=False))          # grey window band
    g.append(rect(x0 - 20, top + 34, L + 40, 5, TS['grey_lo'], stroke=False))
    g.append(rect(x0 - 20, top + 128, L + 40, 6, TS['red_hi'], stroke=False))
    for y in (182, 196):                                                              # thin pinstripes
        g.append(rect(x0 - 20, y, L + 40, 3, TS['stripe'], stroke=False, extra=' opacity=".85"'))
    g.append(rect(x0 - 20, bot - 14, L + 40, 20, TS['red_lo'], stroke=False))
    # doors and windows. Cab: the door sits behind two side windows (as on the real train); tail = cab mirrored.
    DW, WW = 84, 74
    if kind == 'mid':
        doors = [L * .05, L - L * .05 - DW]              # symmetric doors, six windows evenly spaced between them
        n = 6
        gap = (doors[1] - doors[0] - DW - n * WW) / (n + 1)
        wins = [doors[0] + DW + gap + i * (WW + gap) for i in range(n)]
    else:
        # Joakim 29 Nov: rear door as on the middle car (same distance from the car end), four windows between
        # the doors with the middle car's gap, and one window centred between the cab windows and the front door.
        d2 = L - L * .05 - DW
        gap = (L - 2 * L * .05 - 2 * DW - 6 * WW) / 7      # the middle car's window gap
        d1 = d2 - 4 * WW - 5 * gap - DW
        cab_end = max(bx + w + 14 for bx, w, _ in T69_CABWIN) + 5   # rear of the last cab window incl. its frame
        cdoors = [d1, d2]
        cwins = [(cab_end + d1 - WW) / 2] + [d1 + DW + gap + i * (WW + gap) for i in range(4)]
        if kind == 'cab':
            doors, wins = cdoors, cwins
        else:
            doors, wins = [L - x - DW for x in cdoors], [L - x - WW for x in cwins]
    cab_extra = [] if kind == 'mid' else [(bx if kind == 'cab' else L - bx - w - 14) for bx, w, _ in T69_CABWIN]
    check_clear('type69 ' + kind, L, doors, DW, wins, WW, extra=cab_extra)
    if kind != 'mid':                                   # small windows and the cab seam must clear the first side window
        seam = T69_NOSE['seam']
        assert T69_CABWIN[-1][0] + T69_CABWIN[-1][1] + 14 <= seam - 4 and seam + 4 <= min(min(cwins), min(cdoors)), 'type69 cab crowding'
    for wx in wins:
        g.append(window(x0 + wx, 74, WW, 60, glass='#262b33', shine='#59656f', rx=6, frame='#9da3a9'))
    for dx in doors:
        x = x0 + dx
        g.append(rect(x, top + 22, DW, bot - top - 18, TS['door'], 5))
        g.append(f'<line x1="{x + 42}" y1="{top + 24}" x2="{x + 42}" y2="{bot - 2}" stroke="{INK}" stroke-width="3"/>')
        g.append(rect(x + 2, bot - 18, 80, 12, TS['door_lo'], 3, stroke=False))
        g.append(window(x + 9, 76, 25, 66, glass='#262b33', shine='#59656f', rx=5))
        g.append(window(x + 50, 76, 25, 66, glass='#262b33', shine='#59656f', rx=5))
    if kind != 'mid':                                   # cab: two small slanted windows (no panel seam, Joakim 29 Nov)
        xn, sgn = (x0, 1) if kind == 'cab' else (x0 + L, -1)
        for bx, w, up in T69_CABWIN:
            g.append(t69_cab_window(svg, xn, sgn, bx, w, up))
    g.append('</g>')
    g.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{SW + 1}" stroke-linejoin="round"/>')
    # roof ventilators
    for vx in [L * (.25 + .18 * i) for i in range(4)]:
        g.append(rect(x0 + vx, top - 10, 46, 12, '#9aa1a8', 5, sw=3))
    # underfloor
    for bx in [L * .32, L * .52]:
        g.append(rect(x0 + bx, bot + 2, 130, 18, '#3a3f48', 4, sw=3))
    svg.add(''.join(g))


def t69_train(cars=3):
    svg = Svg()
    L, gap = 900, 26
    kinds = ['cab'] + ['mid'] * (cars - 2) + ['tail']
    xs = [i * (L + gap) for i in range(cars)]
    for x in xs[:-1]:
        svg.add(bellows(x + L - 6, gap + 12, 60, 222))
    for x in xs:  # two bogies per car, drawn first so they sit behind the body
        svg.add(bogie(x + 150, 86, frame='#3b3f47') + bogie(x + L - 150, 86, frame='#3b3f47'))
    for i, (x, k) in enumerate(zip(xs, kinds)):
        t69_car(svg, x, L, k)
    w = cars * L + (cars - 1) * gap
    return svg.doc(w, H, 'NSB type 69 local train («tomatsuppe»)'), w


# =====================================================================================
# Airport express – silver with a long nose, charcoal mask and orange outlines
# =====================================================================================
AX = dict(silver='#aeb4ba', silver_hi='#c9ced3', silver_lo='#8b9198', roof='#d5d9dc', dark='#2c3036',
          band='#474d55', orange='#ff6a13')


def airport_car(svg, x0, L, kind):
    """kind: 'cab' (long nose on the left) or 'mid'. The tail cab is the cab mirrored (see airport_train)."""
    top, bot = 30, 226
    nose = 340
    if kind == 'cab':
        d = (f'M{x0 + nose},{top} L{x0 + L - 14},{top} Q{x0 + L},{top} {x0 + L},{top + 14} L{x0 + L},{bot} '
             f'L{x0 + 70},{bot} Q{x0 + 6},{bot} {x0 + 2},{bot - 36} Q{x0},{bot - 84} {x0 + 70},{bot - 112} '
             f'Q{x0 + 210},{top + 4} {x0 + nose},{top} Z')
    else:
        d = f'M{x0 + 14},{top} L{x0 + L - 14},{top} Q{x0 + L},{top} {x0 + L},{top + 14} L{x0 + L},{bot} L{x0},{bot} L{x0},{top + 14} Q{x0},{top} {x0 + 14},{top} Z'
    cid = svg.clip(d)
    g = [f'<path d="{d}" fill="{AX["silver"]}"/>', f'<g clip-path="url(#{cid})">']
    g.append(rect(x0 - 20, top - 10, L + 40, 38, AX['roof'], stroke=False))
    g.append(rect(x0 - 20, top + 28, L + 40, 9, AX['silver_lo'], stroke=False))
    for i in range(int(L / 26) + 2):  # orange hatched stripe along the roof edge
        x = x0 - 10 + i * 26
        g.append(f'<path d="M{x},{top + 37} L{x + 12},{top + 28} L{x + 22},{top + 28} L{x + 10},{top + 37} Z" fill="{AX["orange"]}"/>')
    g.append(rect(x0 - 20, top + 40, L + 40, 12, AX['silver_hi'], stroke=False))      # shine
    g.append(rect(x0 - 20, bot - 38, L + 40, 46, AX['dark'], stroke=False))           # charcoal lower band
    g.append(rect(x0 - 20, bot - 42, L + 40, 4, AX['silver_lo'], stroke=False))
    if kind == 'cab':
        # charcoal mask from the nose, along the cab, outlined in orange
        mask = (f'M{x0 + 24},{bot - 46} Q{x0 + 70},{bot - 112} {x0 + 170},{top + 58} L{x0 + 330},{top + 46} '
                f'L{x0 + 452},{top + 46} L{x0 + 452},{bot - 38} L{x0 + 60},{bot - 38} Q{x0 + 34},{bot - 38} {x0 + 24},{bot - 46} Z')
        g.append(f'<path d="{mask}" fill="{AX["dark"]}" stroke="{AX["orange"]}" stroke-width="9" stroke-linejoin="round"/>')
        # windscreen: a glass strip along the upper edge of the mask
        g.append(f'<path d="M{x0 + 96},{bot - 104} Q{x0 + 170},{top + 66} {x0 + 236},{top + 58} L{x0 + 242},{top + 82} '
                 f'Q{x0 + 180},{top + 90} {x0 + 118},{bot - 90} Z" fill="#1b2026" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>')
        g.append(f'<path d="M{x0 + 170},{top + 70} L{x0 + 196},{top + 64} L{x0 + 150},{top + 96} L{x0 + 132},{top + 102} Z" fill="#5d6a76" opacity=".7"/>')
        g.append(window(x0 + 240, 86, 62, 56, glass='#1b2026', shine='#5d6a76', rx=10))   # cab side window
        doors, wins = [L * .5, L * .86], [L * .63, L * .73]
    else:
        doors, wins = [L * .1, L * .8], [L * (.22 + .11 * i) for i in range(5)]
    g.append(rect(x0 + (L * .58 if kind == 'cab' else L * .2), 82, (L * .2 if kind == 'cab' else L * .56), 70, AX['band'], 10, stroke=False))
    check_clear('airport ' + kind, L, [d - 8 for d in doors], 106, wins, 74)
    for wx in wins:
        g.append(window(x0 + wx, 88, 74, 58, glass='#1b2026', shine='#5d6a76', rx=12))
    for dx in doors:
        x = x0 + dx
        g.append(rect(x, top + 44, 90, bot - top - 48, AX['dark'], 8, stroke=False, extra=f' stroke="{AX["orange"]}" stroke-width="8"'))
        g.append(window(x + 20, 86, 50, 62, glass='#1b2026', shine='#5d6a76', rx=8))
        g.append(rect(x + 30, 166, 30, 5, '#8b9198', 2, stroke=False))
    g.append('</g>')
    g.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="{SW + 1}" stroke-linejoin="round"/>')
    g.append(rect(x0 + (L * .45 if kind == 'cab' else L * .35), top - 14, 200, 16, '#b9bec3', 8, sw=3))  # roof fairing
    return ''.join(g)


def airport_train(cars=3):
    svg = Svg()
    L, gap = 1000, 18
    w = cars * L + (cars - 1) * gap
    xs = [i * (L + gap) for i in range(cars)]
    for x in xs:
        svg.add(bogie(x + 230, 96, frame='#2c3036') + bogie(x + L - 170, 96, frame='#2c3036'))
    for x in xs[:-1]:
        svg.add(bellows(x + L - 6, gap + 12, 48, 222))
    for i, x in enumerate(xs):
        if i == 0:
            svg.add(airport_car(svg, x, L, 'cab'))
        elif i == cars - 1:  # the tail cab is the front cab mirrored
            svg.add(f'<g transform="translate({2 * x + L},0) scale(-1,1)">{airport_car(svg, x, L, "cab")}</g>')
        else:
            svg.add(airport_car(svg, x, L, 'mid'))
    return svg.doc(w, H, 'Airport express train'), w


if __name__ == '__main__':
    render(HIRES, {
        'local-train-green.svg': flirt_train(3)[0],
        'local-train-green-cab.svg': flirt_train(2)[0],
        'local-train-tomato-soup.svg': t69_train(3)[0],
        'local-train-tomato-soup-cab.svg': t69_train(2)[0],
        'airport-express.svg': airport_train(3)[0],
        'airport-express-cab.svg': airport_train(2)[0],
    })
