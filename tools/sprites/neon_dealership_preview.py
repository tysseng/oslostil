#!/usr/bin/env python3
"""Generate production dealership assets and an x4 comparison contact sheet."""

import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

from neon_cars_preview import (
    BLACK,
    CYAN,
    PINK,
    PINK_DARK,
    PINK_MID,
    GLOW_PAD,
    glow_layer,
)


ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "assets" / "backgrounds"
OUT = ROOT / "previews" / "neon-dealership-small"
REFERENCES = ROOT / "tools" / "sprites" / "references"

W, BODY_H = 132, 33
H = BODY_H + 12
TOP = 12
FRAME = (13, 7, 20, 255)
GLASS = (8, 5, 16, 255)
GLASS_LINE = (17, 12, 27, 255)
CYAN_MID = (22, 126, 145, 255)
CYAN_DARK = (11, 59, 76, 255)
SIGN_LEFT = 44


def scaled_car(kind, width=52):
    """Antialias the approved car artwork and its separate glow to showroom size."""
    stem = ROOT / "assets" / "sprites" / f"neon-{kind}"
    car = Image.open(stem.with_suffix(".png")).convert("RGBA")
    light = Image.open(stem.parent / f"{stem.name}-light.png").convert("RGBA")
    if kind == "countach":
        car = ImageOps.mirror(car)
        light = ImageOps.mirror(light)
    ratio = width / car.width
    size = (width, round(car.height * ratio))
    car = car.resize(size, Image.Resampling.LANCZOS)
    light = light.resize(
        (round(light.width * ratio), round(light.height * ratio)),
        Image.Resampling.LANCZOS,
    )
    light.putalpha(light.getchannel("A").point(lambda alpha: round(alpha * 0.35)))
    return car, light


def add_car(interior, car, light, x, bottom):
    y = bottom - car.height + 1
    padding_x = (light.width - car.width) // 2
    padding_y = (light.height - car.height) // 2
    interior.alpha_composite(light, (x - padding_x, y - padding_y))
    interior.alpha_composite(car, (x, y))


def source_screen(x, floor, side_view, lift=0):
    """Render one approved full-size screen with its original cyan halo."""
    image = Image.new("RGBA", (198, 62))
    screen_floor = floor - lift
    if side_view:
        glow = Image.new("RGBA", image.size)
        mask = Image.new("L", image.size)
        ImageDraw.Draw(mask).line((x - 3, floor - 18, x + 2, floor - 8), fill=255, width=2)
        mask = mask.filter(ImageFilter.GaussianBlur(3))
        mask = mask.point(lambda alpha: min(255, round(alpha * 4)))
        pixels = mask.load()
        for y in range(image.height):
            edge = x - 3 + (y - (floor - 18)) / 2
            for px in range(max(0, min(image.width, int(edge) + 1))):
                pixels[px, y] = 0
        glow.paste(CYAN[:3] + (0,), (0, 0, image.width, image.height))
        glow.putalpha(mask)
        image.alpha_composite(glow)

        d = ImageDraw.Draw(image)
        d.line((x - 1, floor - 14, x - 1, floor - 1), fill=CYAN)
        d.line((x, floor - 12, x, floor - 1), fill=CYAN_DARK)
        d.line((x - 3, floor - 1, x + 1, floor - 1), fill=CYAN_MID)
        for i in range(11):
            position = x - 3 + i / 2
            left = int(position)
            fraction = position - left
            d.point((left, floor - 18 + i), fill=tuple(
                round(a * (1 - fraction) + b * fraction) for a, b in zip(CYAN, CYAN_DARK)
            ))
            if fraction:
                d.point((left + 1, floor - 18 + i), fill=tuple(
                    round(a * fraction + b * (1 - fraction)) for a, b in zip(CYAN, CYAN_DARK)
                ))
    else:
        glow = Image.new("RGBA", image.size, CYAN[:3] + (0,))
        mask = Image.new("L", image.size)
        ImageDraw.Draw(mask).rectangle(
            (x - 2, screen_floor - 15, x + 2, screen_floor - 9), fill=210
        )
        mask = mask.filter(ImageFilter.GaussianBlur(3))
        mask = mask.point(lambda alpha: min(255, round(alpha * 4)))
        glow.putalpha(mask)
        image.alpha_composite(glow)

        d = ImageDraw.Draw(image)
        d.line((x, screen_floor - 6, x, floor - 1), fill=CYAN_MID)
        d.line((x - 2, floor - 1, x + 2, floor - 1), fill=CYAN_DARK)
        d.rounded_rectangle(
            (x - 3, screen_floor - 17, x + 3, screen_floor - 7),
            radius=1,
            fill=BLACK,
            outline=CYAN,
        )
        d.rectangle((x - 2, screen_floor - 15, x + 2, screen_floor - 9), fill=(12, 38, 49, 255))
        d.line((x - 1, screen_floor - 14, x + 1, screen_floor - 14), fill=CYAN)
        d.line((x - 1, screen_floor - 12, x + 1, screen_floor - 12), fill=CYAN_MID)
        d.point((x, screen_floor - 10), fill=CYAN)
    return image


