"""Home-screen icons for the web app manifest and iOS: the pixel title logo on the page background.

Writes public/icon-192.png, public/icon-512.png and public/apple-touch-icon.png (180 x 180).
The logo is scaled up by whole pixels (sharp), then smoothly down to the icon size, and kept inside the
middle 80 % so the maskable crop and iOS's rounded corners leave it alone.

Run from the repo root:  python3 tools/logo/app_icons.py
"""
from PIL import Image

LOGO = Image.open('assets/ui/title-logo-pixel.png').convert('RGBA')
BG = (0x0a, 0x06, 0x14, 255)


def icon(size: int) -> Image.Image:
    room = size * 0.8
    whole = max(1, int(room // LOGO.width) + 1)
    big = LOGO.resize((LOGO.width * whole, LOGO.height * whole), Image.NEAREST)
    scale = room / big.width
    logo = big.resize((round(big.width * scale), round(big.height * scale)), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), BG)
    out.alpha_composite(logo, ((size - logo.width) // 2, (size - logo.height) // 2))
    return out.convert('RGB')


for name, size in (('icon-192.png', 192), ('icon-512.png', 512), ('apple-touch-icon.png', 180)):
    icon(size).save(f'public/{name}', optimize=True)
