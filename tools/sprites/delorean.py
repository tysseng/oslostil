#!/usr/bin/env python3
"""DeLorean-style gullwing car: VECTOR master (step 1 of 2; the pixel version comes later).

Side view, nose to the LEFT. Traced from inspiration/cars/delorean1.avif (closed doors,
facing left; checked against silhouettes/delorean-black.png and delorean.gif), colours
from «delorean doors2» (brushed stainless steel, black lower trim). No badges or logos.

Units: «ru» = pixels of the 900 px reference image; 187 ru per metre. The car is
4.21 m long; it is drawn at 1.5 × girl scale (28.5 px/m), so ≈ 120 × 33 game px.

Layers (each its own <g id=…> in every SVG, back to front):
  wheelwells  dark arch insides (visible when the wheels fold)
  wheels      rear + front wheel; fold by turning about the long axis:
              bottom goes in under the car, top comes out (BTTF hover mode)
  body        everything except the door; the door opening shows the interior
  door        the gullwing door, hinged at the roof centre line. Opening is modelled
              as a turn about the long axis using a 3-band cross-section (roof skin,
              glass, lower door), so the roof skin and the inside trim show when open.

Usage: python3 tools/sprites/delorean.py [outdir]
       (default assets/sprites/delorean/vector; writes SVGs + PNG previews)
Needs: shapely (pip install shapely), rsvg-convert for the PNG previews.
"""
import math, subprocess, sys
from pathlib import Path
from shapely.geometry import Polygon, MultiPolygon, box, Point
from shapely.ops import unary_union
from shapely import affinity

PPM = 187.0            # ru per metre
CAR_SCALE = 1.5        # the car is drawn 1.5 × girl scale (Joakim, 2 Dec: «at least 50 % larger»)
GAME_PPM = 19 * CAR_SCALE   # game px per metre for this car -> 4.21 m ≈ 120 game px
GROUND = 427.5         # ru, tyre bottoms
HINGE_Y = 210.0        # roof centre line (gullwing hinge) in side view
INK = '#151a22'

# ---------------- palette (from «delorean doors2») ----------------
C = dict(
    steel_hi='#f1f4f6', steel='#d3d9de', steel_mid='#b4bcc3', steel_lo='#8d969e',
    steel_dk='#6a737b', trim='#1d1f24', trim_hi='#3a3e45', molding='#24272d',
    glass_top='#55606c', glass_bot='#2c333c', glass_ref='#8796a4', glass_far='#46515d',
    small_glass='#6b7886', frame='#16181c',
    tyre='#1f2023', tread='#3b3e44', groove='#25272b',
    rim_hi='#e4e8eb', rim='#bcc3c9', rim_lo='#868e96', slot='#4f565e',
    well='#0d0f12', interior='#1b1d22', seat='#3d4148', seat_hi='#565b63',
    dash='#2a2d33', inner_panel='#7a8089', inner_dark='#565b63', headliner='#4a4e56',
    amber='#e8892c', red='#d23a3f', lamp='#e7ebee',
    glow_hi='#ffffff', glow_mid='#d9f2ff', glow_lo='#b8e2ff',   # hubs glowing in hover mode
)

# ---------------- geometry helpers ----------------
def ellipse(cx, cy, rx, ry, n=96, a0=0, a1=360):
    pts = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        pts.append((cx + rx * math.cos(a), cy + ry * math.sin(a)))
    return pts

def arc_top(cx, cy, rx, ry, n=48):
    """points from the right end (angle 0) over the top to the left end (screen y down)."""
    return [(cx + rx * math.cos(math.radians(-a)), cy + ry * math.sin(math.radians(-a)))
            for a in [180 * i / n for i in range(n + 1)]]

def rounded(poly, r):
    return poly.buffer(-r, join_style=1).buffer(r, join_style=1) if r > 0 else poly

def path_d(geom):
    if geom.is_empty:
        return ''
    geoms = geom.geoms if hasattr(geom, 'geoms') else [geom]
    out = []
    for g in geoms:
        if g.geom_type != 'Polygon':
            continue
        for ring in [g.exterior, *g.interiors]:
            cs = list(ring.coords)
            out.append('M' + ' L'.join(f'{x:.2f},{y:.2f}' for x, y in cs[:-1]) + 'Z')
    return ' '.join(out)

