"""Geometry of the Oslo subway map for the animated British Oslo sky (src/render/sky-subway-map.ts).

Reads inspiration/vector-subway-map.svg and writes assets/backgrounds/subway-map.json. Colours are dropped (the
game draws everything in one green); the light background card and line casings are skipped. Per T-bane line:
  - points: the route flattened to a polyline, with cumulative arc length `s` per point
  - origin: arc length of the point closest to the bottom centre of the map, where the line starts growing
  - ticks: station ticks with the arc length where they sit on the line
  - badges: the numbered end badges, each with the arc length of the line end it belongs to

    python3 tools/backgrounds/subway_map.py
"""
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'inspiration' / 'vector-subway-map.svg'
OUT = ROOT / 'assets' / 'backgrounds' / 'subway-map.json'
CARD = '#F5F5F2'
CURVE_STEPS = 8

svg = SRC.read_text()
view_box = [float(v) for v in re.search(r'viewBox="([^"]+)"', svg).group(1).split()]
attrs = lambda el: dict(re.findall(r'([\w-]+)="([^"]*)"', el))


def flatten(d: str) -> list[tuple[float, float]]:
    tokens = re.findall(r'[MLQ]|-?[\d.]+', d)
    pts: list[tuple[float, float]] = []
    i = 0
    while i < len(tokens):
        cmd = tokens[i]
        if cmd in 'ML':
            pts.append((float(tokens[i + 1]), float(tokens[i + 2])))
            i += 3
        elif cmd == 'Q':
            (x0, y0), cx, cy, x1, y1 = pts[-1], *map(float, tokens[i + 1:i + 5])
            for k in range(1, CURVE_STEPS + 1):
                u = k / CURVE_STEPS
                pts.append(((1 - u) ** 2 * x0 + 2 * (1 - u) * u * cx + u * u * x1,
                            (1 - u) ** 2 * y0 + 2 * (1 - u) * u * cy + u * u * y1))
            i += 5
        else:
            raise ValueError(f'unsupported path command {cmd}')
    return pts


def project(pts, s, p):
    """arc length and distance of the point on the polyline closest to p"""
    best = (math.inf, 0.0)
    for (ax, ay), (bx, by), sa in zip(pts, pts[1:], s):
        dx, dy = bx - ax, by - ay
        seg = math.hypot(dx, dy)
        if seg == 0:
            continue
        u = max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / seg ** 2))
        dist = math.hypot(ax + u * dx - p[0], ay + u * dy - p[1])
        if dist < best[0]:
            best = (dist, sa + u * seg)
    return best[1], best[0]


# line number per colour, from the end badges
badge_els = re.findall(r'(<rect[^>]*/>)\s*(<text[^>]*>(\w+)</text>)', svg)
line_of = {attrs(r)['fill']: name for r, _, name in badge_els}

# paths of one colour are chained into one route (line 5 is drawn in two parts)
lines: dict[str, list[tuple[float, float]]] = {}
for el in re.findall(r'<path\b[^>]*/>', svg):
    a = attrs(el)
    if a['stroke'] == CARD:
        continue
    pts = flatten(a['d'])
    name = line_of[a['stroke']]
    route = lines.setdefault(name, [])
    route.extend(pts[1:] if route and route[-1] == pts[0] else pts)
    line_width = float(a['stroke-width'])

origin_point = (view_box[0] + view_box[2] / 2, view_box[1] + view_box[3])
out_lines = []
for name, pts in sorted(lines.items()):
    s = [0.0]
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        s.append(s[-1] + math.hypot(bx - ax, by - ay))
    origin, _ = project(pts, s, origin_point)
    colour = next(c for c, n in line_of.items() if n == name)
    ticks = []
    for el in re.findall(r'<line\b[^>]*/>', svg):
        a = attrs(el)
        if a['stroke'] != colour:
            continue
        x1, y1, x2, y2 = (float(a[k]) for k in ('x1', 'y1', 'x2', 'y2'))
        at, dist = project(pts, s, (x1, y1))
        assert dist < 1, f'tick {el} is off line {name}'
        ticks.append({'s': round(at, 2), 'x1': x1, 'y1': y1, 'x2': x2, 'y2': y2})
    badges = []
    for rect, text, label in badge_els:
        if line_of[attrs(rect)['fill']] != name:
            continue
        r, t = attrs(rect), attrs(text)
        x, y, w, h = (float(r[k]) for k in ('x', 'y', 'width', 'height'))
        cx, cy = x + w / 2, y + h / 2
        end = min((0, len(pts) - 1), key=lambda i: math.hypot(pts[i][0] - cx, pts[i][1] - cy))
        badges.append({'s': round(s[end], 2), 'x': x, 'y': y, 'w': w, 'h': h, 'r': float(r['rx']),
                       'text': label, 'tx': float(t['x']), 'ty': float(t['y']), 'size': float(t['font-size'])})
    out_lines.append({
        'name': name,
        'length': round(s[-1], 2),
        'origin': round(origin, 2),
        'points': [[round(x, 2), round(y, 2), round(sv, 2)] for (x, y), sv in zip(pts, s)],
        'ticks': sorted(ticks, key=lambda k: k['s']),
        'badges': badges,
    })

tick = attrs(re.search(r'<line\b[^>]*/>', svg).group(0))
OUT.write_text(json.dumps({
    'viewBox': view_box,
    'lineWidth': line_width,
    'tickWidth': float(tick['stroke-width']),
    'lines': out_lines,
}, separators=(',', ':')) + '\n')
print(f'wrote {OUT.relative_to(ROOT)}')
