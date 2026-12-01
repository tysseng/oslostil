import sys
import unittest
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools' / 'sprites'))
from ghost import glow


class FlexusLightTest(unittest.TestCase):
    def test_light_matches_every_sprite_frame(self):
        sprites = Image.open(ROOT / 'assets' / 'sprites' / 'powerups.png')
        lights = Image.open(ROOT / 'assets' / 'sprites' / 'flexus-light.png')
        self.assertEqual(lights.size, (8 * 64, 64))
        for frame in range(8):
            sprite = sprites.crop((frame * 32, 5 * 32, (frame + 1) * 32, 6 * 32))
            actual = lights.crop((frame * 64, 0, (frame + 1) * 64, 64))
            self.assertIsNone(ImageChops.difference(actual.getchannel('A'), glow(sprite).getchannel('A')).getbbox())


if __name__ == '__main__':
    unittest.main()