def fill(geom, color, stroke=None, sw=0, extra=''):
    d = path_d(geom)
    if not d:
        return ''
    s = f' stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"' if stroke else ''
    return f'<path d="{d}" fill="{color}" fill-rule="evenodd"{s}{extra}/>'

def line(pts, color, sw, extra=''):
    d = 'M' + ' L'.join(f'{x:.2f},{y:.2f}' for x, y in pts)
    return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"{extra}/>'

# ---------------- the shape (ru, traced from delorean1) ----------------
FRONT_WHEEL = (213.0, 371.0)
REAR_WHEEL = (669.0, 371.0)
TYRE_R, RIM_R, TYRE_W = 56.5, 35.0, 38.0
FRONT_ARCH = (214.0, 372.0, 61.0, 64.0)
REAR_ARCH = (672.0, 372.0, 72.0, 80.0)

def body_outline():
    top = bonnet() + [(300, 267)] + ROOF + rear_deck() + [(833, 298), (836, 302), (840, 306), (841, 330), (838, 340), (830, 346),
           (800, 357), (770, 368), (756, 378), (746, 382), (744, 376)]
    rear_arch = arc_top(*REAR_ARCH)
    mid = [(600, 395), (590, 397.5), (290, 398), (277, 397), (275, 385)]
    front_arch = arc_top(*FRONT_ARCH)
    front = [(152, 386), (130, 385.5), (100, 384.5), (83, 383), (78, 378), (86, 368),
             (88, 358), (70, 353), (62, 350), (56, 343), (56, 327), (63, 322), (66, 312),
             (72, 300)]
    return Polygon(top + rear_arch + mid + front_arch + front).buffer(0)

ROOF = [(450, 209), (458, 207.2), (500, 205.5), (540, 204.2), (580, 204), (608, 205.5)]
REAR_SLOPE = (243.5 - 214) / (752 - 622)      # the quarter window's top edge

def bonnet():
    # hood from the nose to the windshield base, bulging slightly UP (delorean.gif)
    (x0, y0), (x1, y1), bulge = (92, 295), (296, 269), 2.6
    pts = []
    for i in range(13):
        t = i / 12
        pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - bulge * 4 * t * (1 - t)))
    return pts

def deck_y(x):            # straight rear top line, parallel to the quarter window top
    return ROOF[-1][1] + (x - ROOF[-1][0]) * REAR_SLOPE

def rear_deck():
    # from the roof end straight to the tail, then a rounded corner down to the rear plate
    xe, r = 833.0, 10.0
    pts = [(x, deck_y(x)) for x in (640, 700, 760, xe - r)]
    for i in range(1, 7):
        a = math.radians(90 * i / 6)
        pts.append((xe - r + r * math.sin(a), deck_y(xe - r) + r * (1 - math.cos(a))))
    return pts + [(xe, deck_y(xe) + 14)]

def roof_y(x):
    if x <= ROOF[0][0]:
        return ROOF[0][1]
    for (xa, ya), (xb, yb) in zip(ROOF, ROOF[1:]):
        if xa <= x <= xb:
            return ya + (yb - ya) * (x - xa) / (xb - xa)
    return ROOF[-1][1]

def follow(off_a, off_r, x0, x1):
    # an edge along the windshield line (offset off_a), then along the roof (offset off_r)
    pts, x = [], x0
    while x <= x1:
        pts.append((x, max(apillar_y(x) + off_a, roof_y(x) + off_r)))
        x += 2
    return pts

def apillar_y(x):          # outer windshield line
    return 267 + (x - 300) * (-58 / 150)

def door_outline():
    pts = follow(13, 4, 318, 585) + [(586, 268), (583, 285), (576, 300), (562, 322), (540, 345), (515, 362.5),
            (352, 362.5)]
    return rounded(Polygon(pts).buffer(0), 2)

def door_window():
    # front edge parallel to the windshield, top parallel to the roof, like the door
    x0 = 300 + (267 + 20 - 276) * 150 / 58          # where the front edge meets the sill
    return rounded(Polygon(follow(20, 15, x0, 568) + [(568, 263), (561, 270.5), (x0 + 4, 276)]), 4)

def small_window():
    return rounded(Polygon([(404, 273.5), (447, 254), (466, 247.5), (511, 246.5),
                            (521, 251), (533, 270), (533, 273.5)]), 3)

def mirror():
    return rounded(Polygon([(344, 279), (350, 271), (368, 263), (383, 262), (387, 270),
                            (383, 282), (362, 284)]), 2)