def add_scaled_screen(image, source_x, source_floor, target_x, target_floor, side_view, lift=0):
    screen = source_screen(source_x, source_floor, side_view, lift)
    source_box = (source_x - 8, source_floor - 23, source_x + 9, source_floor + 4)
    screen = screen.crop(source_box)
    scale = 2 / 3
    screen = screen.resize(
        (round(screen.width * scale), round(screen.height * scale)),
        Image.Resampling.LANCZOS,
    )
    x = round(target_x - (source_x - source_box[0]) * scale)
    y = round(target_floor - (source_floor - source_box[1]) * scale)
    image.alpha_composite(screen, (x, y))


def make_dealership(original):
    building = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(building)

    d.rectangle((2, TOP, W - 3, H - 1), fill=BLACK)
    d.rectangle((7, 16, W - 8, 39), fill=GLASS)
    for x in (14, 73):
        d.line((x, 19, x + 5, 19), fill=GLASS_LINE)
        d.line((x, 20, x + 2, 20), fill=GLASS_LINE)

    stand = Image.new("RGBA", building.size)
    sd = ImageDraw.Draw(stand)
    sd.rectangle((8, 38, 61, 39), fill=FRAME)
    sd.line((8, 38, 61, 38), fill=PINK)
    sd.line((8, 39, 8, 39), fill=PINK_DARK)
    sd.line((61, 39, 61, 39), fill=CYAN)
    building.alpha_composite(glow_layer(stand).crop((GLOW_PAD, GLOW_PAD, W + GLOW_PAD, H + GLOW_PAD)))
    building.alpha_composite(stand)

    interior = Image.new("RGBA", building.size)
    countach, countach_light = scaled_car("countach")
    testarossa, testarossa_light = scaled_car("testarossa")
    add_car(interior, countach, countach_light, 8, 38)
    add_car(interior, testarossa, testarossa_light, 69, 40)
    building.alpha_composite(interior.crop((7, 16, W - 7, 40)), (7, 16))
    add_scaled_screen(building, 83, 55, 53, 38, side_view=True)
    add_scaled_screen(building, 178, 58, 117, 40, side_view=False, lift=2)

    frame = Image.new("RGBA", building.size)
    f = ImageDraw.Draw(frame)
    f.rectangle((1, TOP, W - 2, 15), fill=FRAME)
    f.line((1, TOP, W - 2, TOP), fill=PINK)
    f.line((1, 13, 1, 14), fill=PINK_MID)
    f.line((W - 2, 13, W - 2, 14), fill=PINK_MID)
    f.line((2, 15, W - 3, 15), fill=CYAN_MID)
    for x in range(8, W - 8, 10):
        f.line((x, 14, x + 2, 14), fill=PINK)

    columns = ((3, 6), (64, 67), (W - 7, W - 4))
    for x0, x1 in columns:
        f.rectangle((x0, 16, x1, 39), fill=BLACK)
        f.line((x0, 16, x0, 39), fill=PINK_MID)
        f.line((x1, 16, x1, 39), fill=CYAN_MID)

    f.rectangle((3, 41, W - 4, H - 1), fill=FRAME)
    f.line((4, 41, W - 5, 41), fill=CYAN_MID)
    f.line((4, H - 1, W - 5, H - 1), fill=CYAN)
    f.point((3, 43), fill=CYAN_MID)
    f.point((W - 4, 43), fill=CYAN_MID)

    # Keep the approved sign artwork pixel-identical; only its position changes.
    sign = original.crop((77, 0, 120, 11))
    building.alpha_composite(sign, (SIGN_LEFT, 0))
    f = ImageDraw.Draw(frame)
    f.line((SIGN_LEFT + 4, 11, SIGN_LEFT + 4, 12), fill=PINK_MID)
    f.line((SIGN_LEFT + 39, 11, SIGN_LEFT + 39, 12), fill=PINK_MID)
    building.alpha_composite(frame)

    for x in (31, 100):
        d = ImageDraw.Draw(building)
        d.rounded_rectangle((x - 3, 14, x + 3, 17), radius=1, fill=PINK_DARK, outline=PINK)
        d.line((x - 1, 17, x + 1, 17), fill=CYAN)

    glow_sources = Image.new("RGBA", building.size)
    gs = ImageDraw.Draw(glow_sources)
    gs.line((1, TOP, W - 2, TOP), fill=PINK)
    gs.line((2, 15, W - 3, 15), fill=CYAN_MID)
    for x0, x1 in columns:
        gs.line((x0, 16, x0, 39), fill=PINK)
        gs.line((x1, 16, x1, 39), fill=CYAN_MID)
    gs.line((4, 41, W - 5, 41), fill=CYAN_MID)
    gs.line((4, H - 1, W - 5, H - 1), fill=CYAN)
    glow_sources.alpha_composite(sign, (SIGN_LEFT, 0))
    gs.line((SIGN_LEFT + 4, 11, SIGN_LEFT + 4, 12), fill=PINK_MID)
    gs.line((SIGN_LEFT + 39, 11, SIGN_LEFT + 39, 12), fill=PINK_MID)
    for x in (31, 100):
        gs.line((x - 3, 14, x + 3, 14), fill=PINK)
        gs.point((x, 17), fill=CYAN)
    # Generate the same 16 px padded exterior-glow contract as the approved art.
    light = glow_layer(glow_sources)

    beams = Image.new("RGBA", building.size)
    for x in (31, 100):
        mask = Image.new("L", beams.size)
        ImageDraw.Draw(mask).polygon(
            [(x - 1, 17), (x + 1, 17), (x + 9, 40), (x - 9, 40)],
            fill=55,
        )
        ImageDraw.Draw(mask).line((x, 17, x, 40), fill=90, width=2)
        mask = mask.filter(ImageFilter.GaussianBlur(2))
        ImageDraw.Draw(mask).rectangle((0, 0, W - 1, 16), fill=0)
        ImageDraw.Draw(mask).rectangle((0, 40, W - 1, H - 1), fill=0)
        layer = Image.new("RGBA", beams.size, CYAN[:3] + (0,))
        layer.putalpha(mask)
        beams.alpha_composite(layer)
    return building, light, beams


