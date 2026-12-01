import json
from pathlib import Path
import sys
import unittest

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools' / 'sprites'))
import firecrackers


class FirecrackerSpritesTest(unittest.TestCase):
    def test_explosion_and_glow_fit_inside_every_frame(self):
        root = ROOT / 'assets' / 'sprites'
        meta = json.loads((root / 'firecrackers.json').read_text())
        w, h = meta['cell']
        sprite = meta['sprites']['firecracker_blow']
        for name in ('firecrackers.png', 'firecrackers-light.png'):
            with Image.open(root / name) as sheet:
                self.assertEqual(sheet.size, (w * 8, h * 4))
                for frame in range(sprite['frames']):
                    with self.subTest(sheet=name, frame=frame):
                        alpha = sheet.crop((frame * w, sprite['row'] * h,
                                            (frame + 1) * w, (sprite['row'] + 1) * h)).getchannel('A')
                        bounds = alpha.getbbox()
                        if bounds is None:
                            self.assertEqual((name, frame), ('firecrackers-light.png', 7))
                            continue
                        left, top, right, bottom = bounds
                        self.assertGreater(left, 0)
                        self.assertGreater(top, 0)
                        self.assertLess(right, w)
                        self.assertLess(bottom, h)

    def test_explosion_matches_uncropped_generation(self):
        cell, cx, base, blast_y = firecrackers.CELL, firecrackers.CX, firecrackers.BASE, firecrackers.BLAST_Y
        frames = [firecrackers.blast(f).image() for f in range(8)]
        try:
            firecrackers.CELL = cell * 2
            firecrackers.CX = cx + cell // 2
            firecrackers.BASE = cell * 2 - 1
            firecrackers.BLAST_Y = blast_y + cell // 2
            for f, frame in enumerate(frames):
                with self.subTest(frame=f):
                    padded = Image.new('RGBA', (cell * 2, cell * 2))
                    padded.paste(frame, (cell // 2, cell // 2))
                    self.assertEqual(padded.tobytes(), firecrackers.blast(f).image().tobytes())
        finally:
            firecrackers.CELL, firecrackers.CX, firecrackers.BASE, firecrackers.BLAST_Y = cell, cx, base, blast_y