def quarter_window():
    return rounded(Polygon([(622, 214), (752, 243.5), (766, 249.5), (769, 257), (766, 263.5),
                            (632, 263.5)]), 3)

# ---------------- body layer ----------------
def body_layer(door_open):
    sil = body_outline()
    door = door_outline()
    shell = sil.difference(door) if door_open else sil
    out = []
    # base steel, two-tone like the reference: bright upper, darker brushed lower
    upper = shell.intersection(box(0, 0, 900, 313))
    lower = shell.intersection(box(0, 313, 900, 900))
    out.append(fill(upper, 'url(#steelUp)'))
    out.append(fill(lower, 'url(#steelLo)'))
    # black trim: rocker, bumpers, valances
    black = unary_union([box(0, 362.5, 900, 900),
                         box(0, 326, 96, 356), box(0, 356, 152, 900),
                         box(806, 300.5, 900, 900), box(744, 347, 900, 900)])
    out.append(fill(shell.intersection(black), C['trim']))
    out.append(fill(shell.intersection(box(0, 362.5, 900, 366)), C['trim_hi']))
    # beltline molding + marker strips
    out.append(fill(shell.intersection(box(262, 311.5, 612, 316)), C['molding']))
    out.append(fill(shell.intersection(box(96, 325, 160, 329.5)), C['molding']))
    out.append(fill(shell.intersection(box(104, 326, 140, 330)), C['amber']))
    out.append(fill(shell.intersection(box(728, 301, 806, 305.5)), C['molding']))
    out.append(fill(shell.intersection(box(762, 302, 800, 306.5)), C['red']))
    # rear plate: the vertical tail panel, a darker grey
    out.append(fill(shell.intersection(box(812, 0, 900, 300.5)), 'url(#plate)'))
    out.append(line([(812, deck_y(812) + 1.5), (812, 300.5)], C['trim'], 2))
    # nose: headlamp face and hood edge
    lamp = Polygon([(72, 301), (91, 297), (93, 324), (64, 323), (66, 312)])
    out.append(fill(lamp.intersection(sil), 'url(#lamp)'))
    out.append(line([(92.5, 296), (93.5, 325)], C['steel_dk'], 1.6))
    # A-pillar: thin steel edge, then the black windshield trim
    band = Polygon(follow(4, 0, 300, 478) + follow(13, 4, 300, 478)[::-1])
    band = band.intersection(sil).intersection(box(306, 0, 900, 271))
    band = band.difference(door if door_open else Polygon())
    out.append(fill(band, C['frame']))
    # B-pillar vent slot
    vent = rounded(box(592, 213, 607, 265), 4)
    out.append(fill(vent, C['frame']))
    out.append(fill(rounded(box(595.5, 217, 603.5, 261), 2), C['trim_hi']))
    # rear quarter window with its louver block
    q = quarter_window()
    out.append(fill(q, C['frame']))
    out.append(fill(q.buffer(-3.5), 'url(#glass)'))
    louv = q.intersection(box(748, 0, 900, 900))
    out.append(fill(louv, C['frame']))
    for x in (752, 757, 762):
        out.append(line([(x, 246), (x, 262)], C['trim_hi'], 1.4))
    # arch lips (fender flares), a lighter edge round each wheel arch
    for (cx, cy, rx, ry) in (FRONT_ARCH, REAR_ARCH):
        lip = Polygon(ellipse(cx, cy, rx + 6, ry + 6)).difference(Polygon(ellipse(cx, cy, rx, ry)))
        lip = lip.intersection(shell).intersection(box(0, 0, 900, 362.5))
        out.append(fill(lip, C['steel_hi']))
    # interior through the door opening
    if door_open:
        out.append(interior())
    # outlines
    out.append(fill(sil, 'none', INK, 5))
    if door_open:
        out.append(fill(door, 'none', INK, 2.6))
    return '\n'.join(out)

