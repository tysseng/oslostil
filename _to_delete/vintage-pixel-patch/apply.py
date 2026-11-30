"""Run from the repo root: python3 apply.py <block.py>  — adds the vintage subway to tools/vehicles/pixel_subways.py."""
import sys
p = 'tools/vehicles/pixel_subways.py'
s = open(p, encoding='utf-8').read()
blk = open(sys.argv[1], encoding='utf-8').read()
assert 'build_vintage' not in s
reps = [
    ('from PIL import Image, ImageFilter\n', 'from PIL import Image, ImageDraw, ImageFilter\n'),
    ('"""Pixel subways, drawn at 2× on the 2 px grid and reduced 2:1 (see pixel2x.py and ART_BRIEF rule 4).\n',
     '"""Pixel subways, drawn at 2× on the 2 px grid and reduced 2:1 (see pixel2x.py and ART_BRIEF rule 4).\n'
     'Builds the new subway (`subway-new`) and the vintage teak subway (`subway-vintage`, see `build_vintage`).\n'),
    ("\n\nif __name__ == '__main__':", blk.rstrip('\n') + "\n\n\nif __name__ == '__main__':"),
    ("    build(out, glow='--no-glow' not in args)\n", "    build(out, glow='--no-glow' not in args)\n    build_vintage(out)\n"),
]
for a, b in reps:
    assert s.count(a) == 1, a
    s = s.replace(a, b)
open(p, 'w', encoding='utf-8').write(s)
print('patched', p)
