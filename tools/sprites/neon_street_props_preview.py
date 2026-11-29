#!/usr/bin/env python3
"""Generate Neon Oslo street-prop draft sprites and one contact sheet.

Run from the repository root:
python3 tools/sprites/neon_street_props_preview.py
"""

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "previews" / "neon-street-props"
GLOW_PAD = 16

INK = (5, 3, 10, 255)
PURPLE = (52, 31, 76, 255)
PURPLE_DARK = (25, 17, 43, 255)
PINK = (255, 43, 214, 255)
PINK_MID = (181, 30, 151, 255)
PINK_DARK = (101, 18, 88, 255)
CYAN = (43, 240, 255, 255)
CYAN_MID = (29, 134, 154, 255)
CYAN_DARK = (12, 62, 78, 255)
STEEL = (111, 126, 151, 255)
STEEL_LIGHT = (190, 203, 214, 255)


def rect(d, box, fill):
    d.rectangle(box, fill=fill)


def lamp_post():
    im = Image.new("RGBA", (28, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    rect(d, (12, 4, 15, 60), INK)
    rect(d, (11, 8, 12, 58), STEEL)
    rect(d, (13, 8, 14, 58), STEEL_LIGHT)
    rect(d, (9, 60, 18, 62), INK)
    rect(d, (11, 58, 16, 60), CYAN_DARK)
    rect(d, (13, 61, 14, 62), CYAN)

    rect(d, (13, 3, 14, 8), INK)
    d.polygon([(14, 3), (20, 3), (25, 7), (25, 10), (14, 10)], fill=INK)
    rect(d, (16, 4, 21, 5), PINK_DARK)
    rect(d, (20, 5, 24, 8), PURPLE)
    rect(d, (15, 8, 24, 10), INK)
    rect(d, (17, 9, 22, 10), CYAN)
    rect(d, (18, 10, 21, 11), CYAN_MID)
    im.putpixel((25, 6), PINK)
    im.putpixel((14, 3), PINK)
    im.putpixel((15, 5), CYAN)
    return im


def bench():
    im = Image.new("RGBA", (52, 18), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    rect(d, (4, 10, 47, 11), INK)
    rect(d, (6, 11, 45, 12), CYAN_DARK)
    rect(d, (7, 12, 44, 13), STEEL)
    rect(d, (5, 14, 9, 16), INK)
    rect(d, (42, 14, 46, 16), INK)
    rect(d, (7, 13, 8, 17), CYAN_MID)
    rect(d, (43, 13, 44, 17), CYAN_MID)
    rect(d, (8, 6, 44, 9), INK)
    rect(d, (10, 7, 42, 8), PINK_DARK)
    rect(d, (12, 5, 40, 6), PINK_MID)
    rect(d, (11, 6, 41, 6), PINK)
    rect(d, (14, 7, 38, 7), (255, 91, 223, 255))
    rect(d, (9, 9, 43, 10), CYAN_DARK)
    rect(d, (10, 9, 42, 9), CYAN)
    rect(d, (0, 17, 51, 17), INK)
    im.putpixel((8, 5), CYAN)
    im.putpixel((43, 5), PINK)
    im.putpixel((4, 11), PINK)
    im.putpixel((47, 11), CYAN)
    return im


def tram_shelter():
    im = Image.new("RGBA", (112, 68), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Flat cantilever roof: no 3D ribs or stepped fascia.
    rect(d, (5, 65, 107, 67), CYAN_DARK)
    rect(d, (8, 18, 104, 20), PINK)
    rect(d, (8, 21, 104, 24), PINK_DARK)
    rect(d, (12, 25, 100, 27), PURPLE)
    rect(d, (13, 26, 99, 27), PINK_MID)
    rect(d, (16, 28, 96, 28), CYAN)

    # Three tall glass bays and the rear posts.
    rect(d, (8, 28, 12, 64), INK)
    rect(d, (9, 30, 10, 63), CYAN)
    rect(d, (27, 30, 31, 64), INK)
    rect(d, (28, 31, 29, 63), CYAN_MID)
    rect(d, (52, 30, 56, 64), INK)
    rect(d, (53, 31, 54, 63), CYAN_MID)
    rect(d, (79, 30, 83, 64), INK)
    rect(d, (80, 31, 81, 63), CYAN)

    for x0, x1 in ((13, 26), (32, 51), (57, 78), (84, 103)):
        rect(d, (x0, 33, x1, 61), INK)
        rect(d, (x0 + 2, 35, x1 - 2, 59), CYAN_DARK)
        rect(d, (x0 + 3, 36, x1 - 3, 58), (23, 67, 82, 255))
        rect(d, (x0 + 2, 36, x0 + 2, 58), CYAN)
        rect(d, (x1 - 2, 36, x1 - 2, 58), CYAN_MID)
        rect(d, (x0 + 4, 35, x1 - 4, 36), PINK_DARK)
    # Hand-set transparent highlights and diagonal reflections.
    d.line([(15, 38), (24, 32)], fill=(104, 196, 205, 255))
    d.line([(35, 56), (47, 41)], fill=(74, 145, 166, 255))
    d.line([(61, 55), (74, 38)], fill=(96, 177, 186, 255))
    d.line([(87, 57), (100, 39)], fill=(78, 150, 170, 255))
    for x, y in ((17, 24), (24, 51), (38, 29), (49, 53), (59, 24), (76, 49), (91, 31), (101, 54)):
        im.putpixel((x, y), CYAN)

    # Lit route panel, offset to the right like the Norwegian glass shelters.
    rect(d, (84, 30, 103, 54), INK)
    rect(d, (86, 32, 101, 52), PURPLE_DARK)
    rect(d, (88, 34, 99, 39), INK)
    rect(d, (89, 35, 98, 37), PINK_DARK)
    rect(d, (90, 35, 97, 36), PINK)
    rect(d, (88, 41, 99, 43), CYAN_DARK)
    rect(d, (89, 41, 98, 42), CYAN)
    rect(d, (88, 46, 99, 48), PINK_DARK)
    rect(d, (89, 46, 98, 47), CYAN)
    rect(d, (86, 53, 101, 54), PINK_MID)

    # Bjørvika stop sign hangs inside the shelter, immediately under the ceiling.
    rect(d, (31, 30, 65, 38), PURPLE_DARK)
    letters = Image.new("RGBA", im.size)

    bjørvika = {
        "B": ("110", "101", "111", "101", "110"),
        "J": ("111", "001", "001", "101", "010"),
        "Ø": ("010", "101", "111", "101", "010"),
        "R": ("110", "101", "110", "101", "101"),
        "V": ("101", "101", "101", "101", "010"),
        "I": ("111", "010", "010", "010", "111"),
        "K": ("101", "101", "110", "101", "101"),
        "A": ("010", "101", "111", "101", "101"),
    }
    sign_x = 33
    for letter in "BJØRVIKA":
        for py, row in enumerate(bjørvika[letter]):
            for px, pixel in enumerate(row):
                if pixel == "1":
                    letters.putpixel((sign_x + px, 32 + py), PINK)
        sign_x += 4
    im.alpha_composite(letters)
    d.rectangle((31, 30, 65, 38), outline=PINK, width=1)

    # Bench inside the shelter.
    rect(d, (23, 57, 69, 59), INK)
    rect(d, (25, 57, 67, 57), STEEL_LIGHT)
    rect(d, (26, 58, 66, 58), CYAN_MID)
    rect(d, (26, 60, 29, 64), INK)
    rect(d, (63, 60, 66, 64), INK)
    rect(d, (27, 60, 28, 63), CYAN)
    rect(d, (64, 60, 65, 63), CYAN)

    # Ground and side eaves.
    rect(d, (11, 62, 105, 64), INK)
    rect(d, (14, 62, 102, 62), CYAN_DARK)
    rect(d, (5, 64, 108, 65), INK)
    rect(d, (9, 64, 104, 64), CYAN)
    im.putpixel((7, 25), PINK)
    im.putpixel((105, 25), PINK)
    im.putpixel((9, 63), CYAN)
    im.putpixel((106, 63), PINK)
    return im


def bollards():
    im = Image.new("RGBA", (36, 20), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for cx in (7, 18, 29):
        rect(d, (cx - 3, 17, cx + 3, 19), INK)
        rect(d, (cx - 2, 5, cx + 2, 17), INK)
        rect(d, (cx - 1, 6, cx - 1, 16), STEEL)
        rect(d, (cx, 6, cx + 1, 16), CYAN_DARK)
        rect(d, (cx - 3, 2, cx + 3, 5), INK)
        rect(d, (cx - 2, 3, cx + 2, 4), PINK)
        im.putpixel((cx - 3, 2), PINK_MID)
        im.putpixel((cx + 3, 2), PINK_MID)
        im.putpixel((cx, 1), PINK)
        im.putpixel((cx - 1, 5), CYAN)
        im.putpixel((cx + 1, 5), CYAN)
    rect(d, (0, 19, 35, 19), INK)
    return im


def trashcan():
    im = Image.new("RGBA", (18, 20), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Coloured silhouette and rims remain readable against the dark neon ground.
    rect(d, (3, 3, 14, 17), PINK_DARK)
    rect(d, (4, 4, 13, 16), PURPLE)
    rect(d, (5, 5, 12, 15), CYAN_DARK)
    rect(d, (6, 5, 7, 15), CYAN_MID)
    rect(d, (8, 5, 9, 15), PINK_DARK)
    rect(d, (10, 5, 11, 15), CYAN_MID)
    rect(d, (2, 1, 15, 4), PINK_DARK)
    rect(d, (3, 1, 14, 2), PINK_MID)
    rect(d, (4, 2, 13, 3), INK)
    rect(d, (5, 2, 12, 2), PINK)
    rect(d, (3, 4, 14, 5), CYAN_DARK)
    rect(d, (5, 4, 12, 4), CYAN)
    rect(d, (4, 17, 13, 18), PURPLE)
    rect(d, (5, 18, 12, 19), CYAN_DARK)
    rect(d, (6, 18, 11, 18), CYAN_MID)
    im.putpixel((2, 2), PINK)
    im.putpixel((15, 2), CYAN)
    im.putpixel((3, 3), CYAN)
    im.putpixel((14, 3), PINK)
    im.putpixel((3, 17), PINK)
    im.putpixel((14, 17), CYAN)
    return im


def glow_layer(im):
    pink = Image.new("L", (im.width + 2 * GLOW_PAD, im.height + 2 * GLOW_PAD))
    cyan = Image.new("L", pink.size)
    for y in range(im.height):
        for x in range(im.width):
            color = im.getpixel((x, y))
            px = x + GLOW_PAD
            py = y + GLOW_PAD
            if color in (PINK, PINK_MID, PINK_DARK):
                strength = {PINK: 255, PINK_MID: 180, PINK_DARK: 90}[color]
                pink.putpixel((px, py), strength)
            if color in (CYAN, CYAN_MID, CYAN_DARK):
                strength = {CYAN: 255, CYAN_MID: 150, CYAN_DARK: 70}[color]
                cyan.putpixel((px, py), strength)
    glow = Image.new("RGBA", pink.size)
    for mask, color in ((pink, PINK), (cyan, CYAN)):
        mask = mask.filter(ImageFilter.GaussianBlur(radius=3))
        mask = mask.point(lambda alpha: min(255, round(alpha * 1.7)))
        layer = Image.new("RGBA", mask.size, color[:3] + (0,))
        layer.putalpha(mask)
        glow.alpha_composite(layer)
    return glow


def lamp_post_glow(im):
    glow = glow_layer(im)
    cone = Image.new("RGBA", glow.size, CYAN[:3] + (0,))
    mask = Image.new("L", glow.size, 0)
    d = ImageDraw.Draw(mask)
    d.polygon(
        [
            (GLOW_PAD + 17, GLOW_PAD + 10),
            (GLOW_PAD + 22, GLOW_PAD + 10),
            (GLOW_PAD + 31, GLOW_PAD + 63),
            (GLOW_PAD + 8, GLOW_PAD + 63),
        ],
        fill=150,
    )
    d.ellipse(
        (
            GLOW_PAD + 5,
            GLOW_PAD + 58,
            GLOW_PAD + 34,
            GLOW_PAD + 66,
        ),
        fill=110,
    )
    mask = mask.filter(ImageFilter.GaussianBlur(radius=4))
    cone.putalpha(mask)
    cone.putalpha(mask)
    glow.alpha_composite(cone)
    return glow


def shelter_glow(im):
    exterior = im.copy()
    ImageDraw.Draw(exterior).rectangle((31, 30, 65, 38), fill=(0, 0, 0, 0))
    return glow_layer(exterior)


def shelter_sign_light(im):
    mask = Image.new("L", (im.width + 2 * GLOW_PAD, im.height + 2 * GLOW_PAD))
    for y in range(30, 39):
        for x in range(31, 66):
            if im.getpixel((x, y)) == PINK:
                mask.putpixel((x + GLOW_PAD, y + GLOW_PAD), 255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=4))
    mask = mask.point(lambda alpha: min(100, round(alpha * 1.5)))
    light = Image.new("RGBA", mask.size, PINK[:3] + (0,))
    light.putalpha(mask)
    return light


def bottom_place(im, canvas_w):
    canvas = Image.new("RGBA", (canvas_w, im.height), (0, 0, 0, 0))
    canvas.alpha_composite(im, ((canvas_w - im.width) // 2, 0))
    return canvas


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    assets = (
        ("modern lamp", lamp_post()),
        ("modern bench", bench()),
        ("tram shelter", tram_shelter()),
        ("pink-light bollards", bollards()),
        ("trashcan", trashcan()),
    )
    metadata = {}

    sheet_w = max(im.width for _, im in assets)
    sheet_h = max(im.height for _, im in assets)

    separate = {}
    for name, im in assets:
        key = {
            "modern lamp": "neon-lamp-post",
            "modern bench": "neon-bench",
            "tram shelter": "neon-tram-shelter",
            "pink-light bollards": "neon-bollards",
            "trashcan": "neon-trashcan",
        }[name]
        im.save(OUT / f"{key}.png")
        separate[key] = im
        if key == "neon-lamp-post":
            glow = lamp_post_glow(im)
        elif key == "neon-tram-shelter":
            glow = shelter_glow(im)
        else:
            glow = glow_layer(im)
        glow.save(OUT / f"{key}-glow.png")
        metadata[key] = {
            "dimensions": [im.width, im.height],
            "anchor": "bottom-centred",
            "glow_padding": GLOW_PAD,
            "base": [im.width // 2, im.height - 1],
            "frames": 1,
            "fps": 1,
        }
        if key == "neon-tram-shelter":
            shelter_sign_light(im).save(OUT / f"{key}-sign-light.png")
            metadata[key]["sign_glow"] = {
                "file": f"{key}-sign-light.png",
                "padding": GLOW_PAD,
                "layer": "foreground: draw after the entire shelter sprite",
            }

    (OUT / "neon-street-props.json").write_text(
        json.dumps(metadata, indent=2) + "\n"
    )

    victoria = Image.open(ROOT / "assets" / "sprites" / "victoria.png").convert("RGBA")
    victoria_frame = victoria.crop((0, 0, 24, 32))

    card_w, card_h = 300, 94
    scene = Image.new("RGBA", (card_w * 3, card_h * 2), (0, 0, 0, 0))
    font = ImageFont.load_default()
    for i, (name, im) in enumerate(assets):
        cx = (i % 3) * card_w
        cy = (i // 3) * card_h
        if name == "modern lamp":
            glow = lamp_post_glow(im)
        elif name == "tram shelter":
            glow = shelter_glow(im)
        else:
            glow = glow_layer(im)

        card = Image.new("RGBA", (card_w, card_h), (208, 211, 220, 255))
        base_y = card_h - 17
        card.alpha_composite(im, ((150 - im.width) // 2, base_y - im.height))
        card.alpha_composite(victoria_frame, (119, base_y - victoria_frame.height))
        ImageDraw.Draw(card).text((5, 3), f"{name}  {im.width}x{im.height}", fill=(30, 20, 38, 255), font=font)

        dark = Image.new("RGBA", (150, card_h), (9, 5, 16, 255))
        dark.alpha_composite(glow, ((150 - glow.width) // 2, base_y - im.height - GLOW_PAD))
        dark.alpha_composite(im, ((150 - im.width) // 2, base_y - im.height))
        if name == "tram shelter":
            dark.alpha_composite(
                shelter_sign_light(im),
                ((150 - im.width) // 2 - GLOW_PAD, base_y - im.height - GLOW_PAD),
            )
        dark.alpha_composite(victoria_frame, (119, base_y - victoria_frame.height))
        ImageDraw.Draw(dark).text((5, 3), f"{name}  glow", fill=(205, 220, 230, 255), font=font)
        card.alpha_composite(dark, (150, 0))
        scene.alpha_composite(card, (cx, cy))

    scene.resize((scene.width * 4, scene.height * 4), Image.Resampling.NEAREST).save(
        OUT / "neon-street-props-contact-4x.png"
    )
    print("Wrote", OUT)
    for key, data in metadata.items():
        print(f"{key}: {data['dimensions'][0]}x{data['dimensions'][1]}")


if __name__ == "__main__":
    main()