def interior():
    door = door_outline()
    out = [fill(door, C['interior'])]
    # far-side glass seen through the cabin
    far = door_window().union(Polygon([(318, 272), (448, 222), (452, 260), (330, 285)]))
    far = far.intersection(door).intersection(box(0, 0, 900, 274))
    out.append(fill(far, C['glass_far']))
    # dashboard and steering wheel
    dash = Polygon([(322, 280), (420, 268), (432, 276), (430, 300), (340, 304)]).intersection(door)
    out.append(fill(dash, C['dash']))
    out.append(fill(Polygon(ellipse(436, 284, 7, 20)).difference(Polygon(ellipse(436, 284, 3.5, 15))), C['seat']))
    # seat: cushion, back leaning to the rear, headrest
    cushion = rounded(Polygon([(452, 330), (530, 322), (540, 332), (536, 346), (458, 348)]), 5)
    back = rounded(Polygon([(510, 328), (528, 248), (548, 246), (552, 256), (540, 334)]), 6)
    head = rounded(Polygon([(526, 244), (530, 226), (550, 226), (551, 246)]), 5)
    for g, col in ((cushion, C['seat']), (back, C['seat']), (head, C['seat'])):
        out.append(fill(g.intersection(door), col))
    out.append(fill(back.intersection(box(0, 0, 532, 900)).intersection(door), C['seat_hi']))
    # sill
    out.append(fill(door.intersection(box(0, 352, 900, 900)), C['dash']))
    return '\n'.join(out)

# ---------------- door layer ----------------
# cross-section through the door: (h below hinge, z out from the car centre), metres.
H = [0.0, (219 - HINGE_Y) / PPM, (272 - HINGE_Y) / PPM, (363.5 - HINGE_Y) / PPM]
Z = [0.0, 0.30, 0.48, 0.56]
BAND_NAMES = ['roof', 'glass', 'lower']

def band_map(k, theta):
    """affine map (side-view ru) for band k when the door is open by theta degrees."""
    t = math.radians(theta)
    s = (Z[k + 1] - Z[k]) / (H[k + 1] - H[k])
    # z(h) = Z[k] + s (h - H[k]);  y_up(h) = z sin t - h cos t ;  y_scr = HINGE_Y - y_up*PPM
    # with h = (y - HINGE_Y)/PPM:  y_scr = a*y + b
    a = -(s * math.sin(t) - math.cos(t))
    b0 = (Z[k] - s * H[k]) * math.sin(t)
    # y_scr = HINGE_Y - PPM*(b0 + (s sin t - cos t) h)
    def f(y):
        h = (y - HINGE_Y) / PPM
        return HINGE_Y - PPM * (b0 + (s * math.sin(t) - math.cos(t)) * h)
    yb = f(HINGE_Y)
    return a, yb - a * HINGE_Y          # y' = a*y + c

def band_info(k, theta):
    t = math.radians(theta)
    s = (Z[k + 1] - Z[k]) / (H[k + 1] - H[k])
    nz = math.cos(t) - math.sin(t) * s          # outward normal towards the viewer?
    hm, zm = (H[k] + H[k + 1]) / 2, (Z[k] + Z[k + 1]) / 2
    depth = zm * math.cos(t) + hm * math.sin(t)
    return nz > 0, depth

def door_faces():
    """door artwork in closed side-view coordinates: (outer list, inner list) of (geom, colour)."""
    d = door_outline()
    win, sw = door_window(), small_window()
    outer = [
        (d.intersection(box(0, 0, 900, 313)), 'url(#steelUp)'),
        (d.intersection(box(0, 313, 900, 900)), 'url(#steelLo)'),
        (d.intersection(box(0, 311.5, 900, 316)), C['molding']),
        (d.intersection(box(505, 316, 530, 320.5)), C['molding']),
        (win, C['frame']),
        (win.buffer(-4), 'url(#glass)'),
        (sw, C['frame']),
        (sw.buffer(-2.6), C['small_glass']),
        (mirror(), C['trim']),
        (Point(557, 283).buffer(2.6), C['steel_lo']),
    ]
    inner = [
        (d, C['inner_panel']),
        (d.intersection(box(0, 0, 900, 219)), C['headliner']),
        (d.intersection(box(0, 330, 900, 337)), C['inner_dark']),        # armrest line
        (d.intersection(box(0, 355, 900, 900)), C['steel_mid']),          # sill lip
        (win, C['frame']),
        (win.buffer(-4), C['glass_far']),
        (sw, C['frame']),
        (sw.buffer(-2.6), C['small_glass']),
    ]
    return outer, inner

