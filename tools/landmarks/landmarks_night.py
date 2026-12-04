#!/usr/bin/env python3
"""Night versions (British Oslo, teal sky) of the Karl Johan landmarks, in the same style as the generic
houses (karljohan_houses.night): Slottet, Nationaltheatret, Universitetet, Grand Hotel, Stortinget.

The approved .v1 masters are never touched. The landmark functions in landmarks.py still produce exactly the
.v1 geometry (checked here; the .v1 files only carry an extra C2PA metadata block), so the night copies are
built from them. These landmarks never recorded a window map, so it is derived from their 'win' layer: every
glass polygon is a window, tagged '<name>' or '<name>-street' (bottom below STREET m: fewer and dimmer when
lit); glass wider than WIDE m (Grand's roof glazing bands) stays dark and is left out of the map.

Outputs in assets/landmarks/hires/: <name>.night.svg/.png, <name>.night.json, <name>.windows.json/.png.
Usage: python3 tools/landmarks/landmarks_night.py [name ...]
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import landmarks as L  # noqa: E402
from karljohan_houses import night  # noqa: E402

STREET, WIDE = 4.5, 8.0
# Redrawn since their .v1 (Joakim, 4 Dec), pending approval as .v2: not checked against .v1.
REVIEW = {'stortinget', 'universitetet'}
# Stortinget: the paired windows inside the big arches of the middle section are always lit, all in one colour.
ARCH_GOLD = '#e0c068'
LANDMARKS = [L.slottet, L.nationaltheatret, L.universitetet, L.grand, L.stortinget]


def check_v1(b):
    v1 = L.OUT / f'{b.name}.v1.svg'
    if v1.exists() and b.name not in REVIEW:
        v = v1.read_text(encoding='utf-8').replace(' xmlns:c2pa="http://c2pa.org/manifest"', '')
        v = re.sub(r'<metadata>.*?</metadata>', '', v, flags=re.S)
        if v != b.svg():
            sys.exit(f'{b.name}: landmarks.py no longer matches {v1.name}; not making a night version')


def derive_windows(b):
    win_map, fixed = [], {}
    for e in b.g['win']:
        pts = [tuple(map(float, p.split(','))) for p in re.search(r'points="([^"]+)"', e).group(1).split()]
        pts = [(x, -y) for x, y in pts]
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        if max(xs) - min(xs) > WIDE:
            win_map.append(None)
            continue
        if b.name == 'stortinget' and abs(min(ys) - 9.0) < .01 and max(map(abs, xs)) < 13.6:
            fixed[len(b.lit)] = ARCH_GOLD
        win_map.append(len(b.lit))
        b.light(pts, b.name + ('-street' if min(ys) < STREET else ''))
    return win_map, fixed


if __name__ == '__main__':
    only = set(sys.argv[1:])
    bs = [b for b in (fn() for fn in LANDMARKS) if not only or b.name in only]
    files, lits = {}, {}
    for b in bs:
        check_v1(b)
        wm, fixed = derive_windows(b)
        files[b.name + '.night'], lits[b.name] = night(b, wm, fixed)
    L.render(files)
    for b in bs:
        L.write_windows(b)
        (L.OUT / f'{b.name}.night.json').write_text(
            json.dumps({'name': b.name, 'lit': {str(k): v for k, v in lits[b.name].items()}}, separators=(',', ':')),
            encoding='utf-8')