def make_contact_sheet(building, light, beams, original, original_light, original_beams):
    victoria = Image.open(ROOT / "assets" / "sprites" / "victoria.png").convert("RGBA").crop((0, 0, 24, 32))
    panel_w, margin, gap = 256, 8, 8
    sheet = Image.new("RGBA", (margin * 2 + panel_w * 2 + gap, 198), (24, 13, 35, 255))
    headings = ("ORIGINAL — 198 x 62", "2/3 BODY + AA CARS/SCREENS — 132 x 45")
    for i, (sprite, glow, beam, title) in enumerate((
        (original, original_light, original_beams, headings[0]),
        (building, light, beams, headings[1]),
    )):
        x0 = margin + i * (panel_w + gap)
        d = ImageDraw.Draw(sheet)
        d.rectangle((x0, 22, x0 + panel_w - 1, 100), fill=(239, 232, 241, 255))
        d.rectangle((x0, 108, x0 + panel_w - 1, 185), fill=(24, 13, 35, 255))
        d.text((x0 + 5, 8), title, fill=(255, 255, 255, 255))
        asset_x = x0 + 8
        top_ground = 94
        sheet.alpha_composite(sprite, (asset_x, top_ground - sprite.height))
        sheet.alpha_composite(victoria, (asset_x + sprite.width + 8, top_ground - victoria.height))

        dark_ground = 179
        dark_top = dark_ground - sprite.height
        sheet.alpha_composite(glow, (asset_x - GLOW_PAD, dark_top - GLOW_PAD))
        sheet.alpha_composite(sprite, (asset_x, dark_top))
        player_x = asset_x + (47 if i == 0 else 31) - 12
        sheet.alpha_composite(victoria, (player_x, dark_ground - victoria.height))
        sheet.alpha_composite(beam, (asset_x, dark_top))

    d = ImageDraw.Draw(sheet)
    d.text((8, 188), "LIGHT BACKGROUND  |  Victoria frame: 24 x 32", fill=(240, 228, 245, 255))
    d.text((280, 188), "DARK + GLOW + BEAM  |  x4 nearest-neighbour", fill=(240, 228, 245, 255))
    return sheet.resize((sheet.width * 4, sheet.height * 4), Image.Resampling.NEAREST)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    original_path = REFERENCES / "neon-dealership-original.png"
    original_light_path = REFERENCES / "neon-dealership-original-light.png"
    original_beams_path = REFERENCES / "neon-dealership-original-beams.png"
    original = Image.open(original_path).convert("RGBA")
    if original.size != (198, 62):
        raise ValueError(f"Original dealership reference must be 198x62, got {original.size}")
    original_light = Image.open(original_light_path).convert("RGBA")
    original_beams = Image.open(original_beams_path).convert("RGBA")
    original.save(OUT / "original-dealership.png")
    original_light.save(OUT / "original-dealership-light.png")
    original_beams.save(OUT / "original-dealership-beams.png")
    building, light, beams = make_dealership(original)
    building.save(OUT / "dealership.png")
    light.save(OUT / "dealership-light.png")
    beams.save(OUT / "dealership-beams.png")
    metadata = {
        "file": "neon-dealership.png",
        "w": W,
        "h": H,
        "light": {"file": "neon-dealership-light.png", "padding": GLOW_PAD},
        "beams": {"file": "neon-dealership-beams.png", "offset": [0, 0]},
    }
    (OUT / "dealership.json").write_text(json.dumps(metadata, indent=2) + "\n")
    building.save(ASSETS / "neon-dealership.png")
    light.save(ASSETS / "neon-dealership-light.png")
    beams.save(ASSETS / "neon-dealership-beams.png")
    (ASSETS / "neon-dealership.json").write_text(json.dumps(metadata, indent=2) + "\n")
    make_contact_sheet(
        building, light, beams, original, original_light, original_beams
    ).save(OUT / "comparison-4x.png")
    print(f"Production dealership: {building.width}x{building.height}; sign remains 43x11.")
    print(f"Contact sheet: {OUT / 'comparison-4x.png'}")


if __name__ == "__main__":
    main()