def door_layer(theta):
    d = door_outline()
    outer, inner = door_faces()
    bands = []
    for k in range(3):
        y0, y1 = HINGE_Y + H[k] * PPM, HINGE_Y + H[k + 1] * PPM
        clip = box(0, y0 - (50 if k == 0 else 0), 900, y1 + (60 if k == 2 else 0))
        a, c = band_map(k, theta)
        facing_out, depth = band_info(k, theta)
        bands.append((depth, k, clip, a, c, facing_out))
    out = []
    for depth, k, clip, a, c, facing_out in sorted(bands):
        faces = outer if facing_out else inner
        def tf(g):
            return affinity.affine_transform(g, [1, 0, 0, a, 0, c])
        for g, col in faces:
            gg = g.intersection(clip)
            if gg.is_empty or gg.area < 0.5:
                continue
            out.append(fill(tf(gg), col))
        out.append(fill(tf(d.intersection(clip)), 'none', INK, 2.2 if theta else 0.01))
    out.append(fill(door_shape(theta), 'none', INK, 4))
    return '\n'.join(out)

def door_shape(theta):
    d = door_outline()
    parts = []
    for k in range(3):
        y0, y1 = HINGE_Y + H[k] * PPM, HINGE_Y + H[k + 1] * PPM
        clip = box(0, y0 - (50 if k == 0 else 0), 900, y1 + (60 if k == 2 else 0))
        a, c = band_map(k, theta)
        parts.append(affinity.affine_transform(d.intersection(clip), [1, 0, 0, a, 0, c]).buffer(0.3))
    return unary_union(parts).buffer(-0.3)

# ---------------- wheels ----------------
def wheel(cx, cy, phi):
    """phi = 0 upright … 90 folded flat (bottom in under the car, top out)."""
    t = math.radians(phi)
    c, s = math.cos(t), math.sin(t)
    out = []
    ry = max(TYRE_R * c, 0.01)
    outer = Polygon(ellipse(cx, cy, TYRE_R, ry))
    inner = affinity.translate(outer, 0, -TYRE_W * s)
    hull = unary_union([outer, inner]).convex_hull
    out.append(fill(hull, C['tread'], INK, 4))
    tread = hull.difference(outer)
    if s > 0.05:
        for f in (0.5,):
            g = affinity.translate(outer, 0, -TYRE_W * s * f).exterior
            seg = g.intersection(tread.buffer(-1))
            for ln in getattr(seg, 'geoms', [seg]):
                if ln.geom_type == 'LineString' and ln.length > 4:
                    out.append(line(list(ln.coords), C['groove'], 1.8))
    glow = hub_glow(phi)
    if c > 0.04:
        out.append(fill(outer, C['tyre'], INK, 3))
        if c > 0.12:
            rim = Polygon(ellipse(cx, cy, RIM_R, RIM_R * c))
            if glow >= 0.25:     # the hub lights up as it turns to face down
                rimcol = C['glow_hi'] if glow >= 0.85 else C['glow_mid'] if glow >= 0.55 else C['glow_lo']
                out.append(fill(rim, rimcol, INK, 1.6))
                out.append(fill(Polygon(ellipse(cx, cy, 13, 13 * c)), C['glow_hi']))
                return '\n'.join(out)
            out.append(fill(rim, 'url(#rim)', INK, 1.6))
            # turbine slots
            for i in range(36):
                a = 2 * math.pi * i / 36
                p0 = (cx + 17 * math.cos(a), cy + 17 * math.sin(a) * c)
                p1 = (cx + 31 * math.cos(a), cy + 31 * math.sin(a) * c)
                out.append(line([p0, p1], C['slot'], 1.5))
            out.append(fill(Polygon(ellipse(cx, cy, 13, 13 * c)), C['rim_hi'], C['rim_lo'], 1.2))
            for i in range(4):
                a = math.pi / 4 + i * math.pi / 2
                lug = affinity.scale(Point(0, 0).buffer(2.2), 1, c, origin=(0, 0))
                out.append(fill(affinity.translate(lug, cx + 7 * math.cos(a), cy + 7 * math.sin(a) * c), C['slot']))
            out.append(fill(affinity.scale(Point(cx, cy).buffer(3), 1, c), C['trim']))
    elif glow >= 0.25:           # folded flat: the glowing hub is seen edge-on under the tyre
        out.append(line([(cx - RIM_R, cy + 2), (cx + RIM_R, cy + 2)], C['glow_hi'], 9))
    return '\n'.join(out)

def hub_glow(phi):
    """0 with the wheel upright … 1 with the hub pointing straight down."""
    return math.sin(math.radians(phi)) ** 2

def wells_layer():
    return '\n'.join(fill(Polygon(ellipse(cx, cy, rx, ry)).intersection(box(0, 0, 900, 382)), C['well'])
                     for cx, cy, rx, ry in (FRONT_ARCH, REAR_ARCH))

# ---------------- svg assembly ----------------
DEFS = f'''<defs>
<linearGradient id="steelUp" x1="0" y1="200" x2="0" y2="313" gradientUnits="userSpaceOnUse">
 <stop offset="0" stop-color="{C['steel_hi']}"/><stop offset="0.55" stop-color="{C['steel']}"/>
 <stop offset="1" stop-color="{C['steel_mid']}"/></linearGradient>
<linearGradient id="steelLo" x1="0" y1="313" x2="0" y2="362" gradientUnits="userSpaceOnUse">
 <stop offset="0" stop-color="{C['steel_mid']}"/><stop offset="1" stop-color="{C['steel_lo']}"/></linearGradient>
<linearGradient id="glass" x1="0" y1="215" x2="0" y2="272" gradientUnits="userSpaceOnUse">
 <stop offset="0" stop-color="{C['glass_top']}"/><stop offset="1" stop-color="{C['glass_bot']}"/></linearGradient>
<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1">
 <stop offset="0" stop-color="{C['rim_hi']}"/><stop offset="1" stop-color="{C['rim_lo']}"/></linearGradient>
<linearGradient id="plate" x1="0" y1="250" x2="0" y2="300" gradientUnits="userSpaceOnUse">
 <stop offset="0" stop-color="{C['steel_dk']}"/><stop offset="1" stop-color="#4f575f"/></linearGradient>
<linearGradient id="lamp" x1="0" y1="0" x2="1" y2="0">
 <stop offset="0" stop-color="{C['steel_lo']}"/><stop offset="1" stop-color="{C['lamp']}"/></linearGradient>
</defs>'''

VIEW = (40, 40, 812, 396)   # x, y, w, h in ru (room for the open door above the roof)

def svg(door_theta=0.0, wheel_phi=0.0, layers=('wells', 'wheels', 'body', 'door'), view=None):
    x, y, w, h = view or VIEW
    g = []
    if 'wells' in layers:
        g.append(f'<g id="wheelwells">{wells_layer()}</g>')
    if 'wheels' in layers:
        g.append(f'<g id="wheels">{wheel(*REAR_WHEEL, wheel_phi)}{wheel(*FRONT_WHEEL, wheel_phi)}</g>')
    if 'body' in layers:
        g.append(f'<g id="body">{body_layer(door_open=door_theta > 0 or "door" not in layers)}</g>')
    if 'door' in layers:
        g.append(f'<g id="door" data-theta="{door_theta}">{door_layer(door_theta)}</g>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}" '
            f'width="{w}" height="{h}">\n<!-- ground y={GROUND}, {PPM:.0f} units/m, nose left -->\n'
            + DEFS + '\n' + '\n'.join(g) + '\n</svg>\n')

DOOR_FRAMES = [0, 18, 36, 54, 72, 90, 104]
WHEEL_FRAMES = [0, 25, 50, 70, 90]

def render(svgfile, png, scale):
    x, y, w, h = VIEW
    subprocess.run(['rsvg-convert', '-w', str(round(w * scale)), '-h', str(round(h * scale)),
                    '-o', str(png), str(svgfile)], check=True)

if __name__ == '__main__':
    out = Path(sys.argv[1] if len(sys.argv) > 1 else 'assets/sprites/delorean/vector')
    (out / 'frames').mkdir(parents=True, exist_ok=True)
    (out / 'delorean.svg').write_text(svg())
    (out / 'delorean-open.svg').write_text(svg(DOOR_FRAMES[-1]))
    (out / 'delorean-hover.svg').write_text(svg(0, 90))
    for i, th in enumerate(DOOR_FRAMES):
        (out / 'frames' / f'door-{i}.svg').write_text(svg(th))
        (out / 'frames' / f'door-only-{i}.svg').write_text(svg(th, layers=('door',)))
    for i, ph in enumerate(WHEEL_FRAMES):
        (out / 'frames' / f'wheels-{i}.svg').write_text(svg(0, ph))
    (out / 'frames' / 'body-open.svg').write_text(svg(1, layers=('wells', 'body')))
    print('wrote', out)
